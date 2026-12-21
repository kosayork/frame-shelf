import { defaultMaterials, type Materials } from './materials'

export type Vec3 = { x: number; y: number; z: number }
export type FrameConfig = {
  structureType: 'FRAME'
  width: number
  height: number
  depth: number
  bays: number
  postSize: number
  railSize: number
  crossbarSize: number
  shelfThickness: number
  shelfClearance: number
  crossbarOverhang: number
  railOverhang: number
  shelfLevels: number[]
  materials: Materials
}

export const clearanceOptions = [0, 0.5, 1, 1.5, 2]

export const initial: FrameConfig = {
  structureType: 'FRAME',
  width: 1200, height: 1500, depth: 350, bays: 2,
  postSize: 30, railSize: 30, crossbarSize: 30, shelfThickness: 18, shelfClearance: 1,
  crossbarOverhang: 30, railOverhang: 30,
  shelfLevels: [250, 650, 1050, 1450],
  materials: defaultMaterials,
}

export const labels = {
  post: '支柱', rail: '横材', crossbar: '受け材', shelf: '棚板',
}
export type Role = keyof typeof labels
export type Part = {
  id: string
  label: string
  role: Role
  materialId: string
  origin: Vec3
  size: Vec3
  cut: { length: number; width: number; thickness: number }
}

export function dimensions(config: FrameConfig) {
  const { width, depth, bays, crossbarSize: c, postSize: p, railSize: r,
    shelfThickness: t, crossbarOverhang: e, railOverhang: f, shelfClearance: gap } = config
  const innerDepth = depth - 2 * (e + p)
  return {
    spacing: (width - 2 * (c + f) - p) / bays,
    innerDepth, boardWidth: width, boardStart: e + p + gap, boardDepth: innerDepth - 2 * gap,
    stackHeight: c + r + t,
    minWidth: 2 * (c + f) + p + bays * (p + 2 * c),
    minDepth: 2 * (e + p + r),
  }
}

export function evenLevels(config: FrameConfig, count: number) {
  const bottom = dimensions(config).stackHeight
  // Equal clear space below, between and above the shelf assemblies.
  return Array.from({ length: count }, (_, i) => (i + 1) * (config.height + bottom) / (count + 1))
}

export type NumericField = Exclude<keyof FrameConfig, 'structureType' | 'shelfLevels' | 'materials'>
export type Field = NumericField | `level${number}` | 'shelfLevels'
export type Issue = { field: Field; message: string }
export const outerLimits = { width: 1800, height: 1800, depth: 450 } as const
export function outerLimit(field: Field): number | undefined {
  if (field === 'width' || field === 'height' || field === 'depth') return outerLimits[field]
}

const formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 })
export const mm = (n: number) => formatter.format(n)
const epsilon = 1e-8

export function validateConfig(config: FrameConfig, { allowOversize = false } = {}) {
  const errors: Issue[] = []
  const warnings: string[] = []
  const fail = (field: Field, message: string) => errors.push({ field, message })
  const fields: [NumericField, string][] = [
    ['width', '幅'], ['height', '高さ'], ['depth', '奥行き'], ['postSize', '支柱'],
    ['railSize', '横材'], ['crossbarSize', '受け材'], ['shelfThickness', '棚板厚'],
    ['crossbarOverhang', '前後の突出量'], ['railOverhang', '左右の突出量'],
  ]
  for (const [field, name] of fields) {
    const value = config[field]
    const overhang = field === 'crossbarOverhang' || field === 'railOverhang'
    const max = outerLimit(field)
    if (!Number.isFinite(value) || (overhang ? value < 0 : value <= 0)) {
      fail(field, name + (overhang ? 'は0以上にしてください。' : 'は正の数で入力してください。'))
    } else if (!allowOversize && max !== undefined && value > max) {
      fail(field, `${name}は${max} mm以下にしてください。`)
    }
  }
  const { bays, shelfLevels, height, width, depth } = config
  if (!clearanceOptions.includes(config.shelfClearance))
    fail('shelfClearance', '棚板のクリアランスは0〜2 mmの範囲で0.5 mm刻みで選んでください。')
  else if (config.shelfClearance >= config.railSize && config.railSize > 0)
    fail('shelfClearance', '棚板が横材に載りません。クリアランスを横材角より小さくしてください。')
  if (!Number.isSafeInteger(bays) || bays < 1)
    fail('bays', 'ユニット数は1以上の整数にしてください。')
  if (!shelfLevels.length) fail('shelfLevels', '棚板を1段以上設定してください。')
  if (errors.length) return { errors, warnings }

  const { minWidth, minDepth, stackHeight } = dimensions(config)
  if (width < minWidth - epsilon) fail('width', `幅が不足しています。必要な幅は${mm(minWidth)} mm以上です。`)
  else if (Math.abs(width - minWidth) < epsilon) warnings.push('隣り合う受け材が接触しています。配置を確認してください。')
  if (depth < minDepth - epsilon) fail('depth', `前後の横材が収まりません。奥行きを${mm(minDepth)} mm以上にしてください。`)
  if (height < stackHeight - epsilon) {
    fail('height', `1段に必要な高さは${mm(stackHeight)} mm以上です。`)
    return { errors, warnings }
  }
  shelfLevels.forEach((y, i) => {
    const field = `level${i}` as const
    if (!Number.isFinite(y) || y < stackHeight - epsilon || y > height + epsilon)
      fail(field, `${i + 1}段目の高さは${mm(stackHeight)}〜${mm(height)} mmの範囲で入力してください。`)
    else if (i && y - shelfLevels[i - 1] < stackHeight - epsilon)
      fail(field, `${i + 1}段目は下の段より${mm(stackHeight)} mm以上高くしてください。`)
  })
  return { errors, warnings }
}

