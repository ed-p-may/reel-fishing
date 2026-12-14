import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sand, clearing } from './access.js'
import { height, gis, forest, offset, woodedDocks, clamp } from './lake.js'
import { landmarkTrees } from './sites.js'
import { hillFog, hillShade, hillTrees, winterCrown, woodlot } from './hills.js'
import { crown } from './woodland.js'

// A coarse exclusion mask avoids testing every candidate against all
// buildings and road segments. Leave room for branches over the eaves.
function clearings() {
  const grid = new Uint8Array(1600 * 1600)
  function key(x, z) {
    return Math.round(x / 2) + 800 + 1600 * (Math.round(z / 2) + 800)
  }
  for (const [x, z, w, l, a] of gis.houses) {
    const c = Math.cos(a),
      s = Math.sin(a)
    for (let u = -w / 2 - 5; u <= w / 2 + 5; u++)
      for (let v = -l / 2 - 5; v <= l / 2 + 5; v++)
        grid[key(x + c * u - s * v, z + s * u + c * v)] = 1
  }
  for (const path of gis.roads)
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1],
        [X, Z] = path[i]
      const count = Math.ceil(Math.hypot(X - x, Z - z) / 2)
      for (let j = 0; j < count; j++) {
        const k = key(x + ((X - x) * j) / count, z + ((Z - z) * j) / count)
        for (let b = -2; b <= 2; b++)
          grid.fill(1, Math.max(0, k + b * 1600 - 2), Math.max(0, k + b * 1600 + 3))
      }
    }
  return (x, z) => grid[key(x, z)]
}

