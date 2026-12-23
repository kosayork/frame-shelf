import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { buildFrame, initial, type FrameConfig } from './frame'
import { assemblyData, revision } from './assembly'
import { cedarTrial, fixings, screwPlan, trialNotice, withSpare } from './screws'
import { parseProject, serialize } from './projects'
import { ReportBody } from './PrintReport'
import { allSections, storeSections } from './PrintOptions'
import { ScrewMarks, Shopping, trialName } from './ScrewDetails'
import { legacyMaterials } from './materials'

const trial = { ...initial, ...cedarTrial(initial), width:1800, height:1500, depth:400,
  shelfThickness:12, bays:3, shelfLevels:[150,580,1010,1440] }
const otherTimber = { ...initial, materials: legacyMaterials }
function plan(config: FrameConfig) {
  const { parts, errors } = buildFrame(config)
  expect(errors).toEqual([])
  return screwPlan(config, assemblyData(parts))
}

describe('杉30角の片側接合', () => {
  it('3列4段の32接合部を長さ別に集計し、木栓はA・Cのみ数える', () => {
    const data = plan(trial)!
    expect(data.joints).toHaveLength(32)
    expect(data.pins).toHaveLength(128)
    expect(data.supplies.map(s => s.count)).toEqual([32,96,64])
    expect(data.supplies.map(s => withSpare(s.count,10))).toEqual([36,106,71])
    expect(withSpare(100,10)).toBe(110)
    expect(withSpare(32,0)).toBe(32)
    expect(data.joints[0].pins.map(p => [p.kind,p.entry,p.remaining])).toEqual([
      ['A',20,10],['B',20,10],['B',20,10],['C',23,7],
    ])
  })
  it('全ビスが想定した木材だけを通り、長さ・沈み量・先端位置と方向が一致する', () => {
    const { parts } = buildFrame(trial)
    const { pins } = screwPlan(trial, assemblyData(parts))!
    const dims = ['x','y','z'] as const
    for (const { head,tip,kind,members } of pins) {
      const d = dims.find(k => head[k] !== tip[k])!
      const first = members[0], sign = Math.sign(tip[d]-head[d])
      expect(Math.abs(head[d]-tip[d])).toBe(fixings[kind].length)
      expect(Math.abs(head[d]-first.origin[d]-(sign<0 ? first.size[d] : 0))).toBe(fixings[kind].sink)
      const hit = parts.filter(p => dims.every(k => k === d ?
        Math.min(Math.max(head[k],tip[k]),p.origin[k]+p.size[k]) > Math.max(Math.min(head[k],tip[k]),p.origin[k]) :
        head[k]>p.origin[k] && head[k]<p.origin[k]+p.size[k]))
      expect(hit.sort((a,b)=>sign*(a.origin[d]-b.origin[d])).map(p=>p.id)).toEqual(members.map(p=>p.id))
    }
    const overlap = pins.some((p,i) => pins.slice(i+1).some(q => dims.every(k =>
      Math.max(Math.min(p.head[k],p.tip[k]),Math.min(q.head[k],q.tip[k])) <=
      Math.min(Math.max(p.head[k],p.tip[k]),Math.max(q.head[k],q.tip[k])))))
    expect(overlap).toBe(false)
  })
  it('段・列、棚板厚、突出量を変更しても基準端からの位置を丸めず再計算', () => {
    const data = plan({ ...trial, bays:2, shelfLevels:[130.25,900], shelfThickness:15,
      crossbarOverhang:10.5, railOverhang:25 })!
    expect(data.pins).toHaveLength(48)
    expect(data.offsets).toEqual([25.5,374.5])
    expect(data.stations[0]).toEqual({id:'P01',left:40,right:100})
    expect(data.levels[0]).toEqual({top:130.25,a:70.25,c:100.25})
    expect(data.joints[1].pins[3].tip.z).toBeLessThan(data.joints[1].pins[3].head.z)
  })
  it('断面または材種の異なる設計に試作仕様を流用しない', () => {
    expect(plan(otherTimber)).toBeNull()
    expect(plan(initial)?.pins).toHaveLength(96)
    for (const field of ['railSize','postSize','crossbarSize']) expect(plan({...trial,[field]:40})).toBeNull()
    for (const role of ['post','rail','crossbar']) expect(plan({...trial,materials:{
      stocks:[],assignments:{...trial.materials.assignments,[role]:'角材'},
    }})).toBeNull()
  })
  it('上限ちょうどは試作仕様の対象にし、外寸を超えた既存設計も形状を保持して読み込む', () => {
    const maximum = { ...trial, height: 1800, depth: 450 }
    expect(plan(maximum)?.pins).toHaveLength(128)
    expect(trialNotice(maximum)).toBe('')
    for (const [field, value] of [['width',1801], ['height',1801], ['depth',451]] as const) {
      const over = { ...maximum, [field]: value }
      const restored = parseProject(serialize({ name:'上限外の設計', config:over })).config
      expect(restored[field]).toBe(value)
      const frame = buildFrame(restored)
      expect(frame.errors.map(e => e.field)).toEqual([field])
      expect(frame.parts).toHaveLength(0)
    }
  })
  it('芯々550 mmを超えたときは注意表示してビスの集計を続ける', () => {
    const wide = { ...trial, bays:2 }
    expect(trialNotice(wide)).toContain('825 mm')
    expect(plan(wide)?.pins).toHaveLength(96)
    expect(trialNotice(trial)).toBe('')
    expect(trialNotice({ ...otherTimber, width:1800 })).toBe('')
  })
  it('保存形式・木取り用の規格を維持し、JSONで復元した場合も同じ位置・数量になる', () => {
    const restored = parseProject(serialize({ name:'杉30角', config:trial })).config
    expect(revision(restored)).toBe(revision(trial))
    expect(plan(restored)).toEqual(plan(trial))
    expect(trial.materials.stocks).toBe(initial.materials.stocks)
    expect(cedarTrial(otherTimber).materials?.assignments.post).toBe('杉')
    expect(otherTimber.materials.assignments.post).toBe('角材')
  })
  it('組み立て資料のみに画面と同じ墨付け・予備率を出力', () => {
    const data=plan(trial)!
    const print=(config: FrameConfig, sections=allSections) => renderToStaticMarkup(
      <ReportBody {...buildFrame(config)} config={config} name="棚" sections={sections} spare={15}/>)
    expect(print(trial)).toContain(renderToStaticMarkup(<ScrewMarks plan={data}/>))
    expect(print(trial)).toContain(renderToStaticMarkup(<Shopping plan={data} spare={15}/>))
    expect(print(trial,storeSections)).not.toContain(trialName)
    expect(print(otherTimber)).not.toContain(trialName)
    const wide = { ...trial, bays:2 }
    expect(print(wide)).toContain(trialNotice(wide))
    expect(print(wide,storeSections)).not.toContain(trialNotice(wide))
  })
})
