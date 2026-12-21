import { mark } from './assembly'
import { fixings, kinds, type ScrewPlan, withSpare } from './screws'

export const trialName = '杉30角・片側ビス接合'
export const trialNote = '試作仕様です。ビス径・ねじ部の長さ・下穴・木栓径は未定です。端材で密着、割れ、工具の空間と回転を確認してください。保持力・横揺れ・転倒対策は未検証です。'

export function ScrewSummary({ plan }: { plan: ScrewPlan }) {
  return <div className="fast-total">
    <div><b>{plan.pins.length} 本</b><small>ビス合計</small></div>
    <div>{plan.stations.length}組 × 前後 × {plan.levels.length}段 ＝ {plan.joints.length}か所<br/>
      <small>棚板の固定分・予備を除く</small></div>
  </div>
}

// Two perpendicular projections of a single 30 mm joint. Draw a local crop
// so the diagram remains legible with long overhangs or tall posts.
export function ScrewFigure({ plan }: { plan: ScrewPlan }) {
  const { pins } = plan.joints[0]
  const base = pins[0].members[0].origin
  const z0 = pins[0].members[1].origin.z
  const arrows = (side: boolean) => pins.map(({ kind, head, tip },i) => {
    if (side && i === 2) return null
    const x = (v: typeof head) => side ? 56 + (v.z-z0)*2 : 42 + (v.x-base.x)*2
    const y = (v: typeof head) => 188 - (v.y-base.y)*2
    const dx = x(tip)-x(head), dy = y(tip)-y(head), len = Math.hypot(dx,dy)
    const color = fixings[kind].color
    const [tx,ty] = side ? [[-30,24],[30,-12],[],[-28,0]][i] : [[-28,0],[0,-21],[0,-21],[0,-28]][i]
    return <g key={i} transform={`translate(${x(head)} ${y(head)})`}>
      <path d={`M0 0 L${tx} ${ty}`} stroke={color} strokeWidth="1.6"/>
      {len ? <g transform={`rotate(${Math.atan2(dy,dx)*180/Math.PI})`} fill={color} stroke="white" strokeWidth="1">
        <path d={`M0 -7 H4 V-3 H${len-11} V-6 L${len} 0 L${len-11} 6 V3 H4 V7 H0 Z`}/>
      </g> : <circle r="6" fill={color} stroke="white"/>}
      <circle cx={tx} cy={ty} r="11" fill={color} stroke="white"/>
      <text x={tx} y={ty+4.5} fill="white" fontWeight="600">{kind}</text>
    </g>
  })
  return <svg className="fast-figure" viewBox="0 0 520 226" role="img" aria-label="ビスの位置と方向を示す正面図と右側面図" fontSize="13" textAnchor="middle" fill="#24463c">
    <text x="132" y="21">正面</text><text x="392" y="21">右側面（左が手前）</text>
    <g stroke="#6e8379">
      <rect x="27" y="68" width="210" height="60" fill="#c5dbef"/>
      <rect x="102" y="37" width="60" height="163" fill="#f3d3a9"/>
      {[42,162].map(x => <rect key={x} x={x} y="128" width="60" height="60" fill="#abdacf"/>)}
    </g>
    {arrows(false)}
    <g transform="translate(276 0)">
      <g stroke="#6e8379">
        <rect x="56" y="37" width="60" height="163" fill="#f3d3a9"/>
        <rect x="116" y="68" width="60" height="60" fill="#c5dbef"/>
        <rect x={56-Math.min(z0*2,36)} y="128" width={142+Math.min(z0*2,36)} height="60" fill="#abdacf" fillOpacity=".85"/>
      </g>
      {arrows(true)}
    </g>
    <text x="132" y="218">受け材 ・ 支柱 ・ 受け材</text>
    <text x="392" y="218">支柱 ・ 横材</text>
  </svg>
}

export function ScrewInfo({ plan }: { plan: ScrewPlan }) {
  return <>
    <ScrewFigure plan={plan}/>
    <p>前側の接合部。矢印は打ち込み方向、丸は軸の位置。正面で交差して見える A と B は奥行きが異なり、側面では左右の B が重なります。棚板と部材の一部は省略しています。</p>
    <div className="fast-key">{kinds.map(kind => {
      const { label, length, sink, color } = fixings[kind]
      const targets = plan.joints[0].pins.filter(p => p.kind === kind)
      const { entry, remaining } = targets[0]
      return <div key={kind}><b style={{ background: color }}>{kind}</b>
        <div><strong>{label}</strong>　{length} mm × {targets.length}本
          <p>頭の沈み {sink} ・ 入り込み {mark(entry)} ・ 残り {mark(remaining)} mm</p></div>
        <strong>{targets.length*plan.joints.length} 本</strong></div>
    })}</div>
    <p>入り込みは最後の材に入る先端を含む長さです。ねじ山が実際に効く長さは製品ごとに確認してください。</p>
  </>
}

export function ScrewMarks({ plan }: { plan: ScrewPlan }) {
  return <div className="fast-marks">
    <div><h4>A・C　床面からの中心高さ（mm）</h4>
      <table><thead><tr><th>段</th><th>棚板上面</th><th>A 受け材</th><th>C 支柱</th></tr></thead>
        <tbody>{plan.levels.map(({a,c,top},i) => <tr key={i}><th>{i+1}</th><td>{mark(top)}</td><td>{mark(a)}</td><td>{mark(c)}</td></tr>)}</tbody>
      </table>
      <p>A は左受け材の手前端から {plan.offsets.map(mark).join(' / ')} mm、下端から {mark(plan.barY)} mm。C は支柱の左端から {mark(plan.postX)} mm。前は正面、後ろは背面から。</p>
    </div>
    <div><h4>B　横材の左端からの中心位置（mm）</h4>
      <table><thead><tr><th>支柱</th><th>左受け材</th><th>右受け材</th></tr></thead>
        <tbody>{plan.stations.map(s => <tr key={s.id}><th>{s.id}</th><td>{mark(s.left)}</td><td>{mark(s.right)}</td></tr>)}</tbody>
      </table>
      <p>正面から見た左端を基準に、横材上面の手前端から {mark(plan.railZ)} mm。前後・各段共通です。</p>
    </div>
    <p>木栓用の穴の中心は A・C と共通です。B は頭を横材の上面にそろえる想定です。</p>
  </div>
}

export function Shopping({ plan, spare, setSpare }: { plan: ScrewPlan; spare: number; setSpare?: (v: number) => void }) {
  return <div className="fast-shop">
    <div className="joint-title"><h4>副資材の買い出しリスト</h4>
      {setSpare && <label>予備 <select value={spare} onChange={e => setSpare(Number(e.target.value))}>
        {[0,5,10,15,20].map(v => <option key={v} value={v}>{v}%</option>)}</select></label>}</div>
    <table><thead><tr><th>副資材</th><th>必要数</th><th>予備 {spare}% 込</th></tr></thead>
      <tbody>{plan.supplies.map(({label,count,unit}) => <tr key={label}><th>{label}</th>
        <td>{count} {unit}</td><td>{withSpare(count,spare)} {unit}</td></tr>)}
        <tr><th>木工用ボンド</th><td colSpan={2}>容量は要確認</td></tr></tbody>
    </table>
    <p>予備は品目ごとに端数を切り上げます。棚板の固定用金物は含みません。</p>
  </div>
}
