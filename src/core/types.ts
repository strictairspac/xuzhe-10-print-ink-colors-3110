export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack' }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; result: Result }
export type Handoff = { runId: string; at: string; note: string }

// —— 整版测样与换版模型 ——

export type Lab = { l: number; a: number; b: number }
export type SampleRole = '底纸' | '墨样'
export type SampleSource = 'instrument' | 'manual'

/** 一整版里的一条仪器测样（底纸或墨样），按墨号唯一。 */
export type PlateSample = {
  code: string
  role: SampleRole
  name: string
  group: string
  lab: Lab
  source?: SampleSource
}

/** 已确认换版的整版读数。 */
export type Plate = {
  id: string
  stock: string
  sequence: number
  measuredAt: string
  importedAt: string
  confirmedAt: string
  samples: PlateSample[]
}

/** 导入后等待录入员在样本册预览确认的草稿版。 */
export type PlateDraft = {
  id: string
  stock: string
  sequence: number
  measuredAt: string
  importedAt: string
  samples: PlateSample[]
}

/** 手工复测读数；同墨号始终以手工读数为准。 */
export type ManualReading = {
  id: string
  stock: string
  code: string
  name: string
  lab: Lab
  at: string
  note: string
}

export type State = {
  version: 2
  plates: Plate[]
  drafts: PlateDraft[]
  manuals: ManualReading[]
  items: Item[]
  runs: Snapshot[]
  handoffs: Handoff[]
  role: Role
}
