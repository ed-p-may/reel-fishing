import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Group } from 'three'
import clips from '../data/sounds.json' with { type: 'json' }
import { fleetTypes } from '../src/fleet.js'
import { initLake, siteDocks, start, offset } from '../src/lake.js'
import { footContacts, rowingRig } from '../src/motion.js'
import { lakeSounds } from '../src/soundscape.js'

initLake(Buffer.concat(
  ['bowl', 'hills', 'cover', 'sentinel'].map(name => readFileSync('data/' + name + '.bin')),
).buffer)
siteDocks()
const dock = offset(start, 7)
const woods = offset(start, -90)
const open = { x: -150, z: -100 }

function listen() {
  const hits = [], loops = new Map()
  const mix = {
    active: true,
    play(name, volume, rate, pan = 0, tone) {
      assert.ok(clips[name], name)
      assert.ok(volume > 0 && rate > 0 && Math.abs(pan) <= 1)
      const voice = { name, volume, rate, pan, tone }
      hits.push(voice)
      return voice
    },
    fade(voice) {
      if (voice) voice.faded = true
    },
    loop(key, name, volume, rate, pan = 0) {
      if (!volume) return loops.delete(key)
      assert.ok(clips[name], name)
      assert.ok(volume > 0 && rate > 0 && Math.abs(pan) <= 1)
      loops.set(key, { name, volume, rate, pan })
    },
  }
  const sound = lakeSounds(mix)
  const frame = (pos = dock, ride, speed = 0, motion) =>
    sound.update(1 / 60, pos, 0, {}, 0, ride, speed, motion)
  return { hits, loops, sound, frame, mix }
}

test('each gait has two distinct heel strikes per stride and wet shoes splash', () => {
  const { sound, hits } = listen()
  for (const [run, sprint] of [[0, 0], [1, 0], [1, 1]]) {
    const phases = Array.from({ length: 41 }, (_, i) => footContacts(i * Math.PI / 20, run, sprint))
    assert.equal(phases.filter((step, i) => step > phases[i - 1]).length, 2)
    assert.equal(phases[0], 0)
    assert.equal(phases[20], 1)
  }
  for (const [i, pos] of [dock, woods, open].entries()) {
    const phase = (i + 1) * Math.PI
    sound.steps(pos, phase, 0, 0, pos === open ? 0.25 : 0, true)
    sound.steps(pos, phase, 0, 0, 0, false)
  }
  assert.deepEqual(hits.map(h => h.name.slice(0, -1)), ['board', 'soil', 'splash'])
})

test('flight winds down into a single plop, retrieval tracks speed and ends on a bite', () => {
  const { sound, hits, loops } = listen()
  const sim = { state: 'flight', progress: 0.1, range: 23, point: offset(dock, 23, 0, 0) }
  const tick = speed => sound.update(0.05, dock, 0, sim, speed)
  tick(0)
  const initial = loops.get('line')
  sim.progress = 0.91
  tick(0)
  assert.ok(loops.get('line').rate < initial.rate)
  sim.state = 'fish'
  sound.cue('splash', sim)
  tick(0)
  assert.equal(loops.size, 0)
  assert.equal(hits.filter(h => h.name === 'plop').length, 1)
  sim.reeling = true
  tick(1.6)
  const slow = loops.get('reel').rate
  tick(3.55)
  assert.ok(loops.get('reel').rate > slow)
  sim.state = 'bite'
  sim.reeling = false
  tick(0)
  assert.equal(loops.size, 0)
})

test('hull resonances differ and the motor rowboat only powers up under boost', () => {
  const tones = new Set()
  for (const [kind, spec] of Object.entries(fleetTypes)) {
    const { loops, hits, frame } = listen()
    const ride = { kind, spec }
    for (let i = 0; i < 60; i++) frame(open, ride, spec.speed, { travel: 1 })
    tones.add(hits.find(h => h.name.startsWith('lap')).tone)
    assert.equal(loops.has('engine'), ['Dual', 'Bass', 'Pontoon'].includes(kind))
    frame(open, ride, spec.boost, { travel: -1, boost: true })
    assert.equal(loops.has('engine'), ['Dual', 'Bass', 'Pontoon', 'Utility'].includes(kind))
    assert.ok(loops.has('wake'))
    frame(open, ride, 0, { travel: 0 })
    assert.equal(loops.size, 0)
  }
  assert.equal(tones.size, 7)
})

