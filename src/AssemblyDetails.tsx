import { mark, span, checklist, precisionNote, type Assembly } from './assembly'
import { labels, type Role } from './frame'
import { palette, wood } from './finish'

export function Verification({ total, missing, notes }: { total: number; missing: number; notes: string[] }) {
  return <div className="verification">
    <dl>
      <dt>寸法・形状</dt><dd>干渉なし</dd>
      <dt>材料割り当て</dt><dd>{total - missing} / {total} 点</dd>
      <dt>接合方法</dt><dd>要確認</dd>
      <dt>耐荷重・構造強度</dt><dd>未検証</dd>
      <dt>横揺れ・転倒対策</dt><dd>未検証</dd>
      <dt>加工条件</dt><dd>店舗で要確認</dd>
    </dl>
    {notes.length > 0 && <div className="warning"><b>製作上の注意</b>{notes.map(n => <p key={n}>{n}</p>)}</div>}
  </div>
}

export function Checklist({ print = false }: { print?: boolean }) {
  return <div className="prep-list">
    {checklist.map(text => <label key={text}>{print ? <span>□</span> : <input type="checkbox"/>}{text}</label>)}
  </div>
}

export function Marking({ data }: { data: Assembly }) {
  const { rows, depth: d, units, pitch } = data
  return <div className="marking">
    <p className="mark-note">{precisionNote}</p>
    <h4>支柱　<span>床面（支柱下端）から上へ</span></h4>
    <div className="mark-scroll"><table>
      <thead><tr><th>段</th><th>受け材下端</th><th>受け材上端</th><th>横材上端</th><th>棚板上面</th></tr></thead>
      <tbody>{rows.map((r,i) => <tr key={r.board.id}><th>{i+1}</th>
        <td>{mark(r.bottom)}</td><td>{mark(r.barTop)}</td><td>{mark(r.railTop)}</td><td>{mark(r.top)}</td></tr>)}</tbody>
    </table></div>
    <h4>横材　<span>正面から見て左端から右へ</span></h4>
    <p>芯々間隔 {mark(pitch)} mm ・ 前後の横材に共通</p>
    <div className="mark-scroll"><table>
      <thead><tr><th>支柱</th><th>中心</th><th>左端〜右端</th><th>左受け材</th><th>右受け材</th></tr></thead>
      <tbody>{units.map(u => <tr key={u.front.id}><th>{u.front.id.split('-')[0]}</th>
        <td>{mark(u.center)}</td><td>{span(u.post)}</td><td>{span(u.contactL)}</td><td>{span(u.contactR)}</td></tr>)}</tbody>
    </table></div>
    <h4>受け材　<span>手前の端から奥へ</span></h4>
    <div className="mark-scroll"><table>
      <thead><tr><th>位置</th><th>支柱と接触</th><th>横材と接触</th><th>突出量</th></tr></thead>
      <tbody><tr><th>手前</th><td>{span(d.frontPost)}</td><td>{span(d.frontRail)}</td><td>{mark(d.frontOver)}</td></tr>
        <tr><th>奥</th><td>{span(d.backPost)}</td><td>{span(d.backRail)}</td><td>{mark(d.backOver)}</td></tr></tbody>
    </table></div>
    <p>範囲は接触面の両端です。ネジ穴の位置は示していません。</p>
  </div>
}

// Local side section through the front joint. The end of the board continues out of frame.
export function JointDetail({ data, level, colored }: { data: Assembly; level: number; colored: boolean }) {
  const { joint: j, depth: d, rows } = data
  const row = rows[level]
  const colors = colored ? palette : wood
  const scale = Math.min(245 / d.frontRail[1], 157 / (row.top - row.bottom))
  const x = (z: number) => 38 + scale * z
  const y = (height: number) => 235 - scale * (height - row.bottom)
  const seatX = x(d.frontPost[1] + j.frontGap)
  const endX = x(d.frontRail[1])
  const dimensions = { post: j.post, crossbar: j.bar, rail: j.rail, shelf: j.thickness }
  const ids = { post: data.units.at(-1)!.front.id, crossbar: data.units.at(-1)!.right[level].id,
    rail: row.front.id, shelf: row.board.id }
  const heights = [
    [row.top, '棚板上面'], [row.railTop, '横材上端'], [row.barTop, '受け材上端'], [row.bottom, '受け材下端'],
  ] as const
  let previous = 27
  return <div className="joint-figure">
    <svg viewBox="0 0 540 304" aria-label="手前の接合部の側面詳細図" role="img" fontSize="14" fill="#314843">
      <text x="16" y="23" fontWeight="600">手前 ←　右側面　→ 奥</text>
      <text x="521" y="23" textAnchor="end">床からの高さ（mm）</text>
      <g stroke="#556759" strokeWidth="1.2">
        <rect x={x(d.frontPost[0])} y="44" width={j.post*scale} height="212" fill={colors.post}/>
        <rect x={x(0)} y={y(row.barTop)} width="278" height={j.bar*scale} fill={colors.crossbar}/>
        <rect x={x(d.frontRail[0])} y={y(row.railTop)} width={j.rail*scale} height={j.rail*scale} fill={colors.rail}/>
        <rect x={seatX} y={y(row.top)} width={316-seatX} height={j.thickness*scale} fill={colors.shelf}/>
        <path d={`M${seatX} ${y(row.railTop)}H${endX}`} stroke="#00654b" strokeWidth="4"/>
        <path d={`M316 ${y(row.top)-3}v${j.thickness*scale+6} M316 ${y(row.barTop)-3}V238`} stroke="white" strokeWidth="5"/>
      </g>
      {heights.map(([val,label]) => {
        const labelY = Math.max(y(val), previous + 25)
        previous = labelY
        return <g key={label}>
          <path d={`M${label==='横材上端'?endX:310} ${y(val)}H325L349 ${labelY}h9`} stroke="#6a8980" fill="none"/>
          <text x="365" y={labelY+5}>{label}</text>
          <text x="523" y={labelY+5} textAnchor="end" fontWeight="600">{mark(val)}</text>
        </g>
      })}
      <path d={`M${seatX} ${y(row.top)}V46h22`} fill="none" stroke="#476a61"/>
      <text x={seatX+27} y={51}>隙間 {mark(j.frontGap)}</text>
      <path d={`M${x(0)} 240v36m0 -6H${x(d.frontPost[0])}v-29m0 29v6`} stroke="#476a61" fill="none"/>
      <text x="24" y="295">前突出 {mark(d.frontOver)}</text>
      <text x="522" y="295" fill="#00654b" textAnchor="end">緑線　横材と棚板の重なり {mark(j.frontSeat)}</text>
    </svg>
    <div className="joint-key">{(Object.keys(dimensions) as Role[]).map(role =>
      <div key={role}><i style={{ background: colors[role] }}/><b>{labels[role]}</b>
        <span>{role === 'shelf' ? '厚 ' : ''}{mark(dimensions[role])}{role !== 'shelf' && ' × ' + mark(dimensions[role])}</span>
        <code>{ids[role]}</code></div>)}</div>
    <div className="joint-facts">
      <p>突出量　前 {mark(d.frontOver)} ／ 後 {mark(d.backOver)} ／ 左 {mark(j.leftOver)} ／ 右 {mark(j.rightOver)}</p>
      <p>支柱との隙間　前 {mark(j.frontGap)} ／ 後 {mark(j.backGap)}</p>
      <p>支持面の重なり　前 {mark(j.frontSeat)} ／ 後 {mark(j.backSeat)}</p>
    </div>
    <p>部材の一部を省略した側面図です。重なりは形状上の寸法で、強度は未検証です。</p>
  </div>
}
