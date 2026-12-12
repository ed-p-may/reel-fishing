import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { depth, docks, gis, height, initLake, offset, pier, siteDocks, woodedDocks } from '../src/lake.js'
import { inSwimArea } from '../src/habitat.js'
import { routes } from '../src/traffic.js'

initLake(
  Buffer.concat(
    ['bowl', 'hills', 'cover', 'sentinel'].map((name) => readFileSync('data/' + name + '.bin')),
  ).buffer,
)
siteDocks()

test('residential piers are near mapped homes', () => {
  const residential = docks.filter((d) => !woodedDocks.includes(d))
  assert.ok(residential.length >= 30)
  for (const d of residential)
    assert.ok(gis.houses.some(([x, z]) => Math.hypot(x - d.x, z - d.z) < 65))
})

test('shoreline piers reach open water on both sides of the deck', () => {
  for (const d of docks) {
    const back = offset(d, -3),
      tip = offset(d, 11)
    assert.ok(height(back.x, back.z) > 0 && depth(tip.x, tip.z) > 0)
    for (const side of [-2.7, 2.7]) {
      for (let s = 8; s <= 40; s += 0.5) {
        const { x, z } = offset(d, s, side)
        assert.ok(depth(x, z) > 0.35 && !pier(x, z) && !inSwimArea(x, z), `launch at ${x}, ${z}`)
      }
    }
  }
})

test('visitor routes pass clear of the decks and moored boats', () => {
  for (const [x, z, a, b] of routes)
    for (let t = 0; t < Math.PI * 2; t += 0.01) {
      const X = x + a * Math.cos(t),
        Z = z + b * Math.sin(t)
      assert.ok(docks.every((d) => Math.hypot(X - d.x, Z - d.z) > 20))
    }
})
