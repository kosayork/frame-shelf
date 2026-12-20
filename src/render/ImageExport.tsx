import { useEffect, useState, type RefObject } from 'react'
import { ImageDown, LoaderCircle } from 'lucide-react'
import type { WebGLRenderer } from 'three'
import type { FrameConfig, Part } from '../frame'
import type { FigureLayout } from './figure'
import type { ShelfCamera } from './projection'
import { imageName } from './layout'

export type Preview = { camera: ShelfCamera; gl: WebGLRenderer }

interface Props {
  preview: RefObject<Preview | null>
  name: string
  config: FrameConfig
  parts: Part[]
  joint: boolean
  figure: FigureLayout | null
}

export function ImageExport({ preview, name, config, parts, joint, figure }: Props) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 3800)
    return () => clearTimeout(timer)
  }, [message])

  async function download() {
    if (busy) return
    if (!preview.current) {
      setMessage('3Dプレビューの準備ができてからお試しください。')
      return
    }
    const { gl, camera } = preview.current
    const shot = camera.clone()
    setBusy(true)
    setMessage('')
    try {
      const { renderStudio } = await import('./studio')
      const blob = await renderStudio(gl, shot, config, parts, figure)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = imageName(name, joint)
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 30000)
      setMessage('PNG画像を書き出しました')
    } catch (error) {
      console.error(error)
      setMessage('画像を書き出せませんでした。もう一度お試しください。')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <button className="floating view-title export-image" disabled={busy} onClick={download}
      title="現在の視点で木目と影を描画し、PNGで保存" aria-label="画像を書き出す" aria-busy={busy}>
      {busy ? <LoaderCircle size={17} className="animate-spin"/> : <ImageDown size={17}/>}
      <span>{busy ? '描画中…' : '画像を書き出す'}</span>
    </button>
    {message && <div className="file-toast" role="status">{message}</div>}
  </>
}
