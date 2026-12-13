import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { depth, initLake, offset, start, siteDocks, docks, pier } from '../src/lake.js'
import { Fishing, activity, weight } from '../src/fishing.js'
import { clock, decode } from '../src/weather.js'
initLake(
  Buffer.concat(
    ['bowl', 'hills', 'cover', 'sentinel'].map((name) => readFileSync('data/' + name + '.bin')),
  ).buffer,
)
siteDocks()
const pos = offset(start, 7)
const winter = { month: 12, altitude: 0.4, mean: 36, trend: -4, cloud: 0.33, rain: false, wind: 8 }
test('MassWildlife basin, island and dock placement', () => {
  assert.ok(depth(-150, -100) > 49)
  assert.equal(depth(-362, 720), 0)
  for (const d of docks) {
    const p = offset(d, 7),
      b = offset(d, 8, 2.55)
    assert.equal(pier(p.x, p.z), d)
    assert.ok(depth(b.x, b.z) > 0.56)
  }
})
test('lake time uses Eastern daylight saving and low winter sun', () => {
  assert.equal(clock(new Date('2026-07-01T14:30:00Z')).time, '10:30 AM')
  const w = clock(new Date('2026-12-12T15:30:00Z'))
  assert.equal(w.time, '10:30 AM')
  assert.ok(w.altitude > 0.28 && w.altitude < 0.48)
  assert.ok(clock(new Date('2026-12-12T23:30:00Z')).altitude < 0)
})
test('seven full days only, no missing rain treated as zero', () => {
  const j = {
    daily: {
      temperature_2m_mean: [40, 43, 40, 39, 32, 34, 33, 99],
      precipitation_sum: [0, 0.2, 0, 0, 0, 0, 0, 5],
    },
    current: {
      temperature_2m: 42,
      wind_speed_10m: 9,
      weather_code: 63,
      cloud_cover: 98,
      precipitation: 0.15,
      time: 20000,
    },
  }
  const w = decode(j)
  assert.equal(w.trend, -8)
  assert.equal(w.wet, 0.2)
  assert.equal(w.rain, true)
  j.daily.precipitation_sum[2] = null
  assert.throws(() => decode(j))
})
test('perch favor bottom and trout shift deeper in summer', () => {
  const [trout, perch] = activity(winter)
  assert.ok(activity({ ...winter, mean: 72, month: 7 })[0].lo > trout.hi)
  assert.ok(weight(perch, 5, 4, 19, 20, pos) > weight(perch, 5, 4, 9, 20, pos))
})
// Fight tests need a known resident in the lure path. Exercise the real
// detection and strike code independently of the seasonal distribution.
function placeTrout(sim) {
  const population = sim.population
  const advance = population.advance.bind(population)
  population.advance = (...args) => {
    advance(...args)
    if (sim.state !== 'fish') return
    population.near = [{ ...sim.point, id: 0, key: 1, length: 14, feet: 3, bed: sim.bed,
      env: { temp: 6, oxygen: 10, light: 0.5, silt: 0 },
      group: { site: { cover: 0 }, home: {} } }]
  }
}
function cast(roll) {
  const events = []
  const sim = new Fishing(
    winter,
    (name) => events.push(name),
    () => roll,
  )
  sim.press()
  if (roll === 0) placeTrout(sim)
  sim.tick(0.68, pos)
  sim.release(pos, start.yaw)
  for (let i = 0; i < 30; i++) sim.tick(0.05, pos)
  assert.equal(sim.state, 'fish')
  return { sim, events }
}
test('a sinking spoon stops at survey depth and comes back', () => {
  const { sim } = cast(1)
  for (let i = 0; i < 400; i++) sim.tick(0.05, pos)
  assert.ok(sim.z > 10)
  assert.equal(sim.z, sim.bed)
  sim.press()
  for (let i = 0; i < 600; i++) sim.tick(0.05, pos)
  assert.equal(sim.state, 'idle')
})
test('hook set, controlled fight, landing versus line break', () => {
  for (const controlled of [true, false]) {
    const { sim, events } = cast(0)
    for (let i = 0; i < 26; i++) sim.tick(0.05, pos)
    assert.equal(sim.state, 'bite')
    sim.press()
    for (let i = 0; i < 400 && sim.state === 'fight'; i++) {
      if (controlled) sim.reel = !sim.surge
      sim.tick(0.05, pos)
    }
    assert.equal(events.at(-1), controlled ? 'catch' : 'snap')
  }
})
test('an outward run reaching the bank does not award a catch', () => {
  const { sim, events } = cast(0)
  const off = offset(start, 42)
  sim.state = 'fight'
  sim.yaw = start.yaw + Math.PI
  sim.range = 30.9
  sim.reel = false
  for (let i = 0; i < 160; i++) sim.tick(0.05, off)
  assert.equal(sim.state, 'fight')
  assert.ok(!events.includes('catch'))
  assert.ok(sim.range < 31.1)
})

