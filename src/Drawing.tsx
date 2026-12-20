import { useLayoutEffect, useRef, useState } from 'react'
import { Download, Maximize, Minus, Plus, X } from 'lucide-react'
import { drawingNames, projectParts, type DrawingView } from './projectParts'
import { mm, type Part } from './frame'
import { cutSize } from './format'

const colors = { post: '#edddc3', rail: '#ecd2ae', crossbar: '#d6b58a', shelf: '#faf0dc' }
const ink = '#34464b'
const green = '#116a55'
const note = '構造未検証・加工前に接合部および実寸確認'

function Dimension({ x, y, length, offset, label, vertical = false }: {
  x: number; y: number; length: number; offset: number; label: string; vertical?: boolean
}) {
  const sign = Math.sign(offset)
  const mid = length / 2
  const textWidth = 11 + label.length * 7.7
  const labelY = offset + (textWidth + 8 > length ? 14 * sign : 0)
  return <g transform={vertical ? `translate(${x} ${y + length}) rotate(-90)` : `translate(${x} ${y})`}>
    <path d={`M0 ${sign * 4}V${offset + sign * 6} M${length} ${sign * 4}V${offset + sign * 6}`}
      stroke="#8da39e" strokeWidth=".8" fill="none"/>
    <path d={`M-4 ${offset}H${length + 4} M-3 ${offset + 3}l6 -6 M${length - 3} ${offset + 3}l6 -6`}
      stroke={green} fill="none"/>
    <rect x={mid - textWidth / 2} y={labelY - 9} width={textWidth} height={18} fill="white"/>
    <text x={mid} y={labelY + 4.5} fill={green} textAnchor="middle">{label}</text>
  </g>
}

type Props = {
  name: string
  parts: Part[]
  selected?: Part
  select: (id: string | null) => void
  view: DrawingView
  changeView: (view: DrawingView) => void
}

