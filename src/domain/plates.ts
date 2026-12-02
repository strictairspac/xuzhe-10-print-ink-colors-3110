import type { Lab, ManualReading, Plate, PlateDraft, PlateSample } from '../core/types'

export const STOCKS = ['A4-06 米卡纸', 'B2-81 雾灰纸'] as const
export type StockName = (typeof STOCKS)[number]

/** 仪器整版导入文件的行结构：一整版测样，按墨号给出读数。 */
export type PlateFileRow = { code: string; role: '底纸' | '墨样'; name?: string; group?: string; l: number; a: number; b: number }
export type PlateFile = { stock: string; sequence: number; measuredAt?: string; rows: PlateFileRow[] }

export type ParseIssue = { level: 'error' | 'warn'; text: string }
export type ParsedPlate = { draft: PlateDraft; issues: ParseIssue[] }

const CHANNELS: ReadonlyArray<keyof Lab> = ['l', 'a', 'b']

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/**
 * 解析仪器交来的整版文件并做硬校验：
 * - 必须带底纸读数；
 * - 同一墨号不允许出现不同读数（完全相同的重复行允许，按一条处理）；
 * - 读数必须是 L* a* b* 有效数值。
 * 校验不通过时返回错误，调用方保留旧版不换版。
 */
export function parsePlateFile(raw: unknown): ParsedPlate {
  const issues: ParseIssue[] = []
  const file = raw as Partial<PlateFile> | null
  if (!file || typeof raw !== 'object') return { draft: null as unknown as PlateDraft, issues: [{ level: 'error', text: '文件不是有效的 JSON 整版测样。' }] }
  if (typeof file.stock !== 'string' || !STOCKS.includes(file.stock as StockName)) {
    issues.push({ level: 'error', text: `底纸批次无法识别，应在 ${STOCKS.join('、')} 之中。` })
  }
  const sequence = Number(file.sequence)
  if (!Number.isInteger(sequence) || sequence <= 0) issues.push({ level: 'error', text: '版次号必须是正整数。' })
  if (!Array.isArray(file.rows) || file.rows.length === 0) {
    issues.push({ level: 'error', text: '整版文件缺少测样行。' })
    return { draft: null as unknown as PlateDraft, issues }
  }

  const samples = new Map<string, PlateSample>()
  const seenNames = new Map<string, string>()
  let hasPaper = false
  for (const row of file.rows) {
    if (!row || typeof row !== 'object') { issues.push({ level: 'error', text: '存在无法识别的测样行。' }); continue }
    const code = String(row.code ?? '').trim()
    if (!code) { issues.push({ level: 'error', text: '每行都必须填写墨号。' }); continue }
    if (row.role !== '底纸' && row.role !== '墨样') { issues.push({ level: 'error', text: `墨号 ${code} 的测样角色必须是“底纸”或“墨样”。` }); continue }
    if (!CHANNELS.every(channel => isFiniteNumber(row[channel]))) { issues.push({ level: 'error', text: `墨号 ${code} 的 L* a* b* 读数不完整或不是数值。` }); continue }
    const lab: Lab = { l: row.l, a: row.a, b: row.b }
    if (lab.l < 0 || lab.l > 100) issues.push({ level: 'error', text: `墨号 ${code} 的 L* 应在 0–100 之间。` })
    if (Math.abs(lab.a) > 130 || Math.abs(lab.b) > 130) issues.push({ level: 'error', text: `墨号 ${code} 的 a*、b* 应在 -130–130 之间。` })

    const sample: PlateSample = {
      code,
      role: row.role,
      name: String(row.name ?? '').trim() || code,
      group: String(row.group ?? '').trim() || (row.role === '底纸' ? '未上墨' : '仪器墨样'),
      lab,
    }
    if (sample.role === '底纸') hasPaper = true
    const existing = samples.get(code)
    if (existing) {
      const same = existing.role === sample.role && CHANNELS.every(channel => existing.lab[channel] === sample.lab[channel])
      if (!same) {
        issues.push({ level: 'error', text: `墨号 ${code} 在同一版里出现了不同读数，无法确定以哪条为准。` })
      } else {
        issues.push({ level: 'warn', text: `墨号 ${code} 重复且读数一致，已合并为一条。` })
      }
      continue
    }
    if (seenNames.has(sample.name)) issues.push({ level: 'warn', text: `名称“${sample.name}”同时用于墨号 ${seenNames.get(sample.name)} 和 ${code}。` })
    seenNames.set(sample.name, code)
    samples.set(code, sample)
  }

  if (!hasPaper) issues.push({ level: 'error', text: '本版缺少底纸读数，整版退回。' })
  const stock = typeof file.stock === 'string' ? file.stock : ''
  const draft: PlateDraft = {
    id: crypto.randomUUID(),
    stock,
    sequence: Number.isInteger(sequence) ? sequence : 0,
    measuredAt: typeof file.measuredAt === 'string' && file.measuredAt ? file.measuredAt : new Date().toISOString(),
    importedAt: new Date().toISOString(),
    samples: [...samples.values()],
  }
  return { draft, issues }
}

