import { screwPlan, trialNotice } from './screws'
import { ScrewInfo, ScrewMarks, Shopping, ScrewSummary, trialName, trialNote } from './ScrewDetails'
import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { mm, dimensions, type FrameConfig, type Part } from './frame'
import { cutSize } from './format'
import { groupCutList, type Stock } from './materials'
import { planCuts, usage, type Layout } from './cutting'
import { DrawingSvg } from './Drawing'
import { Diagram } from './CutPlan'

import { allSections, type Sections } from './PrintOptions'
import { assemblyData, atStep, cautions, mark, provisional, revision } from './assembly'
import { Checklist, JointDetail, Marking, Verification } from './AssemblyDetails'
import { FrameIllustration } from './FrameIllustration'

type Props = { spare?: number; sections?: Sections; config: FrameConfig; name: string; parts: Part[]; warnings: string[] }

// Keep a large report out of normal editing. Also support the browser's print shortcut.
export function PrintReport(props: Props) {
  const [printing, setPrinting] = useState('')
  useEffect(() => {
    const start = () => flushSync(() => setPrinting(new Date().toLocaleString('ja-JP')))
    const finish = () => setPrinting('')
    window.addEventListener('beforeprint', start)
    window.addEventListener('afterprint', finish)
    return () => {
      window.removeEventListener('beforeprint', start)
      window.removeEventListener('afterprint', finish)
    }
  }, [])
  if (!printing) return null
  return <div className="report">
    {props.parts.length ? <ReportBody {...props} printedAt={printing}/> : <p>寸法にエラーがあります。入力を修正してから印刷してください。</p>}
  </div>
}

const measure = (s: Stock) => [s.length, s.width, s.thickness].map(mm).join(' × ')
const notice = '構造未検証・加工前に接合部および実寸確認'

function Heading({ title, name }: { title: string; name: string }) {
  return <div className="report-title"><b>{title}</b><span>{name}</span><small>単位 mm</small></div>
}

function BarTable({ layouts }: { layouts: Layout[] }) {
  return <table>
    <thead><tr><th style={{ width: '9%' }}>原材</th><th>部材ID（長さ）を左から順に表示</th>
      <th style={{ width: '26%' }}>切断位置（順番通り）</th><th style={{ width: '13%' }}>残り</th></tr></thead>
    <tbody>{layouts.map(({ pieces, cuts, free }, i) =>
      <tr key={i}><td>{i + 1}本目</td>
        <td>{pieces.map(p => <span className="piece-label" key={p.part.id}>{p.part.id} ({mm(p.w)}) </span>)}</td>
        <td>{cuts.map(c => mm(c.at)).join(' → ') || '切断なし'}</td>
        <td>{mm(free[0]?.w ?? 0)}</td>
      </tr>)}</tbody>
  </table>
}

function SheetCuts({ layout, index }: { layout: Layout; index: number }) {
  return <>
    <div className="sheet-map">
      <h4>{index + 1}枚目　{layout.pieces.length}点・{layout.cuts.length}カット</h4>
      <Diagram layout={layout} select={() => {}}/>
    </div>
    <p>部材　{layout.pieces.map(p => p.part.id + (p.rotated ? '（90°回転）' : '')).join('、')}</p>
    <p>端材　{layout.free.map(r => mm(r.w) + ' × ' + mm(r.h)).join('、') || 'なし'}</p>
    {!!layout.cuts.length && <table>
      <thead><tr><th>順番</th><th>切断位置</th><th>切断範囲</th><th>対象ID</th></tr></thead>
      <tbody>{layout.cuts.map(({ axis, at, source: r, partId }, i) =>
        <tr key={i}><td>{i + 1}</td><td>{axis === 'x' ? '左' : '上'}から {mm(at)}</td>
          <td>{axis === 'x' ? '上から ' + mm(r.y) + ' 〜 ' + mm(r.y + r.h)
            : '左から ' + mm(r.x) + ' 〜 ' + mm(r.x + r.w)}</td>
          <td>{partId}</td></tr>)}</tbody>
    </table>}
  </>
}

