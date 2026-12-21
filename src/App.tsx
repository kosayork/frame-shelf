import { cedarTrial, screwPlan, trialNotice } from './screws'
import { flushSync } from 'react-dom'
import { allSections, PrintOptions } from './PrintOptions'
import { useEffect, useMemo, useState } from 'react'
import { Box, Boxes, CircleAlert, DraftingCompass, Focus, Hammer, LayoutPanelTop, Pencil, Printer, Redo2, RotateCcw, SlidersHorizontal, Undo2 } from 'lucide-react'
import { PrintReport } from './PrintReport'
import { CutPlan } from './CutPlan'
import { MaterialSettings } from './MaterialSettings'
import { initial, buildFrame, type FrameConfig } from './frame'
import { Settings } from './Settings'
import { AssemblyView, type Panel } from './AssemblyView'
import { assemblyData, cautions, revision } from './assembly'
import { planCuts } from './cutting'
import { Drawing } from './Drawing'
import type { DrawingView } from './projectParts'
import { Parts } from './Parts'
import { ProjectControls } from './ProjectControls'
import { defaultName, readDraft, type Project } from './projects'

const fallback = buildFrame(initial)

export default function App() {
  const [spare, setSpare] = useState(10)
  const [printOpen, setPrintOpen] = useState(false)
  const [sections, setSections] = useState(allSections)
  const [startup] = useState(readDraft)
  const [history, setHistory] = useState([startup.config])
  const [cursor, setCursor] = useState(0)
  const [id, select] = useState<string | null>(null)
  const [mode, setMode] = useState<'3d' | 'drawing' | 'cuts' | 'assembly' | 'settings' | 'parts'>('3d')
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 901px)')
    function resize() {
      if (desktop.matches) setMode(current => current === 'parts' || current === 'settings' ? '3d' : current)
    }
    desktop.addEventListener('change', resize)
    return () => desktop.removeEventListener('change', resize)
  }, [])
  const [panel, setPanel] = useState<Panel>('steps')
  function openAssembly(tab: Panel) {
    setJoint(false)
    setMode('assembly')
    setPanel(tab)
    select(null)
  }
  const [editingMaterials, setEditingMaterials] = useState(false)
  const editMaterials = () => setEditingMaterials(true)
  const [view, setView] = useState<DrawingView>('front')
  const [joint, setJoint] = useState(false)
  const [name, setName] = useState(startup.name)
  const config = history[cursor]
  const { errors, warnings, parts } = useMemo(() => buildFrame(config), [config])
  const data = useMemo(() => assemblyData(parts.length ? parts : fallback.parts), [parts])
  const screws = useMemo(() => parts.length ? screwPlan(config, data) : null, [config, parts, data])
  const rev = useMemo(() => revision(config), [config])
  const plan = useMemo(() => planCuts(parts, config.materials.stocks), [parts, config.materials.stocks])
  const missing = plan.missing.length
  const pitchNote = parts.length ? trialNotice(config) : ''
  const notes = cautions(data, missing, pitchNote ? [...warnings, pitchNote] : warnings)
  const selected = parts.find(p => p.id === id)
  function update(changes: Partial<FrameConfig>) {
    const next = [...history.slice(0, cursor + 1), { ...config, ...changes }].slice(-100)
    setHistory(next)
    setCursor(next.length - 1)
  }
  function openProject(project: Project) {
    setHistory([project.config])
    setCursor(0)
    setName(project.name)
    select(null)
    setJoint(false)
  }
  const projectName = <label className="project flex items-center">
    <input aria-label="プロジェクト名" maxLength={40} value={name}
      onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
      onBlur={() => setName(name.trim() || defaultName)}/>
    <Pencil size={14}/>
  </label>
  return <div className="app">
    <header className="flex items-center">
      <h1 className="flex items-center">
        <svg width="34" height="36" viewBox="0 0 34 36" fill="none" aria-hidden="true">
          <g stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 9 14 3l17 7v18l-11 6-17-7Z M3 9l17 7 11-6 M20 16v18"/>
            <path d="m3 18 17 7 11-6 M14 3v9"/>
          </g>
        </svg>
        Frame Shelf
      </h1>
      {projectName}
      <div className="switcher workspace-switch" role="group" aria-label="表示モード">
        <button className="mobile-tab" aria-pressed={mode === 'settings'} onClick={() => { setJoint(false); setMode('settings') }}><SlidersHorizontal size={16}/>設定</button>
        <button aria-pressed={mode === '3d'} onClick={() => setMode('3d')}><Box size={16}/>3D</button>
        <button aria-pressed={mode === 'drawing'} onClick={() => { setJoint(false); setMode('drawing') }}><DraftingCompass size={16}/>図面</button>
        <button className="mobile-tab" aria-pressed={mode === 'parts'} onClick={() => { setJoint(false); setMode('parts') }}><Boxes size={16}/>材料</button>
        <button aria-pressed={mode === 'cuts'} onClick={() => { setJoint(false); setMode('cuts') }}><LayoutPanelTop size={16}/>木取り</button>
        <button aria-pressed={mode === 'assembly'} onClick={() => openAssembly(panel)}><Hammer size={16}/>組み立て</button>
      </div>
      <nav className="ml-auto flex items-center">
        <button title="元に戻す" aria-label="元に戻す" disabled={!cursor} onClick={() => setCursor(cursor - 1)}><Undo2/></button>
        <button title="やり直す" aria-label="やり直す" disabled={cursor === history.length - 1} onClick={() => setCursor(cursor + 1)}><Redo2/></button>
        <button className="reset" aria-label="リセット" onClick={() => { update(initial); select(null); setJoint(false) }}><RotateCcw/>リセット</button>
        <ProjectControls project={{ name, config }} valid={!errors.length} startupError={startup.error}
          onOpen={openProject} onRename={setName}/>
        <button className="file-button" aria-label="印刷・PDF保存" title="印刷・PDF保存（A4縦）" disabled={!!errors.length}
          onClick={() => setPrintOpen(true)}><Printer/><span>印刷</span></button>
        <button className="primary" disabled={!!errors.length} onClick={() => { setMode('3d'); setJoint(!joint); select(null) }}>
          {joint ? <><Box/>全体に戻る</> : <><Focus/>接合部を確認</>}
        </button>
      </nav>
    </header>
    <main data-mode={mode}>
      <Settings config={config} errors={errors} trialNote={pitchNote} update={update} projectName={projectName}/>
      <div className="preview">
        <AssemblyView tab={mode === 'assembly' && !errors.length ? panel : null} switchTab={openAssembly}
          applyTrial={() => update(cedarTrial(config))} {...{ screws, spare, setSpare }}
          detail={() => openAssembly('detail')} {...{ data, notes, rev, missing }} name={name} config={errors.length ? initial : config} parts={errors.length ? fallback.parts : parts}
          {...{ selected, select, joint }} hidden={(mode !== '3d' && mode !== 'assembly') || !!errors.length} />
        {mode === 'drawing' && !errors.length && <Drawing {...{ name, parts, selected, select, view }} changeView={setView}/>}
        {mode === 'cuts' && !errors.length && <CutPlan {...{ plan, parts, selected, select, editMaterials }} stocks={config.materials.stocks}/>}
        {!!errors.length && <section className="invalid viewer flex items-center justify-center" role="alert">
          <div>
            <h3><CircleAlert size={20}/>寸法を確認してください</h3>
            {errors.map(e => <p key={e.field}>{e.message}</p>)}
          </div>
        </section>}
      </div>
      <Parts openScrews={() => openAssembly('screws')} screwCount={screws?.pins.length} {...{ config, parts, selected, select, notes, missing, joint, editMaterials }}/>
    </main>
    {printOpen && <PrintOptions initial={sections} rev={rev} close={() => setPrintOpen(false)} print={items => {
      flushSync(() => { setSections(items); setPrintOpen(false) })
      window.print()
    }}/>}
    <PrintReport {...{ name, config, parts, warnings, sections, spare }}/>
    {editingMaterials && <MaterialSettings config={config} apply={materials => update({ materials })} close={() => setEditingMaterials(false)}/>}
  </div>
}
