import { useRef, useState } from 'react'
import { demoPlateFiles } from '../domain/demoPlates'
import type { ImportOutcome } from '../core/state'
import { Button, StatusPill } from '../library'

/** 仪器整版导入入口：上传 JSON 或载入演示文件，失败时保留旧版并回显原因。 */
export default function PlateImportPanel({ onImport }: { onImport: (raw: unknown) => ImportOutcome }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [feedback, setFeedback] = useState<ImportOutcome>({ error: '', warnings: [] })
  const [imported, setImported] = useState(false)

  function handleFile(file: File | undefined) {
    if (!file) return
    file.text().then(text => {
      try {
        applyImport(JSON.parse(text))
      } catch {
        setImported(false)
        setFeedback({ error: '文件不是合法 JSON，整版未导入，旧版保留。', warnings: [] })
      }
    }).catch(() => { setImported(false); setFeedback({ error: '读取文件失败，整版未导入。', warnings: [] }) })
  }

  function applyImport(raw: unknown) {
    const outcome = onImport(raw)
    setFeedback(outcome)
    setImported(!outcome.error)
  }

  return <section className="panel">
    <div className="actions"><h2>仪器整版导入</h2><StatusPill tone="neutral">按纸批一整版</StatusPill></div>
    <p>仪器每次按纸批交一整版测样。缺底纸读数、或同一墨号有不同读数都会导入失败并保留旧版；导入成功后需在样本册预览确认才换版。</p>
    <input ref={fileRef} type="file" accept="application/json,.json" hidden
      onChange={event => { handleFile(event.target.files?.[0]); event.target.value = '' }} />
    <div className="actions action-row">
      <Button primary onClick={() => fileRef.current?.click()}>选择整版 JSON</Button>
    </div>
    <h3 className="demo-title">演示文件</h3>
    <div className="demo-grid">
      {Object.entries(demoPlateFiles).map(([key, demo]) => <button type="button" key={key} className="scenario"
        onClick={() => applyImport(structuredClone(demo.payload))}>
        <strong>{demo.label}</strong><small>{demo.description}</small>
      </button>)}
    </div>
    {feedback.error && <p className="feedback" role="alert">{feedback.error}</p>}
    {imported && !feedback.error && feedback.warnings.length > 0 && <div className="import-warn">
      <StatusPill tone="warn">已生成预览草稿</StatusPill>
      <ul>{feedback.warnings.map((text, index) => <li key={index}>{text}</li>)}</ul>
    </div>}
    {imported && !feedback.error && feedback.warnings.length === 0 &&
      <p className="import-ok"><StatusPill tone="good">已生成预览草稿</StatusPill> 请在下方样本册核对后确认换版。</p>}
  </section>
}