import { Swimmer, immersion, swimSeconds, drySeconds } from '../src/swimming.js'
import { plants, habitatWeight, inSwimArea, buoyPoint } from '../src/habitat.js'
import { routes, visitorsFor } from '../src/traffic.js'
import { sounding } from '../src/profile.js'
import { depthPixels } from '../src/lake.js'
test('wet clothes, wading, swim threshold, rest, exhaustion, drying and dock protection', () => {
  const s = new Swimmer()
  assert.equal(immersion(pos, false), 0)
  const offshore = offset(start, 24)
  assert.ok(immersion(offshore, false) > 1.33)
  assert.equal(immersion(offshore, true), 0)
  const drySpeed = s.speed(false)
  s.tick(1, 1)
  assert.ok(!s.swimming && s.speed(true) < drySpeed * 0.5)
  s.tick(13, 1.36)
  assert.equal(s.stamina, swimSeconds - 13)
  s.tick(1, 1.28)
  assert.ok(s.swimming)
  s.tick(2, 0.9)
  assert.equal(s.stamina, swimSeconds - 6)
  s.tick(swimSeconds - 6, 2)
  assert.equal(s.stamina, 0)
  s.tick(1, 0)
  assert.ok(s.speed(false) < drySpeed)
  s.tick(drySeconds, 0)
  assert.equal(s.speed(false), drySpeed)
})
test('water shader, cast section and simulation agree on the bottom', () => {
  const px = depthPixels()
  for (const [x, z] of [
    [-150, -100],
    [310, -220],
    [-362, 720],
    [-490, -708],
  ]) {
    const i = 2 * ((750 + z / 2) * 1501 + 750 + x / 2)
    assert.ok(Math.abs((px[i] * 256 + px[i + 1]) / 30.48 - depth(x, z)) < 0.0001)
  }
  const section = sounding(pos, start.yaw, 44, 7),
    end = offset(pos, 44, 0, start.yaw)
  assert.equal(section.samples.at(-1).bed, depth(end.x, end.z))
  assert.ok(section.limit >= Math.max(...section.samples.map((s) => s.bed)))
})
test('survey beds, seasonal dieback and species preference', () => {
  const east = plants(437, -278, 7),
    southern = plants(-346, 490, 7)
  assert.ok(east > 0.5 && southern > 0.5)
  assert.ok(plants(-346, 490, 12) < southern * 0.25)
  assert.equal(plants(-150, -100, 7), 0)
  assert.ok(habitatWeight(2, east, 10, 5) > habitatWeight(2, 0, 10, 5))
  assert.ok(habitatWeight(0, east, 10, 5) < habitatWeight(0, 0, 10, 5))
})
test('summer swim zone stays free of boat traffic, with no winter or storm bathers', () => {
  const summer = { ...winter, month: 7, temp: 76, rain: false }
  assert.equal(visitorsFor(summer).bathing, true)
  assert.equal(visitorsFor({ ...summer, month: 12 }).bathing, false)
  assert.equal(visitorsFor({ ...summer, rain: true }).bathing, false)
  assert.deepEqual(visitorsFor({ ...summer, month: 12 }).boats, [])
  assert.deepEqual(visitorsFor({ ...summer, altitude: -0.2 }).boats, [])
  assert.equal(visitorsFor(summer).boats.length, 4)
  for (const d of [12, 18, 24])
    for (const right of [-6, 0, 6]) {
      const { x, z } = buoyPoint(d, right)
      assert.ok(inSwimArea(x, z) && depth(x, z) > 0)
    }
  for (const [x, z, a, b] of routes)
    for (let t = 0; t < Math.PI * 2; t += 0.01) {
      const X = x + a * Math.cos(t),
        Z = z + b * Math.sin(t)
      assert.ok(depth(X, Z) > 2 && !inSwimArea(X, Z))
    }
})

