import { expect, it } from 'vitest'
import { OrthographicCamera, PerspectiveCamera, Vector3 } from 'three'
import { initial } from '../frame'
import { positionCamera } from './projection'

const direction = new Vector3(.59, .47, 1).normalize()
const screen = { width: 800, height: 890 }

it('平行投影では前後は同じサイズ、透視投影では手前が大きい', () => {
  const widths = [new OrthographicCamera(), new PerspectiveCamera()].map(camera => {
    positionCamera(camera, initial, screen, new Vector3(), new Vector3(0, 0, 1), false)
    return [150, -150].map(z => new Vector3(300, 0, z).project(camera).x)
  })
  expect(widths[0][0]).toBeCloseTo(widths[0][1])
  expect(widths[1][0]).toBeGreaterThan(widths[1][1])
})

it.each([screen, { width: 360, height: 550 }, { width: 1024, height: 520 }])(
  '透視投影で外寸の8頂点が収まる（$width × $height）', size => {
    const camera = new PerspectiveCamera()
    positionCamera(camera, initial, size, new Vector3(), direction, false)
    for (const x of [-600, 600]) for (const y of [-900, 900]) for (const z of [-175, 175]) {
      const point = new Vector3(x, y, z).project(camera)
      expect(Math.abs(point.x)).toBeLessThan(1)
      expect(Math.abs(point.y)).toBeLessThan(1)
      expect(Math.abs(point.z)).toBeLessThan(1)
    }
  })

it.each([true, false])('回転・移動・拡大後に投影を往復しても元の構図に戻る（接合部 %s）', joint => {
  const target = new Vector3(155, -68, 13)
  const first = new OrthographicCamera()
  const second = new PerspectiveCamera()
  const last = new OrthographicCamera()
  positionCamera(first, initial, screen, target, direction, joint)
  first.zoom *= 1.3
  first.updateProjectionMatrix()
  positionCamera(second, initial, screen, target, direction, joint, first)
  expect(target.clone().project(second).x).toBeCloseTo(0)
  expect(second.getWorldDirection(new Vector3()).dot(direction)).toBeCloseTo(-1)
  positionCamera(last, initial, screen, target, direction, joint, second)
  expect(last.zoom).toBeCloseTo(first.zoom)
  expect(last.position.distanceTo(first.position)).toBeCloseTo(0)
})
