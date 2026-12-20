import type { Part } from './frame'

export const drawingNames = { front: '正面図', side: '右側面図', plan: '平面図' }
export type DrawingView = keyof typeof drawingNames

// Millimetres, with the SVG origin at the upper left. The painter's order
// places the visible faces last. In plan the front of the shelf is below.
export function projectParts(parts: Part[], view: DrawingView) {
  const bounds = { x: 0, y: 0, z: 0 }
  for (const { origin, size } of parts) {
    for (const key of ['x', 'y', 'z'] as const)
      bounds[key] = Math.max(bounds[key], origin[key] + size[key])
  }
  const rects = parts.map(part => {
    const { origin: o, size: s } = part
    const top = bounds.y - (o.y + s.y)
    if (view === 'side') return { part, x: o.z, y: top, width: s.z, height: s.y, order: o.x + s.x }
    if (view === 'plan') return { part, x: o.x, y: bounds.z - (o.z + s.z), width: s.x, height: s.z, order: o.y + s.y }
    return { part, x: o.x, y: top, width: s.x, height: s.y, order: -o.z }
  }).sort((a, b) => a.order - b.order)
  const stations = [...new Set(parts.filter(p => p.role === 'post').map(p => p.origin.x + p.size.x / 2))].sort((a, b) => a - b)
  const boards = parts.filter(p => p.role === 'shelf').sort((a, b) => a.origin.y - b.origin.y)
  const levels = boards.map(b => b.origin.y + b.size.y)
  const board = boards[0]
  return {
    width: view === 'side' ? bounds.z : bounds.x,
    height: view === 'plan' ? bounds.z : bounds.y,
    rects, stations, levels,
    boardStart: board.origin.z, boardDepth: board.size.z,
  }
}
