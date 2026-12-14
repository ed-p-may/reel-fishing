import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Matrix4, Scene, Texture, Vector3 } from 'three'
import { hillEdge, hillStep, hillTrees, joinHills, surveyEdge } from '../src/hills.js'
import { streetMap } from '../src/streets.js'
import { shoreStones } from '../src/stone.js'
import { cottages } from '../src/cottages.js'
import { forestMeshes } from '../src/forest.js'
import { gis, initLake, siteDocks, docks, height, pier, random } from '../src/lake.js'
import { shrubClearance, shrubs } from '../src/woodland.js'
import { trailSteps } from '../src/land.js'
import { groundMarks } from '../src/ground.js'
import { understory } from '../src/understory.js'

initLake(
  Buffer.concat(
    ['bowl', 'hills', 'cover', 'sentinel'].map((k) => readFileSync('data/' + k + '.bin')),
  ).buffer,
)
siteDocks()

test('each survey segment joins the hills with no open seams or overturned triangles', () => {
  const extent = 8000
  const pts = [], colors = [], indices = []
  for (let z = -extent; z <= extent; z += hillStep)
    for (let x = -extent; x <= extent; x += hillStep) pts.push(x, height(x, z), z)
  const start = pts.length / 3
  joinHills(pts, colors, indices, extent)
  const count = pts.length / 3
  assert.equal(count - start, 8 * surveyEdge / 4)
  const edges = new Map()
  let area = 0
  for (let k = 0; k < indices.length; k += 3) {
    const [a, b, c] = indices.slice(k, k + 3)
    const dx = (i) => pts[i * 3] - pts[a * 3], dz = (i) => pts[i * 3 + 2] - pts[a * 3 + 2]
    const twice = dz(b) * dx(c) - dx(b) * dz(c)
    assert.ok(twice > 0)
    area += twice / 2
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const key = Math.min(u, v) * count + Math.max(u, v)
      edges.set(key, (edges.get(key) ?? 0) + 1)
    }
  }
  assert.equal(area, 4 * (hillEdge ** 2 - surveyEdge ** 2))
  for (const [key, n] of edges) {
    const a = Math.floor(key / count), b = key % count
    if (a < start && b >= start) assert.equal(n, 2)
    else {
      assert.equal(n, 1)
      const x = pts[a * 3], z = pts[a * 3 + 2]
      assert.equal(Math.max(Math.abs(x), Math.abs(z)), a < start ? hillEdge : surveyEdge)
      assert.equal(Math.hypot(x - pts[b * 3], z - pts[b * 3 + 2]), a < start ? hillStep : 4)
      assert.equal(pts[a * 3 + 1], height(x, z))
    }
  }
})

test('the outer forest stays beyond the walking range and clears mapped roads', () => {
  const streets = streetMap(gis.roads)
  const segments = []
  for (const path of gis.roads) {
    for (let i = 1; i < path.length; i++) {
      const [a, b] = path[i - 1], [c, d] = path[i]
      if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d)) < 1440) continue
      const u = c - a, v = d - b
      segments.push({ a, b, u, v, length2: u * u + v * v })
    }
  }
  let nearest = Infinity
  const groves = hillTrees(streets, () => false, height)
  for (const trees of groves) {
    assert.ok(trees.length)
    for (const [x, y, z] of trees) {
      assert.ok(Number.isFinite(y))
      assert.ok(Math.max(Math.abs(x), Math.abs(z)) > 1450)
      for (const { a, b, u, v, length2 } of segments) {
        const t = Math.min(1, Math.max(0, ((x - a) * u + (z - b) * v) / (length2 || 1)))
        nearest = Math.min(nearest, (x - a - t * u) ** 2 + (z - b - t * v) ** 2)
      }
    }
  }
  assert.ok(Number.isFinite(nearest) && nearest >= 8 ** 2, '3 m half-width plus 5 m setback')
})

