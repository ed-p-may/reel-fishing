import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Float32BufferAttribute, Matrix4, Raycaster, Scene, Triangle, Vector3 } from 'three'
import { pierWalk, walkRuns, walkTufts } from '../src/pier-walk.js'
import { timber } from '../src/timber.js'
import { accessHeight, beachStart, rampStart, patches, ramp, leftEdge, rightEdge, pavementCover, uphill, across } from '../src/access.js'
import { height, patchHeight, depth, initLake, siteDocks, start, offset } from '../src/lake.js'
import { sod } from '../src/sod.js'
import { groundMarks, rootMounds } from '../src/ground.js'
import { buildSites, obstructed } from '../src/sites.js'
import { Fishing } from '../src/fishing.js'

initLake(
  Buffer.concat(
    ['bowl', 'hills', 'cover', 'sentinel'].map((k) => readFileSync('data/' + k + '.bin')),
  ).buffer,
)
siteDocks()

test('cut turf stays clear of slabs, paths and paving, and returns in the same places', () => {
  const scene = new Scene()
  const marks = groundMarks([], height)
  const update = sod(scene, false, height, marks, { value: 0 })
  const mesh = scene.children[0]
  const pose = offset(ramp, -10, -12)
  const runs = walkRuns()
  update(pose)
  assert.ok(mesh.count > 100)
  const matrix = new Matrix4()
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix)
    const { x, y, z } = new Vector3().setFromMatrixPosition(matrix)
    assert.ok(Math.abs(y - height(x, z)) < 0.004)
    assert.ok(!marks.worn(x, z) && pavementCover(x, z) < 0.45)
    const blade = new Vector3()
    const vertices = mesh.geometry.attributes.position
    for (let k = 0; k < vertices.count; k++) {
      blade.fromBufferAttribute(vertices, k).applyMatrix4(matrix)
      const u = uphill(blade.x, blade.z), v = -across(blade.x, blade.z)
      assert.ok(pavementCover(blade.x, blade.z) < 0.5)
      assert.ok(!runs.some(([a, b, c, d]) => u >= a && u <= b && v >= c && v <= d))
    }
  }
  const snapshot = () => mesh.instanceMatrix.array.slice(0, mesh.count * 16)
  const before = snapshot()
  update({ x: 0, z: 0 })
  assert.equal(mesh.count, 0)
  assert.equal(mesh.visible, false)
  update({ x: 92, z: 945 })
  assert.ok(mesh.count > 100)
  update(pose)
  assert.deepEqual(snapshot(), before)
})

test('pier walk spans the full width across the slope and both slab junctions', () => {
  const mesh = pierWalk()
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  function surface(u, left) {
    const { x, z } = offset(ramp, -u, -left)
    ray.ray.origin.set(x, 5, z)
    return ray.intersectObject(mesh)[0]?.point.y
  }
  for (const side of [-1, 1]) {
    assert.ok(surface(10 + side * 0.73, 10.1) > 0)
    assert.equal(surface(10 + side * 0.8, 10.1), undefined)
    assert.ok(surface(13.21, 16 + side * 0.73) > 0)
    assert.equal(surface(13.21, 16 + side * 0.8), undefined)
    assert.ok(surface(1.5, 18.8 + side * 0.73) > 0)
  }
  // Both sides of the joint must meet at each of the four landing corners.
  for (const [u, left, sign] of [[10.77, 15.25, 1], [10.77, 16.75, 1], [9.23, 18.05, -1], [9.23, 19.55, -1]]) {
    assert.ok(Math.abs(surface(u - sign * 0.02, left) - surface(u + sign * 0.02, left)) < 0.002)
  }
  for (const [u, left] of [[10, 16], [10, 18.8], [10, 5.78], [-0.83, 19.53]]) {
    const { x, z } = offset(ramp, -u, -left)
    const rise = surface(u, left) - height(x, z)
    assert.ok(rise > 0 && rise < 0.1, `slab at ${u}, ${left} has rise ${rise}`)
  }
})

