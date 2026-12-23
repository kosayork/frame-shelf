import { describe, expect, it } from 'vitest'
import { generateFrameParts, initial, type Part } from './frame'
import { materialsError, defaultMaterials, legacyMaterials, type Stock } from './materials'
import { parseProject, serialize } from './projects'
import { planCuts, usage, type Layout, type Rect } from './cutting'
import example from '../docs/cutting-example.json'

// These cuts are checked against 40 mm stock and 208 mm-deep shelves.
const frame = generateFrameParts({ ...initial, postSize: 40, railSize: 40, crossbarSize: 40, materials: legacyMaterials })
const timber: Stock = {
  kind: 'linear', id: 't', name: '角材', materialId: '角材', length: 1820,
  width: 40, thickness: 40, kerf: 3, trimStart: 0, trimEnd: 0, allowRotation: false,
}
const ply: Stock = { ...timber, kind: 'sheet', id: 'p', name: '棚板用', materialId: '合板', width: 910, thickness: 18 }
const boards = frame.filter(p => p.role === 'shelf')
const bars = frame.filter(p => p.role === 'crossbar')

// Replay each cut against the remaining physical rectangles. Nothing may be
// cut twice, span two blanks or disappear without being a piece, kerf or offcut.
function replay({ stock: s, pieces, cuts, free }: Layout) {
  const blanks: Rect[] = [{ x: s.trimStart, y: 0, w: s.length - s.trimStart - s.trimEnd, h: s.width }]
  function take(rect: Rect) {
    const i = blanks.findIndex(b => (['x','y','w','h'] as const).every(k => Math.abs(b[k] - rect[k]) < 1e-7))
    expect(i).toBeGreaterThanOrEqual(0)
    return blanks.splice(i, 1)[0]
  }
  for (const c of cuts) {
    const r = take(c.source)
    const axis = c.axis, dim = axis === 'x' ? 'w' : 'h'
    expect(c.at).toBeGreaterThan(r[axis])
    const end = c.at + s.kerf, rest = r[axis] + r[dim] - end
    expect(rest).toBeGreaterThanOrEqual(-1e-7)
    expect(c.blade).toEqual({ ...c.source, [axis]: c.at, [dim]: s.kerf })
    blanks.push({ ...r, [dim]: c.at - r[axis] })
    if (rest > 1e-7) blanks.push({ ...r, [axis]: end, [dim]: rest })
  }
  for (const p of pieces) {
    take(p)
    expect([p.w, p.h]).toEqual(p.rotated ? [p.part.cut.width, p.part.cut.length] : [p.part.cut.length, p.part.cut.width])
    if (p.rotated) expect(s.allowRotation).toBe(true)
    if (s.grainAxis === 'length') expect(p.rotated).toBe(false)
    if (s.grainAxis === 'width') expect(p.rotated).toBe(true)
  }
  free.forEach(take)
  expect(blanks).toHaveLength(0)
}

function checked(parts: Part[], stocks: Stock[]) {
  const plan = planCuts(parts, stocks)
  const assigned = plan.layouts.flatMap(l => l.pieces.map(p => p.part.id))
  expect([...assigned, ...plan.missing.map(m => m.part.id)].sort()).toEqual(parts.map(p => p.id).sort())
  for (const l of plan.layouts) {
    replay(l)
    const u = usage([l])
    expect(u.used + u.trim + u.kerf + u.waste).toBeCloseTo(u.total, 7)
  }
  return plan
}

describe('角材の木取り', () => {
  it('両端を除いた範囲にちょうど収まる場合、最後の切断を省く', () => {
    const { layouts } = checked(bars.slice(0, 2), [{ ...timber, length: 715, trimStart: 5, trimEnd: 7 }])
    expect(layouts).toHaveLength(1)
    expect(layouts[0].cuts.map(c => c.at)).toEqual([355])
    expect(usage(layouts)).toMatchObject({ used: 700, trim: 12, kerf: 3, waste: 0 })
  })
  it('最後の刃厚だけ残る場合も切断を計上する', () => {
    const { layouts } = checked(bars.slice(0, 2), [{ ...timber, length: 706 }])
    expect(layouts[0].cuts.map(c => c.at)).toEqual([350, 703])
    expect(usage(layouts)).toMatchObject({ kerf: 6, waste: 0 })
  })
  it('数量上限に達したら次の規格を使い、残りを未割当にする', () => {
    const { layouts, missing } = checked(bars.slice(0, 4), [
      { ...timber, length: 700, quantity: 1 }, { ...timber, length: 703, id: 'other', quantity: 1 },
    ])
    expect(layouts.map(l => l.pieces.length)).toEqual([1, 2])
    expect(missing[0].reason).toContain('数量')
  })
  it.each([{ width: 39 }, { thickness: 39 }, { materialId: 'ヒノキ' }, { length: 349 }])(
    '規格が合わなければ割り当てない %o', patch => {
      expect(checked(bars, [{ ...timber, ...patch }]).layouts).toHaveLength(0)
    })
  it('端数を丸めず、長い部材の残りに短い部材を割り当てる', () => {
    const parts = [bars[0], frame.find(p => p.role === 'rail')!]
    const { layouts } = checked(parts, [{ ...timber, kerf: 3.2, trimStart: 1.1, trimEnd: 1.5 }])
    expect(layouts[0].pieces.map(p => p.w)).toEqual([1200, 350])
    expect(usage(layouts).waste).toBeCloseTo(261)
  })
})

