import type { MeshLambertMaterial } from 'three'
import type { Role } from './frame'

export const palette = { post: '#e5b684', rail: '#76b5aa', crossbar: '#849ed2', shelf: '#e4ca8c' }
export const wood = { post: '#eed0a5', rail: '#e3b883', crossbar: '#d7aa77', shelf: '#f5deba' }

// Align grain with the long axis of each solid in local millimetres.
// Only the surface colour changes. The underlying geometry is a closed box.
export function timber(role: Role) {
  const axis = { post: 'yxz', rail: 'xyz', crossbar: 'zxy', shelf: 'xyz' }[role]
  return (program: Parameters<MeshLambertMaterial['onBeforeCompile']>[0]) => {
    const varying = 'varying vec3 grainPoint; varying vec3 grainNormal;\n'
    program.vertexShader = varying + program.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      grainPoint = position.${axis};
      grainNormal = abs(normal.${axis});
    `)
    program.fragmentShader = varying + `
      float hash21(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * .1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float woodNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.0-2.0*f);
        return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x),
          mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y);
      }
    ` + program.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float u = grainPoint.x;
      float v = grainPoint.y + grainPoint.z;
      vec2 q = vec2(u * .006, v * .12);
      q.y += .36 * sin(q.x * .9) + .2 * woodNoise(q * .5);
      float streak = woodNoise(q) * .15 + woodNoise(q * vec2(3., 8.)) * .12;
      float gain = .86 + streak;
      if (grainNormal.x > .5) {
        float ring = length(grainPoint.yz + vec2(20., 8.)) + woodNoise(q) * .6;
        gain = .75 + .13 * sin(ring * 2.7) + .12 * woodNoise(grainPoint.yz * 2.);
      }
      ${role === 'shelf' ? `if (grainNormal.y < .5) gain = .79 + .19 * sin(grainPoint.y * 2.7) * (1. - smoothstep(1., 4., fwidth(grainPoint.y)));` : ''}
      diffuseColor.rgb *= gain;
    `)
  }
}
