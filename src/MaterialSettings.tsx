import { useEffect, useId, useRef, useState } from 'react'
import { Plus, Settings2, Trash2, X } from 'lucide-react'
import { labels, type FrameConfig, type Role } from './frame'
import { materialsError, stockKind, type Materials, type Stock } from './materials'

const roles = Object.keys(labels) as Role[]
type Numeric = 'length' | 'width' | 'thickness' | 'kerf' | 'quantity' | 'price' | 'trimStart' | 'trimEnd'

function StockEditor({ stock, change, remove, assignments }: {
  stock: Stock
  change: (stock: Partial<Stock>) => void
  remove: () => void
  assignments: Materials['assignments']
}) {
  const listId = useId()
  const sheet = stock.kind === 'sheet'
  const choices = [...new Set(roles.filter(r => stockKind(r) === stock.kind).map(r => assignments[r].trim()))]
  function field(key: Numeric, label: string, optional = false) {
    const val = stock[key]
    return <label>{label}
      <input type="number" step={key === 'quantity' ? 1 : 'any'} min={key === 'quantity' ? 1 : 0}
        required={!optional} placeholder={optional ? '任意' : 'mm'} value={val === undefined || !Number.isFinite(val) ? '' : val}
        onChange={e => change({ [key]: optional && !e.target.value ? undefined : e.target.valueAsNumber })}/>
    </label>
  }
  return <fieldset>
    <div className="flex items-center gap-2">
      <b>{sheet ? '合板' : '角材'}</b>
      <button type="button" className="ml-auto" aria-label="この規格を削除" onClick={remove}><Trash2 size={16}/></button>
    </div>
    <div className="material-fields">
      <label className="col-span-2">規格名
        <input required maxLength={60} value={stock.name} onChange={e => change({ name: e.target.value })}/>
      </label>
      <label>材種
        <input required maxLength={60} value={stock.materialId} list={listId}
          onChange={e => change({ materialId: e.target.value })}/>
        <datalist id={listId}>{choices.map(value => <option key={value} value={value}/>)}</datalist>
      </label>
      {field('length', '長さ')}{field('width', '幅')}{field('thickness', '厚さ')}
      {field('kerf', '切りしろ')}{field('trimStart', '始端の切り落とし')}{field('trimEnd', '終端の切り落とし')}
      {field('quantity', sheet ? '数量（枚）' : '数量（本）', true)}{field('price', '単価（円）', true)}
      {sheet && <label>原板の木目
        <select value={stock.grainAxis ?? 'none'} onChange={e => change({ grainAxis: e.target.value as Stock['grainAxis'] })}>
          <option value="none">指定なし</option><option value="length">長さ方向</option><option value="width">幅方向</option>
        </select>
      </label>}
      {sheet && <label className="rotate-stock col-span-2"><input type="checkbox" checked={stock.allowRotation}
        onChange={e => change({ allowRotation: e.target.checked })}/>90°回転可</label>}
    </div>
    {sheet && <p className="grain-note">木目を指定すると棚板の横材に平行な方向に揃えます。
      {stock.grainAxis === 'width' && !stock.allowRotation && <b>幅方向に揃えるには90°回転を許可してください。</b>}
    </p>}
    {!choices.includes(stock.materialId.trim()) && <p className="stock-note">この材種を使う部材はありません。</p>}
  </fieldset>
}

export function MaterialSettings({ config, apply, close }: {
  config: FrameConfig; apply: (materials: Materials) => void; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])
  const [draft, setDraft] = useState(config.materials)
  const [error, setError] = useState('')
  const { assignments, stocks } = draft
  function addStock(role: Role) {
    const kind = stockKind(role)
    const sheet = kind === 'sheet'
    const thickness = { post: config.postSize, crossbar: config.crossbarSize, rail: config.railSize, shelf: config.shelfThickness }[role]
    const stock: Stock = {
      id: crypto.randomUUID(), kind, name: labels[role] + '用', materialId: assignments[role].trim(),
      length: NaN, width: sheet ? NaN : thickness, thickness, kerf: 0, trimStart: 0, trimEnd: 0, allowRotation: false,
    }
    setDraft({ assignments, stocks: [...stocks, stock] })
    requestAnimationFrame(() => dialog.current?.querySelector<HTMLInputElement>('fieldset:last-of-type input[type=number]')?.focus())
  }
  function commit() {
    const next: Materials = {
      assignments: Object.fromEntries(roles.map(role => [role, assignments[role].trim()])) as Materials['assignments'],
      stocks: stocks.map(stock => ({ ...stock, name: stock.name.trim(), materialId: stock.materialId.trim() })),
    }
    const message = materialsError(next)
    if (message) { setError(message); return }
    apply(next)
    dialog.current?.close()
  }
  return <dialog ref={dialog} className="material-dialog" aria-label="材料設定" onClose={close}>
      <form onSubmit={e => { e.preventDefault(); commit() }}>
        <h2><Settings2 size={18}/>材料設定
          <button className="ml-auto" aria-label="閉じる" type="button" onClick={() => dialog.current?.close()}><X size={18}/></button>
        </h2>
        <div className="material-scroll">
          <h3>部材ごとの材種</h3>
          <p>同じ材種名とカット寸法の部材を「寸法別」でまとめます。</p>
          <div className="grid grid-cols-2 gap-3">
            {roles.map(role => <label key={role}>{labels[role]}の材種
              <input maxLength={60} required value={assignments[role]} onChange={e =>
                setDraft({ ...draft, assignments: { ...assignments, [role]: e.target.value } })}/>
            </label>)}
          </div>
          <hr/>
          <h3>原材料の規格 <span>任意・寸法は mm</span></h3>
          <p>材種・断面が同じ角材は共用します。数量は空欄で上限なし。切りしろには刃厚を、両端には刃厚を含む長さ方向の切り落とし量を入力してください。</p>
          {stocks.map((stock, i) => <StockEditor key={stock.id} stock={stock} assignments={assignments}
            change={update => setDraft({ assignments, stocks: stocks.map((s, j) => i === j ? { ...s, ...update } : s) })}
            remove={() => setDraft({ assignments, stocks: stocks.filter((_, j) => i !== j) })}/>)}
          <div className="stock-add">
            {roles.map(role => <button type="button" key={role} onClick={() => addStock(role)}><Plus size={14}/>{labels[role]}用</button>)}
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="material-actions">
          <button type="button" onClick={() => dialog.current?.close()}>キャンセル</button>
          <button type="submit">設定を適用</button>
        </div>
      </form>
    </dialog>
}