test('mapped roads share the terrain across bends and junctions without closing the verge', () => {
  const { paved } = streetMap([
    [[-16, 0], [0, 0], [0, 0], [12, 12]],
    [[0, 0], [0, -20]],
  ])
  assert.ok(paved(0, 0))
  assert.ok(paved(-9, 2.95))
  assert.ok(!paved(-9, 3.05))
  assert.ok(paved(-9, 3.05, 0.1))
  assert.ok(paved(8, 4))
  assert.ok(!paved(8, 3))
  assert.ok(!paved(-6, -5))
  assert.ok(!paved(100, -20))
  const streets = streetMap(gis.roads)
  for (const path of gis.roads) {
    for (let j = 1; j < path.length; j++) {
      const [x, z] = path[j - 1], [X, Z] = path[j]
      const n = Math.max(1, Math.ceil(Math.hypot(x - X, z - Z)))
      for (let i = 0; i <= n; i++) assert.ok(streets.paved(x + (X - x) * i / n, z + (Z - z) * i / n))
    }
  }
})

test('shore stones keep seeded transforms and follow the bank across mesh sizes and cells', () => {
  const scene = new Scene()
  const seed = random(709)
  const grade = (x, z) => x / 8 - z / 4
  const points = [[1, 0, 3, 1.1], [100, 0, 2, 1.1], [3, 0, 1, 0]]
  shoreStones(scene, points, seed, grade, { stamp() {} }, new Texture(), { value: 0 })
  const [first, gravel, next] = scene.children
  assert.ok(gravel.geometry.attributes.position.count < first.geometry.attributes.position.count)
  assert.equal(first.geometry.attributes.position, next.geometry.attributes.position)
  assert.notEqual(first.geometry.attributes.bank, next.geometry.attributes.bank)
  for (const m of scene.children) {
    const matrix = new Matrix4()
    m.getMatrixAt(0, matrix)
    const { x, y, z } = new Vector3().setFromMatrixPosition(matrix)
    const scale = new Vector3().setFromMatrixScale(matrix)
    assert.ok(Math.abs(grade(x, z) - y - scale.y * 0.31) < 1e-6)
    assert.deepEqual([...m.geometry.attributes.bank.array], [0.125, -0.25])
  }
  // The pebble in the first cell consumes its own draw before the second cell.
  assert.deepEqual([...next.instanceMatrix.array].map((n) => +n.toFixed(6)), [
    0.606711, 0.08891, -0.331652, 0, -0.047439, 0.481938, 0.042416, 0,
    0.326487, -0.019958, 0.591912, 0, 100, 11.849302, 2, 1,
  ])
  assert.equal(seed(), 0.509495904436335)
})

test('a rotated tread clears projecting stone faces without moving adjacent rocks', () => {
  function build(steps) {
    const scene = new Scene()
    const marks = { steps, stamp() {} }
    const seed = random(709)
    shoreStones(scene, [[1, 0, 3, 1.1], [1, 0, 5, 1.1]], seed, () => 1, marks, new Texture(), { value: 0 })
    return { mesh: scene.children[0], next: seed() }
  }
  const original = build([])
  const { mesh, next } = build([[0.6, 0.7, 3, Math.PI / 2, 0.45, 1]])
  assert.equal(next, original.next)
  const before = [...original.mesh.instanceMatrix.array]
  const after = [...mesh.instanceMatrix.array]
  assert.ok(after[13] < before[13])
  before[13] = after[13]
  assert.deepEqual(after, before)
  const transform = new Matrix4()
  mesh.getMatrixAt(0, transform)
  const positions = mesh.geometry.attributes.position
  let count = 0
  for (let i = 0; i < positions.count; i++) {
    const p = new Vector3().fromBufferAttribute(positions, i).applyMatrix4(transform)
    if (p.x < 0.52 || p.x > 1.12 || Math.abs(p.z - 3) > 0.755) continue
    assert.ok(p.y < 0.985)
    count++
  }
  assert.ok(count > 0)
})