describe('合板の木取り', () => {
  it('縦横ともぴったりなら切断しない', () => {
    const { layouts } = checked(boards.slice(0, 1), [{ ...ply, length: 1200, width: 208 }])
    expect(layouts[0].cuts).toHaveLength(0)
    expect(usage(layouts).percent).toBe(100)
  })
  it('刃厚のため2枚目が入らない場合と、間に1カットだけ入る場合を区別する', () => {
    for (const width of [416, 419]) {
      const plan = checked(boards.slice(0, 2), [{ ...ply, length: 1200, width, quantity: 1 }])
      expect(plan.missing.length).toBe(width === 416 ? 1 : 0)
      expect(plan.layouts[0].cuts).toHaveLength(1)
    }
  })
  it.each([
    [{ length: 1199 }, '寸法'], [{ width: 209 }, '切りしろ'], [{ length: 1200, trimEnd: 1 }, '寸法'],
    [{ thickness: 17 }, '厚さ'], [{ materialId: '別材' }, '材種'],
    [{ length: 208, width: 1200 }, '回転'], [{ allowRotation: true, length: 208, width: 1200, grainAxis: 'length' }, '木目'],
    [{ grainAxis: 'width' }, '回転'],
  ] as const)('条件を満たさない合板は理由を表示 %o', (patch, reason) => {
    const plan = checked(boards, [{ ...ply, ...patch }])
    expect(plan.missing).toHaveLength(4)
    expect(plan.missing[0].reason).toContain(reason)
  })
  it('木目に合わせて90°回転し、直線カットで4枚取る', () => {
    const { layouts } = checked(boards, [{ ...ply, length: 910, width: 1200, allowRotation: true, grainAxis: 'width' }])
    expect(layouts).toHaveLength(1)
    expect(layouts[0].cuts.map(c => c.at)).toEqual([208, 419, 630, 841])
  })
  it('複数列の切断順を再現できる', () => {
    const { layouts } = checked(boards, [{ ...ply, length: 2403, width: 419 }])
    expect(layouts).toHaveLength(1)
    expect(layouts[0].cuts).toHaveLength(3)
    expect(layouts[0].free).toHaveLength(0)
  })
  it('木目を保存して復元し、未定義の方向は拒否する', () => {
    const materials = { ...defaultMaterials, stocks: [{ ...ply, grainAxis: 'width' as const, allowRotation: true }] }
    const project = { name: '棚', config: { ...initial, materials } }
    expect(parseProject(serialize(project))).toEqual(project)
    expect(materialsError({ ...materials, stocks: [{ ...ply, grainAxis: 'abc' } as unknown as Stock] })).toContain('木目')
  })
})

it('内寸180、棚板奥行178の52点を集計し、規格なしや一部不足でもIDを重複・欠落させない', () => {
  const { config } = parseProject(JSON.stringify(example))
  const parts = generateFrameParts(config)
  const [stock, panel] = config.materials.stocks
  expect(checked(parts, []).missing.length).toBe(52)
  expect(checked(parts, [{ ...stock, quantity: 1 }, panel]).missing.length).toBe(47)
  const plan = checked(parts, [stock, panel])
  expect(plan.missing).toHaveLength(0)
  expect(plan.counts.get(stock.id)).toBe(20)
  expect(plan.counts.get(panel.id)).toBe(1)
  const sheet = plan.layouts.find(l => l.stock.kind === 'sheet')!
  expect(sheet.cuts.map(c => c.at)).toEqual([1805,178,359,540,721])
  expect(usage([sheet])).toMatchObject({ kerf: 24330, trim: 9100, waste: 341170, used: 1281600 })
})
