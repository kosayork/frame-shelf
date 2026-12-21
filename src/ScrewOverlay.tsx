import { useLayoutEffect, useRef } from 'react'
import { Color, InstancedMesh, Object3D, Vector2, Vector3 } from 'three'
import { useThree } from '@react-three/fiber'
import type { FrameConfig } from './frame'
import { fixings, type Screw } from './screws'

// One instanced, cutaway overlay. Local Y goes from the flat head to the tip.
// The enlarged profile indicates direction only, not drill or head diameters.
const profile = [[0,0],[4,0],[4,.045],[1.95,.075],[1.95,.82],[3.4,.82],[0,1]]
  .map(([x,y]) => new Vector2(x,y))
const up = new Vector3(0,1,0)

export function ScrewOverlay({ pins, config }: { pins: Screw[]; config: FrameConfig }) {
  const mesh = useRef<InstancedMesh>(null)
  const invalidate = useThree(state => state.invalidate)
  useLayoutEffect(() => {
    const model = mesh.current!, transform = new Object3D()
    const { width, height, depth } = config
    pins.forEach(({ head, tip, kind },i) => {
      transform.position.set(head.x-width/2, head.y-height/2, depth/2-head.z)
      const delta = new Vector3(tip.x-head.x, tip.y-head.y, head.z-tip.z)
      transform.scale.set(1,delta.length(),1)
      transform.quaternion.setFromUnitVectors(up,delta.normalize())
      transform.updateMatrix()
      model.setMatrixAt(i,transform.matrix)
      model.setColorAt(i,new Color(fixings[kind].color))
    })
    model.instanceMatrix.needsUpdate = true
    if (model.instanceColor) model.instanceColor.needsUpdate = true
    invalidate()
  }, [config, pins, invalidate])
  return <instancedMesh ref={mesh} args={[undefined,undefined,pins.length]} frustumCulled={false} renderOrder={10}>
    <latheGeometry args={[profile,16]}/>
    <meshBasicMaterial transparent depthWrite={false} depthTest={false}/>
  </instancedMesh>
}
