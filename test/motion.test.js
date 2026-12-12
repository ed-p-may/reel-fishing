import { docks, offset } from '../src/lake.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { Swimmer } from '../src/swimming.js'
import { Runner, sprintSeconds, strideLength, gait, rowingRig } from '../src/motion.js'

function joint(parent, x, y, z) {
  const node = new Group()
  parent.add(node)
  node.position.set(x, y, z)
  return node
}

function legRig() {
  const body = new Group()
  body.scale.set(0.795, 1.878 / 1.755, 0.895)
  const legs = [-1, 1].map((s) => {
    const leg = joint(body, s * 0.104, 0.88, 0)
    const knee = joint(leg, 0, -0.41, -0.022)
    const ankle = joint(knee, 0, -0.373, 0.022)
    return { leg, knee, ankle }
  })
  return { body, legs }
}

test('sprint stamina refills on easing off and enforces five seconds at exhaustion', () => {
  const runner = new Runner()
  runner.tick(sprintSeconds / 2, true)
  const partial = runner.stamina
  runner.tick(1, false)
  assert.ok(partial > 0 && runner.stamina > partial && runner.stamina < sprintSeconds)
  runner.tick(sprintSeconds, false)
  assert.equal(runner.stamina, sprintSeconds)
  for (let i = 0; i < sprintSeconds * 60; i++) runner.tick(1 / 60, true)
  assert.equal(runner.stamina, 0)
  assert.equal(runner.resting, 5)
  for (let i = 0; i < 299; i++) runner.tick(1 / 60, true)
  assert.ok(runner.resting > 0 && !runner.sprinting)
  runner.tick(1 / 60, true)
  assert.equal(runner.resting, 0)
  assert.equal(runner.stamina, sprintSeconds)
  runner.tick(0.05, true)
  assert.ok(runner.sprinting)
})

test('running gains speed through longer strides and wet clothes slow both gaits', () => {
  const player = new Swimmer()
  const jog = player.speed(true)
  const sprint = player.speed(true, true)
  const jogDistance = strideLength(1, 0)
  const sprintDistance = strideLength(1, 0, 1)
  assert.ok(player.speed(false) < jog && jog < sprint)
  assert.ok(jogDistance > 2.7 && sprintDistance > jogDistance * 1.2)
  const stepsPerMinute = (120 * sprint) / sprintDistance
  assert.ok(stepsPerMinute < 210 && stepsPerMinute > (120 * jog) / jogDistance)
  player.tick(1, 1.5)
  assert.equal(player.speed(true, true), player.speed(false))
  player.tick(0, 0)
  assert.ok(player.speed(true) < jog && player.speed(true, true) < sprint)
})

test('walking, wading and running counter ground travel while the foot bears weight', () => {
  const { body, legs } = legRig()
  for (const [run, water, sprint = 0] of [
    [0, 0],
    [1, 0],
    [1, 0, 1],
    [0, 0.7],
    [0.5, 0],
  ]) {
    const range = sprint ? 0.064 : 0.19 - run * 0.09
    for (let n = -10; n <= 10; n++) {
      const fraction = (range * n) / 10
      const phase = fraction * Math.PI * 2
      body.rotation.set(-0.104 - 0.14 * run, 0.104 * Math.sin(phase), -0.038 * Math.sin(phase))
      body.position.set(
        0.025 * Math.cos(phase),
        0,
        -0.88 * body.scale.y * Math.sin(body.rotation.x) - 0.008,
      )
      gait(body, legs, phase, run, water, 1, undefined, sprint)
      const point = legs[1].ankle.getWorldPosition(new Vector3())
      assert.ok(Math.abs(point.y - 0.101) < 0.018, 'ground contact ' + point.y)
      assert.ok(
        Math.abs(point.z - fraction * strideLength(run, water, sprint)) < 0.013,
        'foot slide ' + point.z,
      )
    }
  }
})

for (const canoe of [true, false])
  test(
    (canoe ? 'canoe' : 'skiff') + ' hands track moving grips and blades enter and clear the water',
    () => {
      const boat = new Group()
      const shafts = Array.from({ length: canoe ? 1 : 2 }, () => new Group())
      const rig = rowingRig(boat, shafts, canoe)
      const tipY = []
      let splashes = 0
      for (let i = 0; i < 190; i++) {
        const pose = rig.update(1 / 60, true, 1, 0, false, () => splashes++)
        if (i < 60) continue
        assert.equal(pose.seat, 1)
        for (const [j, shaft] of shafts.entries()) {
          const along = (d) =>
            new Vector3(0, d, 0).applyQuaternion(shaft.quaternion).add(shaft.position)
          assert.ok(along(canoe ? 0 : -0.557).distanceTo(pose.grips[canoe ? 0 : 1 - j]) < 1e-6)
          if (canoe) assert.ok(along(0.65).distanceTo(pose.grips[1]) < 1e-6)
          tipY.push(along(canoe ? 1.72 : 1.82).y)
        }
      }
      assert.ok(splashes > 0 && Math.min(...tipY) < -0.08 && Math.max(...tipY) > 0.06)
      for (let i = 0; i < 60; i++) rig.update(1 / 60, true, 1, 0, true)
      assert.ok(canoe ? rig.pose.reach === 1 : rig.pose.reach === 0)
      for (let i = 0; i < 16; i++) rig.update(1 / 60, false)
      assert.equal(rig.pose.seat, 0)
      assert.equal(rig.pose.turn, 0)
      rig.stow()
      for (const shaft of shafts) assert.ok(Math.abs(shaft.position.x) < 0.7)
    },
  )

test('a planted ankle follows the local slope under its own shoe', () => {
  const { body, legs } = legRig()
  gait(body, legs, 0, 0, 0, 1, (x, z) => x * 0.35 + z * 0.1)
  const right = legs[1].ankle.getWorldPosition(new Vector3())
  assert.ok(Math.abs(right.y - 0.101 - right.x * 0.35) < 0.001)
})

test('the dock-side oar stays inboard until the skiff clears the pier', () => {
  const boat = new Group()
  const d = docks[0]
  const shafts = [new Group(), new Group()]
  const rig = rowingRig(boat, shafts, false)
  boat.rotation.y = -d.yaw
  function move(along) {
    const p = offset(d, along, 2.55)
    boat.position.set(p.x, 0, p.z)
    for (let n = 0; n < 50; n++) rig.update(0.02, true, 1)
  }
  const span = (i) =>
    Math.abs(
      new Vector3(0, 1.82, 0).applyQuaternion(shafts[i].quaternion).add(shafts[i].position).x,
    )
  move(8)
  assert.ok(span(0) < 0.7 && span(1) > 2)
  move(18)
  assert.ok(span(0) > 2 && span(1) > 2)
})
