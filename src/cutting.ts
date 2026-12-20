import type { Part } from './frame'
import { stockKind, type Stock } from './materials'

// Flat coordinates in mm from the original upper left. A bar is one full-width strip.
export type Rect = { x: number; y: number; w: number; h: number }
type Piece = Rect & { part: Part; rotated: boolean }
type Cut = {
  source: Rect
  axis: 'x' | 'y'
  at: number
  blade: Rect
  partId: string
}
export type Layout = {
  stock: Stock
  pieces: Piece[]
  cuts: Cut[]
  free: Rect[]
}
export type Missing = { part: Part; reason: string }

const eps = 1e-8
const area = (r: Rect) => r.w * r.h
const blank = (s: Stock): Rect => ({
  x: s.trimStart, y: 0, w: s.length - s.trimStart - s.trimEnd, h: s.width,
})

function matches(part: Part, s: Stock) {
  return stockKind(part.role) === s.kind && part.materialId === s.materialId &&
    part.cut.thickness === s.thickness && (s.kind === 'sheet' || part.cut.width === s.width)
}

// An exact end needs no cut. Otherwise the whole blade must fit in the waste.
function fits(span: number, size: number, kerf: number) {
  return Math.abs(span - size) <= eps || span - size >= kerf - eps
}

function repeatCount(span: number, size: number, kerf: number) {
  const n = Math.floor((span + kerf + eps) / (size + kerf))
  return fits(span - (n - 1) * (size + kerf), size, kerf) ? n : n - 1
}

function placement(part: Part, stock: Stock, rect: Rect) {
  const { length, width } = part.cut
  const { kerf, grainAxis } = stock
  let best: { piece: Piece; acrossFirst: boolean; capacity: number } | undefined
  for (const rotated of [false, true]) {
    if (rotated && (!stock.allowRotation || grainAxis === 'length')) continue
    if (!rotated && grainAxis === 'width') continue
    const w = rotated ? width : length, h = rotated ? length : width
    if (!fits(rect.w, w, kerf) || !fits(rect.h, h, kerf)) continue
    // Prefer the orientation with more identical pieces, then reuse a full strip.
    const nx = repeatCount(rect.w, w, kerf), ny = repeatCount(rect.h, h, kerf)
    if (!best || nx * ny > best.capacity) {
      best = { piece: { x: rect.x, y: rect.y, w, h, part, rotated }, acrossFirst: ny >= nx, capacity: nx * ny }
    }
  }
  return best
}

function place(layout: Layout, part: Part) {
  const { stock, free, cuts } = layout
  for (let i = 0; i < free.length; i++) {
    const fit = placement(part, stock, free[i])
    if (!fit) continue
    const { piece, acrossFirst } = fit
    let [source] = free.splice(i, 1)
    const axes: Cut['axis'][] = acrossFirst ? ['x', 'y'] : ['y', 'x']
    for (const axis of axes) {
      const dim = axis === 'x' ? 'w' : 'h'
      const delta = source[dim] - piece[dim]
      if (delta <= eps) continue
      const at = source[axis] + piece[dim]
      const blade = { ...source, [axis]: at, [dim]: stock.kerf }
      cuts.push({ source, axis, at, blade, partId: part.id })
      if (delta - stock.kerf > eps) {
        // The second (strip) remainder is tried first for the next part.
        free.unshift({ ...source, [axis]: at + stock.kerf, [dim]: delta - stock.kerf })
      }
      source = { ...source, [dim]: piece[dim] }
    }
    layout.pieces.push(piece)
    return true
  }
  return false
}

function reasonFor(part: Part, compatible: Stock[]) {
  if (!compatible.length) return stockKind(part.role) === 'linear'
    ? '材種・断面が一致する角材がありません' : '材種・厚さが一致する合板がありません'
  if (compatible.some(s => placement(part, s, blank(s)))) return '登録した数量では不足します'
  if (compatible.some(s => placement(part, { ...s, kerf: 0 }, blank(s)))) return '切りしろが足りません'
  if (compatible.some(s => s.kind === 'sheet' &&
    placement(part, { ...s, allowRotation: true, grainAxis: 'none', kerf: 0 }, blank(s))))
    return '木目・回転の条件では収まりません'
  return '端を除いた原材の寸法を超えています'
}

export function planCuts(parts: Part[], stocks: Stock[]) {
  const layouts: Layout[] = []
  const missing: Missing[] = []
  const counts = new Map<string, number>()
  // Stable first fit decreasing. Open new stock only after checking every offcut.
  const sorted = [...parts].sort((a, b) => b.cut.length - a.cut.length || b.cut.width - a.cut.width)
  for (const part of sorted) {
    if (layouts.some(l => matches(part, l.stock) && place(l, part))) continue
    const compatible = stocks.filter(s => matches(part, s))
    const opened = compatible.some(stock => {
      const count = counts.get(stock.id) ?? 0
      if (count >= (stock.quantity ?? Infinity)) return false
      const layout: Layout = { stock, pieces: [], cuts: [], free: [blank(stock)] }
      if (!place(layout, part)) return false
      layouts.push(layout)
      counts.set(stock.id, count + 1)
      return true
    })
    if (!opened) missing.push({ part, reason: reasonFor(part, compatible) })
  }
  return { layouts, missing, counts }
}

// Length in mm for bars, area in mm² for sheets. Trims include any pre-trim kerf.
export function usage(layouts: Layout[]) {
  let total = 0, used = 0, trim = 0, waste = 0, kerf = 0
  for (const { stock, pieces, cuts, free } of layouts) {
    const sheet = stock.kind === 'sheet'
    const measure = sheet ? area : (r: Rect) => r.w
    total += stock.length * (sheet ? stock.width : 1)
    trim += (stock.trimStart + stock.trimEnd) * (sheet ? stock.width : 1)
    for (const p of pieces) used += measure(p)
    for (const r of free) waste += measure(r)
    for (const c of cuts) kerf += measure(c.blade)
  }
  return { total, used, waste, kerf, trim, percent: total ? used * 100 / total : 0 }
}