export function ReportBody({ spare = 10, config, name, parts, warnings, sections = allSections, printedAt = new Date().toLocaleString('ja-JP') }: Props & { printedAt?: string }) {
  const { spacing, innerDepth, boardDepth } = dimensions(config)
  const { stocks } = config.materials
  const { layouts, counts, missing } = planCuts(parts, stocks)
  const reasons = new Map(missing.map(m => [m.part.id, m.reason]))
  const used = stocks.filter(s => counts.has(s.id))
  const groups = groupCutList(parts, true)
  const data = assemblyData(parts)
  const screws = sections.assembly ? screwPlan(config, data) : null
  const pitchNote = sections.assembly ? trialNotice(config) : ''
  const notes = cautions(data, missing.length, pitchNote ? [...warnings, pitchNote] : warnings)
  const rev = revision(config)
  return <>
    {typeof window !== 'undefined' && 'CSSMarginRule' in window ?
      <style>{`@page {
        @top-left { content: "Rev. ${rev}"; font: bold 9pt sans-serif; color: #355d53 }
        @top-right { content: "出力日時　${printedAt}"; font: 9pt sans-serif; color: #355d53 }
      }`}</style> :
      <div className="report-meta"><b>Rev. {rev}</b><span>出力日時　{printedAt}</span></div>}

    <Heading name={name} title={sections.overview ? '設計・カット依頼書' : 'Frame Shelf'}/>
    <div className="report-intro">
      <FrameIllustration parts={parts}/>
      <div>
    <p className="report-alert">{notice}</p>
    {sections.overview && <>
    <p>外寸（幅 × 高さ × 奥行き）　<b>{[config.width, config.height, config.depth].map(mm).join(' × ')}</b>　／　{config.bays}列・{config.shelfLevels.length}段</p>
    <p>突出量　前後 各{mm(config.crossbarOverhang)}　左右 各{mm(config.railOverhang)}　／　支柱の芯々間隔 {mm(spacing)}</p>
    <p>支柱内寸 {mm(innerDepth)}　／　棚板の隙間 前後 各{mm(config.shelfClearance)}　／　棚板奥行き {mm(boardDepth)}</p>
    </>}
      </div>
    </div>
    {sections.overview && <>
    <p>棚上面高さ（床から）　{config.shelfLevels.map(mm).join('、')}</p>

    <h4>部材リスト　全{parts.length}点</h4>
    <table>
      <thead><tr><th style={{ width: '20%' }}>部材・材種</th><th style={{ width: '28%' }}>長さ × 幅 × 厚さ</th>
        <th style={{ width: '9%' }}>数量</th><th>部材ID</th></tr></thead>
      <tbody>{groups.map(([part, ...rest]) => <tr key={part.id}>
        <td>{part.label}・{part.materialId}</td><td>{cutSize(part)}</td>
        <td>{rest.length + 1}{part.role === 'shelf' ? '枚' : '本'}</td>
        <td>{[part, ...rest].map(p => <span className="piece-label" key={p.id}>{p.id} </span>)}</td>
      </tr>)}</tbody>
    </table>
    </>}
    {sections.cuts && <>
    <h4>購入する原材料　割当済み {parts.length - missing.length} / {parts.length}点</h4>
    {used.length ? <table>
      <thead><tr><th>規格名・材種</th><th>長さ × 幅 × 厚さ</th><th>刃厚</th><th>始端 / 終端</th><th>必要数</th></tr></thead>
      <tbody>{used.map(s => <tr key={s.id}><td>{s.name}・{s.materialId}</td>
        <td>{measure(s)}</td><td>{mm(s.kerf)}</td><td>{mm(s.trimStart)} / {mm(s.trimEnd)}</td>
        <td>{counts.get(s.id)}{s.kind === 'sheet' ? '枚' : '本'}</td></tr>)}</tbody>
    </table> : <p>割当済みの原材料がありません。材料設定で規格を確認してください。</p>}
    <h4 className={missing.length ? 'report-alert' : ''}>未割当　{missing.length}点{missing.length ? '　材料の手配前に規格と数量を確認してください。' : ''}</h4>
    {groupCutList(missing.map(m => m.part), true).map(g =>
      <p key={g[0].id}><b>{g[0].label} {g.length}点　{reasons.get(g[0].id)}</b><br/>{g.map(p => p.id).join('、')}</p>)}
    <p>木取りは最適解を保証しない計算案です。購入先で原材の実寸と加工条件を確認してください。</p>
    </>}
    {notes.length > 0 && <p className="report-alert">製作上の注意　{notes.join(' ')}</p>}
    <p>接合方法は要確認。耐荷重・構造強度、横揺れ・転倒対策は未検証です。加工条件は店舗で確認してください。</p>
    {sections.drawings && <section className={sections.overview || sections.cuts ? 'print-page' : ''}>
      <Heading name={name} title="寸法図"/>
      {(['front', 'side', 'plan'] as const).map(view =>
        <DrawingSvg key={view} W={750} H={view === 'plan' ? 298 : Math.max(360, 210 + config.shelfLevels.length * 21)}
          {...{ parts, name, view }}/>)}
    </section>}
    {sections.cuts && used.map(s => {
      const batch = layouts.filter(l => l.stock.id === s.id)
      const sheet = s.kind === 'sheet'
      const stats = usage(batch)
      return <section className="print-page" key={s.id}>
        <Heading name={name} title={sheet ? '合板の木取り案' : '角材の木取り案'}/>
        <h4>{s.name}・{s.materialId}　{measure(s)}　{batch.length}{sheet ? '枚' : '本'}</h4>
        <p>刃厚 {mm(s.kerf)}　／　切り落とし 始端 {mm(s.trimStart)}・終端 {mm(s.trimEnd)}　／　利用率 {stats.percent.toFixed(1)}%</p>
        <p>切りしろ合計 {sheet ? mm(stats.kerf / 1e6) + ' m²' : mm(stats.kerf) + ' mm'}　／　端材合計 {sheet ? mm(stats.waste / 1e6) + ' m²' : mm(stats.waste) + ' mm'}</p>
        {sheet && <p>木目 {s.grainAxis === 'length' ? '長さ方向' : s.grainAxis === 'width' ? '幅方向' : '指定なし'}　／　90°回転{s.allowRotation ? '可' : '不可'}</p>}
        <p className="report-rule">切り落とし前の左{sheet && '上'}から刃の左端{sheet && '・上端'}までの位置です。両端の切り落としは刃厚込みで先に行い、有効寸法の端に一致する最後の切断は省きます。</p>
        {sheet ? batch.map((layout, i) => <SheetCuts layout={layout} index={i} key={i}/>) : <BarTable layouts={batch}/>}
        <p className="report-alert">{notice}</p>
      </section>
    })}
    {sections.assembly && <>
      <section className={sections.overview || sections.drawings || sections.cuts ? 'print-page' : ''}>
        <Heading name={name} title="組み立て工程"/>
        <p className="report-alert">{provisional} オレンジは各工程で追加する部材です。</p>
        <div className={sections.overview || sections.drawings || sections.cuts ? 'report-steps' : 'report-steps compact-steps'}>
          {data.steps.map((s,i) => {
            const stage = atStep(parts, data, i)
            return <div key={i}>
              <h4>{s.phase}　{s.title}</h4>
              <FrameIllustration parts={stage.visible} added={stage.added}/>
              <p>{s.phase === 1 ? '前後の支柱と左右の受け材を照合'
                : s.phase === 2 ? data.units.length + '組・芯々間隔 ' + mark(data.pitch)
                : s.phase === 3 ? s.added.map(p => p.id).join(' ／ ') + '　上面 ' + mark(data.rows[i-2].top)
                : '全' + parts.length + '点・接合部と隙間を確認'}</p>
            </div>
          })}
        </div>
      </section>
      <section className="print-page">
        <Heading name={name} title="接合部の詳細"/>
        <h4>右手前・1段目　各段の高さは墨付け表を参照</h4>
        <JointDetail data={data} colored level={0}/>
        <h4>確認状況</h4>
        <Verification total={parts.length} missing={missing.length} notes={notes}/>
      </section>
      <section className="print-page">
        <Heading name={name} title="墨付け用寸法リスト"/>
        <Marking data={data}/>
        <div className="paper-checks">
          <h4>製作前チェックリスト</h4>
          <p>資料のリビジョンと部材IDを照合し、現物で確認した項目に記入してください。</p>
          <Checklist print/>
          <p className="report-alert">{notice}</p>
        </div>
      </section>
      {screws && <section className="print-page fast-print">
        <Heading name={name} title={trialName + '（試作）'}/>
        <p className="report-alert">{trialNote}</p>
        <ScrewSummary plan={screws}/>
        <ScrewInfo plan={screws}/>
        <Shopping plan={screws} spare={spare}/>
        <ScrewMarks plan={screws}/>
      </section>}
    </>}
  </>
}
