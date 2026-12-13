import test from 'node:test'
import assert from 'node:assert/strict'
import { Swimmer, breathSeconds, swimSeconds } from '../src/swimming.js'

function dive() {
  const swimmer = new Swimmer()
  swimmer.tick(0, 14)
  return swimmer
}

test('the normal chase view stays afloat, forward pitch dives, level holds and looking up climbs', () => {
  const s = dive()
  for (let i = 0; i < 100; i++) s.tick(0.02, 14, 1, 0.15)
  assert.equal(s.depth, 0)
  assert.equal(s.breath, 20)
  for (let i = 0; i < 100; i++) s.tick(0.02, 14, 1, Math.PI / 4)
  const depth = s.depth
  assert.ok(Math.abs(depth - Math.SQRT2) < 0.001)
  s.tick(1, 14, 1, 0)
  s.tick(1, 14, 0, 0.85)
  assert.equal(s.depth, depth)
  assert.ok(Math.abs(s.breath - 16) < 1e-6)
  s.tick(1, 14, 1, -0.5)
  assert.ok(s.depth < depth)
  s.tick(2, 14, 1, -0.8)
  assert.equal(s.depth, 0)
})

test('empty lungs force a return even at rest, then a protected surface recovery', () => {
  const s = dive()
  for (let i = 0; i < 999; i++) s.tick(0.02, 14, 1, 0.8)
  assert.ok(s.depth > 10 && s.breath > 0 && !s.rising)
  s.tick(0.02, 14)
  assert.ok(s.rising)
  assert.equal(s.breath, 0)
  for (let i = 0; i < 60; i++) s.tick(0.02, 14, 1, 0.8)
  assert.equal(s.depth, 0)
  assert.ok(!s.rising && s.breath < breathSeconds)
  assert.equal(s.effort, 0)
  assert.equal(s.speed(false), 0)
  for (let i = 0; i < 210; i++) s.tick(0.02, 14)
  assert.equal(s.breath, breathSeconds)
  assert.ok(Math.abs(s.stamina - (swimSeconds - 25.4)) < 1e-6)
  s.tick(0.1, 14, 1, 0.8)
  assert.ok(s.depth > 0)
})

test('bed clearance, shoaling and fast travel bound dive depth and clear underwater state', () => {
  const s = dive()
  s.tick(1, 1.94, 1, 0.85)
  assert.equal(s.depth, 0)
  assert.equal(s.breath, breathSeconds)
  s.tick(6, 4, 1, 0.85)
  assert.ok(s.depth > 2 && s.depth <= 3)
  s.tick(0.05, 1.25, 1, 0.85)
  assert.equal(s.depth, 0)
  s.tick(1, 14, 1, 0.85)
  assert.ok(s.depth > 0)
  s.tick(0, 0)
  assert.equal(s.depth, 0)
  assert.equal(s.breath, breathSeconds)
  assert.ok(!s.swimming)
})