test('shore paths stay open through shadow stamps and steps stay above water', () => {
  const { stamp, worn, steps } = groundMarks([], height)
  for (const { x, z } of docks.slice(1)) {
    assert.ok(worn(x, z))
    stamp(x, z, 1.7, -92)
    assert.ok(worn(x, z))
  }
  assert.ok(steps.length)
  for (const [x, y, z] of steps) {
    assert.equal(y, height(x, z))
    assert.ok(y > 0)
    assert.ok(worn(x, z))
  }
})

test('return trips restore the same shoreline planting and open water clears it', (t) => {
  mockCanvas(t)
  const { worn } = groundMarks([], height)
  for (const month of [7, 12]) {
    const scene = new Scene()
    const move = understory(
      scene,
      month,
      height,
      () => false,
      { time: { value: 0 }, wind: { value: 1 } },
      worn,
    )
    const bank = { x: -456, z: -195 }
    move(bank)
    const snapshot = () => scene.children.map((m) => m.instanceMatrix.array.slice(0, 16 * m.count))
    const original = snapshot()
    assert.ok(original[0].length)
    assert.equal(original[1].length > 0, month === 7, 'ferns die back in winter')
    if (month === 7) {
      const rock = new Scene()
      const x = original[1][12], z = original[1][14]
      const clear = (a, b) => Math.hypot(a - x, b - z) > 0.42
      understory(rock, month, height, () => false, {}, worn, clear)(bank)
      const ferns = rock.children[1]
      assert.ok(ferns.count)
      for (let i = 0; i < ferns.count; i++) {
        const pos = ferns.instanceMatrix.array
        assert.ok(clear(pos[i * 16 + 12], pos[i * 16 + 14]))
      }
      for (const k of [0, 2, 3]) {
        const m = rock.children[k]
        assert.deepEqual(m.instanceMatrix.array.slice(0, m.count * 16), original[k])
      }
    }
    const fronds = scene.children[1].geometry
    assert.ok(fronds.attributes.position.array.every(Number.isFinite))
    assert.ok(fronds.attributes.normal.array.every(Number.isFinite))
    assert.ok(fronds.index.array.every((i) => i < fronds.attributes.position.count))
    for (const matrices of original) {
      for (let i = 0; i < matrices.length; i += 16) {
        const x = matrices[i + 12],
          z = matrices[i + 14]
        assert.ok(height(x, z) > 0 && !pier(x, z) && !worn(x, z))
      }
    }
    move({ x: bank.x + 9, z: bank.z })
    move({ x: -150, z: -110 })
    assert.ok(scene.children.every((m) => !m.count))
    move(bank)
    assert.deepEqual(snapshot(), original)
  }
})

test('trail construction gives steep sections level fill and finite timber transforms', () => {
  const scene = new Scene()
  const marks = groundMarks([], height)
  trailSteps(scene, marks, { wash: null, bark: null })
  const bed = scene.children.find((m) => !m.isInstancedMesh).geometry
  const transform = new Matrix4()
  const remaining = new Set(marks.steps)
  for (const group of scene.children.filter((m) => m.userData.shoreSection)) {
    assert.ok(Number.isFinite(group.boundingSphere.radius))
    assert.ok(group.instanceMatrix.array.every(Number.isFinite))
    assert.ok(group.instanceColor.array.every(Number.isFinite))
    if (!group.castShadow) continue
    for (let i = 0; i < group.count; i += 5) {
      group.getMatrixAt(i, transform)
      const nose = new Vector3(0, 0.5, 0).applyMatrix4(transform)
      const step = marks.steps.find(([x, , z, , , top]) => Math.hypot(nose.x - x, nose.y - top, nose.z - z) < 0.0001)
      assert.ok(remaining.delete(step))
      for (const side of [1, 2]) {
        group.getMatrixAt(i + side, transform)
        const stake = new Vector3(0.5, 0, 0).applyMatrix4(transform)
        assert.ok(stake.y > nose.y && stake.y < nose.y + 0.06)
      }
    }
  }
  assert.equal(remaining.size, 0)
  const positions = bed.attributes.position
  assert.ok(positions.array.every(Number.isFinite))
  assert.ok(bed.index.array.every((i) => i < positions.count))
  let i = 0,
    level = 0
  for (const section of marks.paths.flat()) {
    if (section.step) {
      assert.equal(positions.getY(i + 2), positions.getY(i + 7))
      level++
    }
    i += 10
  }
  assert.ok(level > 0)
})

