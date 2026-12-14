import * as T from 'three'

// A two-metre sample stores distance to the nearest road centreline.
// Interpolating distance keeps the six-metre drives continuous across
// bends, junctions and changes in the resolution of the terrain.
export function streetMap(paths) {
  const bounds = new T.Box2()
  const v = new T.Vector2()
  for (const path of paths)
    for (const [x, z] of path) bounds.expandByPoint(v.set(x, z))
  if (bounds.isEmpty()) bounds.expandByPoint(v.set(0, 0))
  bounds.expandByScalar(10)
  const { x: left, y: north } = bounds.min
  const span = bounds.getSize(v)
  const w = Math.ceil(span.x / 2), h = Math.ceil(span.y / 2)
  const pixels = new Uint8Array(w * h)
  for (const path of paths) {
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1], [X, Z] = path[i]
      const dx = X - x, dz = Z - z
      const length2 = dx * dx + dz * dz
      if (!length2) continue
      const start = Math.floor((Math.min(x, X) - left - 6) / 2)
      const end = Math.ceil((Math.max(x, X) - left + 6) / 2)
      const top = Math.floor((Math.min(z, Z) - north - 6) / 2)
      const bottom = Math.ceil((Math.max(z, Z) - north + 6) / 2)
      for (let j = top; j < bottom; j++) {
        for (let k = start; k < end; k++) {
          const a = left + 2 * k + 1 - x, b = north + 2 * j + 1 - z
          const t = T.MathUtils.clamp((a * dx + b * dz) / length2, 0, 1)
          const d = Math.hypot(a - dx * t, b - dz * t)
          const index = j * w + k
          pixels[index] = Math.max(pixels[index], Math.round(255 * (1 - d / 6)))
        }
      }
    }
  }
  const map = new T.DataTexture(pixels, w, h, T.RedFormat)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  // Match the GPU's bilinear sample at texel centres for the understory.
  function margin(x, z) {
    const u = (x - left) / 2 - 0.5, v = (z - north) / 2 - 0.5
    const a = Math.floor(u), b = Math.floor(v)
    if (a < 0 || a >= w - 1 || b < 0 || b >= h - 1) return -3
    const i = b * w + a
    const row = (k) => T.MathUtils.lerp(pixels[k], pixels[k + 1], u - a)
    return T.MathUtils.lerp(row(i), row(i + w), v - b) / 42.5 - 3
  }
  const paved = (x, z, shoulder = 0) => margin(x, z) >= -shoulder
  return { map, frame: new T.Vector4(left, north, 1 / (2 * w), 1 / (2 * h)), paved }
}

export const streetLayer = `
uniform sampler2D streets;
uniform vec4 roadGrid;
float roadMargin(vec2 location) {
  return texture2D(streets,(location-roadGrid.xy)*roadGrid.zw).r*6.-3.;
}
`

// Continue the roads on the outer hills beyond the survey grid.
export function distantRoads(material, streets) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.streets = { value: streets.map }
    shader.uniforms.roadGrid = { value: streets.frame }
    shader.vertexShader = 'varying vec2 location;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nlocation=position.xz;',
    )
    shader.fragmentShader = streetLayer + 'varying vec2 location;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      float edge=roadMargin(location);
      float aa=max(.12,fwidth(edge));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.106,.094),smoothstep(-aa,aa,edge));`,
    )
  }
}
