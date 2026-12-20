import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import type { FrameConfig } from '../frame'

export const figureHeight = 1700
export const silhouetteColor = '#637176'

// The reference is a slim clothed adult in a relaxed stance. Each horizontal
// section describes height, centre X/Z and radii in mm. The soles are at y=0.
type Section = [y: number, x: number, z: number, rx: number, rz: number]

export function figureGeometry() {
  const vertices: number[] = []
  const triangles: number[] = []
  const segments = 32
  function loft(profile: Section[], side = 1) {
    const base = vertices.length / 3
    profile.forEach(([y, x, z, rx, rz], row) => {
      for (let i = 0; i < segments; i++) {
        const angle = 2 * Math.PI * i / segments
        const widthScale = y < 850 ? .96 : y > 1450 ? 1 : .94
        vertices.push((side * x + rx * Math.cos(angle)) * widthScale, y, z + rz * Math.sin(angle))
        if (row === 0) continue
        const start = base + (row - 1) * segments
        const a = start + i, b = start + (i + 1) % segments
        triangles.push(a, a + segments, b, b, a + segments, b + segments)
      }
    })
    const top = base + (profile.length - 1) * segments
    for (let i = 1; i < segments - 1; i++) {
      triangles.push(base, base + i, base + i + 1, top, top + i + 1, top + i)
    }
  }

  // Torso, shoulders and neck
  loft([
    [790, 0, -16, 85, 70], [830, 0, -14, 148, 104], [900, 0, -8, 163, 109],
    [931, 0, -3, 160, 103], [934, 0, -3, 169, 110], [984, 0, 0, 158, 104],
    [1050, 1, 0, 147, 97], [1160, 3, 0, 161, 103], [1250, 4, 0, 181, 115],
    [1325, 4, -6, 191, 109], [1375, 4, -9, 201, 97], [1404, 4, -8, 178, 83],
    [1430, 3, -6, 91, 68], [1445, 2, -4, 65, 62], [1473, 1, -3, 59, 58],
    [1535, 0, 4, 57, 59],
  ])
  // Chin, jaw, forehead and short hair
  loft([
    [1474, 0, 71, 20, 25], [1488, 0, 56, 45, 49], [1515, 0, 29, 62, 76],
    [1548, 0, 15, 73, 92], [1585, 0, 11, 77, 97], [1626, 0, 7, 80, 99],
    [1657, -1, 8, 73, 92], [1678, -4, 14, 61, 78], [1694, -7, 19, 39, 51],
    [1700, -11, 20, 14, 19],
  ])
  loft([[1539, 0, 102, 9, 5], [1549, 0, 109, 13, 19], [1590, 0, 102, 8, 6]])
  for (const side of [-1, 1]) {
    loft([[1528, 72, 5, 3, 7], [1553, 76, 4, 10, 17], [1582, 74, 1, 5, 10]], side)
    // Short sleeves and arms
    loft([
      [1204, 213, -9, 56, 64], [1280, 204, -14, 55, 70],
      [1346, 189, -16, 56, 76], [1380, 176, -14, 51, 67],
      [1403, 158, -11, 41, 45], [1411, 138, -9, 27, 31],
    ], side)
    loft([
      [803, 246, 47, 23, 29], [854, 250, 33, 26, 32], [946, 246, 3, 35, 42],
      [1030, 239, -20, 40, 46], [1084, 233, -26, 39, 44], [1136, 226, -21, 44, 48],
      [1222, 211, -10, 47, 57], [1274, 202, -12, 45, 57],
    ], side)
    loft([
      [666, 234, 80, 8, 13], [686, 241, 76, 17, 28], [740, 248, 64, 23, 43],
      [778, 248, 57, 25, 45], [827, 246, 41, 21, 31],
    ], side)
    loft([[727, 224, 107, 7, 8], [754, 227, 99, 14, 14], [793, 239, 78, 13, 15]], side)
    // Trousers and shoes, one foot a little forward
    const step = side * 22
    loft([
      [68, 132, step - 11, 47, 55], [110, 133, step - 10, 49, 55],
      [160, 128, step - 14, 45, 52], [314, 119, step - 16, 60, 70],
      [382, 113, step - 6, 57, 67], [460, 107, step + 12, 56, 66],
      [505, 106, step + 9, 61, 70], [652, 97, step * .5, 72, 87],
      [758, 87, -7, 79, 100], [824, 80, -11, 82, 105], [921, 74, -10, 77, 91],
    ], side)
    loft([
      [0, 150, step + 47, 51, 130], [13, 150, step + 47, 55, 133],
      [38, 149, step + 43, 55, 129], [55, 145, step + 28, 52, 112],
      [78, 135, step - 2, 48, 75], [114, 132, step - 10, 43, 48],
    ], side)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setIndex(triangles)
  return geometry
}

// Use the back of the depth axis for a side elevation so the two profiles
// remain next to each other. The model itself always stays at the origin.
export function figureLayout(config: FrameConfig, sideView: boolean) {
  const { width, height, depth } = config
  const half = 290, gap = 260
  const extra = gap + half * 2
  const bounds = {
    width: sideView ? Math.max(width, 410) : width + extra,
    height: Math.max(height, figureHeight),
    depth: sideView ? depth + extra : Math.max(depth, 410),
  }
  return {
    bounds,
    center: new Vector3(sideView ? 0 : extra / 2, (bounds.height - height) / 2, sideView ? -extra / 2 : 0),
    position: new Vector3(sideView ? 0 : width / 2 + gap + half, -height / 2, sideView ? -depth / 2 - gap - half : 0),
    yaw: sideView ? Math.PI / 2 : 0,
  }
}

export type FigureLayout = ReturnType<typeof figureLayout>