import { jumpTarget } from '../src/swimming.js'
import { rodPath } from '../src/models.js'
import { anatomy } from '../src/fish.js'

test('jump clears the pier, stays in boarding reach and avoids a second boat', () => {
  for (const d of docks) {
    const boat = { position: offset(d, 8, 2.55), rotation: { y: -d.yaw } }
    const landing = jumpTarget(boat, [boat])
    assert.ok(immersion(landing, false) > 0.1)
    const dist = Math.hypot(landing.x - boat.position.x, landing.z - boat.position.z)
    assert.ok(dist > 1.5 && dist < 4.35)
    const other = { position: landing }
    const alt = jumpTarget(boat, [boat, other])
    if (alt) assert.ok(Math.hypot(alt.x - landing.x, alt.z - landing.z) >= 2.4)
  }
  const offshore = { position: offset(start, 49), rotation: { y: -start.yaw } }
  const target = jumpTarget(offshore, [offshore])
  const swimmer = new Swimmer()
  swimmer.tick(1, immersion(target, false))
  assert.ok(swimmer.swimming)
  swimmer.tick(1, immersion(offshore.position, true))
  assert.ok(!swimmer.swimming && swimmer.wet > 0 && swimmer.stamina === swimSeconds)
})
test('rod bends most at the tip without stretching', () => {
  const rest = rodPath(0),
    loaded = rodPath(1.6)
  assert.ok(Math.abs(rest.at(-1).z + 2.6) < 0.0001)
  assert.ok(loaded.at(-1).y < -1)
  assert.ok(Math.abs(loaded[16].angle) < Math.abs(loaded.at(-1).angle) / 2)
  let length = 0.16
  for (let i = 1; i < loaded.length; i++)
    length += Math.hypot(loaded[i].y - loaded[i - 1].y, loaded[i].z - loaded[i - 1].z)
  assert.ok(Math.abs(length - 2.6) < 0.0001)
})
test('all six fish have closed profiles, reproducible girth and eyes on the head', () => {
  const species = activity(winter)
  assert.deepEqual(
    species.map((s) => s.name),
    [
      'Rainbow trout',
      'Yellow perch',
      'Chain pickerel',
      'Largemouth bass',
      'Black crappie',
      'Bluegill',
    ],
  )
  for (const { id, min, max } of species)
    for (const length of [min, max]) {
      const {
        section,
        girth,
        eye: [x, y],
      } = anatomy(id, length)
      assert.equal(anatomy(id, length).girth, girth)
      assert.ok(girth > length * 0.3 && girth < length * 1.15)
      const [center, radius] = section(x)
      assert.ok(Math.abs(y - center) < radius)
      for (let i = 0; i <= 88; i++) {
        const [, h, w] = section(i / 100)
        assert.ok(h >= -1e-8 && w >= -1e-8)
        if (i === 0 || i === 88) assert.ok(Math.abs(w) + Math.abs(h) < 1e-8)
      }
    }
  assert.ok(anatomy(5, 10).girth > anatomy(2, 10).girth * 2)
})

