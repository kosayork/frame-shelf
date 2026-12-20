import { mm, type Part } from './frame'

export function cutSize({ cut }: Part) {
  return [cut.length, cut.width, cut.thickness].map(mm).join(' × ')
}
