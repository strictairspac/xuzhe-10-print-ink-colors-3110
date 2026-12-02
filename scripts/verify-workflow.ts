import assert from 'node:assert/strict'

// —— 浏览器存储桩：在模块加载前装好 ——
const storeMap = new Map<string, string>()
globalThis.localStorage = {
  getItem: (key: string) => storeMap.get(key) ?? null,
  setItem: (key: string, value: string) => void storeMap.set(key, value),
  removeItem: (key: string) => void storeMap.delete(key),
  clear: () => storeMap.clear(),
  key: () => null,
  length: 0,
}
if (!globalThis.crypto) {
  Object.defineProperty(globalThis, 'crypto', {
    value: (await import('node:crypto')).webcrypto,
    configurable: true,
  })
}

const { createWorkspace } = await import('../src/core/state')
const { demoPlateFiles } = await import('../src/domain/demoPlates')

let passed = 0
const ok = (name: string) => { passed++; console.log('  ✓', name) }
const ws = createWorkspace()
const state = () => ws.state()

const scenario = '暖调书店海报'
const params = { stock: 'A4-06 米卡纸', l: 44, a: 47, b: 32, tolerance: 9, paper: 3, pair: 2 }
const a4Ids = () => state().items.filter(i => i.values.stock === 'A4-06 米卡纸').map(i => i.id)

// 初始：两个已确认整版
assert.equal(state().plates.length, 2)
assert.equal(state().drafts.length, 0)
ok('初始装载两个已确认整版，无在途草稿')

// 规则 2：缺底纸导入失败且保留旧版
const before = JSON.stringify(state().plates)
const failPaper = ws.importPlate(demoPlateFiles.missingPaper.payload)
assert.ok(failPaper.error.includes('缺少底纸'))
assert.equal(JSON.stringify(state().plates), before)
assert.equal(state().drafts.length, 0)
ok('缺底纸：导入失败，旧版保留，无草稿')

// 规则 2：同墨号不同读数失败
const failConflict = ws.importPlate(demoPlateFiles.conflict.payload)
assert.ok(failConflict.error.includes('不同读数'))
assert.equal(state().drafts.length, 0)
ok('同墨号不同读数：导入失败，旧版保留')

// 规则 1：有效整版导入 → 草稿，不立即换版
const valid = ws.importPlate(demoPlateFiles.valid.payload)
assert.equal(valid.error, '')
assert.equal(state().drafts.length, 1)
const draft = state().drafts[0]
assert.equal(draft.sequence, 2)
// 确认前试算仍用第 1 版（仍含 I-23，不含 I-27）
assert.ok(a4Ids().some(id => id.endsWith('I-23')))
assert.ok(!a4Ids().some(id => id.endsWith('I-27')))
ok('有效整版进入预览草稿；确认前试算仍用旧版')

// 规则 5：预览期间旧版晚到退回
const late = ws.importPlate(demoPlateFiles.late.payload)
assert.ok(late.error.includes('晚到'))
assert.equal(state().drafts.length, 1)
ok('预览期间旧版晚到：退回，草稿不变')

// 同内容重复导入不新增
const again = ws.importPlate(demoPlateFiles.valid.payload)
assert.ok(again.error.includes('无需重复导入') || again.error.includes('预览中'))
assert.equal(state().drafts.length, 1)
ok('同版同内容重复导入：不新增草稿')

// 规则 4：预览期间补手工复测（同墨号取手工读数）
const manualErr = ws.saveManual({ stock: 'A4-06 米卡纸', code: 'I-999', name: '不存在', lab: { l: 1, a: 1, b: 1 }, note: '' })
assert.ok(manualErr.includes('没有墨号'))
ws.saveManual({ stock: 'A4-06 米卡纸', code: 'I-11', name: '栗锈红 A4', lab: { l: 39, a: 46, b: 31 }, note: '车间复测' })
assert.equal(state().manuals.length, 1)
ok('手工复测只能针对本版墨号；预览期间可补')

// 确认换版
ws.confirmPlate(draft.id)
assert.equal(state().drafts.length, 0)
const confirmed = state().plates.filter(p => p.stock === 'A4-06 米卡纸').sort((a, b) => b.sequence - a.sequence)[0]
assert.equal(confirmed.sequence, 2)

// 规则 3：新版没报的 I-23 退出配对；新增 I-27
assert.ok(!state().items.some(i => i.id.endsWith('I-23')))
assert.ok(state().items.some(i => i.id.endsWith('I-27')))
ok('确认换版：新版没报的 I-23 退出配对，新增 I-27')

// 规则 4：手工读数随确认保留并优先
const i11 = state().items.find(i => i.id.endsWith('I-11'))!
assert.deepEqual({ l: i11.values.l, a: i11.values.a, b: i11.values.b }, { l: 39, a: 46, b: 31 })
assert.ok(i11.note.includes('手工'))
ok('确认后同墨号仍取手工复测读数')

// 规则 5：换版后旧版晚到仍不顶新版
const lateAfter = ws.importPlate(demoPlateFiles.late.payload)
assert.ok(lateAfter.error.includes('晚到') || lateAfter.error.includes('已确认'))
ok('换版后旧版晚到：不顶新版')

// 同版同内容（第2版）重试不新增
const retry2 = ws.importPlate(demoPlateFiles.valid.payload)
assert.ok(retry2.error.includes('已确认'))
assert.equal(state().drafts.length, 0)
ok('同版同内容重试：不新增')

// 同版不同内容退回：第 2 版版次号相同但读数与已确认内容不同（每行墨号唯一，能过解析，卡在版次裁决）
const sameSequenceDifferent = {
  stock: 'A4-06 米卡纸', sequence: 2,
  rows: [
    { code: 'A4-P', role: '底纸' as const, l: 90, a: 2, b: 9 },
    { code: 'I-11', role: '墨样' as const, l: 41, a: 46, b: 32 },
  ],
}
const reject2 = ws.importPlate(sameSequenceDifferent)
assert.ok(reject2.error.includes('内容不同'))
ok('同版不同内容：退回')

// 规则 6：试算只接受同版（同底纸批次当前整版）
const allIds = state().items.map(i => i.id)
const crossStock = state().items.find(i => i.values.stock === 'B2-81 雾灰纸')!.id
const crossErr = ws.run(params, scenario, [...a4Ids(), crossStock])
assert.ok(crossErr.includes('同一版') || crossErr.includes('跨底纸'))
ok('试算跨底纸批次：被拒绝')

// 正常同版试算成功
const runErr = ws.run(params, scenario, a4Ids())
assert.equal(runErr, '')
assert.equal(state().runs.length, 1)
ok('同版底纸+墨样试算成功并生成快照')

// 无已确认整版的批次不能试算
const noPlate = ws.run({ ...params, stock: '不存在的纸' }, scenario, [])
assert.ok(noPlate.includes('已确认整版'))
ok('无已确认整版：拒绝试算')

// 存储持久化：刷新后读回
const { createWorkspace: reload } = await import('../src/core/state')
const fresh = reload()
assert.equal(fresh.state().plates.filter(p => p.stock === 'A4-06 米卡纸').sort((a, b) => b.sequence - a.sequence)[0].sequence, 2)
assert.equal(fresh.state().manuals.length, 1)
assert.equal(fresh.state().runs.length, 1)
ok('刷新后从浏览器存储恢复整版、手工读数与演算历史')

// 访客不能导入
fresh.role('reader')
const denied = fresh.importPlate(demoPlateFiles.valid.payload)
assert.ok(denied.error.includes('身份'))
ok('访客身份：禁止整版导入')

console.log(`\n全部 ${passed} 项工作流规则通过`)