test('a turning handrail bears on strapped posts at every splice', () => {
  const scene = new Scene()
  const path = Array.from({ length: 7 }, (_, i) => {
    const angle = 0.05 * i
    const a = 10 * (1 - Math.cos(angle)), c = 10 * Math.sin(angle)
    return { a, b: i * 0.2, c, angle, step: true, y: (i + 1) * 0.2,
      u: a + Math.sin(angle) * 0.5, v: c + Math.cos(angle) * 0.5 }
  })
  const steps = path.map(({ a, b, c, y, angle }) => [a, b, c, angle, 0.42, y + 0.053])
  trailSteps(scene, { paths: [path], steps }, { wash: null })
  const [timber, straps] = scene.children.filter((m) => m.isInstancedMesh && !m.userData.shoreSection)
  assert.equal(straps.count, 3)
  const contacts = [], ends = []
  const transform = new Matrix4()
  for (let i = 0; i < timber.count; i++) {
    timber.getMatrixAt(i, transform)
    const axis = new Vector3().setFromMatrixColumn(transform, 0).normalize()
    if (axis.y > 0.9) contacts.push(new Vector3(0.5, 0, 0).applyMatrix4(transform))
    else for (const x of [-0.5, 0.5]) ends.push(new Vector3(x, 0, 0).applyMatrix4(transform))
  }
  assert.equal(contacts.length, 3)
  assert.equal(ends.length, 4)
  for (let i = 0; i < straps.count; i++) {
    straps.getMatrixAt(i, transform)
    const seat = new Vector3().setFromMatrixPosition(transform)
    assert.ok(contacts[i].distanceTo(seat) < 0.03)
    assert.equal(ends.filter((end) => end.distanceTo(seat) < 0.015).length, i === 1 ? 2 : 1)
  }
})

test('woody stems avoid ledges across cell boundaries and still grow in gravel', () => {
  const clear = shrubClearance([[-4.1, 1, -0.3, 1.8], [6, 2, 8.1, 0.8], [0, 0, 0, 0.2]])
  assert.equal(clear(-3.7, 0.7), false)
  assert.equal(clear(6, 7.8), false)
  assert.equal(clear(-4, 1.6), true)
  assert.equal(clear(0, 0), true)
})

