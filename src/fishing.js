import { Population } from './population.js'
export { activity, weight } from './ecology.js'
import { clamp, depth, offset, pier } from './lake.js'
export const lures = [
  {
    name: 'Silver spoon',
    sink: 2.1,
    tip: 'Count it down as it flutters, then reel steadily. Pause to let it sink back to depth.',
  },
  {
    name: 'Perch crankbait',
    sink: -1,
    dive: 10,
    tip: 'Reel to dive along drop-offs. Pause so it floats up over shallow weeds.',
  },
  {
    name: 'Minnow jerkbait',
    sink: 0,
    dive: 5,
    tip: 'Twitch twice and pause. It suspends in place; pause longer in cold water.',
  },
  {
    name: 'Soft worm',
    sink: 1.25,
    tip: 'Let it hit bottom, lift your rod tip, and watch for the line to move.',
  },
  {
    name: 'Surface popper',
    sink: 0,
    tip: 'Pop it over shallow cover at dawn or dusk. Let the rings fade between pulls.',
  },
  {
    name: 'Marabou jig',
    sink: 2.8,
    tip: 'Count it down to depth, work small lifts, and watch for bites on the drop.',
  },
]
export const actions = ['Slow reel', 'Fast reel', 'Twitch', 'Jiggle', 'Jig']
export function diveDepth(lure, action) {
  return lure.dive * (action === 1 ? 1 : 0.78)
}
export function castRange(charge, seated) {
  return (19 + charge * 44) * (seated ? 0.72 : 1)
}
export class Fishing {
  constructor(w, event, rng = Math.random) {
    this.population = new Population()
    this.w = w
    this.event = event
    this.rng = rng
    this.lure = 0
    this.action = 0
    this.reset()
  }
  reset() {
    this.population.release()
    this.state = 'idle'
    this.reel = false
    this.charge = this.tension = this.surge = this.elapsed = this.lift = this.z = 0
  }
  press() {
    if (this.state === 'idle') {
      this.state = 'charge'
      this.charge = 0
    } else if (this.state === 'bite') {
      this.state = 'fight'
      this.reel = true
      this.elapsed = 0
      this.tension = 0.29
      this.event('hook')
    } else if (['fish', 'fight'].includes(this.state)) this.reel = true
  }
  release(pos, yaw, aboard = false) {
    this.reel = false
    if (this.state !== 'charge') return
    this.range = castRange(this.charge, aboard?.seated)
    this.yaw = yaw
    // Stop the retrieve beyond the bow, where the fish will break the surface.
    this.landing = aboard ? Math.max(2.65, (aboard.spec?.length || 0) / 2 + 0.54) : 1.7
    let overWater = false
    for (let s = 1; s <= this.range; s++) {
      const p = offset(pos, s, 0, yaw)
      if (depth(p.x, p.z) && !pier(p.x, p.z)) {
        overWater = true
        continue
      }
      if (overWater) {
        this.range = s - 1
        break
      }
      if (s > 4 && !pier(p.x, p.z)) {
        this.range = 0
        break
      }
      this.landing = Math.max(this.landing, s + 1)
    }
    if (!overWater || this.range < this.landing + 3) {
      this.reset()
      this.event('land')
      return
    }
    this.state = 'flight'
    this.elapsed = 0
    this.event('cast')
  }
  tick(dt, pos, lift = false) {
    this.population.advance(this.w, pos, dt)
    this.elapsed += dt
    if (this.state === 'idle' || this.state === 'caught') return
    if (this.state === 'charge') {
      this.charge = clamp(this.charge + dt * 0.84)
      return
    }
    if (this.state === 'flight') {
      this.progress = clamp(this.elapsed / (0.45 + this.range / 78))
      this.point = offset(pos, this.range * this.progress, 0, this.yaw)
      if (this.progress === 1) {
        this.bed = depth(this.point.x, this.point.z)
        if (!this.bed || pier(this.point.x, this.point.z)) {
          this.reset()
          this.event('land')
          return
        }
        this.state = 'fish'
        this.elapsed = 0
        this.event('splash')
      }
      return
    }
    if (this.state === 'bite') {
      if (this.elapsed > 3.25) {
        this.state = 'fish'
        this.elapsed = 0
        this.population.release()
        this.event('miss')
      }
      return
    }
    const previousRange = this.range
    const fight = this.state === 'fight',
      t = this.elapsed
    if (fight) {
      this.surge = Math.sin(t * 2.35 - 1) > 0.48
      this.tension = clamp(this.tension + dt * (this.reel ? (this.surge ? 0.53 : 0.072) : -0.64))
      if (this.tension >= 1) {
        this.reset()
        this.event('snap')
        return
      }
      this.range += dt * (this.surge ? 1.3 : 0.15)
      if (this.range > 85) {
        this.reset()
        this.event('lost')
        return
      }
    }
    const pulse = Math.pow(Math.max(0, Math.sin(t * 5.1)), 6)
    const speed = fight ? 7.8 : [1.6, 3.55, 0.66 + pulse * 3.9, 0.54, 0.8][this.action]
    if (this.reel) this.range = Math.max(this.landing, this.range - dt * speed)
    this.point = offset(pos, this.range, 0, this.yaw)
    this.bed = depth(this.point.x, this.point.z)
    if (this.range > previousRange && (!this.bed || pier(this.point.x, this.point.z))) {
      // A run toward the far bank must never count as landing a fish.
      this.range = previousRange
      this.point = offset(pos, this.range, 0, this.yaw)
      this.bed = depth(this.point.x, this.point.z)
    }
    if (this.range <= this.landing) {
      if (fight) {
        this.state = 'caught'
        this.event('catch')
      } else {
        this.reset()
        this.event('return')
      }
      return
    }
    const l = lures[this.lure]
    const priorDepth = this.z
    this.lift = this.reel
      ? [0.04, 0.09, pulse * 0.42, Math.sin(t * 17) * 0.09, 0.31 * Math.sin(t * 4)][this.action]
      : 0
    if (fight) this.z = clamp(this.range * 0.12 + Math.sin(t * 3), 0, this.bed)
    else if (l.dive && this.reel) this.z += (diveDepth(l, this.action) - this.z) * dt * 1.4
    else if (l.sink > 0 && this.reel)
      this.z +=
        dt *
        [0.12, -1.9, -pulse * 5 + 0.45, Math.sin(t * 17) * 2, Math.sin(t * 4) * -5 + 0.31][this.action]
    else this.z += dt * l.sink
    if (!fight && lift) this.z -= 5 * dt
    this.z = clamp(this.z, 0, this.bed)
    this.verticalSpeed = dt > 0 ? (this.z - priorDepth) / dt : 0
    this.lifting = lift && this.verticalSpeed < -0.1
    if (fight || t < 1.25 || !dt) return
    const fish = this.population.encounter(this, dt)
    if (!fish) return
    this.fish = this.population.specs[fish.id]
    this.length = fish.length
    this.strikeMove = this.reel
      ? actions[this.action] + (this.lifting ? ' + rod lift' : '')
      : this.lifting ? 'Rod lift' : 'Pause'
    this.strikeDepth = this.z
    this.state = 'bite'
    this.reel = false
    this.elapsed = 0
    this.event('bite')
  }
}
