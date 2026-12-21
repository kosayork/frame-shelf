import { defaultMaterials, materialsError } from './materials'
import { initial, validateConfig, type FrameConfig } from './frame'

export const defaultName = 'オープンシェルフ 01'
export type Project = { name: string; config: FrameConfig }
const schemaVersion = 3
const ruleVersion = 'frame-full-width-1'
const prefix = 'frame-shelf:project:'
const draftKey = 'frame-shelf:draft'
const keyOf = (name: string) => prefix + name.trim()

export function serialize({ name, config }: Project) {
  return JSON.stringify({ schemaVersion, ruleVersion, name: name.trim() || defaultName, config }, null, 2)
}

function decode(raw: string): Project {
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Error('JSONファイルを読み取れません。')
  }
  if (![1, 2, schemaVersion].includes(data?.schemaVersion) || data?.ruleVersion !== ruleVersion)
    throw new Error('このファイルの形式または棚の構造バージョンには対応していません。')
  const { name, config } = data
  if (typeof name !== 'string' || !name.trim() || name.length > 40 ||
      config?.structureType !== 'FRAME' || !Array.isArray(config.shelfLevels))
    throw new Error('設計名または棚の設定が正しくありません。')
  if (data.schemaVersion === 1) config.materials = defaultMaterials
  // Older designs filled the entire opening. Preserve their cut dimensions.
  if (data.schemaVersion < 3) config.shelfClearance = 0
  const invalidMaterial = materialsError(config.materials)
  if (invalidMaterial) throw new Error(invalidMaterial)
  // Open previously valid oversize designs so the user can correct them in settings.
  const [error] = validateConfig(config, { allowOversize: true }).errors
  if (error) throw new Error(error.message)
  return { name: name.trim(), config: Object.fromEntries(
    Object.keys(initial).map(key => [key, config[key]])
  ) as FrameConfig }
}

export function parseProject(raw: string): Project {
  const project = decode(raw)
  const { config } = project
  // Guard against enormous allocations before generating any meshes from external data.
  const posts = 2 * (config.bays + 1)
  if (posts + (posts + 3) * config.shelfLevels.length > 5000)
    throw new Error('部材が5,000点を超える設計は読み込めません。')
  return project
}

export function readDraft() {
  try {
    const raw = localStorage.getItem(draftKey)
    if (raw) return { ...decode(raw), error: '' }
  } catch {
    return { name: defaultName, config: initial, error: '前回の作業を復元できません。下書きの自動保存を停止しています。' }
  }
  return { name: defaultName, config: initial, error: '' }
}

export function saveDraft(project: Project) {
  localStorage.setItem(draftKey, serialize(project))
}

export function listProjects() {
  const names: string[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key?.startsWith(prefix)) names.push(key.slice(prefix.length))
  }
  return names.sort((a, b) => a.localeCompare(b, 'ja', { numeric: true }))
}

export function loadProject(name: string) {
  const raw = localStorage.getItem(keyOf(name))
  if (!raw) throw new Error('保存した設計が見つかりません。')
  return decode(raw)
}

export function saveProject(project: Project, overwrite: boolean) {
  const key = keyOf(project.name)
  if (!overwrite && localStorage.getItem(key) !== null)
    throw new Error('同じ名前の設計があります。名前を変えて保存してください。')
  localStorage.setItem(key, serialize(project))
}

export function deleteProject(name: string) {
  localStorage.removeItem(keyOf(name))
}
