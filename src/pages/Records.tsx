import { useMemo, useState } from 'react'
import { meta, rowTime } from '../core/workspace'
import type { Lab, PlateSample } from '../core/types'
import { STOCKS, effectiveSamples } from '../domain/plates'
import { useWorkspace, workspace } from '../store'
import { Button, StatusPill } from '../library'
import SectionHead from '../components/SectionHead'
import PlateImportPanel from '../components/PlateImportPanel'
import PlateSampleTable from '../components/PlateSampleTable'
import DraftPreview from '../components/DraftPreview'
import ManualReadingEditor from '../components/ManualReadingEditor'

export default function Records() {
  const { plates, drafts, manuals, role } = useWorkspace()
  const [stock, setStock] = useState<string>(STOCKS[0])
  const [previewId, setPreviewId] = useState('')
  const [manualTarget, setManualTarget] = useState<PlateSample>()
  const editable = role === 'operator'

  const current = useMemo(
    () => plates.filter(plate => plate.stock === stock).sort((a, b) => b.sequence - a.sequence)[0],
    [plates, stock],
  )
  const draft = drafts.find(item => item.stock === stock)
  const stockManuals = manuals.filter(reading => reading.stock === stock)
  const samples = current ? effectiveSamples(current, stockManuals) : []

  return <main>
    <SectionHead title={meta.modules[1]} hint="仪器按纸批交整版测样；导入后先预览，确认才换版。同墨号手工复测读数优先。">
      {draft && <Button primary onClick={() => setPreviewId(draft.id)}>查看换版预览</Button>}
    </SectionHead>

    <div className="stock-tabs" role="tablist" aria-label="底纸批次">
      {STOCKS.map(name => {
        const pending = drafts.some(item => item.stock === name)
        return <button key={name} role="tab" aria-selected={stock === name} className="stock-tab"
          data-active={stock === name} onClick={() => setStock(name)}>
          {name}{pending && <StatusPill tone="warn">待确认</StatusPill>}
        </button>
      })}
    </div>

    {draft && stock === draft.stock && <section className="panel draft-banner">
      <div className="actions"><h2>第 {draft.sequence} 版正在预览</h2><StatusPill tone="warn">未换版</StatusPill></div>
      <p>当前配对仍使用第 {current?.sequence ?? '—'} 版。预览确认前，草稿不会进入试算。</p>
      <div className="actions action-row">
        <Button primary onClick={() => setPreviewId(draft.id)}>打开预览并确认</Button>
        {editable && <Button onClick={() => workspace.discardDraft(draft.id)}>放弃此版</Button>}
      </div>
    </section>}

    <PlateImportPanel onImport={workspace.importPlate} />

    <section className="panel">
      <div className="actions">
        <h2>当前整版 · {stock}</h2>
        {current && <StatusPill tone="good">第 {current.sequence} 版 · 确认于 {rowTime(current.confirmedAt)}</StatusPill>}
      </div>
      {!current ? <div className="empty">该底纸批次还没有已确认整版，请先导入并确认换版。</div> : <>
        <PlateSampleTable samples={samples} />
        <div className="manual-block">
          <h3>手工复测记录</h3>
          {stockManuals.length === 0 ? <p className="muted">暂无手工复测，全部使用仪器读数。</p> :
            <div className="manual-list">{stockManuals.map(reading => <div key={reading.id} className="manual-row">
              <span className="mono">{reading.code}</span>
              <span>L* {reading.lab.l} · a* {reading.lab.a} · b* {reading.lab.b}</span>
              <small>{rowTime(reading.at)}{reading.note ? ' · ' + reading.note : ''}</small>
              {editable && <>
                <Button className="small-button" onClick={() => {
                  const target = current.samples.find(sample => sample.code === reading.code)
                  if (target) setManualTarget(target)
                }}>改</Button>
                <Button className="small-button" onClick={() => workspace.removeManual(reading.id)}>删</Button>
              </>}
            </div>)}</div>}
          {editable && <div className="actions action-row">
            <Button onClick={() => setManualTarget(current.samples[0])}>补手工复测</Button>
          </div>}
          <p className="muted">同墨号始终取手工读数；手工复测随整版保留，新版没有该墨号时才一并退出。</p>
        </div>
      </>}
    </section>

    {previewId && draft && <DraftPreview draft={draft} current={current} manuals={manuals}
      onConfirm={workspace.confirmPlate} onDiscard={workspace.discardDraft}
      onSaveManual={(input: { stock: string; code: string; name: string; lab: Lab; note: string }) => workspace.saveManual(input)}
      onRemoveManual={workspace.removeManual} />}
    {manualTarget && <ManualReadingEditor stock={stock} code={manualTarget.code} name={manualTarget.name}
      manuals={manuals} onSave={workspace.saveManual} onClose={() => setManualTarget(undefined)} />}
  </main>
}
