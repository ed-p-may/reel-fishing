import { plants, habitatWeight } from './habitat.js'
import { clamp, depth, offset, pier } from './lake.js'
export const lures = [
  {
    name: 'Silver spoon',
    sink: 2.1,
    tip: 'Let it flutter down, then reel steadily. Pause to drop back into the feeding zone.',
  },
  {
    name: 'Perch crankbait',
    sink: -1,
    dive: 10,
    tip: 'Reel to dive along a drop-off. Pause to let it float over shallow cover.',
  },
  {
    name: 'Minnow jerkbait',
    sink: 0,
    dive: 5,
    tip: 'Twitch twice and wait. It suspends on the pause. Give it longer in cold water.',
  },
  {
    name: 'Soft worm',
    sink: 1.25,
    tip: 'Let it touch bottom, lift the tip, then wait for the line to move.',
  },
  {
    name: 'Surface popper',
    sink: 0,
    tip: 'Pop it over shallow cover in low light. Let the rings settle between pulls.',
  },
  {
    name: 'Marabou jig',
    sink: 2.8,
    tip: 'Count it down to depth. Use small lifts and watch for a take on the fall.',
  },
]
export const actions = ['Slow reel', 'Fast reel', 'Twitch', 'Jiggle', 'Jig']
export function activity(w) {
  const cold = [12, 1, 2, 3].includes(w.month) || (w.mean != null && w.mean < 45)
  const warm = [6, 7, 8, 9].includes(w.month) && !cold
  const dim = w.altitude < 0.28 || w.cloud > 0.68 || w.rain
  const night = w.altitude < -0.1
  const change = clamp(w.trend / 14, -1, 1)
  const feed = 1 + change * 0.19 + (w.rain ? 0.09 : 0) - clamp((w.wind - 14) / 35, 0, 0.32)
  const specs = [
    [
      'Rainbow trout',
      warm ? 18 : 2,
      warm ? 36 : 12,
      (warm ? 0.67 : 1.15) * (dim ? 1.17 : 0.86) * (1 - change * 0.1),
      [0, 2, 5],
      [0, 2],
      10,
      21,
      'Silver spoon',
      warm
        ? 'Count down over the deep basin and keep the spoon moving.'
        : 'Fan casts across the first drop-off. Let the spoon flutter between slow turns.',
    ],
    [
      'Yellow perch',
      cold ? 8 : 4,
      cold ? 27 : 17,
      cold ? 1.15 : 0.88,
      [5, 3, 0],
      [4, 3, 0],
      6,
      14,
      'Marabou jig',
      'Follow the bottom off a point. Lift a jig a foot or two, then let it settle.',
    ],
    [
      'Chain pickerel',
      2,
      cold ? 13 : 8,
      (dim ? 0.91 : 1.05) * (cold ? 0.88 : 1),
      [2, 0, 1, 4],
      [2, 1, 0],
      14,
      26,
      'Minnow jerkbait',
      'Work the weed edge in the southwest cove. Twitch across gaps and pause.',
    ],
    [
      'Largemouth bass',
      cold ? 9 : dim ? 0 : 3,
      cold ? 23 : dim ? 7 : 14,
      (cold ? 0.29 : 1.06) * (dim ? 1.3 : 0.81),
      [3, 1, 2, 4, 5],
      [2, 4, 0],
      9,
      21,
      cold ? 'Soft worm' : dim ? 'Surface popper' : 'Perch crankbait',
      cold
        ? 'Slow down on steep banks. Rest a worm on the bottom between lifts.'
        : dim
          ? 'Pop a surface bait beside cover and wait for the rings to fade.'
          : 'Run a crankbait past docks and along the outside of weed beds.',
    ],
    [
      'Black crappie',
      cold ? 6 : warm ? 7 : 2,
      cold ? 18 : warm ? 16 : 8,
      dim ? 1 : 0.63,
      [5, 2, 1],
      [3, 0],
      6,
      15,
      'Marabou jig',
      warm || cold
        ? 'Search suspended water along the drop-off with small, quiet lifts.'
        : 'Try a small jig next to a dock. Pause above the fish.',
    ],
    [
      'Bluegill',
      cold ? 5 : 1,
      cold ? 16 : 8,
      cold ? 0.48 : 0.92,
      [3, 5],
      [3, 4],
      4,
      10,
      'Soft worm',
      'Try short casts beside a dock. Keep a small worm just clear of the bottom.',
    ],
  ]
  return specs.map(([name, lo, hi, base, baits, moves, min, max, lure, tip], id) => ({
    id,
    name,
    lo,
    hi,
    baits,
    moves,
    min,
    max,
    lure,
    tip,
    score: base * (id === 0 ? 1 : feed) * (night ? (id === 4 ? 0.78 : 0.43) : 1),
  }))
}
export function weight(s, lure, action, z, bed, point) {
  const gap = Math.max(0, s.lo - z, z - s.hi)
  const vertical = Math.exp(-gap * 0.52)
  const bait = s.baits.includes(lure) ? 1 : 0.13
  const move = action < 0 ? (lures[lure].sink > 0 ? 0.74 : 0.32) : s.moves.includes(action) ? 1 : 0.46
  let zone = 1
  if (s.id === 1) zone = bed - z < 3 ? 1.6 : 0.19
  if (s.id === 2 || s.id === 3 || s.id === 5) zone = bed > 19 ? 0.19 : 1
  return s.score * vertical * bait * move * zone
}
export function castRange(charge, seated) {
  return (19 + charge * 44) * (seated ? 0.72 : 1)
}
export class Fishing {
  constructor(w, event, rng = Math.random) {
    this.w = w
    this.event = event
    this.rng = rng
    this.lure = 0
    this.action = 0
    this.reset()
  }
  reset() {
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
  tick(dt, pos) {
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
    this.lift = this.reel
      ? [0.04, 0.09, pulse * 0.42, Math.sin(t * 17) * 0.09, 0.31 * Math.sin(t * 4)][this.action]
      : 0
    if (fight) this.z = clamp(this.range * 0.12 + Math.sin(t * 3), 0, this.bed)
    else if (l.dive && this.reel) this.z += (l.dive * (this.action === 1 ? 1 : 0.78) - this.z) * dt * 1.4
    else if (l.sink > 0 && this.reel)
      this.z +=
        dt *
        [0.12, -1.9, -pulse * 5 + 0.45, Math.sin(t * 17) * 2, Math.sin(t * 4) * -5 + 0.31][this.action]
    else this.z += dt * l.sink
    this.z = clamp(this.z, 0, this.bed)
    if (fight || t < 1.25) return
    const species = activity(this.w)
    const cover = plants(this.point.x, this.point.z, this.w.month, this.bed)
    let roll = this.rng() / (dt * 0.109)
    for (const s of species) {
      roll -=
        habitatWeight(s.id, cover, this.bed, this.z) *
        weight(s, this.lure, this.reel ? this.action : -1, this.z, this.bed, this.point)
      if (roll < 0) {
        this.fish = s
        this.length = Math.round((s.min + this.rng() ** 1.7 * (s.max - s.min)) * 10) / 10
        this.strikeMove = this.reel ? actions[this.action] : 'Pause'
        this.strikeDepth = this.z
        this.state = 'bite'
        this.reel = false
        this.elapsed = 0
        this.event('bite')
        break
      }
    }
  }
}
