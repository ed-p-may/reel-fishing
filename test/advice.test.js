import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { depth, initLake, offset, siteDocks, start } from '../src/lake.js'
import { Fishing, actions, castRange, diveDepth, lures } from '../src/fishing.js'
import { viable } from '../src/ecology.js'
import { advice, spots } from '../src/advice.js'

initLake(Buffer.concat(['bowl', 'hills', 'cover', 'sentinel'].map(n => readFileSync('data/' + n + '.bin'))).buffer)
siteDocks()
const [dock, basin, brook, weeds, flat] = spots
const summer = { month: 7, day: 25, altitude: 1, cloud: 0.1, wind: 3 }
const winter = { month: 1, altitude: 0.45 }
const target = (spot, w, id) => advice(spot, w).plans.find(p => p.id === id)

test('lessons match the terrain and the first drop is reachable from the dock', () => {
  const pos = offset(start, 7)
  assert.ok(Math.hypot(pos.x - dock.x, pos.z - dock.z) < castRange(1, false))
  assert.ok(advice(dock, summer).site.slope > 0.75)
  assert.ok(depth(basin.x, basin.z) > 40)
  assert.ok(advice(flat, summer).site.slope < 0.25)
  assert.ok(advice(weeds, summer).site.cover > advice(weeds, winter).site.cover * 3)
  for (const spot of spots) assert.ok(depth(spot.x, spot.z) > 1.5)
})

test('the suggested count after splashdown puts the actual jig at the dock target', () => {
  const pos = offset(start, 7)
  const range = Math.hypot(dock.x - pos.x, dock.z - pos.z)
  const plan = target(dock, summer, 4)
  const sim = new Fishing(summer, () => {}, () => 1)
  sim.lure = plan.lure
  sim.action = plan.action
  sim.press()
  sim.charge = (range - castRange(0, false)) / (castRange(1, false) - castRange(0, false))
  sim.release(pos, Math.atan2(dock.x - pos.x, pos.z - dock.z))
  for (let i = 0; i < 40 && sim.state === 'flight'; i++) sim.tick(0.05, pos)
  assert.equal(sim.state, 'fish')
  assert.ok(Math.abs(sim.bed - depth(dock.x, dock.z)) < 0.01)
  for (let i = 0; i < Math.round(plan.seconds * 20); i++) sim.tick(0.05, pos)
  assert.ok(Math.abs(sim.z - plan.feet) < 0.15)
})

test('trout follow the usable layer and leave the hot dock shallows', () => {
  const trout = target(basin, summer, 0)
  assert.ok(trout.feet > 16 && trout.feet < 26)
  assert.equal(lures[trout.lure].name, 'Silver spoon')
  assert.equal(actions[trout.action], 'Slow reel')
  assert.match(trout.why, /slow reel/i)
  assert.match(advice(basin, summer).note, /Oxygen/)
  assert.ok(target(basin, winter, 0).feet < trout.feet)
  assert.ok(target(dock, winter, 0))
  assert.equal(target(dock, summer, 0), undefined)
})

test('a wet week changes the inlet lesson separately from a first shower or offline play', () => {
  const shower = { ...summer, rain: true, rate: 0.05 }
  const wet = { ...shower, precip: [0, 0, 0, 0, 1, 1, 1], temps: Array(7).fill(70), trend: 0 }
  assert.match(advice(brook, shower).note, /Rain/)
  assert.match(advice(brook, wet).note, /Runoff/)
  assert.doesNotMatch(advice(flat, wet).note, /Runoff/)
  assert.equal(advice(brook, winter).trend, 'Seasonal estimate')
  assert.equal(advice(brook, wet).trend, 'Steady week')
})

test('autumn cooling deepens the bass presentation and low sun changes summer depths', () => {
  const fall = { month: 10, day: 22 }
  const cooling = target(weeds, { ...fall, trend: -10 }, 3)
  assert.ok(cooling.feet > target(weeds, { ...fall, trend: 10 }, 3).feet)
  assert.equal(lures[cooling.lure].name, 'Soft worm')
  assert.match(cooling.why, /Cooling/)
  const dusk = { ...summer, altitude: 0.06, azimuth: 4.3 }
  assert.ok(target(basin, dusk, 4).feet < target(basin, summer, 4).feet)
  assert.ok(target(basin, { ...summer, altitude: -1 }, 0).slow)
})

test('suggestions across all seasons fit the local water and tackle without looking up residents', () => {
  const seen = new Set()
  for (let month = 1; month <= 12; month++) {
    for (const altitude of [0.05, 0.8, -0.7]) {
      for (const spot of spots) {
        const { site, plans } = advice(spot, { month, altitude })
        assert.ok(plans.length <= 2)
        for (const { id, env, feet, score, lure, action } of plans) {
          seen.add(id)
          assert.ok(score > 0 && viable(id, env) > 0)
          if (id === 0) assert.ok(env.oxygen >= 5)
          assert.ok(feet >= 0 && feet < site.bed)
          assert.ok(actions[action])
          const item = lures[lure]
          if (item.dive) assert.ok(feet <= diveDepth(item, action))
          else if (!item.sink) assert.equal(feet, 0)
          else assert.ok(feet / item.sink > 0)
        }
      }
    }
  }
  assert.equal(seen.size, 6)
  assert.deepEqual(advice({ ...dock, x: 1300, z: 1300 }, winter).plans, [])
})

test('notes distinguish cold trout, spawning margins and small-mouth presentations', () => {
  assert.match(target(basin, winter, 0).why, /chase in cold water/)
  const spring = { month: 4, day: 28, altitude: 0.6 }
  assert.match(target(flat, spring, 1).why, /2 to 10 ft/)
  assert.match(target({ ...brook, species: [2] }, spring, 2).why, /1 to 3 ft/)
  assert.doesNotMatch(target(flat, summer, 1).why, /eggs/)
  assert.equal(target({ ...brook, species: [0] }, { ...summer, mean: 52, precip: [1, 1] }, 0), undefined)
  const blue = target({ ...flat, species: [5] }, summer, 5)
  assert.equal(lures[blue.lure].name, 'Marabou jig')
  assert.match(blue.why, /miss the hook/)
})
