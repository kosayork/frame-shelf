import { Box3, Mesh, OrthographicCamera, PerspectiveCamera, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { initial } from '../frame'
import { figureGeometry, figureLayout, poseFigure } from './figure'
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
    const layout = figureLayout(config, side)
    const { center, bounds } = layout
    const shelf = new Box3().setFromCenterAndSize(new Vector3(), new Vector3(config.width, config.height, config.depth))
    const camera = new PerspectiveCamera()
    const direction = side ? new Vector3(1, 0, 0) : new Vector3(.59, .47, 1).normalize()
    const mesh = new Mesh(geometry)
    poseFigure(mesh, layout, direction)
    const person = new Box3().setFromObject(mesh)
    expect(person.min.y).toBe(shelf.min.y)
    expect(person.intersectsBox(shelf)).toBe(false)
    positionCamera(camera, { ...config, ...bounds }, { width: 390, height: 460 }, center, direction, false)
    for (const box of [shelf, person]) {
      const projected = box.clone().applyMatrix4(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse))
      expect(projected.min.x).toBeGreaterThan(-1)
      expect(projected.min.y).toBeGreaterThan(-1)
      expect(projected.max.x).toBeLessThan(1)
      expect(projected.max.y).toBeLessThan(1)
    }
  }
})

it('回転中も線画の正面がカメラを向き、頭頂と靴底の高さは一定', () => {
  const layout = figureLayout(initial, false)
  const mesh = new Mesh(geometry)
  for (const eye of [new Vector3(-1, .6, -1), new Vector3(1, .2, 0)]) {
    expect(poseFigure(mesh, layout, eye.normalize())).toBe(0)
    const face = mesh.getWorldDirection(new Vector3())
    expect(face.dot(eye.setY(0).normalize())).toBeCloseTo(1)
    const box = new Box3().setFromObject(mesh)
    expect(box.min.y).toBe(layout.position.y)
    expect(box.max.y - box.min.y).toBe(1700)
  }
})

it('上面図は人物の位置を中心に広がり、正面に戻すと元の形状に戻る', () => {
  const layout = figureLayout(initial, true)
  const mesh = new Mesh(geometry)
  const front = new Vector3(1, 0, 0)
  poseFigure(mesh, layout, front)
  const original = new Box3().setFromObject(mesh)
  expect(poseFigure(mesh, layout, new Vector3(0, 1, 0))).toBe(1)
  const plan = new Box3().setFromObject(mesh)
  expect(plan.getCenter(new Vector3()).z).toBeCloseTo(layout.position.z)
  expect(plan.max.z).toBeLessThan(-initial.depth / 2)
  expect(plan.max.x - plan.min.x).toBeGreaterThan(0)
  expect(plan.max.y - plan.min.y).toBeCloseTo(0)
  expect(poseFigure(mesh, layout, front)).toBe(0)
  expect(new Box3().setFromObject(mesh)).toEqual(original)
})
