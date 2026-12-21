import { ScrewOverlay } from './ScrewOverlay'
import type { Screw } from './screws'
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { Edges, Grid, OrbitControls } from '@react-three/drei'
import { Vector3, OrthographicCamera, PerspectiveCamera, TextureLoader, SRGBColorSpace, type Mesh, type MeshBasicMaterial } from 'three'
import { Box, ChevronDown, Grid2X2, Maximize, Minus, Mouse, Palette, PersonStanding, Plus, Ruler, X } from 'lucide-react'
import { Guides, ProjectGuides } from './Dimensions'
import { palette, timber, wood } from './finish'
import { labels, type FrameConfig, type Part, type Role } from './frame'
import { positionCamera, type ShelfCamera } from './render/projection'
import { figureGeometry, figureHeight, figureLayout, figureUrls, poseFigure, type FigureLayout } from './render/figure'
import { centerOf } from './render/layout'
import { ImageExport, type Preview } from './render/ImageExport'
import { cutSize } from './format'

export interface ViewerProps {
  screwView?: { pins: Screw[]; level: number }
  step?: { visible: Part[]; added: Set<Part>; phase: number }
  detail?: () => void
  name: string
  config: FrameConfig
  parts: Part[]
  joint: boolean
  hidden: boolean
  selected?: Part
  select: (id: string | null) => void
}
const views = { '3Dビュー': [0.59, 0.47, 1], '正面': [0, 0, 1], '右側面': [1, 0, 0], '上面': [0, 1, 0.00001] }
type View = keyof typeof views
type Controls = ComponentRef<typeof OrbitControls>
type Action = 'in' | 'out' | 'fit'

function Camera({ config, parts, joint, step, screwView, view, action, preview, figure }: Pick<ViewerProps, 'config' | 'parts' | 'joint' | 'step' | 'screwView'> & {
  view: View
  figure: FigureLayout | null
  action: React.RefObject<((op: Action) => void) | null>
  preview: React.RefObject<Preview | null>
}) {
  const controls = useRef<Controls>(null)
  const last = useRef<{ camera: ShelfCamera; target: Vector3; comparing: boolean; view: View; joint: boolean } | null>(null)
  const camera = useThree(state => state.camera)
  const size = useThree(state => state.size)
  const invalidate = useThree(state => state.invalidate)
  const gl = useThree(state => state.gl)
  const { width, height, depth, bays, postSize, crossbarSize, railSize, shelfThickness, railOverhang, crossbarOverhang } = config
  const level = config.shelfLevels[screwView?.level ?? 0]
  const post = parts.filter(p => p.role === 'post')[bays * 2]
  const { x, z } = post.origin
  const single = step?.phase === 1
  const compact = !!step && size.width < 540
  const unitCenter = single ? centerOf(step.visible.find(p => p.role === 'post')!, config)[0] : 0
  useLayoutEffect(() => {
    const orbit = controls.current!
    const current = camera as ShelfCamera
    preview.current = { gl, camera: current }
    function fit(previous?: { camera: ShelfCamera; target: Vector3 }) {
      const toggling = last.current && last.current.comparing !== !!figure && last.current.view === view && last.current.joint === joint
      const direction = previous || toggling ? (previous?.camera ?? current).getWorldDirection(new Vector3()).negate()
        : (joint ? new Vector3(.57, .61, 1) : new Vector3(...views[view])).normalize()
      const center = previous ? previous.target : joint ? new Vector3(
        x + postSize / 2 - width / 2, level - shelfThickness - railSize - crossbarSize - height / 2,
        depth / 2 - z - postSize / 2) : figure?.center ?? new Vector3(unitCenter,0,0)
      const frame = single ? { ...config, width: postSize + 2 * crossbarSize } : figure ? { ...config, ...figure.bounds } : config
      const bounds = compact ? { ...frame, width: frame.width * 1.13, height: frame.height * 1.15 } : frame
      const limits = positionCamera(current, bounds, size, center, direction, joint, previous?.camera)
      Object.assign(orbit, limits)
      orbit.target.copy(center)
      orbit.update()
      invalidate()
    }
    fit(last.current && last.current.camera !== camera ? last.current : undefined)
    last.current = { camera: current, target: orbit.target, comparing: !!figure, view, joint }
    action.current = op => {
      if (op === 'fit') return fit()
      const factor = op === 'in' ? 1.25 : .8
      if (current instanceof PerspectiveCamera) {
        current.position.sub(orbit.target).divideScalar(factor).add(orbit.target)
        orbit.update()
      } else {
        current.zoom = Math.min(orbit.maxZoom, Math.max(orbit.minZoom, current.zoom * factor))
        current.updateProjectionMatrix()
      }
      invalidate()
    }
    return () => { action.current = null }
  }, [joint, single, compact, unitCenter, camera, view, size, figure, width, height, depth, x, z, postSize, level, shelfThickness,
    railSize, crossbarSize, railOverhang, crossbarOverhang, action, preview, gl, invalidate])
  return <OrbitControls ref={controls} enableDamping={false} makeDefault />
}

