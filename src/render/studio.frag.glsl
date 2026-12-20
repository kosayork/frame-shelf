// Presentation pass in display RGB. All distances are in model millimetres.
uniform sampler2D boxes, grain;
uniform int boxCount, kind, partIndex;
uniform vec3 wallNormal, eye, lightDir;
uniform float wallDistance, floorHeight;
uniform vec2 resolution, figureFacing;
uniform vec3 figureOrigin;
varying vec3 worldPoint, localPoint, surfaceNormal;

float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

// Project each box along the window light onto the XY, YZ and ZX planes.
// The width of the penumbra grows with blocker distance. Thin rails cast
// weaker shadows than a wide sheet when far from the wall.
vec2 occlusion(vec3 n) {
  vec3 l = lightDir;
  vec3 lengths = inversesqrt(l*l + l.yzx*l.yzx);
  float shadow = 0., ambient = 0.;
  for (int j = 0; j < boxCount; ++j) {
    if (j == partIndex) continue;
    vec3 delta = texelFetch(boxes, ivec2(0, j), 0).xyz - worldPoint;
    vec3 ext = texelFetch(boxes, ivec2(1, j), 0).xyz;
    vec3 gap = max(abs(delta) - ext, vec3(0.));
    float dist = length(gap);
    float facing = dot(n, delta) + dot(abs(n), ext);
    if (facing <= .01) continue;
    if (dist < 360.) {
      float mid = max(min(ext.x, ext.y), min(max(ext.x, ext.y), ext.z));
      float coverage = (mid + 1.) / (mid + dist + 1.);
      float hemisphere = min(1., facing / (dist + 1.));
      ambient += coverage * coverage * hemisphere * (1. - smoothstep(100., 360., dist));
    }
    if (any(lessThanEqual(delta * sign(l) + ext, vec3(.01)))) continue;
    vec3 offset = abs(delta * l.yzx - delta.yzx * l) * lengths;
    vec3 radius = (ext * abs(l.yzx) + ext.yzx * abs(l)) * lengths;
    float blur = .8 + dist * .145;
    vec3 edge = smoothstep(vec3(-blur), vec3(blur), radius - offset)
              - smoothstep(vec3(-blur), vec3(blur), -radius - offset);
    shadow = max(shadow, min(edge.x, min(edge.y, edge.z)));
  }
  return vec2(shadow, exp(-ambient * .52));
}

vec3 veneer(vec3 n) {
  // Point the vertical grain of the source texture down the long axis.
  vec3 p = localPoint;
  vec3 a = abs(n);
  if (kind == 1) { p = p.yxz; a = a.yxz; }
  if (kind == 2) { p = p.zxy; a = a.zxy; }
  float seed = float(partIndex + 1);
  vec2 shift = vec2(hash(vec2(seed, 8.)), hash(vec2(3., seed)));
  float across = a.z > a.y ? p.y : p.z;
  vec2 uv = vec2(across, p.x) / vec2(670., 1190.) + shift;
  vec3 scan = texture2D(grain, uv).rgb;
  float value = dot(scan, vec3(.3, .6, .1));
  float contrast = clamp(1. + (value - .478) * 1.88, .52, 1.42);
  vec3 albedo = vec3(.798, .611, .415) * mix(.93, 1.065, shift.x) * contrast;
  if (kind == 4) {
    albedo *= vec3(1.06, 1.095, 1.125);
    if (a.y < .7) {
      // Alternate the pale and dark laminations, with thin glue lines.
      float layer = (p.y + .05 * contrast) / 1.48;
      float band = abs(fract(layer) - .5);
      float stripe = .06 * cos(3.14159 * layer) - .20 * smoothstep(.36, .5, band);
      float fade = 1. - smoothstep(.25, 1.25, fwidth(layer));
      albedo = vec3(.79, .613, .426) * (.96 + stripe * fade) * (.8 + contrast * .2);
    }
  } else if (a.x > .7) {
    vec2 q = p.yz + (shift - .6) * 155.;
    float rings = length(q) * .39 + .12 * sin(q.y * .27) + .065 * sin(q.x * .62);
    float line = smoothstep(.45, .98, cos(rings * 6.283));
    float fade = 1. - smoothstep(.18, .8, fwidth(rings));
    albedo *= .89 - .16 * line * fade + .06 * (hash(floor(q * 5.)) - .5);
  }
  return albedo;
}

void main() {
  vec3 n = normalize(surfaceNormal);
  vec2 occ = occlusion(n);
  float wallGap = max(0., dot(worldPoint, wallNormal) + wallDistance);
  float floorGap = max(0., worldPoint.y - floorHeight);
  float light = max(dot(n, lightDir), 0.);
  float noise = hash(gl_FragCoord.xy) - .5;
  vec3 color;
  if (kind <= 0) {
    float crease = kind == 0 ? wallGap : floorGap;
    float corner = .038 * exp(-crease / 75.) + .09 * exp(-crease / 2.);
    vec3 paint = kind == 0 ? vec3(.966, .951, .934) : vec3(.948, .939, .927);
    float falloff = dot(worldPoint, lightDir) / max(3600., -floorHeight * 8.);
    paint += clamp(falloff * .17, -.055, .04) + noise * .011;
    color = paint * (1. - corner) * mix(.49, 1., occ.y);
    color *= 1. - vec3(.245, .287, .324) * occ.x;
    color -= vec3(.005, .035, .065) * (1. - occ.y);
    // Contact shadows under the two shoes of the scale reference.
    if (kind == 0 && dot(figureFacing, figureFacing) > .5) {
      vec2 p = worldPoint.xz - figureOrigin.xz;
      float across = dot(p, vec2(figureFacing.y, -figureFacing.x));
      float along = dot(p, figureFacing) - 47. - sign(across) * 22.;
      vec2 q = vec2(abs(across) - 144., along) / vec2(61., 137.);
      color *= 1. - .32 * exp(-dot(q, q)) - .08 * exp(-dot(p, p) / 76000.);
    }
  } else {
    float indirect = .705 + .074 * n.y + .046 * dot(n, wallNormal);
    indirect -= .065 * exp(-wallGap / 95.) + .075 * exp(-floorGap / 38.);
    float key = .445 * light * (1. - occ.x);
    vec3 tint = mix(vec3(1., .928, .845), vec3(1., 1., 1.), min(1., key * 2.8));
    color = veneer(n) * tint * (indirect + key) * mix(.27, 1., occ.y);
    vec3 halfway = normalize(lightDir + eye);
    float highlight = pow(max(0., dot(n, halfway)), 16.);
    color += vec3(.080, .075, .065) * highlight * (1. - occ.x) * occ.y;
    color += noise * .018;
  }
  vec2 st = gl_FragCoord.xy / resolution - .5;
  gl_FragColor = vec4(color * (1. - .052 * dot(st, st)), 1.);
}
