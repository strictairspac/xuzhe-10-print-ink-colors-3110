import { useState } from 'react'
import { Link } from 'react-router-dom'
import { meta } from '../core/workspace'
import { controls, scenarios } from '../domain/controls'
import { useWorkspace, workspace } from '../store'
import { Button } from '../library'
import FieldInput from '../components/FieldInput'
import ResultPanel from '../components/ResultPanel'
import ScenarioPicker from '../components/ScenarioPicker'
import SectionHead from '../components/SectionHead'

export default function Workbench() {
  const { items, plates, role, runs } = useWorkspace()
  const [scenarioIndex, setScenario] = useState(0)
  const [values, setValues] = useState({ ...scenarios[0].values })
  const [excluded, setExcluded] = useState<string[]>([])
  const [error, setError] = useState('')
  const run = runs[0]
  const stock = String(values.stock ?? '')
  // 底纸与仪器墨样只能来自同一版：试算清单只列当前已确认整版的有效测样。
  const plateItems = items.filter(item => item.values.stock === stock)
  const plate = plates.filter(entry => entry.stock === stock).sort((a, b) => b.sequence - a.sequence)[0]

  function choose(index: number) {
    setScenario(index)
    setValues({ ...scenarios[index].values })
    setExcluded([])
    setError('')
  }
  function toggle(id: string) {
    setExcluded(excluded.includes(id) ? excluded.filter(value => value !== id) : [...excluded, id])
  }
  return <main>
    <SectionHead title={meta.modules[2]} hint="选择方案与同版测样，生成可以复核的结果。底纸和墨样必须来自同一整版。" />
    <div className="work-grid">
      <form className="panel" noValidate onSubmit={event => {
        event.preventDefault()
        setError(workspace.run(values, scenarios[scenarioIndex].name,
          plateItems.filter(item => !excluded.includes(item.id)).map(item => item.id)))
      }}>
        <h2>演算方案</h2><ScenarioPicker active={scenarioIndex} onChoose={choose} />
        <div className="form-grid compact">
          {controls.map(field => <FieldInput key={field.key} field={field} value={values[field.key] ?? ''}
            onValue={value => { setValues({ ...values, [field.key]: value }); setExcluded([]) }} />)}
        </div>
        <fieldset className="checklist"><legend>同版输入记录（{stock} 第 {plate?.sequence ?? '—'} 版）</legend>
          {!plate && <p className="muted">该底纸批次尚无已确认整版，请先到样本册确认换版。</p>}
          {plateItems.map(item => <label key={item.id}>
            <input type="checkbox" checked={!excluded.includes(item.id)} onChange={() => toggle(item.id)} />
            {item.name}<small className="mono"> {String(item.values.code)}</small>
            {String(item.values.kind) === '底纸' && <small>（底纸）</small>}
          </label>)}
        </fieldset>
        <div className="actions"><Button primary type="submit" disabled={role === 'reader' || !plate}>{meta.action}</Button>
          {run && <Link className="app-link" to="/handoff">转到{meta.modules[3]}</Link>}
        </div>
        {error && <p className="feedback" role="alert">{error}</p>}
      </form>
      {run ? <ResultPanel result={run.result} /> : <section className="panel"><h2>等待演算</h2><p>{meta.method}</p></section>}
    </div>
  </main>
}