import { landingPose, landingWater } from '../src/landing.js'

test('all docks lift the catch out of water and the boat clears its bow', () => {
  for (const d of docks) {
    const p = landingWater(offset(d, 7), d.yaw, 4)
    assert.ok(!pier(p.x, p.z) && depth(p.x, p.z) > 0)
    const boat = offset(d, 8, 2.55)
    const sim = new Fishing(winter, () => {})
    sim.press()
    sim.release(boat, d.yaw, true)
    assert.equal(sim.state, 'flight')
    const bow = landingWater(boat, d.yaw, sim.landing)
    assert.ok(bow.distance > 2.18 && depth(bow.x, bow.z) > 0 && !pier(bow.x, bow.z))
  }
})

test('the hand reaches the fish before lifting and keeps its grip', () => {
  const down = landingPose(0.95)
  assert.ok(down.reach > 0 && down.lift === 0)
  for (let t = 0; t < 3.1; t += 0.02) {
    const pose = landingPose(t)
    if (pose.lift > 0) assert.equal(pose.reach * pose.approach, 1)
  }
  assert.equal(landingPose(3).lift, 1)
})
test('rapid reel inputs after a catch do not release or duplicate it', () => {
  const { sim, events } = cast(0)
  for (let i = 0; i < 26; i++) sim.tick(0.05, pos)
  sim.press()
  for (let i = 0; i < 400 && sim.state === 'fight'; i++) {
    sim.reel = !sim.surge
    sim.tick(0.05, pos)
  }
  for (let i = 0; i < 40; i++) {
    sim.press()
    sim.release(pos, start.yaw)
    sim.tick(0.15, pos)
  }
  assert.equal(sim.state, 'caught')
  assert.equal(events.filter((e) => e === 'catch').length, 1)
})

test('boat retrieve stops at the same water point where the landing begins', () => {
  const boat = offset(start, 50)
  const sim = new Fishing(
    winter,
    () => {},
    () => 0,
  )
  sim.press()
  placeTrout(sim)
  sim.release(boat, start.yaw, true)
  for (let i = 0; i < 90 && sim.state !== 'bite'; i++) sim.tick(0.05, boat)
  assert.equal(sim.state, 'bite')
  sim.press()
  for (let i = 0; i < 220 && sim.state === 'fight'; i++) {
    sim.reel = !sim.surge
    sim.tick(0.08, boat)
  }
  assert.equal(sim.state, 'caught')
  const surface = landingWater(boat, start.yaw, sim.range)
  assert.ok(sim.range > 2.18)
  assert.equal(surface.x, sim.point.x)
  assert.equal(surface.z, sim.point.z)
})

import { landingSteps } from '../src/landing.js'
import { makeLure } from '../src/lures.js'
import { Box3, Vector3 } from 'three'
test('landing footwork stays on connected decking, including an oblique cast', () => {
  for (const dock of docks) {
    const start = offset(dock, 7)
    for (const angle of [0, 0.24, 0.9, -1.45]) {
      const yaw = dock.yaw + angle
      const travel = landingSteps(start, yaw, 6)
      assert.ok(travel > 0 && travel <= 4)
      const p = offset(start, travel + 0.28, 0, yaw)
      assert.equal(pier(p.x, p.z), dock)
      const q = offset(start, travel + 0.5, 0, yaw)
      assert.equal(pier(q.x, q.z), undefined)
    }
    assert.equal(landingSteps(offset(dock, 8, 2.55), dock.yaw, 3), 0)
  }
})

