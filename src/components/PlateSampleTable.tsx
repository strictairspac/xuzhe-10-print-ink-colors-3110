import type { PlateSample } from '../core/types'
import { StatusPill } from '../library'

const fmt = (value: number) => new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)

/** 整版测样表：标注每条读数来自仪器还是手工复测。 */
export default function PlateSampleTable({ samples, droppedCodes }: { samples: PlateSample[]; droppedCodes?: string[] }) {
  return <div className="table-scroll"><table aria-label="整版测样读数">
    <thead><tr>
      <th scope="col">墨号</th><th scope="col">角色</th><th scope="col">名称</th><th scope="col">分组</th>
      <th scope="col">L*</th><th scope="col">a*</th><th scope="col">b*</th><th scope="col">读数来源</th>
    </tr></thead>
    <tbody>
      {samples.map(sample => <tr key={sample.code}>
        <th scope="row" className="mono">{sample.code}</th>
        <td>{sample.role}</td><td>{sample.name}</td><td>{sample.group}</td>
        <td>{fmt(sample.lab.l)}</td><td>{fmt(sample.lab.a)}</td><td>{fmt(sample.lab.b)}</td>
        <td>{sample.source === 'manual'
          ? <StatusPill tone="good">手工复测</StatusPill>
          : <StatusPill tone="neutral">仪器</StatusPill>}</td>
      </tr>)}
      {droppedCodes?.map(code => <tr key={'drop-' + code} className="row-dropped">
        <th scope="row" className="mono">{code}</th>
        <td colSpan={7}><StatusPill tone="warn">新版未报，退出配对</StatusPill></td>
      </tr>)}
    </tbody>
  </table></div>
}