test('exposed slab edges carry the control joints and span both texture axes', () => {
  const { attributes: { joints }, index } = pierWalk().geometry
  let faces = 0
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = index.array.subarray(i, i + 3)
    if (joints.getZ(a) >= 0) continue
    const u = (j) => joints.getX(j) - joints.getX(a)
    const v = (j) => joints.getZ(j) - joints.getZ(a)
    assert.ok(Math.abs(u(b) * v(c) - u(c) * v(b)) > 1e-7)
    assert.ok(joints.getZ(b) < 0 && joints.getZ(c) < 0)
    if (joints.getX(a) === 0) assert.equal(joints.getY(a), 0)
    faces++
  }
  assert.ok(faces)
})

test('the walk clears the rendered bank and grass roots stay off the concrete and drive', () => {
  const { position, joints } = pierWalk().geometry.attributes
  for (let i = 0; i < position.count; i++) {
    if (joints.getZ(i) < 0) continue
    const x = position.getX(i), z = position.getZ(i)
    const a = Math.floor(2 * x) / 2, b = Math.floor(2 * z) / 2
    const u = 2 * (x - a), v = 2 * (z - b)
    const ground = u + v < 1
      ? (1 - u - v) * height(a, b) + u * height(a + 0.5, b) + v * height(a, b + 0.5)
      : (u + v - 1) * height(a + 0.5, b + 0.5) + (1 - v) * height(a + 0.5, b) + (1 - u) * height(a, b + 0.5)
    const rise = position.getY(i) - ground
    assert.ok(rise > 0 && rise < 0.1)
  }
  const runs = walkRuns()
  const tufts = walkTufts(false)
  assert.ok(tufts.size)
  for (const group of tufts.values()) {
    for (const { X, Z } of group) {
      const u = uphill(X, Z), v = -across(X, Z)
      assert.ok(pavementCover(X, Z) <= 0.5)
      assert.ok(runs.every(([a, b, c, d]) => u < a || u > b || v < c || v > d))
    }
  }
})

test('launch striping follows both curved shoulders and opens into the pull-off', () => {
  function cover(u, r) {
    const p = offset(ramp, -u, r)
    return pavementCover(p.x, p.z)
  }
  for (const u of [2, 18, 34, 86, 108, 150]) {
    for (const side of [-1, 1]) {
      const edge = side < 0 ? leftEdge(u) : rightEdge(u)
      assert.ok(Math.abs(cover(u, edge) - 0.5) < 1e-9)
      assert.equal(cover(u, edge + 1.1 * side), 0)
      assert.equal(cover(u, edge - 1.1 * side), 1)
    }
  }
  assert.equal(cover(126, leftEdge(126)), 1)
  assert.equal(cover(126, -13), 1)
  assert.equal(cover(126, -16.1), 0)
})

test('beach pavement wraps the bend and leaves the adjoining gravel path open', () => {
  assert.equal(pavementCover(109, 988), 1)
  assert.equal(pavementCover(102, 989), 0)
  assert.equal(pavementCover(108, 984), 1)
  assert.equal(pavementCover(131, 979), 0.5)
  assert.ok(pavementCover(131.5, 979) < 0.5)
  assert.equal(pavementCover(129, 979, true), 1.5)
  assert.equal(pavementCover(133, 979, true), -0.5)
  assert.equal(pavementCover(133, 979), 0)
  assert.equal(pavementCover(32, 939, true), -1)
  assert.equal(pavementCover(32, 939), 0)
})

test('regrading keeps all submerged samples, the waterline and patch joins', () => {
  for (const [left, top, right, bottom] of patches) {
    for (let x = left; x <= right; x += 2)
      for (let z = top; z <= bottom; z += 2) {
        assert.equal(accessHeight(x, z, -0.21), -0.21)
        assert.equal(accessHeight(x, z, 0), 0)
        if ([left, right].includes(x) || [top, bottom].includes(z))
          assert.equal(accessHeight(x, z, 3), 3)
      }
  }
})

