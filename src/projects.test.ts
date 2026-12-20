import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildFrame, initial } from './frame'
import {
  deleteProject, listProjects, loadProject, parseProject, readDraft,
  saveDraft, saveProject, serialize,
} from './projects'

const shelf = {
  name: 'リビングの本棚',
  config: {
    ...initial, width: 1800, height: 1100, depth: 300, bays: 3, postSize: 30,
    railSize: 30, crossbarSize: 30, shelfThickness: 12, shelfLevels: [150, 450, 750, 1050],
  },
}

describe('設計の保存', () => {
  const items = new Map<string, string>()
  beforeEach(() => {
    items.clear()
    vi.stubGlobal('localStorage', {
      get length() { return items.size },
      key: (n: number) => [...items.keys()][n] ?? null,
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => items.set(k, v),
      removeItem: (k: string) => items.delete(k),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('JSONから復元すると設定と全部材の寸法・番号が一致する', () => {
    const project = parseProject(serialize(shelf))
    expect(project).toEqual(shelf)
    const frame = buildFrame(project.config)
    expect(frame.parts).toHaveLength(52)
    expect(frame.parts).toEqual(buildFrame(shelf.config).parts)
  })

  it('旧版の棚板は内寸と同じ奥行きで復元し、変更後は新しい隙間を保存する', () => {
    const data = JSON.parse(serialize(shelf))
    data.schemaVersion = 2
    delete data.config.shelfClearance
    const project = parseProject(JSON.stringify(data))
    expect(project.config.shelfClearance).toBe(0)
    expect(buildFrame(project.config).parts.find(p => p.id === 'S01')?.cut.width).toBe(180)
    project.config.shelfClearance = 1.5
    saveProject(project, false)
    expect(loadProject(project.name)).toEqual(project)
    expect(parseProject(serialize(project))).toEqual(project)
  })

  it('下書きの自動保存と名前付き保存は独立する', () => {
    expect(readDraft().config).toEqual(initial)
    saveProject(shelf, false)
    const edit = { ...shelf, config: { ...shelf.config, width: 1850.25 } }
    saveDraft(edit)
    expect(readDraft()).toEqual({ ...edit, error: '' })
    expect(loadProject(shelf.name)).toEqual(shelf)
    expect(() => saveProject(edit, false)).toThrow('同じ名前')
    saveProject(edit, true)
    expect(loadProject(shelf.name)).toEqual(edit)
  })

  it('別名保存と削除は他の設計や下書きに影響しない', () => {
    items.set('unrelated', 'keep')
    saveProject(shelf, false)
    saveDraft(shelf)
    saveProject({ ...shelf, name: '別の案' }, false)
    expect(listProjects()).toHaveLength(2)
    deleteProject('別の案')
    expect(listProjects()).toEqual([shelf.name])
    expect(readDraft().config).toEqual(shelf.config)
    expect(items.get('unrelated')).toBe('keep')
  })

  it('壊れた下書きは自動で上書きしない', () => {
    saveDraft(shelf)
    const [key] = items.keys()
    items.set(key, '{')
    expect(readDraft().error).toBeTruthy()
    expect(items.get(key)).toBe('{')
  })

  it('不正なJSON、未対応バージョン、不正寸法、過大な部材数を拒否する', () => {
    const json = JSON.parse(serialize(shelf))
    expect(() => parseProject('not JSON')).toThrow()
    for (const changes of [
      { schemaVersion: 4 }, { ruleVersion: 'old' }, { name: '' }, { config: null },
      { config: { ...shelf.config, shelfClearance: undefined } },
      { config: { ...shelf.config, width: 10 } },
      { config: { ...shelf.config, shelfLevels: [250, 200] } },
      { config: { ...shelf.config, width: 1000000, bays: 10000 } },
    ]) expect(() => parseProject(JSON.stringify({ ...json, ...changes }))).toThrow()
  })
})