test('wild cane patches shed their leaves without moving neighbouring garden plants', (t) => {
  mockCanvas(t)
  const plants = [[2, 4, 1, 1], [3, 2, 2, 1.2], [8, 2, 5, 0.83]]
  const garden = new Scene()
  shrubs(garden, plants, false)
  const expected = garden.children[0].instanceMatrix.array
  plants[1].push(true)
  const stems = []
  for (const winter of [false, true]) {
    const scene = new Scene()
    shrubs(scene, plants, winter)
    const wild = scene.children.find((m) => m.userData.bramble)
    assert.equal(wild.count, 1)
    const { near, far } = wild.userData.bramble
    assert.ok(far.index.count < near.index.count / 2)
    assert.ok(far.attributes.position.array.every(Number.isFinite))
    const detailed = new Set()
    const key = (pos, i) => new Vector3().fromBufferAttribute(pos, i).toArray().join(',')
    for (let i = 0; i < near.attributes.position.count; i++) detailed.add(key(near.attributes.position, i))
    for (let i = 0; i < far.attributes.position.count; i++) {
      if (far.attributes.uv.getX(i) >= 0) assert.ok(detailed.has(key(far.attributes.position, i)))
    }
    assert.deepEqual(wild.instanceMatrix.array, expected.slice(16, 32))
    const bed = scene.children.find((m) => !m.userData.bramble)
    assert.deepEqual(bed.instanceMatrix.array.slice(16), expected.slice(32))
    const { position, uv } = wild.geometry.attributes
    const wood = []
    for (let i = 0; i < position.count; i++) {
      if (uv.getX(i) < 0) wood.push(...new Vector3().fromBufferAttribute(position, i).toArray())
      else assert.equal(winter, false)
    }
    assert.ok(wood.length && wood.every(Number.isFinite))
    if (!winter) assert.ok(wood.length < position.array.length)
    stems.push(wood)
  }
  assert.deepEqual(stems[0], stems[1])
})

function mockCanvas(t) {
  const noop = () => {}
  const ctx = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }) }, {
    get: (target, key) => target[key] ?? noop,
  })
  const doc = globalThis.document
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => {
    if (doc === undefined) delete globalThis.document
    else globalThis.document = doc
  })
}

test('porch returns land on the deck and the underside spans both ends', (t) => {
  mockCanvas(t)
  const houses = gis.houses
  t.after(() => { gis.houses = houses })
  const x = 50.51, z = 996.3
  gis.houses = [[x, z, 16, 10, 0]]
  const y = height(x, z)
  const grade = (u, b) => y + (b - z) * 0.03
  const scene = new Scene()
  const entries = cottages(scene, new Float32Array(751 ** 2).fill(1), { value: 1 }, {},
    grade, random(709), 7, { value: 0 })
  assert.equal(entries.length, 1)
  assert.ok(entries[0].z < z - 7)
  const { geometry } = scene.children.find((m) => m.geometry.attributes.detail)
  const p = geometry.attributes.position
  const vertices = Array.from({ length: p.count }, (_, i) =>
    new Vector3(p.getX(i) - x, p.getY(i) - y, z - p.getZ(i) - 5))
  for (const side of [-1, 1]) {
    const post = vertices.filter((v) => Math.abs(v.x - side * 3.81) < 0.06 && Math.abs(v.z - 0.24) < 0.001)
    assert.ok(post.some((v) => Math.abs(v.y - 0.39) < 0.001))
    assert.ok(post.some((v) => v.y > 1.35))
  }
  // Match the underside of the 38 mm floorboards.
  let area = 0
  for (let i = 0; i < geometry.index.count; i += 3) {
    const face = [0, 1, 2].map((j) => vertices[geometry.index.getX(i + j)])
    if (!face.every((v) => Math.abs(v.y - 0.352) < 0.001)) continue
    const [a, b, c] = face
    area += Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) / 2
  }
  assert.ok(Math.abs(area - 7.8 * 2.12) < 0.001)

  // A walkout is almost three metres lower. Each joist still has the
  // same finish from its own lower edge to the underside of the deck.
  const walkout = new Scene()
  cottages(walkout, new Float32Array(751 ** 2).fill(1), { value: 1 }, {},
    (u, b) => y + (b - z) * 0.55, random(709), 7, { value: 0 })
  const { position, detail } = walkout.children.find((m) => m.geometry.attributes.detail).geometry.attributes
  const edges = new Set()
  for (let i = 0; i < position.count; i++) {
    if (detail.getZ(i) !== 10) continue
    const aboveCurb = position.getY(i) - y + 2.76
    assert.ok(Math.abs(detail.getY(i) - aboveCurb) < 0.001)
    edges.add(Math.round(aboveCurb * 1000))
  }
  assert.deepEqual(edges, new Set([0, 172]))
})

