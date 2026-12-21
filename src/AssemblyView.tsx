import { fixings, kinds, trialNotice, type ScrewPlan, type Kind } from './screws'
import { ScrewSummary, ScrewMarks, ScrewInfo, Shopping, trialName, trialNote } from './ScrewDetails'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, CheckSquare, ChevronDown, Hammer, Drill, Ruler, ScanLine } from 'lucide-react'
import { type Assembly, atStep, mark, provisional } from './assembly'
import { Checklist, JointDetail, Marking, Verification } from './AssemblyDetails'
import Viewer, { type ViewerProps } from './Viewer'

const panels = [
  ['steps', '工程', Hammer], ['detail', '接合部', ScanLine],
  ['marks', '墨付け', Ruler], ['screws', 'ビス', Drill], ['checks', '確認', CheckSquare],
] as const
export type Panel = typeof panels[number][0]

type Props = ViewerProps & {
  screws: ScrewPlan | null; spare: number; setSpare: (v: number) => void; applyTrial: () => void
  data: Assembly; tab: Panel | null; switchTab: (panel: Panel) => void; notes: string[]; missing: number; rev: string
}

export function AssemblyView({ screws, spare, setSpare, applyTrial, data, tab, switchTab, notes, missing, rev, ...viewer }: Props) {
  const scroll = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (scroll.current) scroll.current.scrollTop = 0 }, [tab])
  const [zoomJoint, setZoomJoint] = useState(true)
  const [showPins, setShowPins] = useState(true)
  const [filter, setFilter] = useState<Kind | null>(null)
  const { parts, select, selected } = viewer
  const pitchNotice = tab === 'screws' && screws ? trialNotice(viewer.config) : ''
  const [current, setCurrent] = useState(0)
  const [detailLevel, setDetailLevel] = useState(0)
  const [colored, setColored] = useState(true)
  const [showIds, setIds] = useState(false)
  const { steps, rows, units } = data
  const index = Math.min(current, steps.length-1)
  const level = Math.min(detailLevel, rows.length-1)
  const screwView = useMemo(() => {
    if (!screws || tab !== 'screws') return undefined
    const pins = zoomJoint ? screws.joints.find(j => j.face === 'front' && j.station === units.length-1 && j.level === level)!.pins : screws.pins
    return { level, pins: !showPins ? [] : filter ? pins.filter(p => p.kind === filter) : pins }
  }, [screws, tab, zoomJoint, level, units, showPins, filter])
  const step = useMemo(() => atStep(parts, data, index), [parts, data, index])
  const done = step.phase === 4
  const row = rows[index-2]
  function go(i: number) {
    setCurrent(i)
    select(null)
    if (i >= 2 && i < steps.length - 1) setDetailLevel(i-2)
  }
  return <div ref={scroll} className={screwView ? 'assembly screw-mode' : tab ? 'assembly' : 'standard-view'}>
    {tab && <div className="assembly-head">
      <div className="switcher" role="group" aria-label="組み立て資料">
        {panels.map(([key, title, Icon]) => <button key={key} aria-pressed={key === tab}
          onClick={() => switchTab(key)}><Icon size={15}/>{title}</button>)}
      </div>
      <small>Rev. {rev}</small>
    </div>}
    {tab === 'steps' && <div className="step-heading">
      <div className="phase-line">
        {['支柱ユニット','配置','横材・棚板','完成'].map((label,i) =>
          <button key={label} aria-current={step.phase === i+1 ? 'step' : undefined}
            onClick={() => go(i===3 ? steps.length-1 : i)}><b>{i+1}</b>{label}</button>)}
      </div>
      <div className="step-title">
        <h3>{step.title}</h3>
        {step.phase === 3 && <select aria-label="取り付ける段" value={index-2} onChange={e => go(Number(e.target.value)+2)}>
          {rows.map((r,i) => <option key={r.board.id} value={i}>{i+1}段目</option>)}
        </select>}
        <span>{step.visible.length} / {parts.length} 点</span>
      </div>
      <p>{step.phase === 1 ? '左端の前後支柱と、各段で支柱を挟む左右の受け材を確認します。'
        : step.phase === 2 ? `支柱ユニット ${units.length}組 ・ 芯々間隔 ${mark(data.pitch)} mm`
        : step.phase === 3 ? `前後の横材の上端 ${mark(row.railTop)} mm ・ 棚板上面 ${mark(row.top)} mm（床から）`
        : `各段の支柱と受け材、横材と棚板の重なり（前後各${mark(data.joint.frontSeat)} mm）を確認します。`}</p>
    </div>}
    {tab === 'screws' && !screws && <div className="assembly-paper">
      <h3>{trialName}</h3>
      <p>この試作仕様は、支柱・横材・受け材がすべて杉30 mm角の設計で使えます。</p>
      <h4>現在の角材</h4>
      {[units[0].front,rows[0].front,units[0].left[0]].map(p => <p key={p.id}>{p.label}　{p.materialId} ・ {mark(p.cut.width)} mm角</p>)}
      <button className="screw-link" onClick={applyTrial}>3種の角材を杉30 mm角に変更する <span>→</span></button>
      <p>外寸・段の高さ・棚板の設定・原材料規格は保持します。木取りは再計算されるので、杉材の割り当てを確認してください。「元に戻す」で取り消せます。</p>
      <p className="warning">{trialNote}</p>
    </div>}
    {screwView && screws && <div className="fast-head">
      <div className="joint-title"><h3>{trialName}</h3><span className="trial-tag">試作・強度未検証</span>
        <button className="fast-jump" onClick={() => scroll.current?.querySelector('.fast-shop')?.scrollIntoView({ block: 'start' })}>買い出し ↓</button>
      </div>
      <ScrewSummary plan={screws}/>
      {pitchNotice && <p className="warning mb-2">{pitchNotice}</p>}
      <div className="fast-controls">
        <div className="switcher">{['接合部','全体'].map((v,i) => <button key={v} aria-pressed={zoomJoint === !i}
          onClick={() => { setZoomJoint(!i); select(null) }}>{v}</button>)}</div>
        {zoomJoint && <select aria-label="ビスを確認する段" value={level} onChange={e => setDetailLevel(Number(e.target.value))}>
          {rows.map((r,i) => <option key={r.board.id} value={i}>{i+1}段目</option>)}
        </select>}
        <label><input type="checkbox" checked={showPins} onChange={e => setShowPins(e.target.checked)}/>ビス表示</label>
      </div>
    </div>}
    <div className="assembly-scene" hidden={!!tab && tab !== 'steps' && !screwView}>
      <Viewer {...viewer} screwView={screwView} joint={screwView ? zoomJoint : viewer.joint} step={tab === 'steps' ? step : undefined}/>
    </div>
    {screwView && screws && <div className="fast-body">
      <div className="fast-filter" role="group" aria-label="ビスの強調表示">
        {kinds.map(kind => <button key={kind} aria-pressed={showPins && filter === kind} onClick={() => {
          setFilter(showPins && filter === kind ? null : kind)
          setShowPins(true)
        }}><b style={{ background: fixings[kind].color }}>{kind}</b>{fixings[kind].length} mm</button>)}
        <button aria-pressed={showPins && !filter} onClick={() => { setShowPins(true); setFilter(null) }}>すべて</button>
      </div>
      <p>木材を透かしてビスの向きを表示します。太さは模式表現です。</p>
      <div className="assembly-paper">
        <h3>ビスの配置と入り込み</h3>
        <ScrewInfo plan={screws}/>
        <p className="warning">{trialNote}</p>
        <Shopping plan={screws} {...{ spare, setSpare }}/>
        <ScrewMarks plan={screws}/>
      </div>
    </div>}
    {tab === 'steps' && <div className="step-footer">
      <div className="step-meta">
        {done ? <><button onClick={() => switchTab('detail')}>接合部の寸法</button>
          <button onClick={() => switchTab('checks')}>製作前チェック</button></> :
          <><span><i/>今回追加　{step.added.size}点</span>
            <button aria-expanded={showIds} onClick={() => setIds(!showIds)}>部材ID<ChevronDown size={15}/></button></>}
      </div>
      {showIds && !done && <div className="ids">{[...step.added].map(p =>
        <button key={p.id} aria-pressed={selected === p} onClick={() => select(selected === p ? null : p.id)}>{p.id}</button>)}</div>}
      <div className="step-actions"><button disabled={!index} onClick={() => go(index-1)}><ArrowLeft/>前の工程</button>
        <small>{provisional}</small>
        <button disabled={done} onClick={() => go(index+1)}>次の工程<ArrowRight/></button></div>
    </div>}
    {tab === 'detail' && <div className="assembly-paper">
      <div className="joint-title"><h3>右手前の接合部</h3>
        <select aria-label="接合部の段" value={level} onChange={e => setDetailLevel(Number(e.target.value))}>
          {rows.map((r,i) => <option key={r.board.id} value={i}>{i+1}段目</option>)}
        </select>
        <div className="switcher">{['木材','部材色'].map((v,i) => <button key={v} aria-pressed={colored === !!i} onClick={() => setColored(!!i)}>{v}</button>)}</div>
      </div>
      <p>単位 mm ・ 寸法は分解していない状態</p>
      <JointDetail {...{ data, level, colored }}/>
      <button className="screw-link" onClick={() => switchTab('screws')}>ビスの位置と本数を見る <span>→</span></button>
    </div>}
    {tab === 'marks' && <div className="assembly-paper"><h3>墨付け用寸法リスト</h3><Marking data={data}/>
      {screws && <><h4>{trialName}（試作）</h4><p className="warning">{trialNote}</p><ScrewMarks plan={screws}/></>}
    </div>}
    <div className="assembly-paper" hidden={tab !== 'checks'} key={rev}>
      <h3>確認状況</h3><p>Rev. {rev}</p>
      <Verification total={parts.length} {...{ missing, notes }}/>
      <h4>製作前チェックリスト</h4>
      <p>手動確認用です。設計の変更・再読み込みでリセットされ、PDFには空欄で出力します。</p>
      <Checklist/>
      <p className="warning">{provisional} 接合方法と強度は現物で確認してください。</p>
    </div>
  </div>
}