const vec = (x: number, y: number, z: number): Vec3 => ({ x, y, z })
const index = (i: number) => String(i + 1).padStart(2, '0')

// v0.2 joint rule. Coordinates start at the front-left floor corner.
// Station, level and side are encoded in the ID, never the cut dimensions.
export function generateFrameParts(config: FrameConfig): Part[] {
  const { width: W, height: H, depth: D, bays, postSize: p, crossbarSize: c,
    railSize: r, shelfThickness: t, railOverhang: f, crossbarOverhang: e } = config
  const { spacing, boardWidth, boardStart, boardDepth, stackHeight } = dimensions(config)
  const parts: Part[] = []
  function add(role: Role, id: string, origin: Vec3, size: Vec3) {
    const { x, y, z } = size
    const [length, width, thickness] = role === 'post' ? [y, x, z]
      : role === 'crossbar' ? [z, x, y] : [x, z, y]
    parts.push({ role, label: labels[role], id, origin, size,
      materialId: config.materials.assignments[role], cut: { length, width, thickness } })
  }
  const stations = Array.from({ length: bays + 1 }, (_, j) => c + f + j * spacing)
  stations.forEach((x, j) => {
    add('post', `P${index(j)}-F`, vec(x, 0, e), vec(p, H, p))
    add('post', `P${index(j)}-B`, vec(x, 0, D - e - p), vec(p, H, p))
  })
  config.shelfLevels.forEach((level, i) => {
    const y = level - stackHeight
    stations.forEach((x, j) => {
      const prefix = `C${index(i)}-${index(j)}`
      add('crossbar', prefix + '-L', vec(x - c, y, 0), vec(c, c, D))
      add('crossbar', prefix + '-R', vec(x + p, y, 0), vec(c, c, D))
    })
    add('rail', `R${index(i)}-F`, vec(0, level - t - r, e + p), vec(W, r, r))
    add('rail', `R${index(i)}-B`, vec(0, level - t - r, D - e - p - r), vec(W, r, r))
    add('shelf', 'S' + index(i), vec(0, level - t, boardStart), vec(boardWidth, t, boardDepth))
  })
  return parts
}

export function detectCollisions(parts: Part[]) {
  const collisions: [string, string][] = []
  const axes = ['x', 'y', 'z'] as const
  for (let i = 0; i < parts.length; i++) {
    const a = parts[i]
    for (let j = i + 1; j < parts.length; j++) {
      const b = parts[j]
      if (axes.every(k => Math.min(a.origin[k] + a.size[k], b.origin[k] + b.size[k])
        - Math.max(a.origin[k], b.origin[k]) > epsilon)) collisions.push([a.id, b.id])
    }
  }
  return collisions
}

export function buildFrame(config: FrameConfig) {
  const { errors, warnings } = validateConfig(config)
  const parts = errors.length ? [] : generateFrameParts(config)
  for (const [a, b] of detectCollisions(parts))
    errors.push({ field: 'shelfLevels', message: `${a} と ${b} が干渉しています。` })
  return { parts: errors.length ? [] : parts, errors, warnings }
}