test('all six 3D lures have finite vertices, a line tie and distinct silhouettes', () => {
  const shapes = new Set()
  for (let i = 0; i < 6; i++) {
    const { body, hinges } = makeLure(i)
    assert.ok(
      body.children.some((c) => c.geometry?.type === 'TorusGeometry' && c.position.length() === 0),
    )
    for (const arm of hinges) assert.equal(arm.parent, body)
    const bounds = new Box3().setFromObject(body, true)
    const size = bounds.getSize(new Vector3())
    assert.ok(size.x > 0.9 && size.x < 1.3 && size.y > 0.09 && size.z > 0.045)
    // Compare the side profiles through the body. Treble hook spans can
    // give a spoon and a much slimmer minnow the same outer bounds.
    const profile = Array(12).fill(-Infinity)
    const v = new Vector3()
    body.traverse((part) => {
      if (!part.isMesh) return
      const attr = part.geometry.attributes.position
      for (let n = 0; n < attr.count; n++) {
        v.fromBufferAttribute(attr, n).applyMatrix4(part.matrixWorld)
        const bin = Math.floor(((v.x - bounds.min.x) / size.x) * 11.999)
        profile[bin] = Math.max(profile[bin], v.y)
      }
    })
    assert.ok(profile.every(Number.isFinite))
    shapes.add(
      size
        .toArray()
        .concat(profile)
        .map((n) => n.toFixed(2))
        .join(),
    )
    body.traverse((part) => {
      if (!part.isMesh) return
      assert.ok(part.geometry.attributes.position.array.every(Number.isFinite))
      part.geometry.dispose()
      part.material.dispose()
    })
  }
  assert.equal(shapes.size, 6)
})

import { gunwale } from '../src/landing.js'
test('a boat catch turns over the nearest clear side without rotating the boat', () => {
  for (const d of docks) {
    for (const width of [1, 0.65]) {
      const boat = { scale: { x: width }, rotation: { y: -d.yaw } }
      const start = offset(d, 8, 2.55)
      for (const angle of [-2.9, -1.1, 0.5, 2.7]) {
        const heading = d.yaw + angle
        const side = gunwale(start, heading, boat)
        assert.ok(!pier(side.x, side.z) && depth(side.x, side.z) > 0)
        assert.ok(Math.abs(Math.cos(heading + side.delta - d.yaw)) < 1e-6)
        const reach = Math.hypot(side.x - start.x, side.z - start.z)
        assert.ok(reach > 0.77 * width && reach < 1.1 * width)
        assert.equal(boat.rotation.y, -d.yaw)
      }
    }
  }
})

import { Scene, Group } from 'three'
import { landFish } from '../src/landing.js'
test('the catch cannot be skipped, persists until release, and disposes the original hooked fish', () => {
  const scene = new Scene()
  let caught = 0,
    ended = 0,
    disposed = 0,
    resets = 0,
    splashes = 0
  const sounds = []
  const fish = new Group()
  scene.add(fish)
  const landing = landFish(
    scene,
    {
      length: 17,
      range: 5,
      yaw: start.yaw,
      reset() {
        resets++
      },
    },
    pos,
    {},
    {
      landed() {
        caught++
      },
      showCatch() {},
      endCatch() {
        ended++
      },
    },
    {
      splash() {
        splashes++
      },
    },
    {
      fish,
      form: { lip: 0 },
      dispose() {
        disposed++
        fish.removeFromParent()
      },
    },
    null,
    (returning, point, size) => sounds.push([returning, splashes, size]),
  )
  assert.equal(caught, 1)
  assert.equal(fish.parent.parent, scene)
  for (let i = 0; i < 61; i++) {
    landing.release()
    assert.ok(landing.advance(1 / 30))
  }
  assert.equal(landing.ready, false)
  for (let i = 0; i < 600; i++) assert.ok(landing.advance(1 / 30))
  assert.equal(landing.ready, true)
  assert.equal(splashes, 1)
  assert.equal(disposed + ended + resets, 0)
  landing.release()
  let done = false
  for (let i = 0; i < 130 && !done; i++) done = !landing.advance(1 / 30)
  assert.equal(done, true)
  assert.deepEqual(sounds, [[false, 1, 17], [true, 2, 17]])
  assert.deepEqual([ended, resets, disposed, splashes], [1, 1, 1, 2])
  assert.equal(scene.children.length, 0)
})
