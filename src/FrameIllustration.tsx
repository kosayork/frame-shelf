import { wood } from './finish'
import type { Part } from './frame'

// Fixed orthographic view from the front right, independent of WebGL and the editor.
// Slice the long members at changes in X so a post can be in front of the shelves
// but behind the outer crossbar. Draw left to right, rear to front, bottom to top.
export function FrameIllustration({ parts, added }: { parts: Part[]; added?: Set<Part> }) {
  const edges = [...new Set(parts.flatMap(p => [p.origin.x, p.origin.x + p.size.x]))].sort((a,b) => a-b)
  const cos = Math.cos(.51), sin = Math.sin(.51)
  const point = (x: number, y: number, z: number) =>
    [cos*x + sin*z, Math.sin(.34)*(sin*x - cos*z) - Math.cos(.34)*y]
  const top = Math.max(...parts.map(p => p.origin.y + p.size.y))
  const depth = Math.max(...parts.map(p => p.origin.z + p.size.z))
  const max = edges.at(-1)!
  const minX = point(edges[0],0,0)[0], minY = point(edges[0],top,depth)[1]
  const width = point(max,0,depth)[0] - minX, height = point(max,0,0)[1] - minY
  const pad = Math.max(width,height)*.024
  const order = (p: Part) => p.role !== 'post' ? p.origin.y : p.origin.z < depth/2 ? Infinity : -Infinity
  const sorted = [...parts].sort((a,b) => order(a) - order(b) || b.origin.z - a.origin.z)
  return <svg className="iso" role="img" aria-label={added ? '工程の配置図' : '3D完成イメージ'}
    viewBox={[minX-pad,minY-pad,width+2*pad,height+2*pad].join(' ')}>
    {edges.slice(1).map((right,i) => {
      const left = edges[i]
      const mid = (left+right)/2
      return sorted.filter(p => p.origin.x <= mid && p.origin.x+p.size.x > mid).map(p => {
        const { y,z } = p.origin, upper = y+p.size.y, rear = z+p.size.z
        const a = point(left,upper,z), b = point(right,upper,z), c = point(right,y,z)
        const d = point(right,upper,rear)
        const fill = added?.has(p) ? '#efa333' : wood[p.role]
        const front = [a,b,c,point(left,y,z)].join(' ')
        const side = [b,d,point(right,y,rear),c].join(' ')
        return <g key={p.id+'-'+i} fill={fill} stroke={fill} strokeWidth=".35" vectorEffect="non-scaling-stroke">
          <polygon points={[a,b,d,point(left,upper,rear)].join(' ')}/>
          <polygon points={front}/><polygon points={front} stroke="none" fill="#814216" opacity=".24"/>
          {right === p.origin.x+p.size.x && <>
            <polygon points={side}/><polygon points={side} stroke="none" fill="#51290e" opacity=".48"/>
          </>}
        </g>
      })
    })}
  </svg>
}
