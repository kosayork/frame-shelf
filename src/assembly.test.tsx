import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { buildFrame, initial, type FrameConfig } from './frame'
import { assemblyData, atStep, cautions, checklist, mark, revision } from './assembly'
import { JointDetail, Marking, Verification } from './AssemblyDetails'
import { parseProject, serialize } from './projects'
import { ReportBody } from './PrintReport'
import { allSections, storeSections, type Sections } from './PrintOptions'
import example from '../docs/cutting-example.json'

const { config } = parseProject(JSON.stringify(example))
const sample = buildFrame(config)
const data = assemblyData(sample.parts)
const varied = {
  ...initial, width: 1790.25, height: 1800, bays: 4, postSize: 26, railSize: 32, crossbarSize: 27,
  shelfThickness: 12.5, railOverhang: 39.25, crossbarOverhang: 15.25, shelfClearance: 1.5,
  shelfLevels: [124.125, 580.5, 1570],
}

describe('部材座標と墨付け', () => {
  it('支柱への取り付け位置が例の4段と一致する', () => {
    expect(data.rows.map(r => [r.bottom,r.barTop,r.railTop,r.top])).toEqual([
      [78,108,138,150], [378,408,438,450], [678,708,738,750], [978,1008,1038,1050],
    ])
    expect(data.units.map(u => u.center)).toEqual([75,625,1175,1725])
    expect(data.pitch).toBe(550)
    expect(data.units[1]).toMatchObject({ contactL:[580,610], post:[610,640], contactR:[640,670] })
    expect(data.depth).toMatchObject({ frontPost:[30,60], frontRail:[60,90], backRail:[210,240], backPost:[240,270] })
    expect(data.joint).toMatchObject({ frontGap:1, backGap:1, frontSeat:29, backSeat:29 })
  })
  it('突出量を変えると端からの各範囲を再計算し、表示用にだけ丸める', () => {
    const d = assemblyData(buildFrame(varied).parts)
    expect(d.depth).toEqual({ frontOver:15.25, backOver:15.25, frontPost:[15.25,41.25],
      backPost:[308.75,334.75], frontRail:[41.25,73.25], backRail:[276.75,308.75] })
    expect(d.joint).toMatchObject({ leftOver:39.25, rightOver:39.25, thickness:12.5, post:26, frontSeat:30.5 })
    expect(d.units[0].contactL).toEqual([39.25,66.25])
    expect(mark(d.rows[0].bottom)).toBe('52.6')
    expect(d.rows[0].bottom).toBe(52.625)
  })
  it.each([config,initial,varied,{ ...initial, bays:1, shelfLevels:[99] }])(
    '全工程で部材の追加が重複せず、完了時に元の部材参照を維持する（$bays 列）', c => {
      const { parts } = buildFrame(c)
      const d = assemblyData([...parts].reverse())
      expect(d.units).toHaveLength(c.bays+1)
      expect(d.rows).toHaveLength(c.shelfLevels.length)
      expect(d.steps).toHaveLength(c.shelfLevels.length+3)
      for (const u of d.units) {
        expect(u.post).toEqual([u.front.origin.x,u.front.origin.x + u.front.size.x])
        expect(u.center).toBe(u.front.origin.x + c.postSize/2)
        d.rows.forEach((r,i) => {
          expect(r.bottom).toBe(u.left[i].origin.y)
          expect(r.barTop).toBe(u.right[i].origin.y + u.right[i].size.y)
          expect(r.railTop).toBe(r.board.origin.y)
          expect(r.top).toBe(c.shelfLevels[i])
        })
      }
      const seen = new Set<string>()
      d.steps.forEach((_,i) => {
        const step = atStep(parts,d,i)
        if (i===0) expect(step.visible).toHaveLength(2+2*c.shelfLevels.length)
        if (i===1) expect(step.visible.every(p => p.role === 'post'||p.role === 'crossbar')).toBe(true)
        if (step.phase === 3) expect([...step.added]).toEqual([d.rows[i-2].front, d.rows[i-2].back, d.rows[i-2].board])
        for (const p of step.added) { expect(seen.has(p.id)).toBe(false); seen.add(p.id) }
        expect(step.visible.map(p => p.id).sort()).toEqual([...seen].sort())
      })
      const done = atStep(parts,d,d.steps.length-1)
      expect(done.added.size).toBe(0)
      expect(done.visible).toHaveLength(parts.length)
      done.visible.forEach((p,i) => expect(p).toBe(parts[i]))
    })
  it('製作上の注意5種類は寸法エラーと区別する', () => {
    const frame = buildFrame({ ...config, width:420, depth:180, shelfLevels:[150,222], shelfClearance:0 })
    expect(frame.errors).toHaveLength(0)
    const notes = cautions(assemblyData(frame.parts), 1, frame.warnings)
    expect(notes).toHaveLength(5)
    expect(cautions(data,0,[])).toEqual([])
    const status = renderToStaticMarkup(<Verification total={52} missing={0} notes={[]}/>)
    expect(status).toContain('干渉なし')
    expect(status.match(/未検証/g)).toHaveLength(2)
    expect(status).toContain('店舗で要確認')
  })
})

