import { useEffect, useRef, useState } from 'react'
import { CheckCircle, Download, FolderOpen, Save, Trash2, Upload, X } from 'lucide-react'
import {
  defaultName, deleteProject, listProjects, loadProject, parseProject,
  saveDraft, saveProject, serialize, type Project,
} from './projects'

interface Props {
  project: Project
  valid: boolean
  startupError: string
  onOpen: (project: Project) => void
  onRename: (name: string) => void
}

function errorMessage(error: unknown) {
  if (error instanceof DOMException) return 'ブラウザの保存容量とサイトへのアクセス許可を確認してください。'
  return error instanceof Error ? error.message : '設計を読み書きできませんでした。'
}

export function ProjectControls({ project, valid, startupError, onOpen, onRename }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<'open' | 'save'>('save')
  const [names, setNames] = useState<string[]>([])
  const [title, setTitle] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [draftError, setDraftError] = useState(startupError)
  const { name, config } = project
  const target = title.trim()
  const exists = names.includes(target)
  const saving = mode === 'save'

  useEffect(() => {
    if (!valid || startupError) return
    try {
      saveDraft({ name, config })
      setDraftError('')
    } catch {
      setDraftError('下書きを自動保存できません。JSONで保存してください。')
    }
  }, [name, config, valid, startupError])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 2600)
    return () => window.clearTimeout(timer)
  }, [notice])

  function show(next: 'open' | 'save') {
    setMode(next)
    setTitle(name.trim() || defaultName)
    setError('')
    setNotice('')
    try {
      setNames(listProjects())
    } catch (e) {
      setNames([])
      setError(errorMessage(e))
    }
    dialog.current?.showModal()
    if (next === 'save') requestAnimationFrame(() => dialog.current?.querySelector<HTMLInputElement>('form input')?.select())
  }

  function done(message: string) {
    dialog.current?.close()
    setNotice(message)
  }

  function save() {
    if (!target || !valid) return
    try {
      saveProject({ name: target, config }, exists)
      onRename(target)
      done(`「${target}」を保存しました`)
    } catch (e) { setError(errorMessage(e)) }
  }

  function open(next: Project) {
    let saved = false
    try {
      saved = serialize(loadProject(name)) === serialize(project)
    } catch { /* An unnamed draft or an unavailable store still needs confirmation. */ }
    if (!saved && serialize(project) !== serialize(next) &&
      !window.confirm('現在の下書きが置き換わり、未保存の変更は失われます。開きますか？')) return
    onOpen(next)
    done(`「${next.name}」を開きました`)
  }

  function remove(item: string) {
    if (!window.confirm(`保存済みの「${item}」を削除しますか？`)) return
    try {
      deleteProject(item)
      setNames(listProjects())
      setError('')
    } catch (e) { setError(errorMessage(e)) }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([serialize({ name: target, config })], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = target + '.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function importFile(file: File) {
    try {
      setError('')
      const next = parseProject(await file.text())
      if (dialog.current?.open) open(next)
    } catch (e) { setError(errorMessage(e)) }
  }

  return <>
    <button className="file-button" aria-label="開く" title="保存した設計を開く" onClick={() => show('open')}>
      <FolderOpen/><span>開く</span>
    </button>
    <button className="file-button" aria-label="保存" title={valid ? '設計を保存' : '寸法を修正してください'}
      disabled={!valid} onClick={() => show('save')}><Save/><span>保存</span></button>
    {draftError && <div className="file-toast warning" role="alert">{draftError}</div>}
    {notice && <div className="file-toast" role="status"><CheckCircle size={16}/>{notice}</div>}

    <dialog ref={dialog} className="files" aria-labelledby="files-title">
      <h2 id="files-title">{saving ? <Save size={19}/> : <FolderOpen size={19}/>}
        {saving ? '設計を保存' : '設計を開く'}
        <button aria-label="閉じる" className="ml-auto" onClick={() => dialog.current?.close()}><X/></button>
      </h2>
      {saving ? <form onSubmit={e => { e.preventDefault(); save() }}>
        <label>設計名
          <input value={title} maxLength={40} onChange={e => setTitle(e.target.value)} required />
        </label>
        <p>{exists ? '同じ名前の設計があります。別の案として残すには、名前を変更してください。'
          : 'このブラウザに保存します。保存した設計は「開く」から呼び出せます。'}</p>
        <div className="file-actions">
          <button type="button" disabled={!target} onClick={download}><Download/>JSONで保存</button>
          <button className="primary" disabled={!target || !valid}><Save/>{exists ? '上書き保存' : '保存する'}</button>
        </div>
      </form> : <div className="library">
        <p>このブラウザに保存した設計</p>
        {names.length ? <ul>{names.map(item => <li key={item}>
          <button className="file-name" onClick={() => {
            try { open(loadProject(item)) } catch (e) { setError(errorMessage(e)) }
          }}><FolderOpen/>{item}</button>
          <button aria-label={item + 'を削除'} onClick={() => remove(item)}><Trash2/></button>
        </li>)}</ul> : <div className="no-files">保存した設計はまだありません</div>}
        <input hidden type="file" accept=".json,application/json" ref={picker} onChange={e => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void importFile(file)
        }}/>
        <div className="file-actions">
          <button onClick={() => picker.current?.click()}><Upload/>JSONを開く</button>
        </div>
      </div>}
      {error && <p className="file-error" role="alert">{error}</p>}
    </dialog>
  </>
}
