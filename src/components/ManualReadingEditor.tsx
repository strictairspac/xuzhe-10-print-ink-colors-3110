import { useEffect, useRef, useState } from 'react'
import type { Lab, ManualReading } from '../core/types'
import { Button } from '../library'

type Props = {
  stock: string
  code?: string
  name?: string
  manuals: ManualReading[]
  onSave: (input: { stock: string; code: string; name: string; lab: Lab; note: string }) => string
  onClose: () => void
}

const empty: Lab = { l: '' as unknown as number, a: '' as unknown as number, b: '' as unknown as number }

/** 手工复测录入：同墨号保存后即以手工读数覆盖仪器读数。 */
export default function ManualReadingEditor({ stock, code, name, manuals, onSave, onClose }: Props) {
  const existing = manuals.find(reading => reading.stock === stock && reading.code === code)
  const [form, setForm] = useState({
    code: code ?? '',
    name: existing?.name ?? name ?? '',
    l: existing ? String(existing.lab.l) : '',
    a: existing ? String(existing.lab.a) : '',
    b: existing ? String(existing.lab.b) : '',
    note: existing?.note ?? '',
  })
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    dialog.current?.querySelector('input')?.focus()
    return () => previous?.focus()
  }, [])

  function submit() {
    const lab: Lab = { l: Number(form.l), a: Number(form.a), b: Number(form.b) }
    const message = onSave({ stock, code: form.code, name: form.name, lab, note: form.note })
    if (message) setError(message)
    else onClose()
  }

  return <div className="edit-layer" onKeyDown={event => { if (event.key === 'Escape') onClose() }}>
    <section className="edit-sheet" role="dialog" aria-modal="true" aria-labelledby="manual-heading" ref={dialog}>
      <div className="editor-title"><h2 id="manual-heading">{existing ? '改手工复测' : '补手工复测'}</h2><Button onClick={onClose}>关闭</Button></div>
      <form className="form-grid" noValidate onSubmit={event => { event.preventDefault(); submit() }}>
        <label className="field"><span>底纸批次</span><input value={stock} disabled /></label>
        <label className="field"><span>墨号</span><input value={form.code} disabled={!!code} placeholder="例如 I-11"
          onChange={event => setForm({ ...form, code: event.target.value })} /></label>
        <label className="field"><span>墨样名称</span><input value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label>
        <div className="form-grid compact">
          <label className="field"><span>明度 L*</span><input type="number" min={0} max={100} step={0.1} value={form.l}
            onChange={event => setForm({ ...form, l: event.target.value })} /></label>
          <label className="field"><span>红绿 a*</span><input type="number" min={-130} max={130} step={0.1} value={form.a}
            onChange={event => setForm({ ...form, a: event.target.value })} /></label>
          <label className="field"><span>黄蓝 b*</span><input type="number" min={-130} max={130} step={0.1} value={form.b}
            onChange={event => setForm({ ...form, b: event.target.value })} /></label>
        </div>
        <label className="field"><span>复测说明</span><textarea rows={2} value={form.note} onChange={event => setForm({ ...form, note: event.target.value })} /></label>
        {error && <p role="alert" className="feedback">{error}</p>}
        <div className="actions action-row"><Button primary type="submit">保存手工读数</Button></div>
      </form>
    </section>
  </div>
}