// The middle of the swimming beach excludes the reeds and furniture.
// A loose fragment must emerge from the rendered triangles, even on a slope.
function checkBeachWash(scene) {
  let count = 0
  for (const { geometry } of scene.children) {
    const { position, barkUV } = geometry.attributes
    if (!barkUV) continue
    const indices = geometry.index.array
    const rise = (j) => position.getY(j) - patchHeight(position.getX(j), position.getZ(j))
    for (let i = 0; i < indices.length; i += 3) {
      const j = indices[i]
      const x = position.getX(j), z = position.getZ(j)
      if (x < 50 || x > 65 || z < 938 || z > 950 || position.getY(j) > 0.2) continue
      const a = rise(j), b = rise(indices[i + 1]), c = rise(indices[i + 2])
      assert.ok(Math.min(a, b, c) < 0 && Math.max(a, b, c) > 0, 'wash must meet the sand')
      count++
    }
  }
  assert.ok(count > 1000)
}

// Check the sign against the actual rendered glacial stone. The seeded
// rock transform and the slope matter here, not just the collision radius.
function checkLaunchNotice(scene) {
  const datum = height(154, 966)
  const local = new Matrix4().makeTranslation(154, datum, 966).multiply(new Matrix4().makeRotationY(1.73)).invert()
  const parts = [new Box3(), new Box3(), new Box3()]
  const v = new Vector3(), transform = new Matrix4(), triangle = new Triangle()
  for (const mesh of scene.children) {
    const { position, exposure } = mesh.geometry.attributes
    if (!exposure) continue
    for (let j = 0; j < position.count; j++) {
      const id = exposure.getX(j)
      if (id < -2) continue
      v.fromBufferAttribute(position, j).applyMatrix4(local)
      if (Math.abs(v.z) < 0.15 && Math.abs(v.x) < 0.8)
        parts[id >= 0 ? 0 : v.x < 0 ? 1 : 2].expandByPoint(v)
    }
  }
  assert.ok(parts.every((bounds) => !bounds.isEmpty()))
  const shoe = new Box3()
  for (const mesh of scene.children) {
    const { position, barkUV } = mesh.geometry.attributes
    if (!barkUV) continue
    for (let j = 0; j < position.count; j++) {
      if (barkUV.getY(j) !== -1) continue
      v.fromBufferAttribute(position, j).applyMatrix4(local)
      if (Math.abs(v.x + 0.598) < 0.095 && Math.abs(v.z) < 0.09 && v.y > 0.64 && v.y < 0.80)
        shoe.expandByPoint(v)
    }
  }
  assert.ok(!shoe.isEmpty() && shoe.max.y >= parts[1].min.y, 'post must reach the steel shoe')
  let stones = 0, seated = false
  for (const mesh of scene.children) {
    if (!mesh.isInstancedMesh || !mesh.geometry.attributes.bank) continue
    const { position } = mesh.geometry.attributes
    for (let j = 0; j < mesh.count; j++) {
      mesh.getMatrixAt(j, transform)
      if (v.setFromMatrixPosition(transform).applyMatrix4(local).length() > 2) continue
      stones++
      transform.premultiply(local)
      for (let k = 0; k < position.count; k += 3) {
        triangle.a.fromBufferAttribute(position, k).applyMatrix4(transform)
        triangle.b.fromBufferAttribute(position, k + 1).applyMatrix4(transform)
        triangle.c.fromBufferAttribute(position, k + 2).applyMatrix4(transform)
        if (shoe.intersectsTriangle(triangle)) seated = true
        assert.ok(parts.every((bounds) => !bounds.intersectsTriangle(triangle)), 'stone intersects notice or post')
      }
    }
  }
  assert.ok(stones && seated, 'the steel shoe must meet the rock')
}