// Overlap the tree and its silhouette briefly, using multisample coverage
// for the transition. Horizontal distance stays the same in the reflection.
function vegetation(options, rain, far = false, lichen = null, stand = false) {
  const foliage = !options.normalMap
  const stem = !foliage && !options.vertexColors
  const mat = new T.MeshLambertMaterial({
    ...options,
    alphaToCoverage: !stand,
    ...(foliage ? { alphaTest: stand ? 0.37 : far ? 0.28 : 0.29, side: T.DoubleSide } : {}),
  })
  mat.customProgramCacheKey = () => (stand ? 'woodlot' : far ? 'treeline' : foliage ? 'sprays' : stem ? 'bole' : 'bark')
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.rain = rain
    if (stem) shader.uniforms.lichen = { value: lichen }
    shader.vertexShader =
      'varying float treeFade, crownY, outskirts;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
      vec2 eye = cameraPosition.xz - instanceMatrix[3].xz;
      crownY = position.y;
      outskirts = step(1450.,max(abs(instanceMatrix[3].x),abs(instanceMatrix[3].z)));
      treeFade = smoothstep(56., 62., length(eye));
      ${far ? `
      // Keep the tree vertical in both the main view and its water reflection.
      vec2 right = vec2(eye.y, -eye.x) / max(.01,length(eye));
      vec3 offset = instanceMatrix[1].xyz * position.y;
      offset.xz += right * position.x * length(instanceMatrix[0].xz) * sign(instanceMatrix[0].x);
      mvPosition=modelViewMatrix*vec4(instanceMatrix[3].xyz+offset,1.);
      gl_Position=projectionMatrix*mvPosition;` : ''}
      if (treeFade == ${far ? '0.' : '1.'}) gl_Position = vec4(2., 2., 2., 1.);`,
      )
    if (far) shader.vertexShader = shader.vertexShader.replace(
      '#include <fog_vertex>', 'float outerRange=max(abs(instanceMatrix[3].x),abs(instanceMatrix[3].z));\n' + hillFog,
    )
    shader.fragmentShader =
      'uniform float rain; uniform sampler2D lichen; varying float treeFade, crownY, outskirts;\n' +
      shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `float coverage = ${far ? 'treeFade' : '(1. - treeFade)'};
      if (coverage < .015) discard;
      diffuseColor.a *= smoothstep(3.16, 3.4, length(vViewPosition));
      ${
        foliage
          ? `float cutoff = mix(1., alphaTest, smoothstep(0., .72, coverage));
      ${far ? '' : `
      // The lighting normal follows the crown. Use the actual triangle
      // plane to suppress a folded spray seen edge-on.
      vec3 face=cross(dFdx(vViewPosition), dFdy(vViewPosition));
      float facing=abs(dot(normalize(vViewPosition),face))/max(length(face),1e-10);
      cutoff+=.85*(1.-smoothstep(.06,.38,facing));`}
      if (diffuseColor.a < cutoff-.04) discard;
      // Correct the dark fringe from averaging unassociated black texels.
      diffuseColor.rgb*=1.0+.43*(1.-diffuseColor.a);
      diffuseColor.a=mix(smoothstep(cutoff-.04,cutoff+.06,diffuseColor.a),1.,outskirts);`
          : 'if (coverage < .16) discard;'
      }`,
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      (foliage ? `
      float light=smoothstep(.43,.94,crownY);
      ${stand ? 'light=.37+.18*light;' : 'light=mix(light,.69+.1*light+.09*sin(vMapUv.x*11.+vMapUv.y*13.),outskirts);'}
      outgoingLight*=mix(.53,1.47,light)*(1.-rain*.17);
      outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.32,.56,.12))),.14+.12*rain);
      #if NUM_DIR_LIGHTS > 0
        vec3 sun=directionalLights[0].direction;
        float low=1.-smoothstep(.13,.48,dot(sun,viewMatrix[1].xyz));
        float back=max(0.,dot(-normalize(vViewPosition),sun));
        float shoots=smoothstep(.61,.95,vMapUv.y);
        ${stand ? 'shoots*=.08+.095*back*low;' : 'shoots*=1.-.67*outskirts;'}
        float rim=1.-abs(dot(normal,normalize(vViewPosition)));
        outgoingLight+=reflectedLight.indirectDiffuse*directionalLights[0].color*
          vec3(.89,.76,.44)*(${stand ? '.035' : '.11'}+shoots)*(.27+low*(.57+.73*rim*rim)+back*back*.64)*(1.-rain);
        ${stand ? `
        float sunset=low*pow(back,5.)*(1.-rain);
        outgoingLight*=1.-.24*back*low;
        outgoingLight+=directionalLights[0].color*vec3(.027,.016,.007)*sunset*pow(back,9.)*smoothstep(200.,520.,length(vViewPosition));
        ` : ''}
        float direct=max(0.,dot(normal,sun));
        outgoingLight+=rain*(1.-outskirts)*irradiance*vec3(.0026,.0029,.0022)*pow(rim,8.)*shoots;
        outgoingLight+=direct*directionalLights[0].color*vec3(.028,.032,.023)
          *(.35+.65*light)*shoots*(1.-rain);
      #endif
      ${far ? `
      float haze=mix(.22,${stand ? '.025' : '.091'},outskirts)*smoothstep(56.,110.,length(vViewPosition))*(.3+.7*smoothstep(.14,.56,crownY));
      outgoingLight=mix(outgoingLight,(reflectedLight.indirectDiffuse*.46+.078*ambientLightColor+vec3(.019,.023,.032)*length(irradiance)),haze);
      outgoingLight*=mix(vec3(1.),vec3(1.05,1.01,.9),outskirts);
      ${stand ? '' : `
      outgoingLight+=vec3(.0038,.0043,.002)*length(irradiance)*(1.-smoothstep(.2,.74,crownY))*outskirts;`}` : ''}
      ` : `
      float edge=1.-abs(dot(normal,normalize(vViewPosition)));
      outgoingLight*=vec3(.84,1.04,1.16)*(1.-.58*rain);
      ${stem ? `
      float grain=texture2D(map,vMapUv*vec2(2.,1.6)+.34).r;
      float growth=texture2D(lichen,vMapUv*1.34+.76).g;
      float moss=smoothstep(.093,.23,growth+.15*grain);
      outgoingLight*=clamp(-.18+9.34*grain,.19,2.86);
      outgoingLight=mix(outgoingLight,reflectedLight.indirectDiffuse*vec3(3.8,4.4,3.03)*(1.-rain*.53),moss*.83);
      outgoingLight*=.47+.53*smoothstep(.04,.28,crownY);
      ` : ''}
      outgoingLight+=irradiance*vec3(.024,.032,.044)*rain*pow(edge,3.6);
      `) + '#include <opaque_fragment>',
    )
    if (foliage)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        far
          ? 'vec3 normal = mat3(viewMatrix) * vec3(0., 1., 0.);'
          : `#include <normal_fragment_begin>
           normal = normalize(normal * .31 + normalize(vNormal) * .76 + mat3(viewMatrix) * vec3(0., .5, 0.));`,
      )
  }
  return mat
}

function trunkGeometry() {
  const g = new T.CylinderGeometry(0.84, 1, 1, 20, 10, true).translate(0, 0.5, 0)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const h = position.getY(i),
      a = uv.getX(i) * 2 * Math.PI
    const flute = Math.sin(a * 2.5) ** 4
    const f = 1 + 0.07 * flute + (0.49 + 0.17 * flute) * (1 - h) ** 9
    position.setXYZ(i, position.getX(i) * f + 0.14 * Math.sin(h * 5.9), h, position.getZ(i) * f)
    uv.setXY(i, uv.getX(i) + 0.063 * Math.sin(h * 5), h * 2.07)
  }
  g.computeVertexNormals()
  const parts = [g]
  // Buttress roots share the stem draw and taper back into the soil.
  for (let i = 0; i < 7; i++) {
    const root = new T.CylinderGeometry(0.19, 0.58 + 0.17 * Math.sin(i * 4), 1, 8, 4, true)
    const attr = root.attributes.position
    const angle = i * 2.4,
      reach = 3.16 + 1.78 * Math.cos(2 * i) ** 2
    for (let n = 0; n < attr.count; n++) {
      const t = attr.getY(n) + 0.5,
        span = 0.58 + reach * t
      const side = attr.getX(n) + Math.sin(t * 6 + i) * 0.52
      attr.setXYZ(
        n,
        span * Math.cos(angle) + side * Math.sin(angle),
        0.055 + 0.079 * (1 - t) ** 2 - 0.116 * t * t + attr.getZ(n) * 0.069,
        span * Math.sin(angle) - side * Math.cos(angle),
      )
    }
    root.computeVertexNormals()
    parts.push(root)
  }
  return mergeGeometries(parts)
}

function localTrees(scene, sets, shapes, maps, grade, rain) {
  const cells = new Map()
  const key = (x, z) => Math.floor(x / 36) + 128 * Math.floor(z / 36)
  const bark = {
    map: maps.bark,
    normalMap: maps.barkNormal,
    normalScale: new T.Vector2(0.85, 0.85),
  }
  function instances(geometry, material, count) {
    const mesh = new T.InstancedMesh(geometry, material, count)
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    mesh.count = 0
    scene.add(mesh)
    return mesh
  }
  const stems = instances(trunkGeometry(), vegetation(bark, rain, false, maps.lichen), 384)
  const wood = vegetation({ ...bark, vertexColors: true }, rain)
  const branches = shapes.map(({ bark, tips, map }, i) => {
    for (const tree of sets[i]) {
      const id = key(tree[0], tree[2])
      if (!cells.has(id)) cells.set(id, [])
      cells.get(id).push([tree, i])
    }
    return [
      instances(bark, wood, 128),
      instances(tips, vegetation({ map, vertexColors: true }, rain), 128),
    ]
  })
  const all = [stems, ...branches.flat()]
  const o = new T.Object3D(),
    tint = new T.Color()
  function place(mesh, color) {
    mesh.setMatrixAt(mesh.count, o.matrix)
    mesh.setColorAt(mesh.count++, color)
  }
  let lastX = Infinity,
    lastZ = Infinity
  // Select before Three uploads instance buffers, including on the first
  // frame after a teleport or a change of launch site.
  const previous = scene.onBeforeRender
  scene.onBeforeRender = function (renderer, scene, camera, target) {
    previous.call(this, renderer, scene, camera, target)
    const { x, z } = camera.position
    if (Math.hypot(x - lastX, z - lastZ) < 6) return
    lastX = x
    lastZ = z
    const id = key(x, z)
    for (const mesh of all) mesh.count = 0
    for (let a = -2; a <= 2; a++)
      for (let b = -2; b <= 2; b++) {
        const list = cells.get(id + a + b * 128)
        if (!list) continue
        for (const [[X, y, Z, h, rot, scale, color], i] of list) {
          if (Math.hypot(X - x, Z - z) > 69) continue
          const [limbs, sprays] = branches[i]
          if (
            stems.count >= stems.instanceMatrix.count ||
            limbs.count >= limbs.instanceMatrix.count
          )
            continue
          const { trunk, radius } = shapes[i]
          const foot = grade(X, Z) - 0.29
          const size = h * scale
          tint
            .set(i === 4 ? 0xfff9ec : 0xeedacb)
            .multiplyScalar((i === 4 ? 1.55 : 0.77) + rot * 0.11)
          o.rotation.y = rot
          o.position.set(X, foot, Z)
          o.scale.set(size * radius, y + h * trunk - foot + 0.04, size * radius)
          o.updateMatrix()
          // Shear each horizontal ring along the bank. Its centre stays
          // vertical and the shared root tips follow the local grade.
          const reach = 4 * size * radius
          const dx = (grade(X + reach, Z) - grade(X - reach, Z)) / (2 * reach)
          const dz = (grade(X, Z + reach) - grade(X, Z - reach)) / (2 * reach)
          const e = o.matrix.elements
          e[1] = dx * e[0] + dz * e[2]
          e[9] = dx * e[8] + dz * e[10]
          // Keep the downhill edge of the sheared top ring inside the crown.
          // One radius includes its fluting and the bend in the centreline.
          e[5] += size * radius * Math.hypot(dx, dz)
          place(stems, tint)
          o.position.set(X, y, Z)
          o.scale.set(size, h, size)
          o.updateMatrix()
          place(limbs, tint)
          place(sprays, color)
        }
      }
    for (const mesh of all) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
}

export function forestMeshes(scene, month, shade, maps, grade, rng, rain) {
  const winter = month >= 11 || month < 4
  // Soft contact under the trees is baked into the native four-metre ground grid.
  const sets = Array.from({ length: 6 }, () => [])
  const occupied = clearings()
  const position = new T.Object3D()
  for (let i = 0; i < 67200; i++) {
    const x = rng() * 2900 - 1450,
      z = rng() * 2900 - 1450,
      h = height(x, z)
    if (
      sand(x, z) ||
      clearing(x, z) ||
      h < 0.25 ||
      rng() > 0.11 + forest(x, z) * 1.45 ||
      woodedDocks.some((d) => (x - d.x) ** 2 + (z - d.z) ** 2 < 12 ** 2)
    )
      continue
    // Grove-scale variation breaks up the even horizon across open water.
    const grove = Math.sin(x / 61 + z / 112) * Math.cos(z / 87)
    const id = Math.min(
        5,
        Math.floor(rng() * 6 + 0.88 * (1 + Math.sin(x * 0.048 + z * 0.065)) * (grove < 0 ? 1 : 0)),
      ),
      size = (8 + rng() * 17) * (1 + 0.32 * grove)
    const angle = rng() * 3.14
    if (!occupied(x, z)) sets[id].push([x, h - 1.2, z, size, angle])
  }
  for (const d of woodedDocks) {
    for (let i = 0; i < 32; i++) {
      const p = offset(d, -4 - rng() * 15, (i % 2 ? 1 : -1) * (7 + rng() * 23))
      if (!clearing(p.x, p.z) && !occupied(p.x, p.z) && height(p.x, p.z) > 0.2)
        sets[i % 6].push([p.x, height(p.x, p.z) - 0.7, p.z, 10 + 14 * rng(), rng() * 3])
    }
  }
  landmarkTrees(sets)
  const shapes = sets.map((_, i) => crown(i, winter, month === 10))
  const hills = hillTrees(maps.streets, occupied, grade)
  const canopy = shapes.map((shape, i) => winter && maps.streets && i >= 3 ? winterCrown(i) : shape)
  if (maps.streets) maps.hillShade = hillShade(hills, winter)
  const base = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0)
  hills.forEach((group, i) => {
    const trees = sets[i] ?? []
    if (!trees.length && !group.length) return
    const map = shapes[i]?.atlas ?? woodlot(canopy, i - 6, winter)
    const mat = vegetation({ map }, rain, true, null, i >= 6)
    const hillTint = new T.Color(i < 3 ? 0xe6efcb : winter ? 0xdad6de : 0xe9efe4)
    function addHills(mesh, stands, offset) {
      const tint = new T.Color()
      stands.forEach(([x, y, z, size, rot, scale, light], j) => {
        position.position.set(x, y, z)
        position.scale.set(size * (canopy[i]?.width ?? 1) * scale, size, 1)
        position.rotation.y = rot
        position.updateMatrix()
        mesh.setMatrixAt(offset + j, position.matrix)
        mesh.setColorAt(offset + j, tint.copy(hillTint).multiplyScalar(i < 3 ? 0.34 + light : light))
      })
      scene.add(mesh)
    }
    if (i >= 6) {
      // A single ring surrounds both cameras and can never be culled.
      // Give each octant its own bounds in the main and reflected views.
      const sectors = Array.from({ length: 8 }, () => [])
      for (const tree of group) {
        const angle = Math.atan2(tree[2], tree[0])
        sectors[Math.floor(angle * 4 / Math.PI + 8) % 8].push(tree)
      }
      for (const sector of sectors)
        if (sector.length) addHills(new T.InstancedMesh(base, mat, sector.length), sector, 0)
      return
    }
    if (canopy[i] !== shapes[i]) {
      const bare = vegetation({ map: canopy[i].atlas }, rain, true)
      addHills(new T.InstancedMesh(base, bare, group.length), group, 0)
      group = []
    }
    const m = new T.InstancedMesh(base, mat, trees.length + group.length)
    trees.forEach(([x, y, z, size, rot], j) => {
      const u = (x + 1500) / 4,
        v = (z + 1500) / 4,
        radius = 0.72 + size * 0.062
      for (let a = Math.ceil(u - radius); a <= u + radius; a++)
        for (let b = Math.ceil(v - radius); b <= v + radius; b++) {
          const weight = clamp(1 - ((a - u) ** 2 + (b - v) ** 2) / (radius * radius))
          shade[a + b * 751] += weight * (winter && i >= 3 ? 0.42 : 0.94)
        }
      const scale = i < 3 ? 0.9 + rng() * 0.56 : 0.86 + rng() * 0.38
      const width = size * shapes[i].width * scale
      const color = new T.Color(0xfaf6eb).multiplyScalar(0.53 + rng() * 0.58)
      trees[j].push(scale, color)
      // The far crown receives full sky light without the shadows between its limbs.
      const distant = color.clone().multiplyScalar(i < 3 ? 0.79 : 0.73)
      position.position.set(x, y, z)
      position.scale.set(width, size, 1)
      position.rotation.y = rot
      position.updateMatrix()
      m.setMatrixAt(j, position.matrix)
      m.setColorAt(j, distant)
    })
    addHills(m, group, trees.length)
  })
  localTrees(scene, sets, shapes, maps, grade, rain)
  for (let i = 0; i < shade.length; i++) {
    const k = 0.32 + 0.68 / (1 + shade[i])
    shade[i] = k
  }
  return { occupied, sets }
}