export function Drawing({ name, parts, selected, select, view, changeView }: Props) {
  const area = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const [zoom, setZoom] = useState(1)
  const [size, setSize] = useState({ w: 700, h: 600 })
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height })
    })
    observer.observe(area.current!)
    return () => observer.disconnect()
  }, [])

  const plan = view === 'plan', side = view === 'side'
  const W = Math.max(500, size.w - 24)
  const fitWidth = Math.min(1, Math.max(1, size.w - 24) / W)
  const H = Math.max(390, (size.h - 24) / fitWidth, plan ? 0 : 210 + parts.filter(p => p.role === 'shelf').length * 21)
  const fit = Math.min(fitWidth, Math.max(0, size.h - 24) / H)
  function download() {
    const copy = svg.current!.cloneNode(true) as SVGSVGElement
    copy.setAttribute('width', String(W))
    copy.setAttribute('height', String(H))
    copy.querySelectorAll('[data-highlight]').forEach(el => el.remove())
    const blob = new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name.trim().replace(/[\\/:*?"<>|]/g, '_') + '_' + drawingNames[view] + '.svg'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  }

  return <section className="drawing" aria-label="正投影図">
    <div className="drawing-tools">
      <div className="switcher">
        {(Object.keys(drawingNames) as DrawingView[]).map(key => <button key={key} aria-pressed={key === view}
          onClick={() => { changeView(key); setZoom(1); area.current?.scrollTo(0, 0) }}>{drawingNames[key]}</button>)}
      </div>
      <div className="drawing-actions">
        <button aria-label="図面を縮小" disabled={zoom <= 1} onClick={() => setZoom(zoom / 1.25)}><Minus/></button>
        <button aria-label="図面を拡大" disabled={zoom >= 4} onClick={() => setZoom(zoom * 1.25)}><Plus/></button>
        <button aria-label="図面全体を表示" title="図面全体を表示" onClick={() => { setZoom(1); area.current?.scrollTo(0, 0) }}><Maximize/></button>
        <button aria-label="SVGで保存" title="表示中の図面をSVGで保存" onClick={download}><Download/><span>SVG</span></button>
      </div>
    </div>
    <div ref={area} className="drawing-area">
      <DrawingSvg {...{ name, parts, selected, select, view, W, H }} svgRef={svg} zoom={zoom * fit}/>
    </div>
    <div className="drawing-status">
      {selected ? <><b>{selected.label}</b> <code>{selected.id}</code> {cutSize(selected)} mm
        <button aria-label="選択解除" onClick={() => select(null)}><X size={15}/></button></>
        : <span>{plan ? '上辺は支柱の芯々間隔、右辺は棚板の奥行き' : (side ? '上辺は棚板の奥行き、' : '') + '右の数値は床から棚板上面までの高さ'}</span>}
    </div>
  </section>
}

export function DrawingSvg({ name, parts, selected, select, view, W, H, svgRef, zoom = 1 }:
  Omit<Props, 'changeView' | 'select'> & {
    W: number; H: number; svgRef?: React.Ref<SVGSVGElement>; zoom?: number; select?: Props['select']
  }) {
  const { rects, width, height, levels, stations, boardStart, boardDepth } = projectParts(parts, view)
  const plan = view === 'plan', side = view === 'side'
  const overflow = plan ? 0 : Math.max(0, ...levels.map(n => mm(n).length * 7 + 48 - 100))
  const scale = Math.min((W - 184 - overflow) / width, (H - 210) / height)
  const w = width * scale, h = height * scale
  const x = (W - w - overflow) / 2 - 8, y = (H - h) / 2 + 5
  const selectedRect = rects.find(r => r.part.id === selected?.id)
  const pitch = (stations[1] - stations[0]) * scale
  const compact = pitch < mm(stations[1] - stations[0]).length * 8 + 23
  const stationsToShow = compact ? [stations[0], stations.at(-1)!] : stations
  const rows = [...levels].reverse().map(level => ({ level, actual: (height - level) * scale }))
  let last = -Infinity
  const levelLabels = rows.map(({ actual }, i) => {
    const label = Math.min(Math.max(actual, last + 21), H - y - 85 - (rows.length - i - 1) * 21)
    last = label
    return label
  })

  return <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" width={W * zoom} height={H * zoom} viewBox={`0 0 ${W} ${H}`}
    fontSize="13" fontFamily="Helvetica Neue, Hiragino Sans, sans-serif" fill={ink} aria-label={drawingNames[view]}
    onClick={() => select?.(null)}>
    <rect width={W} height={H} fill="#fff"/>
    <text x="24" y="32" fontSize="16" fontWeight="600">{drawingNames[view]}</text>
    <text x="100" y="32" fill="#667b78" fontSize="12">{name.length > (W - 205) / 12 ? name.slice(0, (W - 205) / 12) + '…' : name}</text>
    <text x={W - 24} y="32" textAnchor="end" fill="#667b78" fontSize="12">単位　mm</text>
    <path d={`M24 48H${W - 24} M24 ${H - 47}H${W - 24}`} stroke="#dce5e2"/>
    <g transform={`translate(${x},${y})`}>
      {rects.map(r => <rect className="drawing-part" key={r.part.id} data-part={r.part.id}
        x={r.x * scale} y={r.y * scale} width={r.width * scale} height={r.height * scale}
        fill={colors[r.part.role]} stroke={ink} strokeWidth=".9" onClick={e => {
          e.stopPropagation()
          select?.(selected?.id === r.part.id ? null : r.part.id)
        }}><title>{r.part.label} {r.part.id}　{cutSize(r.part)} mm</title></rect>)}
      {selectedRect && <rect data-highlight="" pointerEvents="none"
        x={selectedRect.x * scale} y={selectedRect.y * scale} width={selectedRect.width * scale} height={selectedRect.height * scale}
        fill="#24bb89" fillOpacity=".64" stroke={green} strokeWidth="1.8"/>}
      <Dimension x={0} y={h} length={w} offset={36} label={mm(width)}/>
      <Dimension x={0} y={0} length={h} offset={-38} label={mm(height)} vertical/>
      {side ? <Dimension x={boardStart * scale} y={0} length={boardDepth * scale} offset={-31} label={mm(boardDepth)}/> :
        stationsToShow.map((station, i) => {
          const next = stationsToShow[i + 1]
          return <g key={station}>
            <path d={`M${station * scale} -9v20`} stroke={green} strokeDasharray="4 2"/>
            {next !== undefined && <Dimension x={station * scale} y={0} length={(next - station) * scale} offset={-31}
              label={(compact ? (stations.length - 1) + ' × ' : '') + mm(stations[1] - stations[0])}/>}
          </g>
        })}
      {!plan && <text x={w + 28} y={Math.min(-12, levelLabels[0] - 14)} fontSize="10" fill={green}>棚上面高</text>}
      {plan ? <Dimension x={w} y={boardStart * scale} length={boardDepth * scale} offset={38} label={mm(boardDepth)} vertical/> :
        rows.map(({ level, actual }, i) => <g key={level}>
          <path d={`M${w + 3} ${actual}h10L${w + 23} ${levelLabels[i]}h8`} stroke={green} fill="none"/>
          <text x={w + 36} y={levelLabels[i] + 4} fill={green} fontSize="12">{mm(level)}</text>
        </g>)}
    </g>
    <text x="24" y={H - 19} fontSize="11" fill="#92612b">{note}</text>
    <text x={W - 24} y={H - 19} textAnchor="end" fontSize="11" fill="#667b78">{plan ? '下が正面・右辺は棚板奥行き' : side ? '左が正面・上辺は棚板奥行き' : '上辺は支柱の芯々間隔'}</text>
  </svg>
}
