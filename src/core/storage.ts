import { meta } from './workspace'
import type { State } from './types'
import { seedManuals, seedPlates } from '../domain/records'

const key = meta.slug + ':workspace:v2'
const legacyKey = meta.slug + ':workspace:v1'

export function defaultState(): State {
  return {
    version: 2,
    plates: structuredClone(seedPlates),
    drafts: [],
    manuals: structuredClone(seedManuals),
    items: [],
    runs: [],
    handoffs: [],
    role: 'operator',
  }
}

export function readState(): State | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!data || data.version !== 2) return migrate()
    if (!Array.isArray(data.plates) || !Array.isArray(data.drafts) || !Array.isArray(data.manuals)) return
    if (!Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return
    if (!['operator', 'reviewer', 'reader'].includes(data.role)) return
    return { items: [], ...data, version: 2 }
  } catch {
    return undefined
  }
}

/** v1 仅有平铺记录，无法还原整版结构，迁移时回到预置整版但保留演算与签发历史。 */
function migrate(): State | undefined {
  const base = defaultState()
  try {
    const legacy = JSON.parse(localStorage.getItem(legacyKey) ?? 'null')
    if (legacy && Array.isArray(legacy.runs)) {
      base.runs = legacy.runs
      base.handoffs = Array.isArray(legacy.handoffs) ? legacy.handoffs : []
      base.role = ['operator', 'reviewer', 'reader'].includes(legacy.role) ? legacy.role : 'operator'
    }
    return base
  } catch {
    return base
  }
}

export function writeState(state: State) {
  try {
    const { items: _items, ...persisted } = state
    localStorage.setItem(key, JSON.stringify(persisted))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}
