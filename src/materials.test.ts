import { describe, expect, it } from 'vitest'
import { buildFrame, generateFrameParts, initial } from './frame'
import { defaultMaterials, groupCutList, legacyMaterials, materialsError, type Stock } from './materials'
import { planCuts } from './cutting'
import { parseProject, serialize } from './projects'

const stock: Stock = {
  id: '01', name: '棚板用', kind: 'sheet', materialId: 'シナ合板', length: 1820, width: 910,
  thickness: 18, kerf: 3.2, trimStart: 5, trimEnd: 8, price: 4200, quantity: 2, allowRotation: true,
}
const materials = { assignments: { ...defaultMaterials.assignments, shelf: stock.materialId }, stocks: [stock] }

describe('カットリスト', () => {
  it('同寸法で同材種なら用途をまたいでまとめ、全IDを一度ずつ保持する', () => {
    const parts = generateFrameParts({ ...initial, width: 1500, height: 1500 })
    const groups = groupCutList(parts)
    expect(groups).toHaveLength(3)
    expect(groups[0]).toHaveLength(14)
    expect(groups.flat().map(p => p.id).sort()).toEqual(parts.map(p => p.id).sort())
    expect(groupCutList(parts, true)).toHaveLength(4)
  })
  it('異なる材種・規格・端数を混ぜない', () => {
    const [part] = generateFrameParts(initial)
    const distinct = [
      part, { ...part, materialId: 'ヒノキ' }, { ...part, role: 'shelf' as const },
      { ...part, cut: { ...part.cut, length: part.cut.length + 1e-7 } },
      { ...part, cut: { ...part.cut, width: 45 } },
    ]
    expect(groupCutList(distinct)).toHaveLength(5)
  })
})

describe('材料設定と保存', () => {
  it('初期設計は指定の杉材とラワン合板で全点を木取りできる', () => {
    const { parts, errors } = buildFrame(initial)
    expect(errors).toEqual([])
    expect(materialsError(initial.materials)).toBe('')
    expect(initial.materials.assignments).toEqual({ post: '杉', rail: '杉', crossbar: '杉', shelf: 'ラワン合板' })
    expect(initial.materials.stocks.map(s => [s.materialId, s.length, s.width, s.thickness])).toEqual([
      ['杉', 1820, 30, 30],
      ['ラワン合板', 1820, 910, 18],
    ])
    expect(parts).toHaveLength(42)
    const plan = planCuts(parts, initial.materials.stocks)
    expect(plan.missing).toEqual([])
    expect(initial.materials.stocks.map(s => plan.counts.get(s.id))).toEqual([18, 2])
  })
  it('旧版には標準材種と空の原材料一覧を補い、カット寸法とIDを変えない', () => {
    const data = JSON.parse(serialize({ name: '旧版', config: initial }))
    delete data.config.materials
    delete data.config.shelfClearance
    data.schemaVersion = 1
    const { config } = parseProject(JSON.stringify(data))
    expect(config.materials).toEqual({ assignments: { post: '角材', rail: '角材', crossbar: '角材', shelf: '合板' }, stocks: [] })
    expect(generateFrameParts(config)).toEqual(generateFrameParts({ ...initial, shelfClearance: 0, materials: legacyMaterials }))
  })
  it('材種と原材料規格をJSONで復元すると部材のIDと材料が一致する', () => {
    const project = { name: '棚', config: { ...initial, materials } }
    const restored = parseProject(serialize(project))
    expect(restored).toEqual(project)
    const parts = generateFrameParts(restored.config)
    expect(parts.find(p => p.id === 'S01')?.materialId).toBe('シナ合板')
    expect(parts.map(p => p.id)).toEqual(generateFrameParts(initial).map(p => p.id))
  })
  it('不正な規格・重複ID・材種欠落は取り込まない', () => {
    for (const change of [{ quantity: -1 }, { width: 0 }, { kerf: -2 }, { price: -1 }, { trimEnd: 1820 }, { materialId: '' }]) {
      const data = { ...materials, stocks: [{ ...stock, ...change }] }
      expect(() => parseProject(serialize({ name: '棚', config: { ...initial, materials: data } }))).toThrow()
    }
    expect(materialsError({ ...materials, stocks: [stock, stock] })).toBeTruthy()
    expect(materialsError({ ...materials, assignments: { ...materials.assignments, rail: ' ' } })).toBeTruthy()
  })
})