function ScaleFigure({ layout }: { layout: FigureLayout }) {
  const mesh = useRef<Mesh<ReturnType<typeof figureGeometry>, MeshBasicMaterial>>(null)
  const textures = useLoader(TextureLoader, figureUrls)
  for (const texture of textures) texture.colorSpace = SRGBColorSpace
  const geometry = useMemo(figureGeometry, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  const eye = useMemo(() => new Vector3(), [])
  useFrame(({ camera }) => {
    const person = mesh.current!
    const index = poseFigure(person, layout, camera.getWorldDirection(eye).negate())
    person.material.map = textures[index]
  })
  return <mesh ref={mesh} geometry={geometry} castShadow>
    <meshBasicMaterial map={textures[0]} transparent alphaTest={.1} />
  </mesh>
}

const finishes = { post: timber('post'), rail: timber('rail'), crossbar: timber('crossbar'), shelf: timber('shelf') }
function Board({ part, config, active, colored, added, select }: {
  config: FrameConfig
  part: Part; active: boolean; added: boolean; colored: boolean; select: ViewerProps['select']
}) {
  const { size, role } = part
  return <mesh position={centerOf(part, config)}
    castShadow receiveShadow
    onClick={event => {
      event.stopPropagation()
      if (event.delta < 5) select(active ? null : part.id)
    }}>
    <boxGeometry args={[size.x, size.y, size.z]} />
    <meshLambertMaterial
      color={active ? '#30c796' : added ? '#ffb43f' : (colored ? palette : wood)[role]}
      onBeforeCompile={finishes[role]} customProgramCacheKey={() => role} />
    <Edges color={active ? '#00644e' : added ? '#8d4c00' : '#634326'} transparent opacity={active || added ? .95 : .26} />
  </mesh>
}

export default function Viewer(props: ViewerProps) {
  const { config, parts, select, joint, step, screwView } = props
  const visible = step?.visible ?? parts
  const selected = props.selected && visible.includes(props.selected) ? props.selected : undefined
  const [view, setView] = useState<View>('3Dビュー')
  const [perspective, setPerspective] = useState(false)
  const camera = useMemo(() => perspective ? new PerspectiveCamera() : new OrthographicCamera(), [perspective])
  const [compare, setCompare] = useState(false)
  const figure = useMemo(() => compare && !joint && !step && !screwView ? figureLayout(config, view === '右側面') : null,
    [compare, config, joint, view, step, screwView])
  const [grid, setGrid] = useState(true)
  const [outerMeasures, setOuterMeasures] = useState(true)
  const [stepMeasures, setStepMeasures] = useState(false)
  const measures = step ? stepMeasures : outerMeasures
  const setMeasures = step ? setStepMeasures : setOuterMeasures
  const [colored, setColored] = useState(false)
  const action = useRef<((op: Action) => void) | null>(null)
  const preview = useRef<Preview | null>(null)
  const overlay = useRef<SVGSVGElement>(null)
  const h = config.height
  const bounds = figure?.bounds ?? config
  const span = Math.max(bounds.width, bounds.height, bounds.depth)
  return <section style={{ visibility: props.hidden ? 'hidden' : 'visible' }} className="viewer relative min-w-0 overflow-hidden" aria-label="3Dプレビュー">
    <Canvas camera={camera} flat shadows="percentage" frameloop="demand" dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }} onPointerMissed={() => select(null)}>
      <Camera {...props} view={view} action={action} preview={preview} figure={figure} />
      <ProjectGuides config={config} overlay={overlay} />
      <hemisphereLight args={['#fffdf9', '#efe9e1', 1.78]} />
      <directionalLight position={[-span, span * 2, span * 1.4]} intensity={2.25}
        castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-.0001} shadow-normalBias={span / 1800}
        shadow-camera-left={-span} shadow-camera-right={span} shadow-camera-top={span}
        shadow-camera-bottom={-span} shadow-camera-far={span * 6} shadow-radius={3} />
      <directionalLight position={[span * 2, span, -span]} intensity={.85} />
      {visible.map(part => <Board key={part.id} added={!!step?.added.has(part)} config={config} part={part} active={selected?.id === part.id} colored={colored} select={select} />)}
      {!!screwView?.pins.length && <ScrewOverlay pins={screwView.pins} config={config}/>}
      {figure && <Suspense fallback={null}><ScaleFigure layout={figure} /></Suspense>}
      {grid && <Grid args={[span * 6, span * 6]} position={[0, -h / 2 - .3, 0]}
        cellSize={100} sectionSize={500} cellColor="#cbd2d1" sectionColor="#b7bfbd"
        cellThickness={.65} sectionThickness={.95} fadeDistance={span * 1.45} fadeFrom={0} fadeStrength={1.55} />}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -h / 2 - .1, 0]} receiveShadow>
        <planeGeometry args={[span * 6, span * 6]} />
        <shadowMaterial transparent opacity={.105} color="#453722" depthWrite={false} />
      </mesh>
    </Canvas>
    <svg ref={overlay} className={'guides absolute inset-0 w-full h-full pointer-events-none' + (!measures || joint || step && step.phase < 3 ? ' hide-measures' : '')}>
      <Guides config={config} />
    </svg>
    <div className="absolute top-5 left-5 flex gap-2">
      {joint ? <div className="floating view-title"><Box size={17}/>右手前・{(screwView?.level ?? 0)+1}段目</div> :
        <label className="floating view-title relative">
          <Box size={17}/>{view}<ChevronDown size={14}/>
          <select aria-label="視点" value={view} className="absolute inset-0 opacity-0 w-full cursor-pointer"
            onChange={e => setView(e.target.value as View)}>
            {Object.keys(views).map(name => <option key={name}>{name}</option>)}
          </select>
        </label>}
      <div className="floating projection flex" role="group" aria-label="投影方式">
        <button aria-pressed={!perspective} onClick={() => setPerspective(false)} title="遠近感なしで寸法を確認">平行投影</button>
        <button aria-pressed={perspective} onClick={() => setPerspective(true)} title="遠近感を付けて表示">透視投影</button>
      </div>
      {!step && !screwView && <ImageExport figure={figure} preview={preview} name={props.name} config={config} parts={parts} joint={joint} />}
    </div>
    <div className="floating absolute top-5 right-5 flex">
      {!joint && !step && !screwView && <button className="compare" aria-label="人物比較" aria-pressed={compare}
        title="身長170 cm・約60 kgの男性と比較" onClick={() => setCompare(!compare)}>
        <PersonStanding/><span>人物比較</span>
      </button>}
      {!joint && (!step || step.phase >= 3) && <button aria-label="寸法線" title="寸法線" aria-pressed={measures} onClick={() => setMeasures(!measures)}><Ruler /></button>}
      <button aria-label="床グリッド" title="床グリッド" aria-pressed={grid} onClick={() => setGrid(!grid)}><Grid2X2 /></button>
      <button aria-label="部材の色分け" title="部材の色分け" aria-pressed={colored} onClick={() => setColored(!colored)}><Palette /></button>
    </div>
    {joint && !screwView && props.detail && <button className="joint-open" onClick={props.detail}><Ruler size={16}/>寸法詳細を見る</button>}
    {colored && <div className="absolute right-5 top-17 floating legend">
      {(Object.keys(labels) as Role[]).map(role => <span key={role}><i style={{ background: palette[role] }} />{labels[role]}</span>)}
    </div>}
    <div className="floating absolute bottom-5 right-5 flex flex-col">
      <button aria-label="拡大" title="拡大" onClick={() => action.current?.('in')}><Plus /></button>
      <button aria-label="縮小" title="縮小" onClick={() => action.current?.('out')}><Minus /></button>
      <hr/>
      <button aria-label="視点をリセット" title="視点をリセット" onClick={() => action.current?.('fit')}><Maximize /></button>
    </div>
    <div className="absolute inset-x-16 bottom-5 flex justify-center pointer-events-none">
      {selected ? <div className="floating detail pointer-events-auto">
        <b>{selected.label}</b><code>{selected.id}</code>{cutSize(selected)} mm
        <button aria-label="選択解除" onClick={() => select(null)}><X/></button>
      </div> : figure ? <div className="floating scale-info" role="img"
        aria-label={`棚と同じ床に立つ身長 ${figureHeight / 10} cmの人物。棚の高さ ${Number((h / 10).toFixed(4))} cm`}>
        <PersonStanding size={17}/>男性 {figureHeight / 10} cm・約60 kg<i/>棚の高さ {Number((h / 10).toFixed(4))} cm
      </div> : !step && !screwView && <div className="hints flex items-center gap-2">
        <Mouse size={15}/>ドラッグで回転<i/>右ドラッグで移動<i/>スクロールで拡大縮小
      </div>}
    </div>
  </section>
}
