import { controls } from '../domain/controls'
import { carryManualReadings, judgeSequence, parsePlateFile } from '../domain/plates'
import { currentItems, seedManuals, seedPlates } from '../domain/records'
import { readState, writeState } from './storage'
import { createSnapshot } from './snapshots'
import { validateFields } from './validation'
import type { Item, Lab, ManualReading, Parameters, Plate, PlateDraft, Role, State } from './types'

export type ImportOutcome = { error: string; warnings: string[] }

export function createWorkspace() {
  let current: State = readState() ?? {
    version: 2, plates: structuredClone(seedPlates), drafts: [], manuals: structuredClone(seedManuals),
    items: [], runs: [], handoffs: [], role: 'operator',
  }
  const observers = new Set<() => void>()

  function view(): State {
    return { ...current, items: currentItems(current.plates, current.manuals) }
  }

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  function plateOf(stock: string): Plate | undefined {
    return current.plates.filter(plate => plate.stock === stock).sort((a, b) => b.sequence - a.sequence)[0]
  }

  function draftOf(stock: string): PlateDraft | undefined {
    return current.drafts.find(draft => draft.stock === stock)
  }

  function knownCodes(stock: string): Set<string> {
    const codes = new Set<string>()
    plateOf(stock)?.samples.forEach(sample => codes.add(sample.code))
    draftOf(stock)?.samples.forEach(sample => codes.add(sample.code))
    return codes
  }

  return {
    state: view,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },

    /** 仪器整版导入：硬校验失败或版次裁决不过都保留旧版，只生成待确认草稿。 */
    importPlate(raw: unknown): ImportOutcome {
      if (current.role !== 'operator') return { error: '当前身份仅可查看，整版导入请切换录入员。', warnings: [] }
      const { draft, issues } = parsePlateFile(raw)
      const hard = issues.filter(issue => issue.level === 'error')
      if (hard.length) return { error: '导入失败并保留旧版：' + hard.map(issue => issue.text).join('；'), warnings: [] }
      const verdict = judgeSequence(draft, plateOf(draft.stock), draftOf(draft.stock))
      if (!verdict.ok) return { error: verdict.reason, warnings: [] }
      const drafts = [...current.drafts.filter(item => item.stock !== draft.stock), draft]
      commit({ ...current, drafts })
      return { error: '', warnings: issues.filter(issue => issue.level === 'warn').map(issue => issue.text) }
    },

    /** 录入员在样本册预览后确认换版；新版没报的墨样连同其手工读数一起退出配对。 */
    confirmPlate(draftId: string) {
      if (current.role !== 'operator') return '请切换到录入员后确认换版。'
      const draft = current.drafts.find(item => item.id === draftId)
      if (!draft) return '这版草稿已经不存在。'
      const plate: Plate = { ...draft, confirmedAt: new Date().toISOString() }
      const plates = [...current.plates.filter(item => item.stock !== draft.stock), plate]
      const manuals = carryManualReadings(current.manuals, draft)
      return commit({
        ...current,
        plates,
        manuals,
        drafts: current.drafts.filter(item => item.id !== draftId),
      })
    },

    discardDraft(draftId: string) {
      if (current.role !== 'operator') return '请切换到录入员后操作。'
      return commit({ ...current, drafts: current.drafts.filter(item => item.id !== draftId) })
    },

    /** 手工复测：同墨号始终取手工读数，预览期间补的随草稿确认后继续生效。 */
    saveManual(input: { stock: string; code: string; name: string; lab: Lab; note: string }) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const code = input.code.trim()
      if (!code) return '请填写墨号。'
      if (!knownCodes(input.stock).has(code)) return `第 ${input.stock} 版里没有墨号 ${code}，手工复测只能针对本版测样。`
      const lab = input.lab
      if (![lab.l, lab.a, lab.b].every(Number.isFinite)) return '请填写完整的 L* a* b* 手工读数。'
      const reading: ManualReading = {
        id: crypto.randomUUID(), stock: input.stock, code,
        name: input.name.trim(), lab, note: input.note.trim(), at: new Date().toISOString(),
      }
      const rest = current.manuals.filter(item => !(item.stock === input.stock && item.code === code))
      return commit({ ...current, manuals: [...rest, reading] })
    },

    removeManual(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, manuals: current.manuals.filter(item => item.id !== id) })
    },

    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const stock = String(parameters.stock ?? '')
      const plate = plateOf(stock)
      if (!plate) return '该底纸批次尚无已确认整版，请先在样本册确认换版。'
      const available = currentItems(current.plates, current.manuals)
      const items = available.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条同版测样。'
      // 试算时底纸与仪器墨样必须来自同一版：按当前已确认整版派生并核对批次一致。
      if (items.some(item => item.values.stock !== stock)) {
        return '底纸和仪器墨样必须来自同一版，不能跨底纸批次试算。'
      }
      const plateCodes = new Set(plate.samples.map(sample => sample.code))
      if (items.some(item => !plateCodes.has(String(item.values.code)))) {
        return '所选测样不属于该底纸批次的当前整版。'
      }
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run = createSnapshot(items, parameters, scenario)
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },

    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
  }
}

export const workspace = createWorkspace()
