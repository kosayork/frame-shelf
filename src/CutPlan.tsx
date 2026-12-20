import { useId, useState } from 'react'
import { ChevronDown, CircleCheck, LayoutPanelTop, Settings2, TriangleAlert } from 'lucide-react'
import { mm, type Part } from './frame'
import { palette } from './finish'
import { cutSize } from './format'
import { groupCutList, type Stock } from './materials'
import { planCuts, usage, type Layout, type Missing, type Rect } from './cutting'

type Selection = { selected?: Part; select: (id: string | null) => void }
type Props = Selection & { plan: ReturnType<typeof planCuts>; parts: Part[]; stocks: Stock[]; editMaterials: () => void }
const size = (r: Rect) => mm(r.w) + ' × ' + mm(r.h)
const unit = (sheet: boolean) => sheet ? '枚' : '本'
const amount = (n: number, sheet: boolean) => sheet ? mm(n / 1e6) + ' m²' : mm(n) + ' mm'

export function Diagram({ layout, active, selected, select }: Selection & { layout: Layout; active?: number }) {
  const { stock: s, pieces, cuts, free } = layout
  const hatch = useId()
  const sheet = s.kind === 'sheet'
  const w = 640
  const h = sheet ? Math.min(400, w * s.width / s.length) : 49
  const sx = sheet ? Math.min(w / s.length, h / s.width) : w / s.length, sy = h / s.width
  const width = s.length * sx
  function rect(r: Rect) {
    return { x: r.x * sx, y: r.y * sy, width: r.w * sx, height: r.h * sy }
  }
  return <svg className="cut-map" viewBox={`-1 -1 ${w + 2} ${h + 2}`} role="img" aria-label={s.name + 'の木取り図'}>
    <defs>
      <pattern id={hatch} width="7" height="7" patternUnits="userSpaceOnUse">
        <rect width="7" height="7" fill="#f5f7f6"/>
        <path d="M0 7L7 0" stroke="#c6d3d0" strokeWidth="1.2"/>
      </pattern>
    </defs>
    <g transform={`translate(${(w - width) / 2},0)`}>
      <rect width={width} height={h} fill="#a3adae"/>
      {free.map((r, i) => <g key={i}>
        <rect {...rect(r)} fill={`url(#${hatch})`}><title>端材 {sheet ? size(r) : mm(r.w)} mm</title></rect>
        {r.w * sx > 90 && r.h * sy > 18 && <text x={(r.x + r.w/2)*sx} y={(r.y+r.h/2)*sy} fill="#526360">
          端材 {sheet ? size(r) : mm(r.w)}
        </text>}
      </g>)}
      {pieces.map(p => {
        const { part, rotated } = p
        const label = part.id + (rotated ? ' ↻' : '')
        const selectedHere = selected?.id === part.id
        const wide = p.w * sx > label.length * 9 + 12
        const two = p.h * sy > 38
        return <g key={part.id} className="cut-piece" onClick={() => select(selectedHere ? null : part.id)}>
          <title>{part.id}　{cutSize(part)} mm{rotated && '　90°回転'}</title>
          <rect {...rect(p)} fill={selectedHere ? '#70c6a8' : palette[part.role]} stroke="#465953" strokeWidth=".7"/>
          {wide && p.h * sy > 16 && <g transform={`translate(${(p.x+p.w/2)*sx},${(p.y+p.h/2)*sy})`}>
            <text fontWeight="600" y={two ? -8 : 0}>{label}</text>
            {two && p.w*sx > (sheet ? 120 : 55) && <text y={10}>{sheet ? size(p) : mm(p.w)}</text>}
          </g>}
        </g>
      })}
      {cuts.map(({ blade, axis }, i) => {
        const box = rect(blade)
        const dim = axis === 'x' ? 'width' : 'height'
        box[dim] = Math.max(i === active ? 4 : 1, box[dim])
        return <rect key={i} {...box} fill={i === active ? '#b62213' : '#db703c'}><title>切断 {i + 1}</title></rect>
      })}
      <rect width={width} height={h} fill="none" stroke="#60746f"/>
    </g>
  </svg>
}