test('distant woodlots render beyond play with finite transforms and shade beneath the crowns', (t) => {
  mockCanvas(t)
  const scene = new Scene()
  const maps = {
    bark: new Texture(), barkNormal: new Texture(), lichen: new Texture(), streets: streetMap(gis.roads),
  }
  forestMeshes(scene, 12, new Float32Array(751 ** 2), maps, height, random(709), { value: 0 })
  const groups = scene.children.filter((m) => m.geometry.type === 'PlaneGeometry'
    && m.material.map.image.width > m.material.map.image.height)
  assert.equal(groups.length, 3 * 8, 'three woodland types in all eight sectors')
  const { data, width } = maps.hillShade.image
  for (const mesh of groups) {
    assert.ok(mesh.count > 0)
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
    const [x, , z] = mesh.instanceMatrix.array.subarray(12, 15)
    assert.ok(Math.max(Math.abs(x), Math.abs(z)) > hillEdge)
    const u = Math.floor(x / 4 + width / 2), v = Math.floor(z / 4 + width / 2)
    assert.ok(data[u + v * width] > 0)
  }
})

test('distant trees keep their locations and the near roots follow a sloping bank', (t) => {
  mockCanvas(t)
  const scene = new Scene()
  let tilt = 0
  const grade = (x, z) => 2 + tilt * (0.21 * (x + 434) - 0.14 * (z + 190))
  const { sets } = forestMeshes(scene, 7, new Float32Array(751 ** 2), {
    bark: new Texture(), barkNormal: new Texture(), lichen: new Texture(),
  }, grade, random(709), { value: 0 })
  const far = scene.children.filter((m) => m.geometry.type === 'PlaneGeometry')
  const matrix = new Matrix4()
  assert.equal(far.length, sets.length)
  for (const [i, trees] of sets.entries()) {
    assert.equal(far[i].count, trees.length)
    for (const j of [0, trees.length - 1]) {
      far[i].getMatrixAt(j, matrix)
      assert.ok(new Vector3().setFromMatrixPosition(matrix).distanceTo(new Vector3(...trees[j])) < 0.001)
    }
  }
  scene.onBeforeRender(null, scene, { position: new Vector3(-434, 3, -190) })
  const stems = scene.children.find((m) => m.material.normalMap && !m.material.vertexColors)
  assert.ok(stems.count > 0)
  const flat = Array.from({ length: stems.count }, (_, i) => {
    stems.getMatrixAt(i, matrix)
    return new Vector3(0, 1, 0).applyMatrix4(matrix)
  })
  const pos = stems.geometry.attributes.position
  const rim = []
  for (let j = 0; j < pos.count; j++) {
    if (pos.getY(j) === 1) rim.push(new Vector3().fromBufferAttribute(pos, j))
  }
  assert.ok(rim.length > 0)
  tilt = 1
  scene.onBeforeRender(null, scene, { position: new Vector3(0, 3, 0) })
  scene.onBeforeRender(null, scene, { position: new Vector3(-434, 3, -190) })
  assert.equal(stems.count, flat.length)
  for (let i = 0; i < stems.count; i++) {
    stems.getMatrixAt(i, matrix)
    const foot = new Vector3().setFromMatrixPosition(matrix)
    const top = new Vector3(0, 1, 0).applyMatrix4(matrix)
    assert.equal(top.x, foot.x)
    assert.equal(top.z, foot.z)
    for (const p of rim)
      assert.ok(p.clone().applyMatrix4(matrix).y >= flat[i].y - 0.001, 'downhill rim reaches the crown')
    for (const p of [new Vector3(4, 0, 0), new Vector3(0, 0, 4)]) {
      p.applyMatrix4(matrix)
      assert.ok(Math.abs(p.y - foot.y - (grade(p.x, p.z) - grade(foot.x, foot.z))) < 0.001)
    }
  }
})
