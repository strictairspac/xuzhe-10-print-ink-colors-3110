import type { PlateFile } from './plates'

/**
 * 演示用整版导入文件，结构与仪器实际上传的 JSON 一致。
 * 用来覆盖：正常换版、缺底纸退回、同墨号不同读数退回、旧版晚到退回、同版重试。
 */
export const demoPlateFiles: Record<string, { label: string; description: string; payload: PlateFile }> = {
  valid: {
    label: 'A4 第 2 版（有效换版）',
    description: '带底纸；I-23 退出本版（新版没报），并新增 I-27；I-11 读数有变化。',
    payload: {
      stock: 'A4-06 米卡纸',
      sequence: 2,
      measuredAt: '2026-12-01T08:30:00.000Z',
      rows: [
        { code: 'A4-P', role: '底纸', name: '米卡纸留白', group: '未上墨', l: 93.8, a: 1.6, b: 7.9 },
        { code: 'I-11', role: '墨样', name: '栗锈红 A4', group: '暖色专墨', l: 42.4, a: 47.2, b: 33.6 },
        { code: 'I-12', role: '墨样', name: '朱陶红 A4', group: '暖色专墨', l: 48, a: 44, b: 29 },
        { code: 'I-21', role: '墨样', name: '夜雾蓝 A4', group: '副色候选', l: 22, a: 1, b: -33 },
        { code: 'I-26', role: '墨样', name: '黑砂墨 A4', group: '深色专墨', l: 15, a: 1, b: 2 },
        { code: 'I-27', role: '墨样', name: '苔绿 A4', group: '副色候选', l: 52, a: -18, b: 21 },
      ],
    },
  },
  missingPaper: {
    label: 'A4 第 3 版（缺底纸，应退回）',
    description: '整版没有底纸读数，导入必须失败并保留旧版。',
    payload: {
      stock: 'A4-06 米卡纸',
      sequence: 3,
      rows: [
        { code: 'I-11', role: '墨样', name: '栗锈红 A4', group: '暖色专墨', l: 42, a: 47, b: 33 },
        { code: 'I-26', role: '墨样', name: '黑砂墨 A4', group: '深色专墨', l: 15, a: 1, b: 2 },
      ],
    },
  },
  conflict: {
    label: 'A4 第 3 版（同墨号不同读数，应退回）',
    description: 'I-11 出现两条不一致读数，导入失败。',
    payload: {
      stock: 'A4-06 米卡纸',
      sequence: 3,
      rows: [
        { code: 'A4-P', role: '底纸', name: '米卡纸留白', group: '未上墨', l: 94, a: 1.5, b: 8 },
        { code: 'I-11', role: '墨样', name: '栗锈红 A4', group: '暖色专墨', l: 42, a: 47, b: 33 },
        { code: 'I-11', role: '墨样', name: '栗锈红 A4', group: '暖色专墨', l: 40, a: 45, b: 30 },
      ],
    },
  },
  late: {
    label: 'A4 第 1 版（旧版晚到，应退回）',
    description: '版次号低于已确认/在途版本，旧版不能顶掉新版。',
    payload: {
      stock: 'A4-06 米卡纸',
      sequence: 1,
      rows: [
        { code: 'A4-P', role: '底纸', name: '米卡纸留白', group: '未上墨', l: 94, a: 1.5, b: 8 },
        { code: 'I-11', role: '墨样', name: '栗锈红 A4', group: '暖色专墨', l: 43, a: 48, b: 34 },
      ],
    },
  },
}
