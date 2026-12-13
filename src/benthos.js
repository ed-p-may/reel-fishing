import * as T from 'three'
import { height, random, clamp } from './lake.js'
import { plants } from './habitat.js'

// A rosette of curved ribbon leaves. Narrow the tips and twist each blade
// independently so the whole clump doesn't disappear when viewed edge-on.
function ribbons() {
  const points = [], colors = [], faces = []
  for (let j = 0; j < 11; j++) {
    const a = j * 2.4, h = 1 - j * 0.053
    for (let k = 0; k <= 6; k++) {
      const t = k / 6, r = (0.04 + t ** 3 * 0.58) * (1.5 - h)
      const w = 0.033 * (1 - t ** 4), n = points.length / 3
      for (const s of [-1, 1]) {
        points.push(r * Math.cos(a) + s * w * Math.sin(a + t * 2) + 0.08 * Math.sin(5 * t + a),
          h * t * (1.2 - 0.29 * t ** 4) - 0.055, r * Math.sin(a) + s * w * Math.cos(a + t * 2))
        colors.push(0.12 + t ** 2 * 0.72, 0.18 + t * 0.49, 0.29 + t * 0.34)
      }
      if (k) faces.push(n - 2, n - 1, n, n, n - 1, n + 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

// Whorls of paired leaflets between the wider ribbons.
function pondweed() {
  const p = [], colors = [], indices = []
  for (let i = 0; i < 21; i++) {
    const t = i / 21, x = 0.09 * Math.sin(t * 6), a = i * 2.4
    const n = p.length / 3
    p.push(x - 0.009, t - 0.06, 0, x + 0.009, t - 0.06, 0)
    colors.push(0.28, 0.48, 0.29, 0.42, 0.6, 0.26)
    if (i) indices.push(n - 2, n - 1, n, n, n - 1, n + 1)
    for (const s of [-1, 1]) {
      const m = p.length / 3, u = s * Math.cos(a), v = s * Math.sin(a)
      const span = 0.21 * (1 - t ** 4)
      p.push(x, t - 0.06, 0, x + u * span * 0.52 - v * 0.034, t, v * span * 0.52 + u * 0.034,
        x + u * span, t + 0.086, v * span, x + u * span * 0.52 + v * 0.034, t - 0.025,
        v * span * 0.52 - u * 0.034)
      colors.push(0.16, 0.33, 0.17, t, 0.46 + t, 0.59, 1.4, 1.3, 0.82, 0.44, 0.64, 0.69)
      indices.push(m, m + 1, m + 2, m, m + 2, m + 3)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function cobble(detail) {
  const g = new T.IcosahedronGeometry(1, detail)
  const p = g.attributes.position, colors = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const r = 1 + 0.14 * Math.cos(5 * x + z) + 0.086 * Math.sin(7 * y - z * 3)
    p.setXYZ(i, x * r, y * r + x * 0.2, z * r)
    const k = 0.22 + 0.76 * clamp(y + 0.14)
    colors.push(k, k, k * (1.21 - y * 0.38))
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

// Reuse shoreline rock grain across broken edges and differently sized stones.
export function patina(map, strength) {
  const material = new T.MeshPhongMaterial({
    vertexColors: true, side: T.DoubleSide, specular: 0x234248, shininess: 21,
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.grain = { value: map }
    shader.uniforms.amount = { value: strength }
    shader.vertexShader = 'varying vec3 local;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nlocal=position;')
    shader.fragmentShader = 'varying vec3 local; uniform sampler2D grain; uniform float amount;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec3 axis=abs(normalize(cross(dFdx(local),dFdy(local))));
        vec2 st=local.xz+local.y*vec2(.37,.71);
        vec3 mineral=texture2D(grain,local.xz*.54).rgb*axis.y+
          texture2D(grain,local.xy*.54).rgb*axis.z+texture2D(grain,local.zy*.54).rgb*axis.x;
        float fleck=texture2D(grain,st*2.7).r;
        diffuseColor.rgb*=mix(vec3(1.),clamp(.31+mineral*2.65+fleck*1.4,.32,1.7),amount);
        if(amount<.6){
          // Accumulated silt on horizontal surfaces, a mottled water stain
          // at the bed and islands of algae breaking the original paint.
          float up=max(0.,(normalize(vNormal)*mat3(viewMatrix)).y);
          float film=smoothstep(.099,.28,mineral.g+fleck*.74);
          float buried=1.-smoothstep(.04,.74,local.y+.58*fleck);
          vec3 stain=mix(vec3(.078,.102,.065),vec3(.19,.19,.117),up);
          float cover=clamp(.08+film*(.37+.44*up)+buried*.68,0.,.9);
          diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.81,.95,1.),stain*(.52+mineral.g*3.),cover);
        }
      `)
  }
  return material
}

// Only the dive camera needs this fine layer. Each 8 m tile has its own
// repeatable sequence, including where it falls on the edges of the window.
export function benthos(scene, maps, time) {
  const group = new T.Group()
  scene.add(group)
  const rock = patina(maps.lichen, 1)
  const grass = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
  grass.onBeforeCompile = shader => {
    shader.uniforms.tide = time
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight*=.25+.56*smoothstep(.55,2.5,length(vViewPosition));
      #include <opaque_fragment>`)
    shader.vertexShader = 'uniform float tide;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      vec2 root=instanceMatrix[3].xz;
      transformed.xz+=position.y*position.y*vec2(.18,.12)*sin(tide*1.22+root*.86+position.y*1.9);`)
  }
  function batch(geo, mat, count) {
    const m = new T.InstancedMesh(geo, mat, count)
    m.count = 0
    m.frustumCulled = false
    m.receiveShadow = true
    group.add(m)
    return m
  }
  const boulders = batch(cobble(2), rock, 2400)
  boulders.castShadow = true
  const gravel = batch(cobble(0), rock, 13000)
  const leaves = batch(ribbons(), grass, 4500)
  const fronds = batch(pondweed(), grass, 2400)
  const wood = batch(new T.CylinderGeometry(0.62, 1, 1, 8).rotateZ(Math.PI / 2), rock, 500)
  const buds = batch(new T.SphereGeometry(1, 6, 4), new T.MeshBasicMaterial(), 1800)
  const stone = [0x807367, 0x575359, 0x706c66, 0xa69982, 0x635349]
  const weeds = [0x839e46, 0x437951, 0x8d9a41, 0x416f4b, 0xb2782a]
  const o = new T.Object3D(), color = new T.Color()
  function put(m, x, y, z, w, h, d, yaw, c) {
    if (m.count >= m.instanceMatrix.count) return
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    o.rotation.set(0, yaw, m === wood ? 0.23 : 0)
    o.updateMatrix()
    m.setMatrixAt(m.count, o.matrix)
    m.setColorAt(m.count++, color.set(c))
  }
  let last
  return (eye, month) => {
    group.visible = eye.y < 0
    if (!group.visible) return
    const a = Math.floor(eye.x / 8), b = Math.floor(eye.z / 8)
    const key = [a, b, month].join()
    if (key === last) return
    last = key
    for (const m of group.children) m.count = 0
    for (let i = a - 5; i <= a + 5; i++) {
      for (let j = b - 5; j <= b + 5; j++) {
        const rand = random(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ 678934)
        for (let k = 0; k < 6; k++) {
          const x = 8 * (i + rand()), z = 8 * (j + rand()), y = height(x, z)
          if (y > -0.8) continue
          if (k === 1 && y < -1.85 && z > 420 && Math.sin(x * 34.3) > 0.58) {
            // Half-buried fallen limbs on the southern shelf.
            const yaw = x * 2.9
            put(wood, x, y + 0.09, z, 3.18, 0.22, 0.22, yaw, 0x725038)
            for (let r = 0; r < 4; r++) {
              const t = r * 0.51 - 1
              put(wood, x + t * Math.cos(yaw), y + 0.13, z - t * Math.sin(yaw),
                1.31, 0.078, 0.072, yaw + (r % 2 ? 0.69 : -0.86), 0x5b402d)
            }
          }
          const cover = plants(x, z, month, -y / 0.3048)
          const deep = y < -6.2
          // Bands of fractured bedrock, with clear silt channels in between.
          const strike = x * 0.33 + z * 0.19 + 1.7 * Math.sin(z * 0.27 - x * 0.09)
          const ridge = Math.sin(strike) * 0.68 + Math.cos(z * 0.34 - x * 0.17) * 0.32
          const ledge = rand() < (deep ? clamp(ridge + 0.12) : 0.28)
          const size = ledge ? 0.48 + rand() * 0.85 : 0.14 + rand() * 0.23
          const angle = rand() * 6.28
          const glow = deep && ledge && rand() < 0.15 && y < -8.9
          const garden = glow || rand() < cover * 0.8 + (deep ? 0.19 + ridge * 0.48 : 0.61)
          if (deep && ridge < -0.23 && k > 0) continue
          if (deep && ledge && ridge > 0.31) {
            for (let j = 0; j < 5; j++) {
              const u = x + (j - 2) * 0.73, v = z + Math.sin(j + angle) * 0.84
              const width = (0.81 + ridge) * (1 - Math.abs(j - 2) * 0.24)
              put(boulders, u, height(u, v) - 0.14, v, width, width * (0.47 + j * 0.073),
                width * 0.72, 0.33 * j, stone[(j + k) % stone.length])
            }
          }
          for (let q = 0; q < 17; q++) {
            const u = x + (rand() - 0.5) * 3.9, v = z + (rand() - 0.5) * 2.8
            const floor = height(u, v)
            if (floor > -0.76) continue
            const r = Math.min(1.11, -floor * 0.49, size / (1 + q * 0.63) * (0.46 + rand()))
            put(r > 0.26 ? boulders : gravel, u, floor, v, r, r * (0.39 + rand() * 0.57),
              r * (0.37 + rand() * 0.55), angle + rand(), stone[Math.floor(rand() * 5)])
            if (!garden || q < 4 || q > 12) continue
            const h = Math.min(-floor * 0.68, (0.53 + rand()) *
              (deep ? 0.76 : 0.94 + cover * 1.1))
            const fern = (q + k) % 3 === 1
            put(fern ? fronds : leaves, u, floor, v, h * 0.85, h, h * 0.85, rand() * 6.28,
              glow ? 0x3f9db1 : deep ? 0x4b7562 : weeds[Math.floor(rand() * 5)])
            if (glow && q % 2) {
              for (let j = 0; j < 3; j++) {
                const r = h * (0.061 - j * 0.013)
                put(buds, u + j * 0.05, floor + h * (0.79 - j * 0.13), v, r, r * 1.2, r, angle,
                  q % 3 ? 0x79ffce : 0xb591ff)
              }
            }
          }
        }
      }
    }
    for (const m of group.children) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }
}