test('the two walking routes reach fishable water in leaf-off and summer scenes', (t) => {
  // Canvas painting is checked in-browser. Exercise the actual geometry and
  // collision assembly here without a GPU.
  const noop = () => {}
  const ctx = new Proxy({ createRadialGradient: () => ({ addColorStop: noop }) }, {
    get: (target, key) => target[key] ?? noop,
  })
  const doc = globalThis.document
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => {
    if (doc) globalThis.document = doc
    else delete globalThis.document
  })
  for (const month of [7, 12]) {
    const scene = new Scene()
    const position = new Float32BufferAttribute([106, height(106, 981), 981, 103, height(103, 981), 981], 3)
    const color = new Float32BufferAttribute(new Float32Array(6).fill(1), 3)
    const cover = new Float32BufferAttribute(new Float32Array(8).fill(1), 4)
    const marks = groundMarks([], height)
    const { map, worn } = marks
    const root = (2048 + 2 * 943) * 4096 + 2048 + 2 * 90
    const before = map.image.data.slice()
    const terrain = { attributes: { position, color, cover }, userData: { firstDetail: 0 } }
    buildSites(scene, month, terrain, undefined, undefined, marks.root, marks.stamp)
    const beds = scene.children.filter((m) => m.userData.shrub)
    assert.equal(beds.reduce((n, group) => n + group.count, 0), 208)
    for (const plants of beds) {
      const matrix = new Matrix4()
      for (let i = 0; i < plants.count; i++) {
        plants.getMatrixAt(i, matrix)
        const { x, z } = new Vector3().setFromMatrixPosition(matrix)
        assert.ok(marks.sample(x, z) < 100, 'ground darkens around the hedge canes')
        const t = Math.min(1, Math.max(0, ((x - 49) * 18 + (z - 960) * 14) / 520))
        assert.ok(Math.hypot(x - 49 - 18 * t, z - 960 - 14 * t) > 1, 'keep the rail clear')
      }
    }
    assert.equal(marks.roots.length, 15 * 9)
    const bank = rootMounds(marks.roots, height).attributes
    assert.ok(bank.normal.array.every(Number.isFinite))
    for (let k = 0; k < bank.position.count; k++) {
      const p = new Vector3().fromBufferAttribute(bank.position, k)
      const rise = p.y - height(p.x, p.z)
      if (p.y < 0.15 || k % 70 < 7 || k % 70 >= 63 || k % 7 === 0 || k % 7 === 6) assert.ok(rise < 0)
      if (rise > 0) {
        const u = uphill(p.x, p.z), v = -across(p.x, p.z)
        assert.ok(pavementCover(p.x, p.z) < 0.5, 'root soil off pavement')
        assert.ok(!walkRuns().some(([a, b, c, d]) => u >= a && u <= b && v >= c && v <= d), 'root soil off concrete')
      }
      assert.ok(rise < 0.11)
      assert.ok(bank.normal.getY(k) > 0)
    }
    assert.ok(map.image.data[root] < before[root], 'bare soil follows the hardwood at Town Beach')
    assert.equal(worn(90, 943), false)
    for (let i = 0; i < before.length; i++) {
      if (before[i] !== map.image.data[i]) assert.ok(before[i] <= 154 && map.image.data[i] < before[i])
    }
    checkLaunchNotice(scene)
    checkBeachWash(scene)
    assert.ok(cover.getW(0) < cover.getW(1) * 0.35, 'contact shade stays close to the boulder')
    assert.equal(position.getY(0), Math.fround(height(106, 981)))
    const swingFeet = new Set()
    let leafSprays = 0, boulders = 0
    scene.traverse((m) => {
      const pos = m.geometry?.attributes.position
      if (!pos) return
      assert.ok(pos.array.every(Number.isFinite))
      assert.ok(!m.geometry.index || m.geometry.index.array.every((i) => i < pos.count))
      if (m.isInstancedMesh && m.geometry.attributes.bank) {
        const matrix = new Matrix4(), v = new Vector3()
        for (let j = 0; j < m.count; j++) {
          m.getMatrixAt(j, matrix)
          const { x, z } = v.setFromMatrixPosition(matrix)
          assert.ok(obstructed(x, z), 'the visible stone must line up with its walking boundary')
          let low = Infinity, high = -Infinity
          for (let k = 0; k < pos.count; k++) {
            v.fromBufferAttribute(pos, k).applyMatrix4(matrix)
            const h = v.y - height(v.x, v.z)
            low = Math.min(low, h)
            high = Math.max(high, h)
          }
          assert.ok(low < 0 && high > 0.25, 'each parking stone crosses the local grade')
          boulders++
        }
      }
      if (m.isInstancedMesh && m.material.map?.isCanvasTexture && m.castShadow) {
        assert.ok(m.instanceMatrix.array.every(Number.isFinite))
        leafSprays += m.count
      }
      // Downhill legs used to stop above grade. Find the buried end of
      // each leg on both sides of the level crossbar.
      const surface = m.geometry.attributes.barkUV
      if (!surface) return
      assert.equal(surface.count, pos.count)
      assert.ok(surface.array.every(Number.isFinite))
      assert.equal(m.geometry.attributes.uv, surface, 'the bark normal map follows the colour grain')
      for (let i = 0; i < pos.count; i++) {
        if (surface.getY(i) !== -2) continue
        const x = pos.getX(i), z = pos.getZ(i)
        const grade = height(x, z)
        // A cloned leg must not share the height mask with the hanger collars.
        if (pos.getY(i) > grade + 1) assert.ok(surface.getX(i) > 0.4)
        if (pos.getY(i) >= grade) continue
        const local = new Vector3(x - 110, 0, z - 941).applyAxisAngle(new Vector3(0, 1, 0), 0.3)
        if (Math.abs(Math.abs(local.x) - 2.52) < 0.1 && Math.abs(Math.abs(local.z) - 1.3) < 0.3)
          swingFeet.add(Math.sign(local.x) + ',' + Math.sign(local.z))
      }
    })
    assert.equal(leafSprays > 0, month === 7, 'deciduous trees shed their foliage for winter')
    assert.equal(swingFeet.size, 4)
    assert.equal(boulders, 16)
    assert.ok(obstructed(89.857, 969.554))
    const shed = offset(ramp, -23, 12.44)
    assert.ok(obstructed(shed.x, shed.z))
    const tank = offset(ramp, -129.7, -13.3)
    assert.ok(obstructed(tank.x, tank.z))
    assert.ok(obstructed(110, 941))
    for (const spot of [rampStart, beachStart]) {
      let last = height(spot.x, spot.z)
      assert.ok(last > 0)
      let distance = 0
      while (last > 0 && distance < 45) {
        distance += 0.2
        const p = offset(spot, distance)
        assert.ok(!obstructed(p.x, p.z))
        const h = height(p.x, p.z)
        assert.ok(Math.abs(h - last) < 0.15)
        last = h
      }
      assert.ok(last <= 0)
      const dry = offset(spot, distance - 2)
      const fishing = new Fishing({ month }, noop)
      fishing.press()
      fishing.release(dry, spot.yaw)
      assert.equal(fishing.state, 'flight')
      const target = offset(dry, fishing.range, 0, spot.yaw)
      assert.ok(depth(target.x, target.z) > 0)
    }
    for (let i = -12; i < 0; i += 0.25) {
      const p = offset(start, i)
      assert.ok(!obstructed(p.x, p.z), 'walk to the dock')
    }
  }
})

