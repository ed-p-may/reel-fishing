import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { driftwood } from './driftwood.js'
import { grade } from './ground.js'
import { fieldstone } from './geology.js'
import { height, random, clamp } from './lake.js'
import { ribbons, ribbonMaterial, pondweed, pondweedMaterial, blossoms } from './weeds.js'
import { turbidity } from './underwater.js'
import { plants } from './habitat.js'

// Fallen leaves have a folded midrib, torn margin and one curled tip.
function litter() {
  const points = [], faces = [], colors = []
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, w = Math.sin(Math.PI * t) ** .63
    const n = points.length / 3
    for (const k of [-1, 0, 1]) {
      const width = k === 1 && i === 5 ? .36 : .89 + .14 * Math.sin(i * 52 + k)
      points.push(t - .5, .44 * t ** 3 + w * k * (.29 * k + .28 * Math.cos(i)), k * w * width)
      const shade = k ? .39 + .27 * Math.sin(i * 71 + k) : .92
      colors.push(shade, shade, shade)
    }
    if (i) for (const j of [n, n + 1]) faces.push(j - 3, j - 2, j, j, j - 2, j + 1)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

function splinter() {
  const g = new T.CylinderGeometry(1, .22, 1, 5, 7).rotateZ(Math.PI / 2)
  const p = g.attributes.position, colors = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const k = .75 + .45 * Math.sin(33 * x + 1.8 * p.getZ(i)) + .28 * p.getY(i)
    colors.push(k, k, k)
    p.setX(i, x < -.49 ? x + .117 * Math.max(0, .96 - Math.abs(p.getZ(i))) : x)
    p.setY(i, p.getY(i) - .74 * x - 6.16 * x * x + .31 * Math.sin(x * 10))
    p.setZ(i, p.getZ(i) + 2.63 * Math.max(-.51, x * 5) - 1.18 * Math.abs(7 * x - 1.3) + .36 * Math.sin(x * 12) - 1.35 - x * 10.2)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

// Broken shale is thin with a sheared corner and a bevel on one edge.
function shale(split = false) {
  const g = new T.CylinderGeometry(.81, 1, 1.59, 6, 1).toNonIndexed()
  const p = g.attributes.position, colors = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const step = split
      ? y + .31 * z - .51 * x - .57 * Math.max(0, z - .34)
      : y + .25 * z - .21 * x - .76 * Math.max(0, z - .34)
    p.setXYZ(i, x + .34 * z + .16 * y, step, z + .14 * x + .38 * Math.max(0, x - .2))
    const c = .24 + .74 * clamp(step) + (y > 0 && z < -.43 ? .74 : 0)
    const k = split && i < 36 ? .51 : c
    colors.push(k, k, k)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

// Split blocks have a ledge on the upper face and an offset at the
// exposed end. Weld the six faces before computing the worn edges.
function slab() {
  const block = new T.BoxGeometry(2, 2, 2, 7, 4, 6)
  block.deleteAttribute('normal')
  block.deleteAttribute('uv')
  const g = mergeVertices(block)
  const p = g.attributes.position, colors = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const r = Math.hypot(x, y * .64, z)
    const bevel = Math.max(0, r - 1.04)
    const broken = Math.max(0, .61 * x - .38 * z + .36 * y - .71)
    const s = .95 - .51 * bevel - broken + .035 * Math.sin(7 * x + z * 4 + y)
    const step = x > 0 ? .166 : -.135
    const shoulder = Math.max(0, z * .65 + x * .26 - .22)
    const h = y * (.97 - .49 * bevel) + step + .19 * z - .23 * x - broken - .67 * shoulder
    p.setXYZ(i, x * s + .09 * z, h + .013 * Math.cos(x * 8 + z * 7), z * s - .078 * y)
    const k = .18 + .71 * clamp(.25 + h)
    colors.push(k, k, k * (1.14 - .31 * h))
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

function cobble(detail) {
  let g = new T.IcosahedronGeometry(1, detail)
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  g = mergeVertices(g)
  const p = g.attributes.position, colors = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const r = 1 + 0.14 * Math.cos(5 * x + z) + 0.086 * Math.sin(7 * y - z * 3)
    if (detail) {
      // Intersect the rough form with tilted joint planes. Small chips
      // stay rounder, with shallower shoulders than the exposed ledges.
      const face = Math.max(.83 * x + .31 * z, -.89 * x + .21 * y,
        .76 * z + .19 * x, -.84 * z + .32 * y, .87 * y + .24 * z)
      const s = .33 + .67 * Math.min(r, .716 / Math.max(.1, face))
      p.setXYZ(i, x * s, y * s + x * .12 + .045 * Math.sin(9 * z + x), z * s * (1.09 + .16 * x))
    } else p.setXYZ(i, x * r, y * r + x * 0.2, z * r)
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

// A local contact map follows the 8 m planting cells. Accumulate shadows
// on the survey surface so they follow the bed even on a steep slope.
function bedShade(survey) {
  const size = 1024, density = 32
  const pixels = new Uint8Array(size * size)
  const map = new T.DataTexture(pixels, size, size, T.RedFormat)
  map.minFilter = map.magFilter = T.LinearFilter
  const center = new T.Vector2()
  survey.bedShade = { value: map }
  survey.shadeOrigin = { value: center }
  return {
    reset(x, z) {
      center.set(x, z)
      pixels.fill(0)
      map.needsUpdate = true
    },
    add(x, z, w, d, yaw, strength = 1) {
      const u = (x - center.x) * density + size / 2
      const v = (z - center.y) * density + size / 2
      const radius = Math.ceil(Math.max(w, d) * density * 1.36)
      if (u + radius < 0 || v + radius < 0 || u - radius > size || v - radius > size) return
      const c = Math.cos(yaw) / density, s = Math.sin(yaw) / density
      // Bound the rotated ellipse tightly, particularly on long branches.
      const k = 1.35 * density * density
      const rx = k * Math.sqrt((w * c) ** 2 + (d * s) ** 2)
      const ry = k * Math.sqrt((w * s) ** 2 + (d * c) ** 2)
      const value = 255 * strength * clamp(w * 19)
      const left = Math.max(0, Math.ceil(u - rx - .5)), right = Math.min(size, u + rx - .5)
      const xx = c / w, xz = s / w, zx = s / d, zz = c / d
      for (let j = Math.max(0, Math.ceil(v - ry - .5)); j < Math.min(size, v + ry - .5); j++) {
        const dz = j + .5 - v
        for (let i = left; i < right; i++) {
          const dx = i + .5 - u
          const r = (dx * xx - dz * xz) ** 2 + (dz * zz + dx * zx) ** 2
          const index = j * size + i
          pixels[index] = Math.max(pixels[index], value * clamp(1.62 - .89 * r))
        }
      }
    },
  }
}

// Only the dive camera needs this fine layer. Each 8 m tile has its own
// repeatable sequence, including where it falls on the edges of the window.
export function benthos(scene, maps, survey, occupied) {
  const shade = bedShade(survey)
  const group = new T.Group()
  scene.add(group)
  function sway(shader, leaves = false) {
    shader.uniforms.tide = survey.time
    shader.vertexShader = 'uniform float tide;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      vec2 root=instanceMatrix[3].xz;
      ${leaves ? 'if(instanceColor.b>.67) transformed.y*=.53;' : ''}
      transformed.xz+=transformed.y*transformed.y*vec2(.18,.12)*sin(tide*1.22+root*.86+transformed.y*1.9);`)
  }
  const foliage = shader => sway(shader, true)
  const grass = pondweedMaterial(maps, survey, foliage)
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
  depth.onBeforeCompile = foliage
  const ribbon = ribbonMaterial(maps, survey, foliage)
  function batch(geo, mat, count) {
    const m = new T.InstancedMesh(geo, mat, count)
    // Keep instanceColor available even if the first patch is empty.
    m.setColorAt(0, new T.Color())
    m.count = 0
    m.frustumCulled = false
    m.receiveShadow = true
    if (mat === grass || mat === ribbon) {
      m.castShadow = true
      m.customDepthMaterial = depth
    }
    group.add(m)
    return m
  }
  const mineral = fieldstone(maps.lichen)
  const boulders = batch(slab(), mineral, 2400)
  boulders.castShadow = true
  const gravel = batch(cobble(0), mineral, 13000)
  const leaves = batch(ribbons(), ribbon, 4500)
  leaves.name = 'Ribbon field'
  const fronds = batch(pondweed(), grass, 2400)
  fronds.name = 'Pondweed field'
  const timber = driftwood(maps, survey)
  const wood = batch(timber.geometry, timber.material, 128)
  wood.name = 'Fallen limb'
  wood.castShadow = true
  const spray = blossoms(sway)
  const buds = batch(spray.geometry, spray.material, 600)
  buds.name = 'Luminous cups'
  const blooms = new Map()
  const stones = batch(cobble(1), mineral, 9500)
  const nearStones = batch(cobble(2), mineral, 1800)
  const nearLeaves = batch(ribbons(true), ribbon, 650)
  nearLeaves.name = 'Ribbon crown'
  const nearFronds = batch(pondweed(true), grass, 400)
  nearFronds.name = 'Pondweed crown'
  const glow = batch(spray.halo, spray.scatter, buds.instanceMatrix.count)
  glow.instanceMatrix = buds.instanceMatrix
  glow.instanceColor = buds.instanceColor
  const matter = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
  matter.onBeforeCompile = shader => {
    shader.uniforms.grain = { value: maps.lichen }
    shader.vertexShader = 'varying float settled; varying vec3 fragmentPos;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      // All 14 m batches overlap at least 8.3 m from the camera.
      transformed*=1.-smoothstep(5.,7.8,distance(cameraPosition.xz,instanceMatrix[3].xz));
      fragmentPos=(instanceMatrix*vec4(transformed,1.)).xyz;
      settled=fragmentPos.y-instanceMatrix[3].y;`)
    shader.fragmentShader = 'uniform sampler2D grain; varying float settled; varying vec3 fragmentPos;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', `
        float dust=texture2D(grain,fragmentPos.xz*4.).g;
        float skin=smoothstep(.04,.21,dust);
        outgoingLight=(outgoingLight+diffuseColor.rgb*vec3(.4,.29,.19))*(.32+1.57*skin);
        float coat=1.-smoothstep(-.007,.007,settled+.007*(skin-.6));
        outgoingLight=mix(outgoingLight,vec3(.148,.087,.041)*(.44+1.12*skin),coat*.62);
        #include <opaque_fragment>`)
  }
  const leafMould = batch(litter(), matter, 3100)
  const twig = batch(splinter(), matter, 2300)
  const chips = shale()
  const crumbs = batch(chips, matter, 9600)
  const flakes = batch(chips, mineral, 1900)
  const shards = batch(shale(true), matter, 2800)
  crumbs.name = 'Sediment'
  const stone = [0x807367, 0x575359, 0x706c66, 0xa69982, 0x635349]
  const weeds = [0x839e46, 0x437951, 0x8d9a41, 0x416f4b, 0xb2782a]
  const matrix = new T.Matrix4(), palette = new Map()
  // Index only the cells touched by each slab. Leaves planted at the
  // same seed as a rock need a small gap for their root crown.
  const outcrops = new Map()
  const cell = (i, j) => i * 2048 + j
  function put(m, x, y, z, w, h, d, yaw, c, flower = 0) {
    // Transmission is zero at 35 m. Allow for the full 8 m camera cell
    // and the largest block, including the reach of a fallen branch.
    const range = (x - cx) ** 2 + (z - cz) ** 2
    if (range > rangeLimit) return
    if (m === stones && range < 16 ** 2) m = z > 420 ? flakes : nearStones
    if ((m === leaves || m === fronds) && occupied(x, z)) return
    if (m === leaves && range < 12 ** 2) m = nearLeaves
    if (m === fronds && range < 12 ** 2) m = nearFronds
    if (m.count >= m.instanceMatrix.count) return
    if (m === boulders) {
      // Leave low, buried shoulders around tyres and runners. A block
      // can reach a vehicle even if its centre is outside the footprint.
      if (h > .2 && occupied(x, z, w)) y -= h - .16
      y -= .18 * h * clamp((z - 420) / 320)
      shade.add(x, z, w, d, yaw)
      const r = Math.max(w, d) * 1.13 + .09
      for (let i = Math.floor((x - r) / 3); i <= Math.floor((x + r) / 3); i++) {
        for (let j = Math.floor((z - r) / 3); j <= Math.floor((z + r) / 3); j++) {
          const key = cell(i, j)
          if (!outcrops.has(key)) outcrops.set(key, [])
          outcrops.get(key).push({ x, z, r })
        }
      }
    }
    if (m === stones || m === nearStones || m === flakes || m === gravel) {
      if (z > 420) {
        y -= h * (.14 + .17 * Math.cos(z * 143))
        d *= .91 + .26 * Math.sin(z * 172)
      }
      h *= .83 + .095 * Math.sin(x * 17.2)
      d *= 1.03 + .13 * Math.cos(z * 51)
      if (m === flakes) shade.add(x, z, .88 * w, d, yaw, .74)
      shade.add(x - h * .27, z + h * .29, w * .85, d * .93, yaw)
    }
    if (m === shards) {
      shade.add(x, z, w * .95, d, yaw, .76)
      y -= h * (.33 + .06 * Math.sin(118 * x))
    }
    if (m === crumbs) {
      y -= h * (.16 + .27 * Math.sin(x * 373))
      shade.add(x, z, w, d, yaw, .87)
    }
    let tilt = 0
    if (m === twig || m === leafMould) {
      shade.add(x, z, w * .55, d + .011, yaw, .49)
      const dx = w * Math.cos(yaw) / 2, dz = -w * Math.sin(yaw) / 2
      const left = grade(x - dx, z - dz), right = grade(x + dx, z + dz)
      tilt = Math.atan2(right - left, w)
      y = (left + right) / 2 + h * (m === twig ? -.035 + .15 * Math.cos(x * 31) : .035 + .24 * Math.cos(x * 70))
    } else if (m === wood) {
      const dx = 1.46 * Math.cos(yaw), dz = -1.46 * Math.sin(yaw)
      const left = grade(x - dx, z - dz), right = grade(x + dx, z + dz)
      y = (left + right) / 2 + .119
      tilt = Math.atan2(right - left, 2.92)
      const c = Math.cos(yaw), s = Math.sin(yaw)
      shade.add(x - s * .208, z - c * .208, 1.06, .23, yaw)
      shade.add(x - .93 * c, z + .93 * s, .71, .207, yaw)
      shade.add(x - 1.39 * c - .37 * s, z + 1.39 * s - .37 * c, .28, .105, yaw - .68, .71)
      shade.add(x - 1.22 * c + .37 * s, z + 1.22 * s + .37 * c, .44, .132, yaw + 1.13)
      shade.add(x + 1.35 * c, z - 1.35 * s, .54, .293, yaw)
    } else {
      if (m === shards) tilt = -.069 + .09 * Math.sin(47 * x)
      if (m === crumbs) tilt = .216 * Math.sin(z * 72)
    }
    // Compose Y rotation, local Z tilt and scale directly. A dense patch
    // can replace over 20,000 instances on the same animation frame.
    const cos = Math.cos(yaw), sin = Math.sin(yaw)
    const up = Math.cos(tilt), rise = Math.sin(tilt)
    matrix.set(
      w * cos * up, -h * cos * rise, d * sin, x,
      w * rise, h * up, 0, y,
      -w * sin * up, h * sin * rise, d * cos, z,
      0, 0, 0, 1,
    )
    if (flower) {
      if (!blooms.has(m)) blooms.set(m, new Map())
      blooms.get(m).set(m.count, flower)
      c = 0x3f9de2 // Distinguish shorter basal foliage from the unflowered teal plants.
    }
    m.setMatrixAt(m.count, matrix)
    if (!palette.has(c)) palette.set(c, new T.Color(c))
    m.setColorAt(m.count++, palette.get(c))
  }
  function drift(x, z, rand, count, rooted = false) {
    const near = (x - cx) ** 2 + (z - cz) ** 2 < 14 ** 2
    if (near) {
      const grain = random(Math.floor(x * 717811 + z * 369391))
      const pieces = rooted ? 9 : 6 + Math.floor(10 * grain())
      for (let i = 0; i < pieces; i++) {
        const a = grain() * 6.28, r = .013 + grain() * i * (rooted ? .019 : .048)
        const run = rooted ? 0 : (i - pieces * .37) * .123
        const u = x + r * Math.cos(a) + run * Math.cos(z)
        const v = z + r * Math.sin(a) + run * Math.sin(z)
        const size = .013 + grain() ** 1.33 * (rooted ? .035 : .057)
        put(crumbs, u, grade(u, v), v, size, size * (.215 + .063 * Math.sin(v * 36)),
          size * (.5 + .18 * Math.sin(u * 52)), a, grain() > .6 ? 0xac7c51 : 0x795531)
      }
    }
    for (let i = 0; i < count; i++) {
      const angle = rand() * 6.28, r = (.055 + .091 * i * rand()) * (rooted ? .56 : 1.24)
      const u = x + r * Math.cos(angle), v = z + r * Math.sin(angle)
      const yaw = rand() * 6.28, scale = .43 + .74 * rand()
      const leaf = rand() < (rooted ? .89 : .74)
      const brown = rand() < .36 ? 0xab6a34 : 0x733c21
      if (!near) continue
      if (leaf) put(leafMould, u, 0, v, .151 * scale, .029, .032 * scale * scale, yaw, brown)
      else {
        put(twig, u, 0, v, .62 * scale, .023 * scale, .023 * scale, yaw, 0xb47442)
        if (scale > .77 && Math.sin(u * 17) < .3) {
          const fork = yaw + .72 * Math.sin(u)
          put(twig, u + .079 * Math.cos(fork) - .062 * scale * Math.sin(yaw), 0, v - .079 * Math.sin(fork) - .062 * scale * Math.cos(yaw),
            .17, .006, .006, fork, 0x985c2c)
        }
      }
    }
  }
  // Nearby limbs can belong to the next cell. Settle shoots only once
  // the complete window is populated, without changing the seed stream.
  function obstacle(x, z) {
    const blocks = outcrops.get(cell(Math.floor(x / 3), Math.floor(z / 3)))
    if (blocks) for (const block of blocks) {
      if ((x - block.x) ** 2 + (z - block.z) ** 2 < block.r ** 2) return block
    }
  }
  const bloomColor = new T.Color()
  function settle(m) {
    const flowers = blooms.get(m)
    let kept = 0
    const trees = wood.instanceMatrix.array, roots = m.instanceMatrix.array
    planting: for (let i = 0; i < m.count * 16; i += 16) {
      let x = roots[i + 12], z = roots[i + 14]
      // Ledges overlap. Check the new cell after each push. A shoot
      // fully enclosed in rock may have no nearby patch of sediment.
      for (let attempt = 0; attempt < 6; attempt++) {
        const block = obstacle(x, z)
        if (!block) break
        const dx = x - block.x, dz = z - block.z
        const angle = Math.abs(dx) + Math.abs(dz) < .001 ? Math.atan2(roots[i + 2], roots[i]) : Math.atan2(dz, dx)
        const a = angle + (attempt % 2 ? -1 : 1) * attempt * .33
        const u = block.x + (block.r + .001) * Math.cos(a)
        const v = block.z + (block.r + .001) * Math.sin(a)
        if (occupied(u, v) || height(u, v) > -.76) continue
        roots[i + 12] = x = u
        roots[i + 13] = grade(u, v)
        roots[i + 14] = z = v
      }
      if (obstacle(x, z)) continue
      if (z > 418 && roots[i + 13] > -8) {
        for (let j = 0; j < wood.count * 16; j += 16) {
          const dx = x - trees[j + 12], dz = z - trees[j + 14]
          if (Math.abs(dx) > 2 || Math.abs(dz) > 2) continue
          const c = trees[j + 10], s = trees[j + 8]
          const t = (dx * c - dz * s + 1.46) / 2.99
          if (t < -.02 || t > 1.05) continue
          const gap = dx * s + dz * c + .278 * Math.exp(-((t - .57) ** 2) * 29)
          const width = .285 + .18 * t
          if (Math.abs(gap) >= width) continue
          let shift = (gap < 0 ? -width : width) - gap
          let u = x + shift * s, v = z + shift * c
          if (occupied(u, v) || height(u, v) > -.76 || obstacle(u, v)) {
            shift = (gap < 0 ? width : -width) - gap
            u = x + shift * s
            v = z + shift * c
            if (occupied(u, v) || height(u, v) > -.76 || obstacle(u, v)) continue planting
          }
          roots[i + 12] = x = u
          roots[i + 13] = grade(u, v)
          roots[i + 14] = z = v
        }
      }
      const flower = flowers?.get(i / 16)
      if (flower && buds.count < buds.instanceMatrix.count) {
        buds.setMatrixAt(buds.count, matrix.fromArray(roots, i))
        buds.setColorAt(buds.count++, bloomColor.set(flower))
      }
      if (kept * 16 !== i) {
        roots.copyWithin(kept * 16, i, i + 16)
        const j = i / 16 * 3
        m.instanceColor.array.copyWithin(kept * 3, j, j + 3)
      }
      kept++
      const radius = .162 * Math.hypot(roots[i], roots[i + 2])
      shade.add(x, z, radius, radius, 0)
    }
    m.count = kept
  }
  let last, cx, cz, rangeLimit
  return (eye, month, stalks) => {
    group.visible = eye.y < 0
    if (!group.visible) return
    const a = Math.floor(eye.x / 8), b = Math.floor(eye.z / 8)
    const key = [a, b, month].join()
    if (key === last) return
    last = key
    cx = a * 8 + 4
    cz = b * 8 + 4
    // In the southern shallows less than 0.3% of the green channel
    // crosses 26 m. Allow another 8 m for cell travel and plant extent.
    rangeLimit = turbidity(cx, cz, month) > .68 ? 34 ** 2 : 44 ** 2
    shade.reset(cx, cz)
    outcrops.clear()
    blooms.clear()
    for (const m of group.children) m.count = 0
    // The 10 m habitat cells extend well beyond this 32 m footprint.
    // Read only stems that were actually planted, after vehicle clearance.
    if (stalks) {
      const m = stalks.instanceMatrix.array
      for (let i = 0; i < stalks.count * 16; i += 16) {
        const x = m[i + 12], z = m[i + 14]
        shade.add(x, z, .113, .081, x, .59)
        if (z > 420 && (x - cx) ** 2 + (z - cz) ** 2 < 14 ** 2) {
          drift(x, z, random(Math.floor(x * 381 + z * 143)), 2, true)
        }
      }
    }
    for (let i = a - 5; i <= a + 5; i++) {
      for (let j = b - 5; j <= b + 5; j++) {
        if (j > 52 && Math.abs(i - a) <= 2 && Math.abs(j - b) <= 2) {
          // Exposed shards have a real side and a low edge buried in
          // the bed. Use a separate stream to preserve the larger finds.
          const split = random(Math.imul(i, 63791) ^ Math.imul(j, 107821) ^ 7131)
          for (let k = 0; k < 215; k++) {
            const x = 8 * (i + split()), z = 8 * (j + split())
            const w = .033 + .079 * split(), yaw = split() * 6.28
            if ((x - cx) ** 2 + (z - cz) ** 2 > 14 ** 2) continue
            const y = grade(x, z)
            if (y < -.56) put(shards, x, y, z, w, w * (.42 + .09 * Math.sin(z * 38)),
              w * (.62 + .27 * Math.sin(x * 54)), yaw, Math.cos(x * 74) > 0 ? 0x886044 : 0x67492f)
          }
          const debris = random(Math.imul(i, 73199) ^ Math.imul(j, 37159))
          for (let k = 0; k < 38; k++) {
            const x = 8 * (i + debris()), z = 8 * (j + debris())
            if (grade(x, z) < -.56) drift(x, z, debris, 1 + Math.floor(5 * debris()))
          }
        }
        const rand = random(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ 678934)
        for (let k = 0; k < 6; k++) {
          const x = 8 * (i + rand()), z = 8 * (j + rand()), y = height(x, z)
          if (y > -0.8) continue
          if (k === 1 && y < -1.85 && z > 420 && Math.sin(x * 34.3) > 0.58) {
            // Half-buried fallen limbs on the southern shelf.
            put(wood, x, y, z, 1, 1, 1, x * 2.9, 0xffffff)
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
            put(r > 0.26 ? boulders : r > .058 ? stones : gravel, u, floor, v, r, r * (0.39 + rand() * 0.57),
              r * (0.37 + rand() * 0.55), angle + rand(), stone[Math.floor(rand() * 5)])
            if (!garden || q < 4 || q > 12) continue
            const h = Math.min(-floor * 0.68, (0.53 + rand()) *
              (deep ? 0.76 : 0.94 + cover * 1.1))
            const fern = (q + k) % 3 === 1
            put(fern ? fronds : leaves, u, floor, v, h * 0.85, h, h * 0.85, rand() * 6.28,
              glow ? 0x3f9db1 : deep ? 0x4b7562 : weeds[Math.floor(rand() * 5)],
              glow && q % 2 ? (q % 3 ? 0x79ffce : 0xb591ff) : 0)
          }
        }
      }
    }
    settle(leaves)
    settle(nearLeaves)
    settle(fronds)
    settle(nearFronds)
    glow.count = buds.count
    for (const m of group.children) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }
}
