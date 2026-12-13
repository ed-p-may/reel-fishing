import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Scene, Vector2, Vector3, Vector4 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { height, initLake } from '../src/lake.js'
import { Swimmer } from '../src/swimming.js'
import { turbidity } from '../src/underwater.js'
import { grottos, relics, wreck } from '../src/relics.js'

const terrain = Buffer.concat(
  ['bowl', 'hills', 'cover', 'sentinel'].map(name => readFileSync('data/' + name + '.bin')),
)
initLake(terrain.buffer)
const bytes = readFileSync('data/relics.glb')
const library = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '',
)

function dive() {
  const scene = new Scene(), swimmer = new Swimmer()
  const sky = {
    survey: { time: { value: 0 }, shadeAt: { value: new Vector4() }, shadeSize: { value: new Vector2() } },
    treasure: new Vector4(), grotto: new Vector3(),
  }
  const finds = relics(scene, library.scene.clone(), {}, sky)
  return { scene, swimmer, finds }
}

test('the wreck sits on the deepest survey sample and all finds clear the surface', () => {
  const { scene, finds } = dive()
  const bed = new Int16Array(terrain.buffer, 0, 1501 ** 2)
  const deepest = bed.reduce((a, b) => Math.min(a, b), 0) / 100
  assert.equal(height(wreck.x, wreck.z), deepest)
  const models = scene.children.filter(m => !m.isPoints)
  assert.deepEqual(models.map(m => m.name).sort(),
    ['Bronco', 'Grotto', 'Icefall', 'Quad', 'Quad', 'Rootwood', 'Sled', 'Sled', 'Wreck'])
  for (const m of models) {
    const p = m.position
    const bounds = new Box3().setFromObject(m)
    assert.ok(bounds.max.y < -0.65 && bounds.min.y <= height(p.x, p.z) + 0.05, m.name)
    finds.update(p, 0)
    assert.ok(m.visible)
    finds.update(new Vector3(p.x, 1, p.z), 0)
    assert.ok(!m.visible)
  }
})

test('solid finds stop descent, block side entry and hide an obstructed chase camera', () => {
  const { scene, swimmer, finds } = dive()
  for (const item of scene.children.filter(m => ['Wreck', 'Bronco', 'Sled', 'Quad'].includes(m.name))) {
    const { x, z } = item.position
    const bed = -height(x, z)
    swimmer.depth = bed
    finds.constrain({ x, z }, swimmer, 0, 0.025)
    assert.ok(swimmer.depth > 0 && swimmer.depth < bed, item.name)
    assert.ok(!finds.blocked({ x, z }, swimmer.depth), item.name)
    assert.ok(finds.blocked({ x, z }, swimmer.depth + 0.2), item.name)
    const y = -swimmer.depth - 0.96
    assert.ok(finds.obscured({ x: x + 5, z }, y, new Vector3(x - 5, y, z)), item.name)
    assert.ok(!finds.obscured({ x: x + 5, z }, y, new Vector3(x + 4, y, z)), item.name)
  }
})

test('a surface dive can reach and open the chest before automatic ascent', () => {
  const { scene, swimmer, finds } = dive()
  const lid = scene.getObjectByName('Lid')
  const pos = { x: wreck.x + 14, z: wreck.z - 0.8 }
  swimmer.tick(0, -height(pos.x, pos.z))
  assert.equal(finds.open(pos, swimmer), false)
  const pitch = 0.85, dt = 0.04
  for (let t = 0; t < 18 && !finds.near(pos, swimmer); t += dt) {
    const speed = swimmer.speed()
    const p = { ...pos, x: pos.x - speed * dt * Math.cos(pitch) }
    assert.ok(!finds.blocked(p, swimmer.depth))
    pos.x = p.x
    const old = swimmer.depth
    swimmer.tick(dt, -height(pos.x, pos.z), speed, pitch)
    finds.constrain(pos, swimmer, old, dt)
  }
  assert.ok(swimmer.breath > 4)
  assert.equal(finds.open(pos, { ...swimmer, rising: true }), false)
  assert.ok(finds.open(pos, swimmer))
  assert.equal(Math.abs(lid.rotation.x), 0)
  finds.update(pos, 0.42)
  assert.ok(lid.rotation.x < -0.8 && lid.rotation.x > -1.1)
  finds.update(pos, 0.5)
  assert.ok(lid.rotation.x < -Math.PI / 2)
  assert.equal(finds.open(pos, swimmer), false)
})

test('all passages have a clear swimming lane and an automatic escape from either half', () => {
  const { finds } = dive()
  for (const [x, z] of grottos) {
    const level = -height(x, z) - 2
    for (let u = -5; u < 5; u += 0.1) {
      assert.ok(!finds.blocked({ x, z: z + u }, level))
      assert.ok(-height(x, z + u) - level >= 1.55)
    }
    assert.ok(finds.blocked({ x: x + 2.5, z }, level))
    assert.ok(finds.blocked({ x, z }, level - 2))
    for (const side of [-1, 1]) {
      const swimmer = new Swimmer()
      const pos = { x, z: z + side * 0.1 }
      swimmer.depth = level
      swimmer.breath = 0.2
      for (let t = 0; t < 3; t += 0.04) {
        const old = swimmer.depth
        swimmer.tick(0.04, -height(pos.x, pos.z))
        finds.constrain(pos, swimmer, old, 0.04)
        assert.ok(!finds.blocked(pos, swimmer.depth))
      }
      assert.ok((pos.z - z) * side > 3)
      assert.equal(swimmer.depth, 0)
      assert.ok(swimmer.recovering)
    }
  }
})

test('the southern shoals stay murkier than the basin even in winter', () => {
  for (const month of [1, 7]) {
    const murk = turbidity(-137, 882, month)
    assert.ok(murk > turbidity(wreck.x, wreck.z, month) + 0.55)
    assert.ok(murk > turbidity(-444, -735, month) + 0.45)
    assert.ok(Math.abs(murk - turbidity(-136.9, 882, month)) < 0.01)
  }
})
