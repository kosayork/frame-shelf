import type { Assembly } from './assembly'
import { dimensions, mm, type FrameConfig, type Part, type Vec3 } from './frame'

// A fixed trial joint. The model is an axis from the recessed head to the tip,
// not a specification for threads, pilot holes or load capacity.
export const fixings = {
  A: { label: '左受け材 → 支柱 → 右受け材', length: 75, sink: 5, color: '#b84c0c' },
  B: { label: '横材の上面 → 左右の受け材', length: 50, sink: 0, color: '#205eb6' },
  C: { label: '支柱の外面 → 横材', length: 50, sink: 3, color: '#923d84' },
}
export type Kind = keyof typeof fixings
export const kinds = Object.keys(fixings) as Kind[]
export type Screw = { kind: Kind; head: Vec3; tip: Vec3; members: Part[]; entry: number; remaining: number }
const roles = ['post','crossbar','rail'] as const
const side = 30

const trialPitchLimit = 550

function usesCedarTrialTimber(config: FrameConfig) {
  return [config.postSize, config.crossbarSize, config.railSize].every(size => size === side) &&
    roles.every(role => /^(杉|スギ|すぎ)材?$/.test(config.materials.assignments[role]))
}

export function trialNotice(config: FrameConfig) {
  if (!usesCedarTrialTimber(config)) return ''
  const { spacing } = dimensions(config)
  return spacing > trialPitchLimit + 1e-8
    ? `支柱の芯々間隔は ${mm(spacing)} mm で、試作の目安 ${trialPitchLimit} mm を超えています。本を載せる場合は列を増やし、間隔を短くしてください。`
    : ''
}

export function cedarTrial(config: FrameConfig): Partial<FrameConfig> {
  const { materials } = config
  const assignments = { ...materials.assignments }
  for (const role of roles) assignments[role] = '杉'
  return { postSize: side, railSize: side, crossbarSize: side, materials: { ...materials, assignments } }
}

const center = (part: Part, axis: keyof Vec3) => part.origin[axis] + part.size[axis]/2

function axis(kind: Kind, start: Vec3, dim: keyof Vec3, sign: number, ...members: Part[]): Screw {
  const { length, sink } = fixings[kind]
  const head = { ...start, [dim]: start[dim] + sign * sink }
  const tip = { ...head, [dim]: head[dim] + sign * length }
  const last = members.at(-1)!
  const entry = sign * (tip[dim] - last.origin[dim]) + (sign < 0 ? last.size[dim] : 0)
  return { kind, head, tip, members, entry, remaining: last.size[dim] - entry }
}

export function screwPlan(config: FrameConfig, { units, rows }: Assembly) {
  if (!usesCedarTrialTimber(config)) return null

  const joints = units.flatMap((unit, station) => rows.flatMap((row, level) =>
    (['front','back'] as const).map(face => {
      const post = unit[face], rail = row[face], left = unit.left[level], right = unit.right[level]
      const front = face === 'front'
      const pins = [
        axis('A', { x: left.origin.x, y: center(left,'y'), z: center(post,'z') }, 'x', 1, left, post, right),
        ...[left,right].map(bar => axis('B', {
          x: center(bar,'x'), y: row.railTop, z: center(rail,'z'),
        }, 'y', -1, rail, bar)),
        axis('C', { x: center(post,'x'), y: center(rail,'y'),
          z: post.origin.z + (front ? 0 : post.size.z) }, 'z', front ? 1 : -1, post, rail),
      ]
      return { station, level, face, pins }
    })))
  const pins = joints.flatMap(j => j.pins)
  const quantities = new Map<number, number>()
  let plugs = 0
  for (const { kind } of pins) {
    const { length, sink } = fixings[kind]
    quantities.set(length, (quantities.get(length) ?? 0) + 1)
    if (sink) plugs++
  }
  const supplies = [...quantities].map(([length, count]) => ({
    label: 'ビス ' + length + ' mm', count, unit: '本',
  }))
  supplies.push({ label: '木栓（A・C）', count: plugs, unit: '個' })
  const levels = rows.map((row,i) => {
    const [a,,,c] = joints[i*2].pins
    return { a: a.head.y, c: c.head.y, top: row.top }
  })
  const stations = units.map((unit,i) => {
    const [,l,r] = joints[i*rows.length*2].pins
    const from = rows[0].front.origin.x
    return { id: unit.front.id.split('-')[0], left: l.head.x-from, right: r.head.x-from }
  })
  const bar = units[0].left[0]
  const offsets = joints.slice(0,2).map(j => j.pins[0].head.z - bar.origin.z)
  return { joints, pins, supplies, levels, stations, offsets,
    barY: levels[0].a - bar.origin.y, postX: units[0].front.size.x/2, railZ: rows[0].front.size.z/2 }
}
export type ScrewPlan = NonNullable<ReturnType<typeof screwPlan>>
export const withSpare = (count: number, percent: number) => Math.ceil(count * (100 + percent) / 100)
