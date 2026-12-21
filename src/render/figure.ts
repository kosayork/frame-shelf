import { PlaneGeometry, Vector3, type Object3D } from 'three'
import type { FrameConfig } from '../frame'
import personUrl from '../assets/scale-person.png'
import planUrl from '../assets/scale-person-top.svg'

export const figureHeight = 1700
export const figureUrls = [personUrl, planUrl]
// Original Digital Agency s_human22.png, measured from crown to soles.
const figureWidth = figureHeight * 1601 / 5005
const planDepth = figureWidth * 210 / 320

// The plane runs from the soles at floor level to the crown.
export function figureGeometry() {
  return new PlaneGeometry(figureWidth, figureHeight).translate(0, figureHeight / 2, 0)
}

// Follow the camera's azimuth only, so the world-space height stays fixed.
// Near vertical views use the plan illustration instead of an edge-on sheet.
export function poseFigure(mesh: Object3D, layout: FigureLayout, eye: Vector3) {
  const plan = Math.abs(eye.y) > .96
  const yaw = plan ? layout.yaw : Math.atan2(eye.x, eye.z)
  mesh.position.copy(layout.position)
  mesh.rotation.set(plan ? -Math.PI / 2 : 0, yaw, 0, 'YXZ')
  mesh.scale.y = plan ? planDepth / figureHeight : 1
  if (plan) {
    mesh.position.y += figureHeight
    mesh.translateY(-planDepth / 2)
  }
  return plan ? 1 : 0
}

// Use the back of the depth axis for a side elevation so the two profiles
// remain next to each other. The model itself always stays at the origin.
export function figureLayout(config: FrameConfig, sideView: boolean) {
  const { width, height, depth } = config
  const half = Math.ceil(figureWidth / 2), gap = 260
  const extra = gap + half * 2
  const bounds = {
    width: sideView ? Math.max(width, planDepth) : width + extra,
    height: Math.max(height, figureHeight),
    depth: sideView ? depth + extra : Math.max(depth, planDepth),
  }
  return {
    bounds,
    center: new Vector3(sideView ? 0 : extra / 2, (bounds.height - height) / 2, sideView ? -extra / 2 : 0),
    position: new Vector3(sideView ? 0 : width / 2 + gap + half, -height / 2, sideView ? -depth / 2 - gap - half : 0),
    yaw: sideView ? Math.PI / 2 : 0,
  }
}

export type FigureLayout = ReturnType<typeof figureLayout>
