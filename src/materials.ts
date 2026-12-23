import type { Part, Role } from './frame'

export type Stock = {
  id: string
  name: string
  kind: 'linear' | 'sheet'
  materialId: string
  length: number
  width: number
  thickness: number
  quantity?: number
  price?: number
  kerf: number
  trimStart: number
  trimEnd: number
  allowRotation: boolean
  grainAxis?: 'none' | 'length' | 'width'
}

export type Materials = { assignments: Record<Role, string>; stocks: Stock[] }

// Schema v1 projects predate stock settings.
export const legacyMaterials: Materials = {
  assignments: { post: '角材', rail: '角材', crossbar: '角材', shelf: '合板' },
  stocks: [],
}

export const defaultMaterials: Materials = {
  assignments: { post: '杉', rail: '杉', crossbar: '杉', shelf: 'ラワン合板' },
  stocks: [
    {
      id: 'sugi-1820-30-30', name: '杉30角', kind: 'linear', materialId: '杉',
      length: 1820, width: 30, thickness: 30, kerf: 3, trimStart: 0, trimEnd: 0, allowRotation: false,
    },
    {
      id: 'lauan-1820-910-18', name: 'ラワン合板18 mm', kind: 'sheet', materialId: 'ラワン合板',
      length: 1820, width: 910, thickness: 18, kerf: 3, trimStart: 0, trimEnd: 0,
      allowRotation: false, grainAxis: 'length',
    },
  ],
}

const nameOK = (s: unknown) => typeof s === 'string' && s.trim() === s && s.length > 0 && s.length <= 60
const nonNegative = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0

export function materialsError(settings: Materials): string {
  if (!settings?.assignments || !Object.keys(defaultMaterials.assignments).every(k => nameOK(settings.assignments[k as Role])))
    return '各部材の材種を入力してください。'
  if (!Array.isArray(settings.stocks)) return '原材料規格の一覧を確認してください。'
  const ids = new Set<string>()
  for (const [i, stock] of settings.stocks.entries()) {
    const prefix = `原材料 ${i + 1}　`
    if (!stock || !nameOK(stock.id) || ids.has(stock.id) || !['linear', 'sheet'].includes(stock.kind) ||
        typeof stock.allowRotation !== 'boolean' || (stock.kind === 'linear' && stock.allowRotation))
      return prefix + '規格の形式を確認してください。'
    ids.add(stock.id)
    if (stock.grainAxis !== undefined && (stock.kind !== 'sheet' || !['none', 'length', 'width'].includes(stock.grainAxis)))
      return prefix + '合板の木目方向を確認してください。'
    if (!nameOK(stock.name) || !nameOK(stock.materialId)) return prefix + '規格名と材種を入力してください。'
    if (![stock.length, stock.width, stock.thickness].every(n => Number.isFinite(n) && n > 0))
      return prefix + '長さ・幅・厚さに正の数を入力してください。'
    if (![stock.kerf, stock.trimStart, stock.trimEnd].every(nonNegative) || stock.trimStart + stock.trimEnd >= stock.length)
      return prefix + '切りしろと端部の切り落とし量を確認してください。'
    if (stock.quantity !== undefined && (!Number.isSafeInteger(stock.quantity) || stock.quantity < 1))
      return prefix + '数量は1以上の整数で入力してください。'
    if (stock.price !== undefined && !nonNegative(stock.price)) return prefix + '単価は0以上で入力してください。'
  }
  return ''
}

export function stockKind(role: Role) {
  return role === 'shelf' ? 'sheet' : 'linear'
}

export function groupCutList(parts: Part[], byRole = false) {
  const groups = new Map<string, Part[]>()
  for (const part of parts) {
    const { length, width, thickness } = part.cut
    const key = JSON.stringify([byRole ? part.role : stockKind(part.role), part.materialId, length, width, thickness])
    const group = groups.get(key)
    if (group) group.push(part)
    else groups.set(key, [part])
  }
  return [...groups.values()]
}
