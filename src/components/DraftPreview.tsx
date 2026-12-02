import { useState } from 'react'
import type { ManualReading, Plate, PlateDraft, PlateSample } from '../core/types'
import { effectiveSamples } from '../domain/plates'
import { rowTime } from '../core/workspace'
import { Button, StatusPill } from '../library'
import PlateSampleTable from './PlateSampleTable'
import ManualReadingEditor from './ManualReadingEditor'

const diff = (a: PlateSample['lab'], b: PlateSample['lab']) => Math.hypot(a.l - b.l, a.a - b.a, a.b - b.b)

/** 换版预览：对比在途草稿与当前版，标出新增、退出与读数变化，可在确认前补手工复测。 */
export default function DraftPreview({ draft, current, manuals, onConfirm, onDiscard, onSaveManual, onRemoveManual }: {
  draft: PlateDraft
  current?: Plate
  manuals: ManualReading[]
  onConfirm: (id: string) => string
  onDiscard: (id: string) => string
  onSaveManual: (input: { stock: string; code: string; name: string; lab: PlateSample['lab']; note: string }) => string
  onRemoveManual: (id: string) => string
}) {
  const [manualTarget, setManualTarget] = useState<PlateSample>()
  const [error, setError] = useState('')
  const effective = effectiveSamples(draft, manuals.filter(reading => reading.stock === draft.stock))
  const currentMap = new Map((current ? effectiveSamples(current, manuals) : []).map(sample => [sample.code, sample]))
  const draftCodes = new Set(draft.samples.map(sample => sample.code))
  const dropped = (current?.samples ?? []).filter(sample => !draftCodes.has(sample.code))
  const changed = effective.filter(sample => {
    const before = currentMap.get(sample.code)
    return before && diff(before.lab, sample.lab) > 0.05
  })
  const added = effective.filter(sample => !currentMap.has(sample.code))

  return <div className="edit-layer">
    <section className="edit-sheet wide-sheet" role="dialog" aria-modal="true" aria-labelledby="draft-heading">
      <div className="editor-title">
        <h2 id="draft-heading">换版预览 · {draft.stock} 第 {draft.sequence} 版</h2>
        <StatusPill tone="warn">待确认</StatusPill>
      </div>
      <p className="muted">仪器测量 {rowTime(draft.measuredAt)} · 导入 {rowTime(draft.importedAt)}。确认后替换当前第 {current?.sequence ?? '—'} 版；新版没报的墨样退出配对。</p>

      <div className="diff-chips">
        <StatusPill tone="good">新增 {added.length}</StatusPill>
        <StatusPill tone="warn">读数变化 {changed.length}</StatusPill>
        <StatusPill tone="warn">退出配对 {dropped.length}</StatusPill>
      </div>
      {(added.length > 0 || changed.length > 0) && <ul className="diff-list">
        {[...added, ...changed].map(sample => {
          const before = currentMap.get(sample.code)
          return <li key={sample.code} className="mono">
            <strong>{sample.code}</strong>
            {before ? <> L* {before.lab.l}→{sample.lab.l} · a* {before.lab.a}→{sample.lab.a} · b* {before.lab.b}→{sample.lab.b}
              <small>（ΔE {diff(before.lab, sample.lab).toFixed(1)}）</small></>
              : <small> 本版新增墨样</small>}
          </li>
        })}
      </ul>}

      <PlateSampleTable samples={effective} droppedCodes={dropped.map(sample => sample.code)} />

      <section className="panel inner-panel">
        <h3>手工复测（同墨号取手工读数）</h3>
        {manuals.filter(reading => reading.stock === draft.stock).length === 0 && <p className="muted">预览期间也可以补手工读数，确认换版后继续生效。</p>}
        <div className="manual-list">
          {manuals.filter(reading => reading.stock === draft.stock).map(reading => <div key={reading.id} className="manual-row">
            <span className="mono">{reading.code}</span>
            <span>L* {reading.lab.l} · a* {reading.lab.a} · b* {reading.lab.b}</span>
            <small>{rowTime(reading.at)}</small>
            <Button className="small-button" onClick={() => setManualTarget(draft.samples.find(sample => sample.code === reading.code))}>改</Button>
            <Button className="small-button" onClick={() => onRemoveManual(reading.id)}>删</Button>
          </div>)}
        </div>
        <div className="actions action-row">
          <Button onClick={() => setManualTarget(draft.samples[0])}>补手工复测</Button>
        </div>
      </section>

      {error && <p role="alert" className="feedback">{error}</p>}
      <div className="actions action-row">
        <Button primary onClick={() => { const message = onConfirm(draft.id); if (message) setError(message) }}>确认换版</Button>
        <Button onClick={() => onDiscard(draft.id)}>放弃此版</Button>
      </div>
    </section>
    {manualTarget && <ManualReadingEditor stock={draft.stock} code={manualTarget.code} name={manualTarget.name}
      manuals={manuals} onSave={onSaveManual} onClose={() => setManualTarget(undefined)} />}
  </div>
}
