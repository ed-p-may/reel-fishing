import * as T from 'three'
import { initLake, siteDocks, gis } from '../src/lake.js'
import { buildSites, limits } from '../src/sites.js'
import { grade, groundMarks, thatchMap } from '../src/ground.js'
import { ground, shoreline, trailSteps, rng } from '../src/land.js'
import { streetMap } from '../src/streets.js'
import { forestMeshes } from '../src/forest.js'
import { crown } from '../src/woodland.js'
import { cottages } from '../src/cottages.js'
import { understory } from '../src/understory.js'
import { patches } from '../src/access.js'

// Keep transforms, repeated shapes and painted canvases separate. All numbers
// are little endian. Godot reconstructs the draw groups, LOD and lighting.
window.bake = buf => {
  initLake(buf)
  siteDocks()
  const survey = { rain: { value: 0 }, day: { value: 1 } }
  const maps = { streets: streetMap(gis.roads), barkNormal: new T.Texture() }
  const scene = new T.Scene()
  const terrain = ground(scene, survey, false, maps).geometry
  const shade = new Float32Array(terrain.userData.firstDetail)
  const collect = () => scene.children.splice(0)
  collect()
  const { sets, occupied } = forestMeshes(scene, 7, shade, maps, grade, rng, survey.rain)
  const trees = collect()
  const entries = cottages(scene, shade, survey.day, maps, grade, rng, 7, survey.rain)
  const houses = collect()
  const marks = groundMarks(entries, grade)
  marks.shadeSand = thatchMap().shadeSand
  for (const group of sets) for (const [x, , z, size] of group) {
    marks.stamp(x, z, size * 0.19, -69)
    marks.stamp(x, z, 0.78 + size * 0.043, -114)
  }
  trailSteps(scene, marks, maps, survey.rain)
  const paths = collect()
  const offRock = shoreline(scene, false, maps, marks, survey.rain)
  const shore = collect()
  buildSites(scene, 7, terrain, maps, survey.rain, marks.root, marks.stamp)
  const sites = collect()
  understory(scene, 7, grade, occupied, survey, marks.worn, offRock)
  const herbs = collect()
  const chunks = []
  const put = a => chunks.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength))
  const ints = (...a) => put(new Int32Array(a))
  const floats = (...a) => put(new Float32Array(a))
  ints(0x53485232, limits.length)
  for (const box of limits) put(new Float64Array(box.slice(0, 6)))
  const roads = maps.streets.map.image
  ints(roads.width, roads.height)
  floats(...maps.streets.frame.toArray())
  put(roads.data)
  put(marks.map.image.data)
  // Compact duplicate patch edges into the row order used in Terrain.cs.
  const { position, cover, color } = terrain.attributes
  const ids = []
  for (let i = 0; i < shade.length; i++) ids.push(i)
  for (const [l, t, r, b] of patches) {
    const w = (r - l) * 2 + 1
    const rows = new Int32Array(w * ((b - t) * 2 + 1))
    for (let i = shade.length; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i)
      if (x >= l && x <= r && z >= t && z <= b) rows[2 * (x - l + w * (z - t))] = i
    }
    if (rows.includes(0)) throw Error('Missing ground vertex')
    for (const id of rows) ids.push(id)
  }
  const byte = x => Math.round(255 * Math.max(0, Math.min(1, x)))
  const surface = new Uint8Array(ids.length * 8)
  ids.forEach((id, i) => {
    const light = id < shade.length ? shade[id] : cover.getW(id)
    surface.set([byte(color.getX(id)), byte(color.getY(id)), byte(color.getZ(id)), byte(light),
      byte(cover.getX(id)), byte(cover.getY(id)), byte((1 + cover.getZ(id)) / 3), 0], 8 * i)
  })
  ints(ids.length)
  put(surface)
  const shapes = new Map(), textures = new Map()
  function texture(map) {
    if (!map?.image) return -1
    const image = map.image
    if (!textures.has(image)) textures.set(image, textures.size)
    return textures.get(image)
  }
  const groups = []
  function draw(m, kind, variant = 0, winter = -1) {
    if (!m.isMesh || !m.geometry.attributes.position.count || m.material.transparent && !m.material.alphaTest) return
    const g = m.geometry
    if (!shapes.has(g)) shapes.set(g, shapes.size)
    const tex = texture(m.material.map)
    if (m.userData.bramble) kind = 'bramble'
    else if (m.userData.shrub) kind = 'garden'
    if (g.attributes.barkUV) kind = 'landmark'
    if (g.attributes.detail) kind = 'house'
    if (g.attributes.joints) kind = 'walk'
    if (kind === 'site' && tex >= 0 && m.isInstancedMesh) kind = 'leaves'
    if (kind === 'site' && tex >= 0 && !m.isInstancedMesh) kind = 'sign'
    if (kind === 'bank' && g.attributes.recess) kind = 'rock'
    groups.push({ m, kind, variant, winter, tex, shape: shapes.get(g) })
  }
  for (const [list, kind] of [[sites, 'site'], [houses, 'garden'], [paths, 'trail'], [shore, 'bank']])
    for (const m of list) draw(m, kind)
  const winter = [3, 4, 5].map(i => crown(i, true, false))
  let species = 0
  for (const m of trees) {
    if (!m.count) continue
    if (species < 6) {
      draw(m, 'tree', species, species < 3 ? -1 : texture(winter[species - 3].atlas))
      species++
    } else draw(m, 'hills')
  }
  const local = trees.filter(m => !m.count)
  if (local.length !== 13 || species !== 6) throw Error('Tree layout changed')
  draw(local[0], 'stem')
  for (let i = 0; i < 6; i++) {
    draw(local[1 + i * 2], 'branch', i)
    draw(local[2 + i * 2], 'spray', i)
  }
  herbs.forEach((m, i) => draw(m, 'herb', i))
  ints(textures.size)
  for (const image of textures.keys()) {
    const bytes = Uint8Array.fromBase64(image.toDataURL('image/webp', 0.92).split(',')[1])
    ints(bytes.length)
    put(bytes)
  }
  ints(shapes.size)
  for (const g of shapes.keys()) {
    if (!g.attributes.normal) g.computeVertexNormals()
    const { position: p, color: c, normal: n, uv, detail } = g.attributes
    const colors = new Uint8Array(p.count * 4)
    const normals = new Int8Array(p.count * 3)
    const coords = new Float32Array(p.count * 2)
    const u = detail ?? uv
    for (let i = 0; i < p.count; i++) {
      normals.set([n.getX(i), n.getY(i), n.getZ(i)].map(v => Math.round(127 * v)), i * 3)
      colors.set([byte(c?.getX(i) ?? 1), byte(c?.getY(i) ?? 1), byte(c?.getZ(i) ?? 1),
        detail ? detail.getZ(i) + (detail.getZ(i) === 4 && detail.getW(i) > 0 ? 16 : 0) : 0], i * 4)
      if (u) coords.set([u.getX(i), u.getY(i)], 2 * i)
    }
    ints(p.count, g.index?.count ?? 0)
    if (!p.array.every(Number.isFinite)) throw Error('Invalid vertex')
    put(p.array)
    put(normals)
    put(colors)
    put(coords)
    if (g.index) put(new Int32Array(g.index.array))
  }
  const name = new TextEncoder()
  ints(groups.length)
  for (const { m, kind, variant, winter, tex, shape } of groups) {
    ints(kind.length)
    put(name.encode(kind))
    const dynamic = ['herb', 'stem', 'branch', 'spray'].includes(kind)
    const count = dynamic ? 0 : m.isInstancedMesh ? m.count : 1
    ints(variant, shape, tex, winter, count)
    const data = new Float32Array(count * 16)
    const matrix = new T.Matrix4(), tint = new T.Color()
    m.updateMatrixWorld()
    for (let i = 0; i < count; i++) {
      if (m.isInstancedMesh) m.getMatrixAt(i, matrix)
      else matrix.copy(m.matrixWorld)
      if (m.instanceColor) m.getColorAt(i, tint)
      else tint.copy(m.material.color)
      const e = matrix.elements
      data.set([e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14],
        tint.r, tint.g, tint.b, 1], i * 16)
    }
    if (!data.every(Number.isFinite)) throw Error('Invalid transform for ' + kind)
    put(data)
  }
  window.shore = new Uint8Array(chunks.reduce((n, a) => n + a.byteLength, 0))
  let at = 0
  for (const a of chunks) { window.shore.set(a, at); at += a.byteLength }
  return at
}
