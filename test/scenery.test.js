import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Scene } from 'three'
import { initLake, siteDocks, docks, height, pier } from '../src/lake.js'
import { trailSteps } from '../src/land.js'
import { groundMarks } from '../src/ground.js'
import { understory } from '../src/understory.js'

initLake(
  Buffer.concat(
    ['bowl', 'hills', 'cover', 'sentinel'].map((k) => readFileSync('data/' + k + '.bin')),
  ).buffer,
)
siteDocks()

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

test('return trips restore the same shoreline planting and open water clears it', () => {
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
  const timber = scene.children.find((m) => m.isInstancedMesh)
  const bed = scene.children.find((m) => !m.isInstancedMesh).geometry
  assert.ok(timber.count && timber.instanceMatrix.array.every(Number.isFinite))
  assert.ok(timber.instanceColor.array.every(Number.isFinite))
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
