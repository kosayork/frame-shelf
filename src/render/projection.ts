import { MathUtils, OrthographicCamera, PerspectiveCamera, Vector3 } from 'three'
import type { FrameConfig } from '../frame'

export type ShelfCamera = OrthographicCamera | PerspectiveCamera
export type ScreenSize = { width: number; height: number }

const verticalFov = 35

// Compute the limiting corner for each camera. A near corner takes more screen
// space in perspective, so matching the centre scale alone can crop the feet.
export function framing(config: FrameConfig, screen: ScreenSize, outward: Vector3, joint: boolean) {
  const { width: w, height: h } = screen
  const { width, height, depth, postSize, crossbarSize, railSize, railOverhang, crossbarOverhang, shelfThickness } = config
  const aspect = w / h
  const tan = Math.tan(MathUtils.degToRad(verticalFov / 2))
  const focal = h / (2 * tan)
  if (joint) {
    const span = Math.max(postSize * 8, crossbarSize * 7, railOverhang * 4, crossbarOverhang * 3, railSize * 6, shelfThickness * 5)
    const zoom = Math.min(w, h * .8) / span
    return { zoom, distance: focal / zoom, aspect }
  }

  const right = new Vector3().crossVectors(new Vector3(0, 1, 0), outward).normalize()
  const up = new Vector3().crossVectors(outward, right)
  const halfWidth = (w - Math.min(w * .23, 135)) / 2
  const halfHeight = (h - Math.min(h * .27, 178)) / 2
  let distance = 0
  let unitsPerPixel = 0
  for (const x of [-width / 2, width / 2]) {
    for (const y of [-height / 2, height / 2]) {
      for (const z of [-depth / 2, depth / 2]) {
        const corner = new Vector3(x, y, z)
        const ratio = Math.max(Math.abs(corner.dot(right)) / halfWidth, Math.abs(corner.dot(up)) / halfHeight)
        unitsPerPixel = Math.max(unitsPerPixel, ratio)
        distance = Math.max(distance, corner.dot(outward) + focal * ratio)
      }
    }
  }
  return { zoom: 1 / unitsPerPixel, distance, aspect }
}

export function positionCamera(camera: ShelfCamera, config: FrameConfig, size: ScreenSize,
  target: Vector3, outward: Vector3, joint: boolean, previous?: ShelfCamera) {
  const fit = framing(config, size, outward, joint)
  // Preserve the user's magnification relative to the fitted view in either direction.
  const scale = previous instanceof PerspectiveCamera ? fit.distance / previous.position.distanceTo(target)
    : previous ? previous.zoom / fit.zoom : 1
  const span = Math.max(config.width, config.height, config.depth)
  const maxScale = Math.max(12, 10 / fit.zoom)
  const distance = camera instanceof PerspectiveCamera ? fit.distance / scale : span * 3
  if (camera instanceof PerspectiveCamera) {
    camera.fov = verticalFov
    camera.aspect = fit.aspect
    camera.zoom = 1
  } else {
    camera.left = -size.width / 2
    camera.right = size.width / 2
    camera.top = size.height / 2
    camera.bottom = -size.height / 2
    camera.zoom = scale * fit.zoom
  }
  camera.position.copy(target).addScaledVector(outward, distance)
  // Keep depth precision at shelf-to-rail seams in the high-resolution PNG.
  camera.near = camera instanceof PerspectiveCamera ? Math.max(.1, fit.distance * .003) : .1
  camera.far = Math.max(span * 8, fit.distance * 7 + span)
  camera.lookAt(target)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return { minZoom: fit.zoom / 6, maxZoom: fit.zoom * maxScale,
    minDistance: camera instanceof PerspectiveCamera ? fit.distance / maxScale : 0,
    maxDistance: camera instanceof PerspectiveCamera ? fit.distance * 6 : Infinity }
}
