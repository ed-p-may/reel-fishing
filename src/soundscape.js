import { clearing, sand } from './access.js'
import { forest, height, pier, clamp } from './lake.js'
import { footContacts } from './motion.js'
import { mixer } from './audio.js'

// Acoustic profiles for the seven playable hulls. Accent a different band of
// the water slap for timber, thin alloy, moulded plastic and heavier shells.
const hulls = {
  Row:     { tone: 235, pitch: 0.91 },
  Canoe:   { tone: 375, pitch: 1.09 },
  Kayak:   { tone: 165, pitch: 1.2 },
  Utility: { tone: 830, pitch: 1.04, engine: 'twoStroke', rpm: 1.12, gain: 0.21 },
  Bass:    { tone: 555, pitch: 0.87, engine: 'electric', rpm: 1.25, gain: 0.077 },
  Dual:    { tone: 125, pitch: 0.76, engine: 'outboard', rpm: 1.43, gain: 0.28 },
  Pontoon: { tone: 465, pitch: 0.72, engine: 'motor', rpm: 0.83, gain: 0.16 },
}

function inWoods({ x, z }) {
  return height(x, z) > 0.65 && !pier(x, z) && !clearing(x, z) && forest(x, z) > 0.34
}

const between = (a, b) => a + Math.random() * (b - a)
export function lakeSounds(mix = mixer()) {
  let previousFoot = 0
  let listener, bearing, song, flockCall, boat
  let nextLap = 0, nextSong = 1, nextCall = 4, sinceCall = 0
  const blades = [0, 0], wet = [false, false], sides = [0, 0]
  const last = {}
  function variant(name, count) {
    let n = Math.floor(Math.random() * count)
    if (n === last[name]) n = (n + 1) % count
    last[name] = n
    return name + n
  }
  function pan(point) {
    if (!point || !listener) return 0
    const x = point.x - listener.x, z = point.z - listener.z
    return 0.78 * (x * Math.cos(bearing) + z * Math.sin(bearing)) / Math.max(1, Math.hypot(x, z))
  }
  function water(volume, rate, side) {
    mix.play(variant('splash', 4), volume, rate * between(0.92, 1.07), side)
  }
  function cue(name, sim) {
    if (!mix.active) return
    const side = pan(sim.point)
    const reach = 1 / (1 + sim.range / 65)
    if (name === 'cast') {
      mix.play('flick', 0.21, between(0.94, 1.1), 0.16)
      mix.play('click', 0.095, 1.1, 0.14)
    } else if (name === 'splash' || name === 'bite') {
      const bite = name === 'bite'
      mix.play('plop', reach * (bite ? 0.17 : 0.24), between(0.88, 1.1) * (bite ? 0.74 : 1), side)
      water(reach * (bite ? 0.46 : 0.29), bite ? 1.05 : 1.48, side)
    } else if (name === 'hook' || name === 'snap') {
      mix.play('click', 0.25, name === 'snap' ? 1.68 : 0.87, 0.12)
      mix.play('flick', 0.17, 1.42, 0.12)
      if (name === 'snap') water(0.23 * reach, 1.25, side)
    } else if (name === 'return') mix.play('click', 0.09, 0.84, 0.14)
  }
  function fishing(sim, speed) {
    const flight = sim.state === 'flight'
    const unwind = flight ? 1 - sim.progress : 0
    mix.loop('line', 'spool', flight ? 0.027 + 0.042 * unwind : 0, 0.63 + 0.54 * unwind, 0.14)
    const winding = sim.reeling
    const rate = 0.64 + 0.66 * clamp(speed / 4)
    mix.loop('reel', 'reel', winding ? 0.19 : 0, rate, 0.16)
    mix.loop('bearing', 'bearing', winding ? 0.067 : 0, rate * 0.94, 0.16)
  }
  function fishSplash(returning, point, inches) {
    if (!mix.active) return
    const side = pan(point), size = clamp(inches / 25, 0.4, 1)
    water(0.35 + 0.17 * size, 1.24 - 0.48 * size, side)
    mix.play(variant('pull', 4), 0.16 + 0.13 * size, returning ? 0.79 : 1.23, side)
    if (returning) mix.play('plop', 0.16, 0.58, side)
  }
  function steps(pos, stride, run, sprint, waterDepth, moving) {
    const foot = footContacts(stride, run, sprint)
    const strike = moving && foot > previousFoot
    previousFoot = foot
    if (!strike || !mix.active) return
    const side = foot % 2 ? -1 : 1
    if (waterDepth) return water(0.24, 1.35, side * 0.22)
    const deck = pier(pos.x, pos.z)
    const volume = (0.17 + 0.05 * run + 0.04 * sprint) * between(0.88, 1.07)
    const rate = between(0.92, 1.08) + 0.05 * run + 0.08 * sprint
    if (deck) mix.play(variant('board', 6), volume, rate, side * 0.15)
    else mix.play(variant('soil', 4), volume, rate * (sand(pos.x, pos.z) ? 0.82 : 1), side * 0.15)
  }
  function blade(i, point, amount) {
    blades[i] = amount
    if (mix.active) sides[i] = pan(point)
  }
  function boating(dt, ride, speed, motion) {
    if (boat !== ride) {
      boat = ride
      nextLap = 0.6
      wet.fill(false)
    }
    // Track contacts even while muted so stale exits cannot drip on resume.
    for (let i = 0; i < 2; i++) {
      if (!wet[i] && blades[i] > 0.19) {
        wet[i] = true
        if (mix.active) {
          mix.play(variant('pull', 4), 0.21, between(0.91, 1.11), sides[i])
          water(0.13, 1.3, sides[i])
        }
      } else if (wet[i] && blades[i] < 0.04) {
        wet[i] = false
        if (mix.active) mix.play(variant('drip', 3), 0.13, between(1, 1.25), sides[i])
      }
      blades[i] = 0
    }
    if (!mix.active) return
    const kind = ride?.kind
    const hull = hulls[kind]
    const load = ride ? clamp(speed / ride.spec.boost) : 0
    const powered = hull?.engine && motion?.travel && (kind !== 'Utility' || motion.boost)
    mix.loop('engine', hull?.engine, powered ? hull.gain * (0.56 + 0.44 * load) : 0,
      powered ? hull.rpm * (0.55 + 0.45 * load) : 1)
    const waterGain = powered && kind === 'Utility' ? 0.68 : 1
    const wake = ride && speed > 0.12 ? 0.066 + 0.16 * load : 0
    mix.loop('wake', 'wash', waterGain * wake, 0.78 + 0.55 * load)
    if (!ride) return
    nextLap -= dt
    if (nextLap <= 0) {
      const rush = clamp(speed / 6)
      const side = between(-0.75, 0.75)
      const rate = hull.pitch * between(0.83, 1.13)
      mix.play(variant('lap', 2), waterGain * (0.062 + 0.088 * rush), rate, side, hull.tone)
      nextLap = between(1.3, 3.4) / (1 + rush + Math.min(speed, 2) * 0.45)
    }
  }
  function environment(dt, weather, flock, visitor) {
    if (!mix.active || !listener) return
    const distance = point => Math.hypot(point.x - listener.x, point.z - listener.z, point.y || 0)
    const range = flock ? distance(flock) : Infinity
    sinceCall += dt
    // A fast boat can pass under the flock in the gap between distant calls.
    if (range < 42 && sinceCall > 4) nextCall = Math.min(nextCall, 1)
    if (range > 220) {
      if (flockCall) mix.fade(flockCall)
      flockCall = null
      nextCall = 3
    } else if ((nextCall -= dt) <= 0) {
      const near = 1 / (1 + (range / 76) ** 2)
      flockCall = mix.play(variant('flock', 4), 0.14 * near, between(0.93, 1.05), pan(flock))
      sinceCall = 0
      nextCall = between(5, 12) + 13 * (1 - near)
    }

    if (boat || weather.altitude < -0.035 || weather.rain || weather.snow || !inWoods(listener)) {
      if (song) mix.fade(song)
      song = null
      nextSong = 1.2
    } else if ((nextSong -= dt) <= 0) {
      const phrase = Math.random() < 0.36 ? 'chickadee' : variant('robin', 3)
      song = mix.play(phrase, between(0.063, 0.09), between(0.96, 1.045), between(-0.8, 0.8))
      nextSong = between(6, 16)
    }
    const point = visitor?.model.hull.position
    const power = visitor?.kind === 'cruiser' || visitor?.kind === 'angler'
    const gain = power ? 0.085 * clamp(1 - distance(point) / 125) ** 2 : 0
    mix.loop('visitor', visitor?.kind === 'cruiser' ? 'outboard' : 'motor', gain,
      visitor?.kind === 'cruiser' ? 0.86 : 0.61, pan(point))
  }
  return {
    toggle: mix.toggle, pause: mix.pause, cue, steps, blade, fishSplash, environment,
    underwater(on) {
      mix.underwater(on)
      if (mix.active) mix.loop('submerged', 'wash', on ? 0.13 : 0, 0.51)
    },
    swim(action, submerged = false) {
      if (!mix.active) return
      if (action === 'entry') return water(0.54, 0.7, 0)
      if (action === 'surface' || action === 'dive') {
        water(0.46, action === 'dive' ? 0.72 : 1.04, 0)
        return mix.play('plop', 0.22, 0.68)
      }
      const pull = action === 'pull'
      mix.play(variant('pull', 4), pull ? 0.21 : 0.13, between(0.78, 0.99) * (pull ? 1 : 0.8), -0.14)
      if (!submerged) water(pull ? 0.16 : 0.23, between(0.86, 1.19), 0.18)
    },
    update(dt, pos, yaw, sim, reelSpeed, ride, speed, motion) {
      listener = pos
      bearing = yaw
      if (mix.active) fishing(sim, reelSpeed)
      boating(dt, ride, speed, motion)
    },
  }
}