function LayoutCard({ layout, index, ...selection }: Selection & { layout: Layout; index: number }) {
  const { stock: s, cuts, pieces, free } = layout
  const [active, hover] = useState<number>()
  const sheet = s.kind === 'sheet'
  const { kerf, waste } = usage([layout])
  return <article className="layout-card">
    <div className="layout-title"><b>{index + 1}{unit(sheet)}目</b>
      <span>{s.name}　{[s.length, s.width, s.thickness].map(mm).join(' × ')}</span>
      <small>{pieces.length}点・{cuts.length}カット</small>
    </div>
    <Diagram {...selection} layout={layout} active={active}/>
    <div className="cut-caption">
      <span>端材 {sheet ? free.map(size).join('、') || 'なし' : mm(waste) + ' mm'}</span>
      <span>切りしろ {amount(kerf, sheet)}</span>
    </div>
    <details open={sheet || index === 0} onMouseLeave={() => hover(undefined)} onBlur={() => hover(undefined)}>
      <summary>切断順・部材ID<ChevronDown size={14} className="ml-auto"/></summary>
        <p>切り落とし前の原材の左{sheet && '上'}から、刃の{sheet ? '左端・上端' : '左端'}までの位置（mm）</p>
      {cuts.map(({ axis, at, source, partId }, i) =>
        <div className="cut-step" key={i} tabIndex={0} onFocus={() => hover(i)} onMouseEnter={() => hover(i)}>
          <b>{i + 1}</b>
          <span>{axis === 'x' ? '左' : '上'}から <strong>{mm(at)}</strong></span>
          <span>{sheet ? (axis === 'x'
            ? `上から ${mm(source.y)}〜${mm(source.y + source.h)}`
            : `左から ${mm(source.x)}〜${mm(source.x + source.w)}`)
            : '残り ' + mm(Math.max(0, source.x + source.w - at - s.kerf))}</span>
          <code>{partId}</code>
        </div>)}
      {!cuts.length && <p>有効寸法に一致するため切断不要</p>}
      <div className="piece-buttons" onMouseEnter={() => hover(undefined)}>
        {pieces.map(({ part, rotated }) => <button key={part.id} aria-pressed={selection.selected?.id === part.id}
          onClick={() => selection.select(selection.selected?.id === part.id ? null : part.id)}>
          {part.id}　{sheet ? mm(part.cut.length) + ' × ' : ''}{mm(sheet ? part.cut.width : part.cut.length)}{rotated && '（90°回転）'}
        </button>)}
      </div>
    </details>
  </article>
}

function Unassigned({ missing, selected, select }: Selection & { missing: Missing[] }) {
  const groups = groupCutList(missing.map(m => m.part), true)
  const reasons = new Map(missing.map(m => [m.part.id, m.reason]))
  return <div className="missing-list">
    {groups.map(group => {
      const p = group[0]
      return <details key={p.id}>
        <summary><i style={{ backgroundColor: palette[p.role] }}/>
          <span>{p.label}　{cutSize(p)} mm<small>{p.materialId}　{reasons.get(p.id)}</small></span>
          <b className="ml-auto">{group.length}点</b><ChevronDown size={14}/></summary>
        <div className="ids">{group.map(({ id }) => <button key={id} aria-pressed={selected?.id === id}
          onClick={() => select(selected?.id === id ? null : id)}>{id}</button>)}</div>
      </details>
    })}
  </div>
}