test('blade immersion triggers one pull per dip and drips on exit', () => {
  for (const kind of ['Row', 'Canoe', 'Kayak']) {
    const { sound, hits, frame } = listen()
    const boat = new Group()
    boat.position.set(open.x, 0, open.z)
    Object.assign(boat.userData, { kind, spec: fleetTypes[kind], seated: true })
    const shafts = kind === 'Row' ? [new Group(), new Group()] : [new Group()]
    const rig = rowingRig(boat, shafts, kind !== 'Row')
    for (let i = 0; i < 600; i++) {
      rig.update(1 / 60, true, i < 480 ? 1 : 0, 0, false, sound.blade)
      frame(open, boat.userData)
    }
    const pulls = hits.filter(h => h.name.startsWith('pull'))
    const expected = { Row: 8, Canoe: 6, Kayak: 12 }[kind]
    assert.ok(Math.abs(pulls.length - expected) <= 2, kind + ' ' + pulls.length)
    assert.equal(hits.filter(h => h.name.startsWith('drip')).length, pulls.length)
    if (kind !== 'Canoe') assert.ok(pulls.some(h => h.pan < 0) && pulls.some(h => h.pan > 0))
  }
})

test('song stops on leaving the woods, while geese follow the visible flock', () => {
  const weather = { altitude: 0.4 }
  const { sound, hits, frame } = listen()
  for (const pos of [dock, open]) {
    frame(pos)
    sound.environment(30, weather)
  }
  assert.equal(hits.length, 0)
  frame(woods)
  sound.environment(2, weather)
  assert.match(hits[0].name, /robin|chickadee/)
  frame(open)
  sound.environment(30, weather, { ...open, x: open.x - 150, y: 15 })
  assert.ok(hits[0].faded)
  sound.environment(30, weather, { ...open, x: open.x + 5, y: 15 })
  assert.ok(hits[1].pan < 0 && hits[2].pan > 0 && hits[1].volume < hits[2].volume)
  frame(woods)
  weather.altitude = -0.4
  sound.environment(30, weather)
  assert.equal(hits.length, 3)
  assert.ok(hits[2].faded)
})

test('muting through blade exit leaves no stale drip on resume', () => {
  const { mix, hits, sound, frame } = listen()
  const ride = { kind: 'Row', spec: fleetTypes.Row }
  frame(open, ride)
  sound.blade(0, offset(open, 0, -2, 0), 0.8)
  frame(open, ride)
  assert.ok(hits.some(h => h.name.startsWith('pull')))
  mix.active = false
  frame(open, ride)
  mix.active = true
  frame(open, ride)
  assert.ok(!hits.some(h => h.name.startsWith('drip')))
})

test('a passing outboard fades with distance and goes quiet when the visitor leaves', () => {
  const { loops, sound, frame } = listen()
  frame(open)
  const position = { ...open, x: open.x + 96 }
  const visitor = { kind: 'cruiser', model: { hull: { position } } }
  sound.environment(0.1, { altitude: 0.4 }, null, visitor)
  const distant = loops.get('visitor')
  position.x = open.x - 18
  sound.environment(0.1, { altitude: 0.4 }, null, visitor)
  const close = loops.get('visitor')
  assert.ok(close.volume > distant.volume && close.pan < 0 && distant.pan > 0)
  sound.environment(0.1, { altitude: 0.4 })
  assert.equal(loops.size, 0)
})

test('surface sweeps and kicks splash, submerged pulls stay muffled and the bed fades on exit', () => {
  const { sound, mix, hits, loops } = listen()
  let muffled
  mix.underwater = on => { muffled = on }
  sound.swim('entry')
  sound.swim('pull')
  sound.swim('kick')
  assert.equal(hits.filter(h => h.name.startsWith('splash')).length, 3)
  assert.equal(hits.filter(h => h.name.startsWith('pull')).length, 2)
  sound.underwater(true)
  assert.ok(muffled && loops.has('submerged'))
  hits.length = 0
  sound.swim('pull', true)
  assert.deepEqual(hits.map(h => h.name.slice(0, -1)), ['pull'])
  sound.underwater(false)
  assert.ok(!muffled && !loops.has('submerged'))
  mix.active = false
  sound.swim('kick')
  assert.equal(hits.length, 1)
})
