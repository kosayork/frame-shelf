import {
  Color, DataTexture, FloatType, Mesh, MeshBasicMaterial, PlaneGeometry, RepeatWrapping, RGBAFormat, Scene,
  ShaderMaterial, TextureLoader, Vector2, Vector3, WebGLRenderTarget,
  PerspectiveCamera, type WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { FrameConfig, Part } from '../frame'
import grainUrl from '../assets/white_oak_veneer_diff_2k.jpg'
import fragmentShader from './studio.frag.glsl?raw'
import type { ShelfCamera } from './projection'
import { figureGeometry, figureUrls, poseFigure, type FigureLayout } from './figure'
import { centerOf, imageSize } from './layout'

const vertexShader = `
  varying vec3 worldPoint, localPoint, surfaceNormal;
  void main() {
    localPoint = position;
    worldPoint = (modelMatrix * vec4(position, 1.)).xyz;
    surfaceNormal = mat3(modelMatrix) * normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`

const surfaces = { post: 1, crossbar: 2, rail: 3, shelf: 4 }

function encodePng(pixels: Uint8Array, width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(width, height)
  // WebGL reads from the lower left, PNG scanlines start at the top.
  const stride = width * 4
  for (let y = 0; y < height; y++) {
    const offset = (height - 1 - y) * stride
    image.data.set(pixels.subarray(offset, offset + stride), y * stride)
  }
  ctx.putImageData(image, 0, 0)
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG encoding failed')), 'image/png'))
}

export async function renderStudio(gl: WebGLRenderer, camera: ShelfCamera, config: FrameConfig, parts: Part[], figure: FigureLayout | null) {
  const aspect = camera instanceof PerspectiveCamera ? camera.aspect : (camera.right - camera.left) / (camera.top - camera.bottom)
  const [width, height] = imageSize(aspect, 1, gl.capabilities.maxTextureSize)
  const { width: w, height: h, depth: d } = config
  const bounds = figure?.bounds ?? config
  const span = Math.max(bounds.width, bounds.height, bounds.depth)
  const eye = camera.getWorldDirection(new Vector3()).negate()
  // Keep the backdrop behind the shelf even for a view from the rear or the side.
  const wallNormal = Math.abs(eye.z) > .18 || Math.abs(eye.x) < .18
    ? new Vector3(0, 0, Math.sign(eye.z) || 1)
    : new Vector3(Math.sign(eye.x), 0, 0)
  const wallDistance = Math.max((wallNormal.x ? w : d) * .5 + Math.min(95, span * .05),
    figure ? 330 - wallNormal.dot(figure.position) : 0)
  const light = wallNormal.clone().add(new Vector3(-.54 * wallNormal.z, .80, .54 * wallNormal.x)).normalize()
  const grain = await new TextureLoader().loadAsync(grainUrl)
  grain.wrapS = grain.wrapT = RepeatWrapping
  grain.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
  const scene = new Scene()
  scene.background = new Color(.94, .93, .91)
  const target = new WebGLRenderTarget(width, height, { samples: Math.min(4, gl.capabilities.maxSamples) })
  const data = new Float32Array(parts.length * 8)
  const boxes = new DataTexture(data, 2, parts.length, RGBAFormat, FloatType)
  boxes.needsUpdate = true
  const meshes: Mesh<PlaneGeometry | RoundedBoxGeometry, ShaderMaterial>[] = []
  const person = figure ? new Mesh(figureGeometry(), new MeshBasicMaterial({ transparent: true, alphaTest: .1 })) : null
  const shared = {
    figureOrigin: { value: figure?.position ?? new Vector3() },
    figureFacing: { value: new Vector2() },
    boxes: { value: boxes }, boxCount: { value: parts.length }, grain: { value: grain },
    wallNormal: { value: wallNormal }, wallDistance: { value: wallDistance }, floorHeight: { value: -h / 2 },
    shelfThickness: { value: config.shelfThickness },
    lightDir: { value: light }, eye: { value: eye }, resolution: { value: new Vector2(width, height) },
  }
  function add(geometry: PlaneGeometry | RoundedBoxGeometry, kind: number, index = -1) {
    const material = new ShaderMaterial({
      vertexShader, fragmentShader, uniforms: { ...shared, kind: { value: kind }, partIndex: { value: index } },
    })
    const mesh = new Mesh(geometry, material)
    meshes.push(mesh)
    scene.add(mesh)
    return mesh
  }

  try {
    parts.forEach((part, i) => {
      const { x, y, z } = part.size
      const center = centerOf(part, config)
      data.set([...center, 0, x / 2, y / 2, z / 2, 0], 8 * i)
      // A sub-millimetre highlight at the edge, only in the presentation render.
      const mesh = add(new RoundedBoxGeometry(x, y, z, 1, .65), surfaces[part.role], i)
      mesh.position.set(...center)
    })
    if (figure && person) {
      const index = poseFigure(person, figure, eye)
      // This pass writes display RGB directly to the PNG render target.
      person.material.map = await new TextureLoader().loadAsync(figureUrls[index])
      shared.figureFacing.value.set(Math.sin(person.rotation.y), Math.cos(person.rotation.y))
      scene.add(person)
    }
    const wall = add(new PlaneGeometry(span * 24, span * 24), -1)
    wall.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), wallNormal)
    wall.position.copy(wallNormal).multiplyScalar(-wallDistance)
    const floor = add(new PlaneGeometry(span * 24, span * 24), 0)
    floor.position.y = -h / 2
    floor.rotation.x = -Math.PI / 2

    const previous = gl.getRenderTarget()
    try {
      gl.setRenderTarget(target)
      gl.render(scene, camera)
    } finally {
      gl.setRenderTarget(previous)
    }
    const pixels = new Uint8Array(width * height * 4)
    await gl.readRenderTargetPixelsAsync(target, 0, 0, width, height, pixels)
    if (gl.getContext().isContextLost() || !pixels[3]) throw new Error('Rendering failed')
    return encodePng(pixels, width, height)
  } finally {
    for (const mesh of meshes) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    person?.geometry.dispose()
    person?.material.map?.dispose()
    person?.material.dispose()
    grain.dispose()
    boxes.dispose()
    target.dispose()
  }
}
