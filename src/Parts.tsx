import { useState } from 'react'
import { AlertTriangle, Boxes, ChevronDown, Info, ScanLine, Settings2, X } from 'lucide-react'
import { dimensions, labels, mm, type FrameConfig, type Part, type Role } from './frame'
import { wood } from './finish'
import { groupCutList } from './materials'
import { Verification } from './AssemblyDetails'
import { cutSize } from './format'

function Sample({ role }: { role: Role }) {
  const fills = wood[role]
  // Three visible faces of the stock, with grain and ply laminations.
  const [a, b, c, x, y] = {
    post: ['10 5', '10 -5', 35, 17, 8],
    rail: ['11 6', '35 -17', 10, 4, 29],
    crossbar: ['27 14', '12 -6', 11, 8, 19],
    shelf: ['28 13', '21 -11', 5, 2, 25],
  }[role] as [string, string, number, number, number]
  const [dx, dy] = a.split(' ').map(Number)
  const [ux, uy] = b.split(' ').map(Number)
  const top = `M0 0 l${a} ${b} l${-dx} ${-dy}Z`
  const side = `M${a} l${b} v${c} l${-ux} ${-uy}Z`
  const end = `M0 0 l${a} v${c} l${-dx} ${-dy}Z`
  return <svg aria-hidden="true" viewBox="0 0 54 54" width="50" height="50">
    <g transform={`translate(${x} ${y})`} stroke="#a47846" strokeWidth=".65" strokeLinejoin="round" fill={fills}>
      <path d={side}/><path d={side} fill="#9d6125" fillOpacity=".14"/>
      <path d={top}/><path d={top} fill="#fff5da" fillOpacity=".43"/>
      <path d={end}/><path d={end} fill="#98612a" fillOpacity=".23"/>
      <g strokeOpacity=".55" strokeWidth=".52" fill="none">
        {role === 'post' ? <path d="M3 4v22 M7 14v22 M14 5v25 M17 11v20"/> :
          role === 'shelf' ? <path d="M0 2.5l28 13 21 -11 M5 -3l23 11 M13 -3l22 10 M21 -8l20 9"/> :
          role === 'rail' ? <path d="M2 0l21 -10 M7 1l25 -12 M11 9l24 -12 M19 9l24 -12"/> :
          <path d="M1 4l23 12 M9 13l17 9 M4 0l21 11 M9 -3l23 12"/>}
      </g>
    </g>
  </svg>
}

interface PartsProps {
  openScrews: () => void
  screwCount?: number
  config: FrameConfig
  parts: Part[]
  selected?: Part
  select: (id: string | null) => void
  notes: string[]
  missing: number
  joint: boolean
  editMaterials: () => void
}

export function Parts({ openScrews, screwCount, config, parts, selected, select, notes, missing, joint, editMaterials }: PartsProps) {
  const [byRole, setByRole] = useState(true)
  const [expanded, setExpanded] = useState<string>()
  const groups = groupCutList(parts, byRole)
  const order = Object.keys(labels)
  groups.sort((a, b) => order.indexOf(a[0].role) - order.indexOf(b[0].role))
  const { spacing } = dimensions(config)
  const board = parts.find(part => part.role === 'shelf')
  return <aside className="parts pane flex flex-col">
    <h2><Boxes size={20}/>部材リスト
      {parts.length > 0 && <span className="badge ml-auto">{parts.length} 点</span>}
    </h2>
    {board ? <>
      <div className="list">
        <div className="list-tools">
          <div className="switcher">
            <button aria-pressed={byRole} onClick={() => setByRole(true)}>部材別</button>
            <button aria-pressed={!byRole} onClick={() => setByRole(false)}>寸法別</button>
          </div>
          <button className="material-button" onClick={editMaterials}><Settings2 size={15}/>材料設定</button>
        </div>
        <div className="flex justify-between captions"><span>部材・カット寸法（mm）</span><span>数量</span></div>
        {groups.map(group => {
          const { id, role, materialId } = group[0]
          const title = [...new Set(group.map(p => p.label))].join('・')
          const open = expanded === id
          return <div key={id} className="group-row">
            <button className={'part-row ' + (group.some(p => p.id === selected?.id) ? 'active' : '')} aria-expanded={open}
              onClick={() => setExpanded(open ? undefined : id)}>
              <Sample role={role}/>
              <span className="text-left min-w-0"><b>{byRole ? title : materialId}</b>
                <small>{cutSize(group[0])}</small>
                <span className="part-meta">{byRole ? materialId : title}</span>
              </span>
              <strong>{group.length}<span>{role === 'shelf' ? '枚' : '本'}</span></strong>
              <ChevronDown size={14} style={{ transform: open ? 'rotate(180deg)' : '' }}/>
            </button>
            {open && <div className="ids">{group.map(part =>
              <button key={part.id} aria-pressed={part.id === selected?.id}
                onClick={() => select(part.id === selected?.id ? null : part.id)}>{part.id}</button>)}</div>}
          </div>
        })}
      </div>
      <section className="summary">
        <h3><ScanLine size={17}/>寸法サマリー<span className="ml-auto">mm</span></h3>
        <dl>
          <dt>外寸</dt><dd>{[config.width, config.height, config.depth].map(mm).join(' × ')}</dd>
          <dt>支柱の芯々間隔</dt><dd>{mm(spacing)}</dd>
          <dt>棚板の幅 × 奥行き</dt><dd>{mm(board.cut.length)} × {mm(board.cut.width)}</dd>
          <dt>棚板と支柱の隙間</dt><dd>前後 各 {mm(config.shelfClearance)}</dd>
          <dt>前後の突出量</dt><dd>各 {mm(config.crossbarOverhang)}</dd>
          <dt>左右の突出量</dt><dd>各 {mm(config.railOverhang)}</dd>
        </dl>
        <button className="screw-link" onClick={openScrews}>
          {screwCount ? `ビス ${screwCount}本・副資材リスト` : '杉30角のビス接合を試す'} <span>→</span>
        </button>
        <h3>確認状況</h3>
        <Verification total={parts.length} {...{ notes, missing }}/>
      </section>
      {joint && <section className="joint-note"><h3><Info size={16}/>接合部の確認</h3>
        <p>支柱を左右から挟む受け材の上に、横材、棚板の順で載せています。端の位置と突出量をご確認ください。</p>
      </section>}
    </> : <p className="empty"><X size={17}/>入力を修正すると部材を表示します。</p>}
    <footer className="mt-auto"><div><AlertTriangle size={16}/><b>構造未検証</b></div>加工前に接合部および実寸確認</footer>
  </aside>
}
