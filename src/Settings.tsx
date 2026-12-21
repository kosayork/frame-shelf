import { ChevronDown, Columns2, Layers, Minus, MoveHorizontal, Plus, Scaling, SlidersHorizontal, Trash2, UnfoldVertical } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { clearanceOptions, dimensions, evenLevels, mm, outerLimit, outerLimits, type Field, type FrameConfig, type Issue, type NumericField } from './frame'

interface SettingsProps {
  projectName: React.ReactNode
  config: FrameConfig
  errors: Issue[]
  trialNote: string
  update: (changes: Partial<FrameConfig>) => void
}

function Section({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children: React.ReactNode }) {
  return <details open>
    <summary><Icon size={17}/>{title}<ChevronDown size={15} className="ml-auto"/></summary>
    {children}
  </details>
}

function Stepper({ name, count, change }: { name: string; count: number; change: (n: number) => void }) {
  return <div className="field">{name}
    <div className="stepper">
      <button disabled={count <= 1} aria-label={name + 'を減らす'} onClick={() => change(count - 1)}><Minus /></button>
      <output aria-label={name}>{count}</output>
      <button aria-label={name + 'を増やす'} onClick={() => change(count + 1)}><Plus /></button>
    </div>
  </div>
}

export function Settings({ config, errors, trialNote, update, projectName }: SettingsProps) {
  const { shelfLevels: levels, height } = config
  const { stackHeight: stack, innerDepth, boardDepth } = dimensions(config)
  const canSpace = stack > 0 && Number.isFinite(stack + height) && height >= stack * levels.length
  const otherErrors = errors.filter(error => outerLimit(error.field) === undefined)
  function addLevel(count: number) {
    if (count < levels.length) return update({ shelfLevels: levels.slice(0, -1) })
    // Preserve edited heights if a free interval can accommodate another assembly.
    const bounds = [0, ...levels, height]
    const gap = bounds.slice(1).map((y, i) => y - bounds[i])
    const space = gap.at(-1)!
    if (space >= stack) {
      const previous = levels.length > 1 ? gap.at(-2)! : space / 2
      update({ shelfLevels: [...levels, levels.at(-1)! + Math.max(stack, Math.min(space, previous))] })
    } else if (Math.max(...gap) >= 2 * stack) {
      const i = gap.indexOf(Math.max(...gap))
      update({ shelfLevels: [...levels.slice(0, i), bounds[i] + gap[i] / 2, ...levels.slice(i)] })
    } else if (Number.isFinite(height + stack) && stack > 0) {
      update({ shelfLevels: height >= count * stack ? evenLevels(config, count) : [...levels, levels.at(-1)! + stack] })
    }
  }
  function input(field: Field, label: string, value: number, change: (n: number) => void, errorId?: string) {
    return <div className="number">
      <input type="number" min="0" max={outerLimit(field)} step="any" inputMode="decimal" aria-label={label}
        aria-invalid={errors.some(e => e.field === field)}
        aria-describedby={errorId}
        value={Number.isFinite(value) ? value : ''} onChange={e => change(e.target.valueAsNumber)} />
      <span>mm</span>
    </div>
  }
  function field(field: NumericField, label: string) {
    const error = outerLimit(field) === undefined ? undefined : errors.find(e => e.field === field)
    const errorId = error ? `size-error-${field}` : undefined
    return <label className="field">
      {label}{input(field, label, config[field], n => update({ [field]: n }), errorId)}
      {error && <span id={errorId} className="field-error" role="alert">{error.message}</span>}
    </label>
  }
  return <aside className="settings pane">
    <h2><SlidersHorizontal size={18}/>設計設定</h2>
    <div className="settings-name">{projectName}</div>
    {!!otherErrors.length && <div className="mobile-errors" role="alert">
      {otherErrors.map(e => <p key={e.field}>{e.message}</p>)}
    </div>}
    <Section icon={Scaling} title="基本寸法">
      <div className="grid grid-cols-3 items-start gap-2">
        {field('width', '幅')}{field('height', '高さ')}{field('depth', '奥行き')}
      </div>
      <p className="help">突出量を含む外寸です。上限は幅{outerLimits.width} × 高さ{outerLimits.height} × 奥行{outerLimits.depth} mmです。</p>
      {trialNote && <p className="warning mt-2">{trialNote}</p>}
    </Section>
    <Section icon={Layers} title="棚の構成">
      <div className="grid grid-cols-2 gap-3">
        <Stepper name="ユニット数" count={config.bays} change={bays => update({ bays })}/>
        <Stepper name="段数" count={levels.length} change={addLevel}/>
      </div>
      <div className="flex items-center justify-between levels-label">
        棚板の上面高さ
        <button className="flex items-center gap-1" disabled={!canSpace}
          onClick={() => update({ shelfLevels: evenLevels(config, levels.length) })}>
          <UnfoldVertical size={14}/>均等配置
        </button>
      </div>
      <div className="grid gap-2">
        {levels.map((level, i) =>
          <div className="level" key={i}>
            <span>{i + 1}段目</span>
            {input(`level${i}`, (i + 1) + '段目の高さ', level, n =>
              update({ shelfLevels: levels.map((y, j) => i === j ? n : y) }))}
            <button aria-label={(i + 1) + '段目を削除'} disabled={levels.length === 1}
              onClick={() => update({ shelfLevels: levels.filter((_, j) => j !== i) })}><Trash2 size={15}/></button>
          </div>)}
      </div>
    </Section>
    <Section icon={Columns2} title="部材寸法">
      <div className="grid grid-cols-2 gap-3">
        {field('postSize', '支柱角')}{field('railSize', '横材角')}
        {field('crossbarSize', '受け材角')}{field('shelfThickness', '棚板厚')}
      </div>
      <div className="field mt-4">
        <div id="clearance-label">棚板のクリアランス（片側・mm）</div>
        <div className="switcher clearance" role="group" aria-labelledby="clearance-label">
          {clearanceOptions.map(gap => <button key={gap} aria-pressed={config.shelfClearance === gap}
            onClick={() => update({ shelfClearance: gap })}>{gap}</button>)}
        </div>
      </div>
      {!errors.length && <p className="help" aria-live="polite">
        支柱内寸 {mm(innerDepth)} mm → 棚板奥行き {mm(boardDepth)} mm
      </p>}
    </Section>
    <Section icon={MoveHorizontal} title="突出量">
      <div className="grid grid-cols-2 gap-3">
        {field('crossbarOverhang', '受け材（前後）')}{field('railOverhang', '横材（左右）')}
      </div>
    </Section>
  </aside>
}