describe('設計リビジョン', () => {
  const rev = revision(config)
  it('保存形式v3でキー順、設計名、原材の内部IDに依存しない', () => {
    const json = serialize({ name:'別名',config })
    expect(JSON.parse(json).schemaVersion).toBe(3)
    expect(json).not.toContain('revision')
    const restored = parseProject(json).config
    restored.materials.stocks[0].id = 'renumbered'
    expect(revision(Object.fromEntries(Object.entries(restored).reverse()) as FrameConfig)).toBe(rev)
  })
  it.each([1,2])('旧形式 v%s を変更せずに移行して再保存できる', schemaVersion => {
    const old = { ...example, schemaVersion, config:{ ...config, shelfClearance:undefined } }
    const loaded = parseProject(JSON.stringify(old))
    expect(loaded.config.shelfClearance).toBe(0)
    expect(revision(parseProject(serialize(loaded)).config)).toEqual(revision(loaded.config))
  })
  it('形状・段高さ・材種・規格・数量・切断条件・木目の変更を区別する', () => {
    const { stocks, assignments } = config.materials
    const variations = [
      { ...config,width:1850 },{ ...config,shelfClearance:0.5 },{ ...config,shelfLevels:[120,420] },
      { ...config,materials:{ stocks,assignments:{ ...assignments,shelf:'別材' } } },
      ...[{ quantity:2 }, { kerf:2.9 }, { trimStart:7 }, { width:900 }, { allowRotation:true },
        { grainAxis:'width' as const }].map(change=>({ ...config, materials:{ assignments, stocks:[stocks[0],{ ...stocks[1], ...change }] } })),
    ]
    expect(new Set([rev,...variations.map(revision)]).size).toBe(variations.length+1)
  })
})

describe('組み立て資料の印刷', () => {
  const print = (sections: Sections) => renderToStaticMarkup(
    <ReportBody config={config} name="試作" parts={sample.parts} warnings={[]} sections={sections} printedAt="出力テスト"/>)
  it('チェックした資料のみ含め、完成図と版・日時は共通', () => {
    const types = Object.keys(allSections) as (keyof Sections)[]
    const labels = ['部材リスト','正面図','購入する原材料','墨付け用寸法リスト']
    for (const key of types) {
      const html = print({ overview:false, drawings:false, cuts:false, assembly:false, [key]:true })
      labels.forEach((label,i)=>expect(html.includes(label)).toBe(types[i] === key))
      expect(html).toContain('3D完成イメージ')
      expect(html).toContain(revision(config))
      expect(html).toContain('出力テスト')
    }
  })
  it('カット依頼用から図面と組み立て資料を除く', () => {
    const html = print(storeSections)
    expect(html).toContain('部材リスト')
    expect(html).toContain('合板の木取り案')
    expect(html).not.toContain('正面図')
    expect(html).not.toContain('製作前チェックリスト')
  })
  it('画面と同じ表・接合図、暫定案の注記、手書き用の全確認項目を含む', () => {
    const html = print(allSections)
    expect(html).toContain(renderToStaticMarkup(<Marking data={data}/>))
    expect(html).toContain(renderToStaticMarkup(<JointDetail data={data} level={0} colored/>))
    expect(html).toContain('暫定案')
    expect(html).not.toContain('checked=')
    for(const entry of checklist) expect(html).toContain(entry)
  })
})