test('grain follows the board through every bevel, rotation and tapered cut', () => {
  const scene = new Scene()
  const { board, finish } = timber(scene, {}, { value: 0 }, (...p) => new Vector3(...p), () => 0.5)
  board(0xb49a7b, 0, 0.4, 0, 2.25, 0.049, 0.142)
  board(0xa59882, 0, 0.3, 0, 0.074, 0.985, 0.126, -0.54)
  board(0x84715e, 0, 0.36, 0, 0.076, 0.115, 1.545, 0, 0, 0, { taper: 0.143 })
  board(0xb5ac9c, 0, 0.62, 0, 0.15, 0.034, 0.756, 0, 0, 0, {
    silvered: true,
    cuts: [-0.075, 0.075, 0.038, 0.016, 0.004],
    profile: (p) => { p.x *= 1 - Math.max(0, p.z) },
  })
  finish()
  const { index, attributes } = scene.children[0].geometry
  const { uv, position } = attributes
  assert.equal(uv.count, position.count)
  const surfaces = new Set()
  const surface = (u) => {
    if (u < -32) return 'silvered cut'
    if (u < -20) return 'plain cut'
    return u > -7 ? 'silvered face' : 'plain face'
  }
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = index.array.subarray(i, i + 3)
    const kinds = [a, b, c].map((j) => surface(uv.getX(j)))
    assert.ok(kinds.every((kind) => kind === kinds[0]), 'triangle crosses material bands')
    surfaces.add(kinds[0])
    const area =
      (uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a)) -
      (uv.getX(c) - uv.getX(a)) * (uv.getY(b) - uv.getY(a))
    assert.ok(Math.abs(area) > 1e-8, 'UV triangle must span both axes')
  }
  assert.equal(surfaces.size, 4)
})
