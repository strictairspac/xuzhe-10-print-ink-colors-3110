import type { Field, Item, ManualReading, Plate, PlateSample } from '../core/types'
import { effectiveSamples } from './plates'

export const fields: Field[] = [
  { key: 'kind', label: '测样角色', type: 'select', options: ['底纸', '墨样'] },
  { key: 'stock', label: '底纸批次', type: 'select', options: ['A4-06 米卡纸', 'B2-81 雾灰纸'] },
  { key: 'code', label: '墨号', type: 'text' },
  { key: 'l', label: '明度 L*', type: 'number', min: 0, max: 100, step: 0.1 },
  { key: 'a', label: '红绿 a*', type: 'number', min: -130, max: 130, step: 0.1 },
  { key: 'b', label: '黄蓝 b*', type: 'number', min: -130, max: 130, step: 0.1 },
]

const t0 = '2026-11-28T09:00:00.000Z'

function plate(id: string, stock: string, sequence: number, rows: Array<[string, PlateSample['role'], string, string, number, number, number]>): Plate {
  return {
    id, stock, sequence,
    measuredAt: t0, importedAt: t0, confirmedAt: t0,
    samples: rows.map(([code, role, name, group, l, a, b]) => ({ code, role, name, group, lab: { l, a, b }, source: 'instrument' })),
  }
}

/** 首次打开装载的已确认整版（每个底纸批次一版）。 */
export const seedPlates: Plate[] = [
  plate('plate-a4-1', 'A4-06 米卡纸', 1, [
    ['A4-P', '底纸', '米卡纸留白', '未上墨', 94, 1.5, 8],
    ['I-11', '墨样', '栗锈红 A4', '暖色专墨', 43, 48, 34],
    ['I-12', '墨样', '朱陶红 A4', '暖色专墨', 48, 44, 29],
    ['I-21', '墨样', '夜雾蓝 A4', '副色候选', 22, 1, -33],
    ['I-23', '墨样', '青石灰 A4', '副色候选', 66, -5, -5],
    ['I-26', '墨样', '黑砂墨 A4', '深色专墨', 15, 1, 2],
  ]),
  plate('plate-b2-1', 'B2-81 雾灰纸', 1, [
    ['B2-P', '底纸', '雾灰纸留白', '未上墨', 81, -1, 3],
    ['I-31', '墨样', '雾莓红 B2', '暖色专墨', 42, 39, 24],
    ['I-32', '墨样', '幽檀蓝 B2', '副色候选', 18, 4, -22],
  ]),
]

export const seedManuals: ManualReading[] = []

/** 把一版（叠加工手复测后的有效读数）展开成演算用的记录。 */
export function plateToItems(plate: Plate, manuals: ManualReading[]): Item[] {
  return effectiveSamples(plate, manuals).map(sample => ({
    id: plate.stock + '·' + sample.code,
    name: sample.name,
    group: sample.group,
    values: {
      kind: sample.role,
      stock: plate.stock,
      code: sample.code,
      l: sample.lab.l,
      a: sample.lab.a,
      b: sample.lab.b,
    },
    note: sample.source === 'manual' ? '手工复测读数（优先于仪器读数）。' : `第 ${plate.sequence} 版仪器读数。`,
  }))
}

/** 当前所有已确认版的有效记录，作为演算与展示的唯一来源。 */
export function currentItems(plates: Plate[], manuals: ManualReading[]): Item[] {
  return plates.flatMap(plate => plateToItems(plate, manuals))
}
