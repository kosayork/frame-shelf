import { describe, expect, it } from 'vitest'
import { buildFrame, initial } from './frame'
import { projectParts } from './projectParts'

const edited = {
  ...initial, width: 1800, height: 1100, depth: 300, bays: 3, postSize: 30,
  railSize: 30, crossbarSize: 30, shelfThickness: 12, shelfLevels: [150, 450, 750, 1050],
}

describe('SVG正投影図', () => {
  it.each([initial, edited, { ...edited, width: 1810.25, crossbarOverhang: 19.25, railOverhang: 31.75 }])(
    '幅 $width mm の棚で3面の寸法、棚高さ、部材IDが3Dと一致する', config => {
      const { parts, errors } = buildFrame(config)
      expect(errors).toEqual([])
      const front = projectParts(parts, 'front')
      const side = projectParts(parts, 'side')
      const plan = projectParts(parts, 'plan')
      expect([front.width, front.height]).toEqual([config.width, config.height])
      expect([side.width, side.height]).toEqual([config.depth, config.height])
      expect([plan.width, plan.height]).toEqual([config.width, config.depth])
      const ids = parts.map(p => p.id).sort()
      for (const view of [front, side, plan]) {
        expect(view.rects.map(r => r.part.id).sort()).toEqual(ids)
        expect(view.levels).toEqual(config.shelfLevels)
        expect(view.stations).toHaveLength(config.bays + 1)
        expect(view.boardDepth).toEqual(parts.find(p => p.role === 'shelf')?.cut.width)
        for (const rect of view.rects) {
          expect(rect.x).toBeGreaterThanOrEqual(-1e-8)
          expect(rect.y).toBeGreaterThanOrEqual(-1e-8)
          expect(rect.x + rect.width).toBeLessThanOrEqual(view.width + 1e-8)
          expect(rect.y + rect.height).toBeLessThanOrEqual(view.height + 1e-8)
        }
      }
    })
  it('正面は手前を最後に描き、右側面では手前が左、平面では手前が下になる', () => {
    const { parts } = buildFrame(edited)
    const front = projectParts(parts, 'front')
    const side = projectParts(parts, 'side')
    const plan = projectParts(parts, 'plan')
    expect(front.stations).toEqual([75, 625, 1175, 1725])
    const ids = front.rects.map(r => r.part.id)
    expect(ids.indexOf('P01-F')).toBeGreaterThan(ids.indexOf('P01-B'))
    expect(side.rects.find(r => r.part.id === 'P01-F')?.x).toBe(30)
    expect(plan.rects.find(r => r.part.id === 'P01-F')?.y).toBe(240)
    // Only faces covering the same point occlude one another. Posts rise above S04.
    const at = (x: number, y: number) => plan.rects.filter(r =>
      r.x <= x && x < r.x + r.width && r.y <= y && y < r.y + r.height).at(-1)?.part.id
    expect(at(75, 150)).toBe('S04')
    expect(at(75, 255)).toBe('P01-F')
    expect(at(45, 255)).toBe('C04-01-L')
  })
})
