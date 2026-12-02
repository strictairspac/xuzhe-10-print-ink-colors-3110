import assert from 'node:assert/strict'
import { parsePlateFile, judgeSequence, carryManualReadings, effectiveSample, effectiveSamples } from '../src/domain/plates'
import type { ManualReading, Plate, PlateDraft } from '../src/core/types'

let passed = 0
const ok = (name: string) => { passed++; console.log('  ✓', name) }

const lab = (l: number, a: number, b: number) => ({ l, a, b })
const row = (code: string, role: '底纸' | '墨样', l: number, a: number, b: number) => ({ code, role, l, a, b })

// 规则 2：缺底纸 → 导入失败
{
  const { issues, draft } = parsePlateFile({ stock: 'A4-06 米卡纸', sequence: 3, rows: [row('I-11', '墨样', 42, 47, 33)] })
  assert.ok(issues.some(i => i.level === 'error' && i.text.includes('缺少底纸')))
  ok('缺底纸读数：硬校验失败')
  assert.ok(draft.samples.length === 1, '草稿仍解析出行但带错误，调用方不会落库')
}

// 规则 2：同墨号不同读数 → 失败；相同重复 → 合并
{
  const bad = parsePlateFile({ stock: 'A4-06 米卡纸', sequence: 3, rows: [
    row('A4-P', '底纸', 94, 1.5, 8), row('I-11', '墨样', 42, 47, 33), row('I-11', '墨样', 40, 45, 30)] })
  assert.ok(bad.issues.some(i => i.level === 'error' && i.text.includes('不同读数')))
  ok('同墨号不同读数：硬校验失败')

  const dup = parsePlateFile({ stock: 'A4-06 米卡纸', sequence: 3, rows: [
    row('A4-P', '底纸', 94, 1.5, 8), row('I-11', '墨样', 42, 47, 33), row('I-11', '墨样', 42, 47, 33)] })
  assert.equal(dup.issues.filter(i => i.level === 'error').length, 0)
  assert.equal(dup.draft.samples.filter(s => s.code === 'I-11').length, 1)
  ok('同墨号相同重复读数：合并为一条且通过')
}

// 规则 5：旧版晚到不顶新版；同版同内容不新增；同版不同内容退回
const current: Plate = {
  id: 'p1', stock: 'A4-06 米卡纸', sequence: 2, measuredAt: '', importedAt: '', confirmedAt: '',
  samples: [
    { code: 'A4-P', role: '底纸', name: '纸', group: 'g', lab: lab(94, 1, 8) },
    { code: 'I-11', role: '墨样', name: '墨', group: 'g', lab: lab(43, 48, 34) },
  ],
}
const mkDraft = (sequence: number, samples: PlateDraft['samples']): PlateDraft =>
  ({ id: 'd' + sequence, stock: 'A4-06 米卡纸', sequence, measuredAt: '', importedAt: '', samples })

{
  const oldDraft = mkDraft(1, current.samples)
  const verdict = judgeSequence(oldDraft, current, undefined)
  assert.equal(verdict.ok, false)
  assert.ok((verdict as { reason: string }).reason.includes('晚到'))
  ok('旧版晚到：不顶掉新版')

  const same = mkDraft(2, current.samples)
  const sameVerdict = judgeSequence(same, current, undefined)
  assert.equal(sameVerdict.ok, false)
  assert.equal((sameVerdict as { duplicate?: boolean }).duplicate, true)
  ok('同版同内容重试：不新增')

  const changed = mkDraft(2, current.samples.map(s => s.code === 'I-11' ? { ...s, lab: lab(40, 45, 30) } : s))
  const changedVerdict = judgeSequence(changed, current, undefined)
  assert.equal(changedVerdict.ok, false)
  assert.ok((changedVerdict as { reason: string }).reason.includes('内容不同'))
  ok('同版不同内容：退回')

  const newer = mkDraft(3, current.samples)
  const newerVerdict = judgeSequence(newer, current, undefined)
  assert.deepEqual(newerVerdict, { ok: true, replaces: true })
  ok('更高版次：允许换版')
}

// 规则 4：同墨号取手工读数
{
  const sample = { code: 'I-11', role: '墨样' as const, name: '墨', group: 'g', lab: lab(43, 48, 34) }
  const manuals: ManualReading[] = [
    { id: 'm1', stock: 'A4-06 米卡纸', code: 'I-11', name: '墨', lab: lab(40, 45, 30), at: '', note: '' },
  ]
  const eff = effectiveSample(sample, manuals)
  assert.deepEqual(eff.lab, lab(40, 45, 30))
  assert.equal(eff.source, 'manual')
  ok('同墨号手工复测：覆盖仪器读数')

  const otherStock = effectiveSamples(
    { id: 'p', stock: 'A4-06 米卡纸', sequence: 1, measuredAt: '', importedAt: '', samples: [sample] },
    [{ ...manuals[0], stock: 'B2-81 雾灰纸' }],
  )[0]
  assert.deepEqual(otherStock.lab, sample.lab)
  ok('手工读数按底纸批次隔离')
}

// 规则 3：新版没报的墨样退出配对（连同手工读数）
{
  const next = mkDraft(3, [
    { code: 'A4-P', role: '底纸', name: '纸', group: 'g', lab: lab(94, 1, 8) },
    { code: 'I-11', role: '墨样', name: '墨', group: 'g', lab: lab(43, 48, 34) },
  ])
  const manuals: ManualReading[] = [
    { id: 'm1', stock: 'A4-06 米卡纸', code: 'I-11', name: '墨', lab: lab(40, 45, 30), at: '', note: '' },
    { id: 'm2', stock: 'A4-06 米卡纸', code: 'I-99', name: '退', lab: lab(10, 10, 10), at: '', note: '' },
  ]
  const kept = carryManualReadings(manuals, next)
  assert.deepEqual(kept.map(m => m.code), ['I-11'])
  ok('新版未报墨样：其手工读数一并退出；仍在版的手工读数保留')
}

console.log(`\n全部 ${passed} 项领域规则通过`)
