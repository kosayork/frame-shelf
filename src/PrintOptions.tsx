import { useEffect, useRef, useState } from 'react'
import { Printer, X } from 'lucide-react'

const options = { overview: '設計概要・部材リスト', drawings: '寸法図', cuts: '原材料リスト・木取り図', assembly: '組み立て資料' }
export const allSections = { overview: true, drawings: true, cuts: true, assembly: true }
export type Sections = typeof allSections
export const storeSections = { ...allSections, drawings: false, assembly: false }

export function PrintOptions({ rev, close, print, initial }: {
  rev: string; close: () => void; print: (items: Sections) => void; initial: Sections
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [items, setItems] = useState(initial)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} className="files print-options" onCancel={close} aria-label="印刷する資料">
    <h2><Printer size={17}/>印刷・PDF保存<button className="ml-auto" aria-label="閉じる" onClick={close}><X size={18}/></button></h2>
    <form onSubmit={e => { e.preventDefault(); print(items) }}>
      <p>Rev. {rev}　／　A4 縦</p>
      <div className="file-actions">
        <button type="button" onClick={() => setItems(allSections)}>すべて選択</button>
        <button type="button" onClick={() => setItems(storeSections)}>カット依頼用</button>
      </div>
      {(Object.keys(options) as (keyof Sections)[]).map(k =>
        <label key={k}><input type="checkbox" checked={items[k]} onChange={e => setItems({ ...items, [k]: e.target.checked })}/>{options[k]}</label>)}
      <p>すべての資料に出力日時とリビジョンを記載します。チェックリストは手書き用の空欄です。</p>
      <div className="file-actions"><button type="button" onClick={close}>キャンセル</button>
        <button type="submit" className="primary" disabled={!Object.values(items).some(Boolean)}><Printer size={16}/>印刷へ進む</button></div>
    </form>
  </dialog>
}
