import type { FrameConfig, Part } from '../frame'

// Both the interactive view and the offline pass use the same centred, right-handed world.
export function centerOf({ origin, size }: Part, { width, height, depth }: FrameConfig): [number, number, number] {
  return [origin.x + (size.x - width) / 2, origin.y + (size.y - height) / 2, (depth - size.z) / 2 - origin.z]
}

export function imageSize(width: number, height: number, limit: number) {
  const scale = Math.min(2400, limit) / Math.max(width, height)
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))] as const
}

export function imageName(name: string, joint: boolean) {
  return (name.trim().replace(/[\\/:*?"<>|]/g, '_') || 'Frame Shelf') + (joint ? '_接合部' : '') + '.png'
}
