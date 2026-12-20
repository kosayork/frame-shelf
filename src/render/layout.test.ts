import { describe, expect, it } from 'vitest'
import { generateFrameParts, initial } from '../frame'
import { centerOf, imageName, imageSize } from './layout'

describe('画像の書き出し', () => {
  it('部材の中心をプレビューと同じ座標系に置き、手前を正のZにする', () => {
    const parts = generateFrameParts(initial)
    const center = (id: string) => centerOf(parts.find(p => p.id === id)!, initial)
    expect(center('P01-F')).toEqual([-510, 0, 125])
    expect(center('P03-B')).toEqual([510, 0, -125])
    expect(center('S01')).toEqual([0, -659, 0])
  })
  it('横長でも縦長でも縦横比を保ち、端末の上限を超えない', () => {
    expect(imageSize(1017, 976, 8192)).toEqual([2400, 2303])
    expect(imageSize(600, 800, 4096)).toEqual([1800, 2400])
    expect(imageSize(900, 900, 2048)).toEqual([2048, 2048])
  })
  it('設計名をファイル名に使い、接合部の画像を区別する', () => {
    expect(imageName(' リビング/本棚 ', false)).toBe('リビング_本棚.png')
    expect(imageName('棚 A', true)).toBe('棚 A_接合部.png')
    expect(imageName('', false)).toBe('Frame Shelf.png')
  })
})