export function CutPlan({ plan, parts, stocks, editMaterials, ...selection }: Props) {
  const [chosen, setTab] = useState<'linear' | 'sheet' | 'missing'>()
  const { layouts, missing, counts } = plan
  const tab = chosen ?? (layouts.some(l => l.stock.kind === 'linear') ? 'linear' : layouts.length ? 'sheet' : 'missing')
  const sheet = tab === 'sheet'
  const shown = layouts.filter(l => l.stock.kind === tab)
  const stats = usage(shown)
  const bars = layouts.filter(l => l.stock.kind === 'linear').length
  const empty = !stocks.length
  const unassigned = empty || tab === 'missing'
  return <section className="cut-plan" aria-label="木取り案">
    <div className="cut-toolbar">
      <h3><LayoutPanelTop size={18}/>木取り案</h3>
      <span className={missing.length ? 'pending' : ''}>{parts.length - missing.length} / {parts.length} 点 割当済み</span>
      <button className="material-button ml-auto" onClick={editMaterials}><Settings2 size={16}/>材料設定</button>
    </div>
    {!empty && <div className="cut-tabs">
      {([['linear', '角材', bars + '本'], ['sheet', '合板', layouts.length - bars + '枚'],
        ['missing', '未割当', missing.length + '点']] as const).map(([key, title, count]) =>
        <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>
          {title}<b className={key === 'missing' && missing.length ? 'pending' : ''}>{count}</b>
        </button>)}
    </div>}
    <div className="cut-scroll" key={empty ? 'empty' : tab}>
      {empty && <div className="cut-start">
        <h3>購入する角材と合板を登録しましょう</h3>
        <p>材種と断面が同じ角材は、支柱・横材・受け材で共用できます。原材の寸法と刃厚を入力すると、切断順と端材を計算します。</p>
        <button onClick={editMaterials}><Settings2 size={16}/>原材料を登録</button>
      </div>}
      {unassigned ? <>
        {missing.length ? <>
          <h3 className="missing-title"><TriangleAlert size={16}/>未割当 {missing.length} 点</h3>
          <Unassigned missing={missing} {...selection}/>
        </> : <h3 className="all-fit"><CircleCheck size={18}/>全部材を割り当てました</h3>}
      </> : <>
        {!shown.length && <div className="cut-start">
          <h3>{sheet ? '合板' : '角材'}に割り当てられた部材はありません</h3>
          <p>未割当の理由を確認し、材料設定で規格や数量を調整してください。</p>
          <button onClick={() => setTab('missing')}>未割当を確認</button>
        </div>}
        {!!shown.length && <>
          {shown.some(l => !l.stock.kerf && l.cuts.length) &&
            <p className="warning mb-3">刃厚が0 mmの規格があります。購入先の切りしろを材料設定で確認してください。</p>}
          <div className="cut-totals">
            <div><span>利用率</span><b>{stats.percent.toFixed(1)}%</b></div>
            <div><span>端材</span><b>{amount(stats.waste, sheet)}</b></div>
            <div><span>切りしろ</span><b>{amount(stats.kerf, sheet)}</b></div>
            <div><span>端の切り落とし</span><b>{amount(stats.trim, sheet)}</b></div>
          </div>
          {stocks.filter(s => s.kind === tab && counts.has(s.id)).map(s => <div key={s.id} className="stock-line">
            <div><b>{s.name}　{[s.length,s.width,s.thickness].map(mm).join(' × ')} mm</b>
              <p>{s.materialId} · 刃厚 {mm(s.kerf)} · 始端 {mm(s.trimStart)} / 終端 {mm(s.trimEnd)}
                {sheet && ' · 木目' + (s.grainAxis === 'length' ? '→' : s.grainAxis === 'width' ? '↓' : '指定なし') + (s.allowRotation ? ' · 回転可' : ' · 回転不可')}</p>
            </div><strong>{counts.get(s.id)}{unit(sheet)}</strong>
          </div>)}
          <div className="cut-legend">
            <span>木取り図（mm）</span><i/>端材<i/>切りしろ<i/>切り落とし
          </div>
          {shown.map((layout, i) => <LayoutCard key={layout.pieces[0].part.id} layout={layout} index={i} {...selection}/>)}
        </>}
      </>}
      <p className="cut-notes">長い部材から割り当てた案です。最適解は保証されません。両端は指定量を切り落とし済みとし、有効寸法の端に一致する最後の切断は省きます。加工条件は店舗で確認してください。<br/>構造未検証・加工前に接合部および実寸確認</p>
    </div>
  </section>
}
