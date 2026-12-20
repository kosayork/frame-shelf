import type { FrameConfig, Part } from './frame'

type Axis = 'x' | 'y' | 'z'
export type Interval = [number, number]
const end = (p: Part, k: Axis) => p.origin[k] + p.size[k]
const range = (p: Part, k: Axis, base = 0): Interval => [p.origin[k] - base, end(p, k) - base]
const overlap = (a: Part, b: Part, k: Axis, base = 0): Interval =>
  [Math.max(a.origin[k], b.origin[k]) - base, Math.min(end(a, k), end(b, k)) - base]
const along = (axis: Axis) => (a: Part, b: Part) => a.origin[axis] - b.origin[axis]
const length = ([a,b]: Interval) => b - a

// Only called with a valid, complete FRAME. Sort by location, independent of ID format.
export function assemblyData(parts: Part[]) {
  const posts = parts.filter(p => p.role === 'post').sort(along('x'))
  const bars = parts.filter(p => p.role === 'crossbar').sort(along('x'))
  const rails = parts.filter(p => p.role === 'rail').sort(along('y'))
  const shelves = parts.filter(p => p.role === 'shelf').sort(along('y'))
  const levels = shelves.map((board, i) => {
    const [front, back] = rails.slice(i * 2, i * 2 + 2).sort(along('z'))
    return { board, front, back, top: end(board,'y'), railTop: end(front,'y') }
  })
  const base = levels[0].front.origin.x
  const units = Array.from({ length: posts.length / 2 }, (_, j) => {
    const [front, back] = posts.slice(2*j, 2*j+2).sort(along('z'))
    const at = 2 * j * levels.length
    const left = bars.slice(at, at + levels.length).sort(along('y'))
    const right = bars.slice(at + levels.length, at + 2 * levels.length).sort(along('y'))
    const rail = levels[0].front
    return {
      front, back, left, right, center: front.origin.x + front.size.x / 2 - base,
      post: range(front, 'x', base),
      contactL: overlap(left[0], rail, 'x', base), contactR: overlap(right[0], rail, 'x', base),
      members: [front, back, ...left, ...right],
    }
  })
  const first = units[0], last = units[units.length - 1]
  const rows = levels.map((level, i) => ({
    ...level, bottom: first.left[i].origin.y, barTop: end(first.left[i], 'y'),
  }))
  const bar = first.left[0], { front, back, board } = rows[0]
  const from = bar.origin.z
  const depth = {
    frontPost: overlap(bar, first.front, 'z', from), backPost: overlap(bar, first.back, 'z', from),
    frontRail: overlap(bar, front, 'z', from), backRail: overlap(bar, back, 'z', from),
    frontOver: first.front.origin.z - from, backOver: end(bar, 'z') - end(first.back, 'z'),
  }
  const joint = {
    post: first.front.size.x, bar: bar.size.y, rail: front.size.y, thickness: board.size.y,
    leftOver: first.left[0].origin.x - base, rightOver: end(front,'x') - end(last.right[0],'x'),
    frontGap: board.origin.z - end(first.front, 'z'), backGap: first.back.origin.z - end(board, 'z'),
    frontSeat: length(overlap(board, front,'z')), backSeat: length(overlap(board, back,'z')),
  }
  const pitch = units[1].center - first.center
  const steps = [
    { phase: 1, title: '支柱ユニットの製作', added: first.members },
    { phase: 2, title: '支柱ユニットの配置', added: units.slice(1).flatMap(u => u.members) },
    ...rows.map((r,i) => ({ phase: 3, title: (i+1) + '段目の横材と棚板', added: [r.front, r.back, r.board] })),
    { phase: 4, title: '完成状態の確認', added: [] as Part[] },
  ]
  return { rows, units, depth, joint, pitch, steps }
}

export type Assembly = ReturnType<typeof assemblyData>

export function atStep(parts: Part[], data: Assembly, index: number) {
  const step = data.steps[index]
  const added = new Set(step.added)
  const visible = new Set(data.steps.slice(0,index+1).flatMap(s => s.added))
  return { ...step, added, visible: parts.filter(p => visible.has(p)) }
}

export function cautions(data: Assembly, unassigned: number, warnings: string[]) {
  const list = [...warnings]
  const { depth, rows, joint } = data
  if (Math.abs(depth.frontRail[1] - depth.backRail[0]) < 1e-8) list.push('前後の横材が接触しています。')
  rows.slice(1).forEach((r,i) => {
    if (Math.abs(r.bottom - rows[i].top) < 1e-8) list.push(`${i+1}段目の棚板と上の受け材の間に空きがありません。`)
  })
  if (joint.frontGap === 0) list.push('棚板と支柱の隙間がゼロです。')
  if (unassigned) list.push(`未割当の部材が${unassigned}点あります。原材料の規格と数量を確認してください。`)
  return list
}

export const checklist = [
  '木材の実寸・反り・ねじれ', 'カット寸法と加工精度', '棚板のクリアランス',
  'ネジ・金物の種類と寸法', 'ネジ同士の干渉', '下穴加工の要否と位置',
  '工具を使用するための空間', '横揺れ対策', '転倒防止対策', '設置場所と想定荷重',
]
export const provisional = '組み立て順は現物での検証前の暫定案です。'
export const precisionNote = '単位 mm・小数第1位まで表示（内部値は丸めず、各位置を基準端から計測）'
const format = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 1, useGrouping: false })
export const mark = (v: number) => format.format(v)
export const span = (v: Interval) => v.map(mark).join('〜')

// Stable over JSON round trips and key ordering. Stock order affects first fit.
// An identification label, not a signature. Exclude display state, project name and random stock IDs.
export function revision(config: FrameConfig) {
  const { assignments, stocks } = config.materials
  const normalized = stocks.map(({ id: _id, ...stock }) =>
    stock.kind === 'sheet' ? { ...stock, grainAxis: stock.grainAxis ?? 'none' } : stock)
  const content = { ...config, materials: { assignments, stocks: normalized } }
  const canonical = JSON.stringify(content, (_, value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value
    return Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]]))
  })
  let hash = 14695981039346656037n
  for (const byte of new TextEncoder().encode(canonical))
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 1099511628211n)
  return hash.toString(16).padStart(16,'0').toUpperCase().match(/.{4}/g)!.join('-')
}
