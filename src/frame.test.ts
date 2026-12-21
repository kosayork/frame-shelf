import { describe, expect, it } from 'vitest'
import { buildFrame, detectCollisions, dimensions, evenLevels, generateFrameParts, initial, validateConfig, type Part, type Vec3 } from './frame'

const parts = generateFrameParts(initial)
const axes = ['x', 'y', 'z'] as const
const end = (a: Part, axis: keyof Vec3) => a.origin[axis] + a.size[axis]
function touches(a: Part, b: Part, face: keyof Vec3) {
  return axes.every(k => {
    const overlap = Math.min(end(a, k), end(b, k)) - Math.max(a.origin[k], b.origin[k])
    return k === face ? Math.abs(overlap) < 1e-8 : overlap > 1e-8
  })
}

describe('両側挟み込み型 FRAME', () => {
  it('初期例の42点、カット寸法、外形と柱間隔が一致する', () => {
    expect(parts).toHaveLength(42)
    expect(new Set(parts.map(p => p.id)).size).toBe(42)
    expect(dimensions(initial).spacing).toBe(525)
    const expected = [
      ['post', 6, 1500, 30, 30], ['rail', 8, 1200, 30, 30],
      ['crossbar', 24, 350, 30, 30], ['shelf', 4, 1200, 228, 18],
    ] as const
    for (const [role, count, length, width, thickness] of expected) {
      const group = parts.filter(p => p.role === role)
      expect(group).toHaveLength(count)
      for (const part of group) expect(part.cut).toEqual({ length, width, thickness })
    }
    for (const k of axes) {
      expect(Math.min(...parts.map(p => p.origin[k]))).toBe(0)
      expect(Math.min(...parts.map(p => p.size[k]))).toBeGreaterThan(0)
    }
    expect(axes.map(k => Math.max(...parts.map(p => end(p, k))))).toEqual([1200, 1500, 350])
    expect(detectCollisions(parts)).toEqual([])
  })

  it.each([initial, { ...initial, postSize: 28, railSize: 32, crossbarSize: 25, bays: 3, width: 1200.5 }])(
    '各受け材が前後支柱と横材に接し、各棚板が2本の横材に載る（$bays 列）', config => {
      const frame = generateFrameParts(config)
      expect(detectCollisions(frame)).toEqual([])
      const posts = frame.filter(p => p.role === 'post')
      const bars = frame.filter(p => p.role === 'crossbar')
      const rails = frame.filter(p => p.role === 'rail')
      for (const post of posts) {
        const adjacent = bars.filter(b => touches(post, b, 'x'))
        for (const level of config.shelfLevels) {
          const atLevel = adjacent.filter(b => b.origin.y === level - dimensions(config).stackHeight)
          expect(atLevel).toHaveLength(2)
          expect(end(atLevel[0], 'x')).toBeCloseTo(post.origin.x)
          expect(atLevel[1].origin.x).toBeCloseTo(end(post, 'x'))
        }
      }
      for (const b of bars) {
        expect(posts.filter(p => touches(b, p, 'x'))).toHaveLength(2)
        expect(rails.filter(r => touches(b, r, 'y') && r.origin.y === end(b, 'y'))).toHaveLength(2)
      }
      for (const s of frame.filter(p => p.role === 'shelf')) {
        expect(rails.filter(r => touches(s, r, 'y') && s.origin.y === end(r, 'y'))).toHaveLength(2)
      }
    })
  it('外幅と左右突出量を変えても全段の棚板と横材の両端が揃う', () => {
    const width = 1350.5
    const frame = buildFrame({ ...initial, width, railOverhang: 55.25 })
    expect(frame.errors).toEqual([])
    const pieces = frame.parts.filter(p => p.role === 'rail' || p.role === 'shelf')
    expect(pieces).toHaveLength(12)
    for (const part of pieces) {
      expect(part.origin.x).toBe(0)
      expect(end(part, 'x')).toBe(width)
      expect(part.cut.length).toBe(width)
    }
  })
  it('突出量を変えても外寸、ID、棚板幅を維持し、前後の突出量で奥行きを調整する', () => {
    const next = generateFrameParts({ ...initial, crossbarOverhang: 12.25, railOverhang: 0 })
    expect(next.map(p => p.id)).toEqual(parts.map(p => p.id))
    expect(next.find(p => p.role === 'shelf')?.size).toEqual({ x: 1200, y: 18, z: 263.5 })
    expect(axes.map(k => Math.max(...next.map(p => end(p, k))))).toEqual([1200, 1500, 350])
  })
  it.each([0, 0.5, 1, 1.5, 2])('棚板の前後に各 %s mmの隙間を設け、横材と支柱の配置を保つ', shelfClearance => {
    const config = { ...initial, width: 1800, depth: 300, postSize: 30, railSize: 30, shelfClearance }
    const { parts: frame, errors } = buildFrame(config)
    expect(errors).toEqual([])
    const timber = (items: Part[]) => items.filter(p => p.role !== 'shelf')
    expect(timber(frame)).toEqual(timber(generateFrameParts({ ...config, shelfClearance: 0 })))
    const front = frame.find(p => p.id === 'P01-F')!
    const back = frame.find(p => p.id === 'P01-B')!
    for (const board of frame.filter(p => p.role === 'shelf')) {
      expect(board.origin.z - end(front, 'z')).toBe(shelfClearance)
      expect(back.origin.z - end(board, 'z')).toBe(shelfClearance)
      expect(board.cut.width).toBe(180 - 2 * shelfClearance)
      expect(board.cut.length).toBe(1800)
      expect(frame.filter(p => p.role === 'rail' && touches(board, p, 'y'))).toHaveLength(2)
    }
  })
  it('許容される境界接触を干渉と区別し、隣の受け材との接触を通知する', () => {
    const frame = buildFrame({ ...initial, width: 330, depth: 180, height: 156, shelfLevels: [78, 156] })
    expect(frame.errors).toEqual([])
    expect(frame.warnings).toHaveLength(1)
    expect(frame.parts).toHaveLength(24)
  })
  it('重なる直方体のIDを返す', () => {
    const copy = { ...parts[0], id: 'test', origin: { ...parts[0].origin, x: 70 } }
    expect(detectCollisions([parts[0], copy])).toEqual([['P01-F', 'test']])
  })
  it('均等配置は床、各段、天端の空きを揃える', () => {
    expect(evenLevels(initial, 4)).toEqual([315.6, 631.2, 946.8, 1262.4])
    const levels = evenLevels(initial, 5)
    expect(levels[0] - 78).toBeCloseTo(initial.height - levels[4])
    expect(levels[2] - levels[1]).toBeCloseTo(levels[0])
  })
  it('外寸の上限を含めて受け付け、超過した項目をすべてエラーにする', () => {
    const limits = { ...initial, width: 1800, height: 1800, depth: 450 }
    expect(buildFrame(limits).errors).toEqual([])
    const over = buildFrame({ ...limits, width: 1800.1, height: 1800.1, depth: 450.1 })
    expect(over.errors).toEqual([
      { field: 'width', message: '幅は1800 mm以下にしてください。' },
      { field: 'height', message: '高さは1800 mm以下にしてください。' },
      { field: 'depth', message: '奥行きは450 mm以下にしてください。' },
    ])
    expect(over.parts).toEqual([])
  })
  it.each([
    { width: 329 }, { depth: 179 }, { height: 1449 }, { bays: 0 }, { bays: 1.5 },
    { shelfLevels: [77] }, { shelfLevels: [250, 327] }, { shelfLevels: [600, 300] },
    { shelfLevels: [] }, { shelfLevels: [NaN] }, { postSize: -1 }, { railSize: 0 },
    { crossbarSize: Infinity }, { shelfThickness: 0 }, { railOverhang: -1 }, { crossbarOverhang: -1 },
    { shelfClearance: -0.5 }, { shelfClearance: 2.5 }, { shelfClearance: 0.25 },
    { shelfClearance: 1, railSize: 1 },
  ])('不正な入力で部材を出力しない %o', change => {
    expect(validateConfig({ ...initial, ...change }).errors.length).toBeGreaterThan(0)
    expect(buildFrame({ ...initial, ...change }).parts).toEqual([])
  })
})
