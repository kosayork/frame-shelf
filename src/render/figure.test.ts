import { Box3, OrthographicCamera, PerspectiveCamera, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { initial } from '../frame'
import { figureGeometry, figureLayout } from './figure'
import { positionCamera } from './projection'

const geometry = figureGeometry()
geometry.computeBoundingBox()

it('人物は靴底から頭頂まで1700 mmで、正面の平行投影では棚と同縮尺', () => {
  const config = { ...initial, height: 1100, width: 1800 }
  const { center, position, bounds } = figureLayout(config, false)
  const box = geometry.boundingBox!.clone().translate(position)
  expect(box.min.y).toBe(-550)
  expect(box.max.y - box.min.y).toBe(1700)
  expect(box.max.y - config.height / 2).toBe(600)
  expect(box.min.x).toBeGreaterThan(config.width / 2)
  const camera = new OrthographicCamera()
  positionCamera(camera, { ...config, ...bounds }, { width: 799, height: 586 }, center, new Vector3(0, 0, 1), false)
  const y = (level: number) => new Vector3(0, level, 0).project(camera).y
  expect((y(box.max.y) - y(box.min.y)) / (y(550) - y(-550))).toBeCloseTo(1700 / 1100)
})

it.each([true, false])('棚と全身が透視投影に収まり、床を共有する（側面 %s）', side => {
  for (const config of [initial, { ...initial, width: 630, height: 700, depth: 240 }]) {
    const { center, position, yaw, bounds } = figureLayout(config, side)
    const shelf = new Box3().setFromCenterAndSize(new Vector3(), new Vector3(config.width, config.height, config.depth))
    const person = geometry.clone().rotateY(yaw).translate(position.x, position.y, position.z)
    person.computeBoundingBox()
    expect(person.boundingBox!.min.y).toBe(shelf.min.y)
    expect(person.boundingBox!.intersectsBox(shelf)).toBe(false)
    const camera = new PerspectiveCamera()
    const direction = side ? new Vector3(1, 0, 0) : new Vector3(.59, .47, 1).normalize()
    positionCamera(camera, { ...config, ...bounds }, { width: 390, height: 460 }, center, direction, false)
    for (const box of [shelf, person.boundingBox!]) {
      const projected = box.clone().applyMatrix4(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse))
      expect(projected.min.x).toBeGreaterThan(-1)
      expect(projected.min.y).toBeGreaterThan(-1)
      expect(projected.max.x).toBeLessThan(1)
      expect(projected.max.y).toBeLessThan(1)
    }
  }
})