/** 新草稿相对当前已确认版和在途草稿的版次裁决。 */
export type SequenceVerdict =
  | { ok: true; replaces: boolean }
  | { ok: false; reason: string; duplicate?: boolean }

export function judgeSequence(draft: PlateDraft, current: Plate | undefined, pending: PlateDraft | undefined): SequenceVerdict {
  const incomingSig = plateSignature(draft)
  if (pending && pending.stock === draft.stock) {
    if (plateSignature(pending) === incomingSig && pending.sequence === draft.sequence) {
      return { ok: false, reason: '同样内容的整版正在预览中，无需重复导入。', duplicate: true }
    }
    if (draft.sequence < pending.sequence) return { ok: false, reason: `预览中的第 ${pending.sequence} 版更新，晚到的第 ${draft.sequence} 版不能顶掉它。` }
  }
  if (current && current.stock === draft.stock) {
    if (draft.sequence < current.sequence) {
      return { ok: false, reason: `已确认的第 ${current.sequence} 版更新，晚到的第 ${draft.sequence} 版退回。` }
    }
    if (draft.sequence === current.sequence) {
      if (plateSignature(current) === incomingSig) return { ok: false, reason: '同版同内容已确认，重试不会新增版本。', duplicate: true }
      return { ok: false, reason: `第 ${draft.sequence} 版已确认且内容不同，同版不同内容退回，请改用更高版次号。` }
    }
    return { ok: true, replaces: true }
  }
  return { ok: true, replaces: false }
}

function plateSignature(plate: Plate | PlateDraft): string {
  return plate.samples
    .map(sample => `${sample.code}:${sample.role}:${sample.lab.l}/${sample.lab.a}/${sample.lab.b}`)
    .sort()
    .join('|')
}

/** 手工复测：同墨号以手工读数为准，预览期间补的手工读数随草稿一起确认。 */
export function effectiveSample(sample: PlateSample, manuals: ManualReading[]): PlateSample {
  const manual = [...manuals].reverse().find(reading => reading.code === sample.code)
  if (!manual) return sample
  return { ...sample, lab: { ...manual.lab }, name: manual.name || sample.name, source: 'manual' }
}

export function effectiveSamples(plate: Plate | PlateDraft, manuals: ManualReading[]): PlateSample[] {
  return plate.samples.map(sample => effectiveSample(sample, manuals.filter(reading => reading.stock === plate.stock)))
}

/** 新版没有上报的仪器墨样退出配对；只保留新版仍存在的同墨号手工复测。 */
export function carryManualReadings(readings: ManualReading[], next: PlateDraft): ManualReading[] {
  const codes = new Set(next.samples.map(sample => sample.code))
  return readings.filter(reading => reading.stock === next.stock && codes.has(reading.code))
}
