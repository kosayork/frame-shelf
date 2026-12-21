import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Download, ImageDown, ImageIcon, LoaderCircle, Scan, X, ZoomIn } from 'lucide-react'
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

type Capture = { filename: string; description: string; render: () => Promise<Blob> }
type Picture = { url: string; width: number; height: number }

function ExportPreview({ capture, close }: { capture: Capture; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const [picture, setPicture] = useState<Picture | null>(null)
  const [failed, setFailed] = useState(false)
  const [zoom, setZoom] = useState(false)

  useLayoutEffect(() => { dialog.current?.showModal() }, [])
  useEffect(() => {
    let disposed = false
    let url: string | undefined
    async function prepare() {
      try {
        const blob = await capture.render()
        if (disposed) return
        url = URL.createObjectURL(blob)
        const img = new Image()
        img.src = url
        await img.decode()
        if (!disposed) setPicture({ url, width: img.naturalWidth, height: img.naturalHeight })
      } catch (error) {
        if (disposed) return
        console.error(error)
        setFailed(true)
      }
    }
    prepare()
    return () => {
      disposed = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [capture])

  useLayoutEffect(() => {
    const area = viewport.current
    if (area && zoom) {
      area.scrollLeft = (area.scrollWidth - area.clientWidth) / 2
      area.scrollTop = (area.scrollHeight - area.clientHeight) / 2
    }
  }, [zoom])

  const dismiss = () => dialog.current?.close()
  return <dialog className="files image-preview" aria-label="書き出しプレビュー" ref={dialog} onClose={close}>
    <h2><ImageIcon size={18}/>書き出しプレビュー
      <button type="button" aria-label="閉じる" className="ml-auto" onClick={dismiss}><X size={19}/></button>
    </h2>
    <div className="image-stage" ref={viewport} aria-busy={!picture && !failed}
      onPointerDown={e => {
        if (zoom && e.pointerType === 'mouse' && e.button === 0) e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={e => {
        if (e.pointerType === 'mouse' && e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.scrollBy(-e.movementX, -e.movementY)
        }
      }}>
      {picture ? <img className={zoom ? 'actual-size' : ''} src={picture.url} draggable={false} alt={capture.description} />
        : failed ? <p role="alert">画像を作成できませんでした。3Dに戻ってもう一度お試しください。</p>
        : <p role="status"><LoaderCircle size={20} className="animate-spin"/>木目と影を描画しています…</p>}
    </div>
    <div className="image-controls">
      <div className="image-info">
        <strong title={capture.filename}>{capture.filename}</strong>
        {picture && <span>{picture.width} × {picture.height} px</span>}
      </div>
      {picture && <button type="button" className="image-zoom" onClick={() => setZoom(!zoom)}>
        {zoom ? <><Scan size={16}/>全体表示</> : <><ZoomIn size={16}/>原寸表示</>}
      </button>}
      <div className="file-actions">
        <button type="button" onClick={dismiss}>3Dに戻る</button>
        {picture ? <a download={capture.filename} href={picture.url}><Download size={16}/>PNGを保存</a>
          : <button disabled><Download size={16}/>PNGを保存</button>}
      </div>
    </div>
  </dialog>
}

export function ImageExport({ preview, name, config, parts, joint, figure }: Props) {
  const [capture, setCapture] = useState<Capture | null>(null)
  function open() {
    const current = preview.current
    const camera = current?.camera.clone()
    setCapture({
      filename: imageName(name, joint),
      description: figure ? '木目と影を反映した棚と、隣に立つ身長170 cmの比較用人物' : '木目と影を反映した完成イメージ',
      async render() {
        if (!current || !camera) throw new Error('3Dプレビューの準備ができていません')
        const { renderStudio } = await import('./studio')
        return renderStudio(current.gl, camera, config, parts, figure)
      },
    })
  }
  return <>
    <button className="floating view-title export-image" onClick={open}
      title="木目と影をプレビューしてPNGで保存" aria-label="画像を書き出す" aria-haspopup="dialog">
      <ImageDown size={17}/><span>画像を書き出す</span>
    </button>
    {capture && <ExportPreview capture={capture} close={() => setCapture(null)} />}
  </>
}
