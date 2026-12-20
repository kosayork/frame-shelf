import { useFrame } from '@react-three/fiber'
import { Vector3 } from 'three'
import { mm, type FrameConfig } from './frame'
import type { RefObject } from 'react'

type Point = { x: number; y: number }
type Overlay = RefObject<SVGSVGElement | null>
const translate = (p: Point) => `translate(${p.x},${p.y})`

export function Guides({ config }: { config: FrameConfig }) {
  return <>
    {[config.width, config.height, config.depth].map((n, i) =>
      <g key={i} className="measure">
        <path stroke="currentColor" strokeWidth="1" fill="none" />
        <g>
          <rect x={-36} y={-11} width={72} height={22} rx="5" fill="#f8faf9" />
          <text textAnchor="middle" y="4" fill="currentColor">{mm(n)} mm</text>
        </g>
      </g>
    )}
    <g className="axis">
      {['#d56759', '#439874', '#5087cf'].map((color, i) =>
        <g key={color}>
          <path stroke={color} strokeWidth={2} />
          <text fill={color} fontWeight="700" textAnchor="middle" y="4">{'XYZ'[i]}</text>
        </g>)}
      <circle r="3.5" fill="#78818a" />
    </g>
  </>
}

// The annotation layer follows the camera, with fixed pixel offsets and text size.
export function ProjectGuides({ overlay, config }: { overlay: Overlay; config: FrameConfig }) {
  const { width: w, height: h, depth: d } = config
  useFrame(({ camera, size }) => {
    if (!overlay.current) return
    camera.updateMatrixWorld()
    function project(x: number, y: number, z: number) {
      const pos = new Vector3(x - w / 2, y - h / 2, d / 2 - z).project(camera)
      return { visible: pos.z >= -1 && pos.z <= 1, x: (1 + pos.x) * size.width / 2, y: (1 - pos.y) * size.height / 2 }
    }
    const axis = overlay.current.querySelector<SVGGElement>('.axis')!
    axis.setAttribute('transform', translate({ x: 47, y: size.height - 49 }))
    // Orientation only, independent of the view's focal length and distance.
    const m = camera.matrixWorldInverse.elements
    ;[0, 4, 8].forEach((offset, i) => {
      const sign = i === 2 ? -1 : 1
      const dx = m[offset] * sign, dy = -m[offset + 1] * sign
      const el = axis.children[i]
      el.children[0].setAttribute('d', `M0 0 L${dx * 24} ${dy * 24}`)
      el.children[1].setAttribute('transform', translate({ x: dx * 36, y: dy * 36 }))
    })
    const forward = camera.getWorldDirection(new Vector3())
    const front = forward.z <= 0 ? 0 : d, side = forward.x <= 0 ? w : 0
    const left = forward.z <= 0 ? 0 : w
    const center = project(w / 2, h / 2, d / 2)
    const lines = [
      [project(0, 0, front), project(w, 0, front)],
      [project(left, 0, left !== side ? front : d - front), project(left, h, left !== side ? front : d - front)],
      [project(side, 0, 0), project(side, 0, d)],
    ]
    overlay.current.querySelectorAll<SVGGElement>('.measure').forEach((el, i) => {
      const [a, b] = lines[i]
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      const visible = a.visible && b.visible && length >= 28
      el.style.visibility = visible ? '' : 'hidden'
      if (!visible) return
      let angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI
      if (angle > 90) angle -= 180
      if (angle < -90) angle += 180
      const rad = angle * Math.PI / 180
      const sign = (y - center.y) * Math.cos(rad) - (x - center.x) * Math.sin(rad) > 0 ? 1 : -1
      const m = length / 2, offset = sign * (size.width < 500 ? 24 : 37)
      el.setAttribute('transform', `translate(${x},${y}) rotate(${angle})`)
      el.children[0].setAttribute('d', `M${-m} ${sign*5} V${offset+sign*7} M${m} ${sign*5} V${offset+sign*7}
        M${-m-4} ${offset} H${m+4} M${-m-3} ${offset+3} l6 -6 M${m-3} ${offset+3} l6 -6`)
      const labelOffset = length < 84 ? offset + sign * 14 : offset
      el.children[1].setAttribute('transform', `translate(0,${labelOffset})`)
    })
  })
  return null
}
