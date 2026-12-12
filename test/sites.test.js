import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Scene } from 'three'
import { accessHeight, beachStart, rampStart, patches, ramp } from '../src/access.js'
import { height, depth, initLake, siteDocks, start, offset } from '../src/lake.js'
import { buildSites, obstructed } from '../src/sites.js'
import { Fishing } from '../src/fishing.js'

initLake(
  Buffer.concat(
    ['bowl', 'hills', 'cover', 'sentinel'].map((k) => readFileSync('data/' + k + '.bin')),
  ).buffer,
)
siteDocks()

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

test('the two walking routes reach fishable water in leaf-off and summer scenes', (t) => {
  // Canvas painting is checked in-browser. Exercise the actual geometry and
  // collision assembly here without a GPU.
  const noop = () => {}
  const ctx = new Proxy({}, { get: (target, key) => target[key] ?? noop })
  const doc = globalThis.document
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => {
    if (doc) globalThis.document = doc
    else delete globalThis.document
  })
  for (const month of [7, 12]) {
    const scene = new Scene()
    buildSites(scene, month, {
      attributes: { position: { count: 0 } },
      userData: { firstDetail: 0 },
    })
    scene.traverse((m) => {
      const pos = m.geometry?.attributes.position
      if (!pos) return
      assert.ok(pos.array.every(Number.isFinite))
      assert.ok(!m.geometry.index || m.geometry.index.array.every((i) => i < pos.count))
    })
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
