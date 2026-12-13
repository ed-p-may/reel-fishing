import { clamp, depth, random } from './lake.js'
import { plants } from './habitat.js'
import { fade, lakeState, station, water } from './water.js'
import { attraction, holding, hookFit, profiles, troutCold, viable } from './ecology.js'

// Static habitat cells are independent of the player and casts. Only evaluate
// nearby cells. Analytical paths keep running when the player moves away.
const spacing = 12
// Playable encounter targets, not population estimates or stocking counts.
// Every third cell in each direction samples usable habitat for placement.
const encounterTargets = [800, 5500, 360, 520, 4000, 5200]
const extent = [22, 12, 1.4, 6, 10, 4]
const sight = [6, 3, 4, 5, 3.8, 2.3]
const variation = (x, z) => 0.5 + 0.25 * Math.sin(x * 0.073 + z * 0.023) +
  0.25 * Math.sin(z * 0.11 - x * 0.036)

export function habitat(lake, x, z) {
  const bed = depth(x, z)
  const cover = plants(x, z, lake.month, bed)
  const dx = depth(x + 6, z) - depth(x - 6, z)
  const dz = depth(x, z + 6) - depth(x, z - 6)
  const slope = clamp(Math.hypot(dx, dz) / 7)
  const site = station(lake, x, z, bed, cover)
  // Small fish shelter around plants and gather on breaks. A plume margin
  // can concentrate food while the core obscures it.
  const seam = 4 * site.silt * (1 - site.silt)
  const prey = clamp(variation(x, z) * 0.72 + cover * 0.38 + slope * 0.21 +
    seam * 0.28 + site.warming * 0.1 - site.silt * 0.35)
  return { ...site, x, z, slope, prey, bearing: Math.atan2(dx, -dz) }
}

function expectedSize(s, home, size) {
  if (home.nest) return s.id === 5 ? 4.5 : 1
  if (s.id === 2 && home.spawning) return 2.5
  if (s.group === 1) return 1
  const cohort = s.id === 0 ? 0.59 + 1.06 * (s.spring + s.fall) : 1
  return s.group * cohort * (1.2 - size * 0.47)
}

function members(s, home, size, rand) {
  const id = s.id
  const count = id === 2 && home.spawning ? 2 + Math.floor(rand() * 2) :
    home.nest || s.group === 1 ? 1 :
    Math.max(1, Math.round(expectedSize(s, home, size) * (0.6 + 0.8 * rand())))
  return Array.from({ length: count }, () => {
    const length = s.min + (s.max - s.min) * clamp(size + (rand() - 0.5) * 0.25)
    const angle = rand() * 2 * Math.PI
    const spread = Math.sqrt(rand()) * (count === 1 ? 0 : (id === 1 ? 5 : id === 2 ? 0.45 : 3))
    return { id, length: Math.round(length * 10) / 10, phase: angle,
      dx: spread * Math.cos(angle), dz: spread * Math.sin(angle), lift: rand() - 0.5 }
  })
}

function balance(specs) {
  const samples = specs.map(() => [])
  for (let i = -60; i <= 60; i += 3) {
    for (let j = -96; j <= 96; j += 3) residents(i, j, specs, samples)
  }
  for (const s of specs) {
    const target = encounterTargets[s.id] * (s.id === 0 ? 1 + 0.65 * (s.spring + s.fall) : 1)
    let rate = 0.1
    // Match the expected number of individuals, accounting for saturation
    // of high-quality sites and for different school and colony sizes.
    for (let pass = 0; pass < 4; pass++) {
      let total = 0
      for (const { quality, count } of samples[s.id]) total += count * (1 - Math.exp(-rate * quality))
      rate = Math.min(3, rate * target / Math.max(1, total * 9))
    }
    s.density = rate
  }
}

// Test the whole trout path once while placing a group. A shallow
// obstruction shortens the commute before it shortens the holding loop.
function troutRoute(site, home, radius, commute) {
  const cos = Math.cos(site.bearing), sin = Math.sin(site.bearing)
  const clear = (along, across) => depth(site.x + cos * along - sin * across,
    site.z + sin * along + cos * across) > home.z + 0.55
  let reach = radius
  for (; reach > 1.5; reach *= 0.7) {
    let safe = true
    for (let i = 0; i < 16 && safe; i++) {
      const angle = i * Math.PI / 8
      safe = clear(reach * Math.sin(angle), 0.36 * reach * Math.cos(angle))
    }
    if (safe) break
  }
  for (let d = 1; d <= Math.ceil(commute); d++) {
    if (!clear(d + reach, 0) || !clear(d, reach * 0.36) || !clear(d, -reach * 0.36)) {
      commute = d - 1
      break
    }
  }
  return { radius: reach, commute }
}

function residents(i, j, specs, samples) {
  const lake = specs[0].lake
  const seed = Math.imul(i + 1234, 73856093) ^ Math.imul(j + 528, 19349663)
  const rand = random(seed)
  const x = (i + rand()) * spacing, z = (j + rand()) * spacing
  if (depth(x, z) < 1.5) return []
  const site = habitat(lake, x, z)
  const groups = []
  for (const s of specs) {
    const id = s.id, draw = random(seed ^ Math.imul(id + 13, 2654435761))
    const chance = draw(), size = draw() ** 1.5, variety = draw()
    const home = holding(s, site, size, variety)
    if (!home) continue
    if (samples) {
      samples[id].push({ quality: home.quality, count: expectedSize(s, home, size) })
      continue
    }
    if (chance >= 1 - Math.exp(-s.density * home.quality)) continue
    const range = extent[id] * (0.4 + draw() * 0.6) * (1 - site.slope * 0.38)
    // For trout the local route radius scales both excursion and speed.
    const cold = id === 0 ? troutCold(home.temp) : s.cold
    const radius = home.nest ? 0.45 : range * (1 - cold * (id === 0 ? 1 : 0.42)) *
      (id === 3 ? 1 + s.autumn * lake.trend * 0.33 : 1)
    const pace = s.speed * (0.6 + draw() * 0.65) / range
    const phase = draw() * Math.PI * 2
    // A bluegill colony is a cluster of individually defended nests.
    const nests = home.nest && id === 5 ? 3 + Math.floor(draw() * 4) : 1
    for (let n = 0; n < nests; n++) {
      const angle = n * Math.PI * 2 / nests
      const patch = n ? habitat(lake, x + 1.6 * Math.cos(angle), z + 1.6 * Math.sin(angle)) : site
      const place = n ? holding(s, patch, size, variety) : home
      if (!place || (n && !place.nest)) continue
      const fish = members(s, place, size, draw)
      fish.forEach((f, k) => { f.key = ((i * 1000 + j) * 6 + id) * 100 + n + k })
      const path = id === 0 ? troutRoute(site, home, radius, phase < Math.PI ? 17 * s.summer : 0) :
        { radius, commute: 0 }
      groups.push({ s, site: patch, home: place, ...path, pace: place.nest ? 0.09 : pace,
        phase: phase + angle, fish })
    }
  }
  return groups
}

// A lateral move can run out of water altogether. Keep the last
// viable station until the path turns back. Recheck on weather changes.
function holdPosition(group, fish, previous) {
  if (!previous) return false
  if (fish === previous) return true
  const { x, z, feet, bed, bearing } = previous
  const { s } = group
  const env = water(s.lake, station(s.lake, x, z, bed, plants(x, z, s.lake.month, bed)), feet)
  if (!viable(s.id, env)) return false
  Object.assign(fish, { x, z, feet, bed, bearing, group, env })
  return true
}

function position(group, fish, time, dispersion, daylight, dt, previous) {
  const { s, site, home, radius, pace, phase } = group
  const dispersed = s.id === 1 && !home.spawning ? dispersion : 0
  const theta = phase + time * pace + dispersed * fish.phase
  const a = site.bearing
  // A subset of summer trout commutes along a contour in daylight.
  const route = group.commute * daylight
  // First steer the group's centre. At a shoal the long excursion
  // becomes a short holding loop on the deeper side of the contour.
  const along = radius * Math.sin(theta) + route
  const across = radius * 0.36 * Math.cos(theta)
  const cos = Math.cos(a), sin = Math.sin(a)
  const dx = cos * along - sin * across, dz = sin * along + cos * across
  const minBed = s.id === 0 ? home.z + 0.55 : 1.4
  const clearance = s.id === 0 ? Infinity : Math.min(depth(site.x + dx, site.z + dz),
    depth(site.x + dx * 0.5, site.z + dz * 0.5))
  const free = fade(minBed - 0.3, minBed + 1.7, clearance)
  const turn = (1 - free) * Math.min(1.5, radius)
  const u = free * along + turn * Math.sin(theta)
  const v = free * across + turn * (0.3 * Math.cos(theta) - 0.45)
  const cx = site.x + cos * u - sin * v, cz = site.z + sin * u + cos * v
  // Each fish keeps its own place along the contour. A shallow offset
  // redirects the fish downslope without pulling it onto its neighbours.
  const side = fish.dx * (1 + 1.8 * dispersed)
  let out = fish.dz * (1 + 1.8 * dispersed)
  if (group.fish.length > 1) {
    const room = depth(cx + cos * side - sin * out, cz + sin * side + cos * out)
    out -= fade(minBed + 0.8, minBed - 0.25, room) * (0.7 + Math.max(0, out) * 0.85)
  }
  let x = cx + cos * side - sin * out, z = cz + sin * side + cos * out
  let bearing = a + Math.atan2(-0.36 * Math.sin(theta), Math.cos(theta))
  if (previous) {
    // Follow the actual bend, including the turn away from the shoal.
    // Integrate a short response time and bound speed even if a shallow
    // patch, a new weather sample or a change of route shifts the target.
    const vx = x - previous.x, vz = z - previous.z
    const distance = Math.hypot(vx, vz)
    const step = Math.min(1 - Math.exp(-dt / 0.35), dt * s.speed * 1.35 / Math.max(1e-9, distance))
    x = previous.x + vx * step
    z = previous.z + vz * step
    bearing = distance > 1e-6 ? Math.atan2(vz, vx) : previous.bearing
  }
  const bed = depth(x, z)
  const rise = group.commute ? 1.6 * s.summer * (1 - daylight) * (1 - 0.3 * s.lake.solarGain) : 0
  const vertical = fish.lift * 1.5 + 0.23 * Math.sin(fish.phase + time * 0.61)
  const bottom = s.id === 1 && site.bed - home.z < 3
  if (bed < 1.2) return holdPosition(group, fish, previous)
  const target = bottom || home.nest ? Math.min(bed - (site.bed - home.z), home.z + 1) : home.z
  const desired = home.nest ? bed - 0.7 + 0.15 * vertical :
    target + vertical - Math.min(rise, Math.max(0, target - s.lo))
  const dive = previous ? clamp(desired, previous.feet - dt, previous.feet + dt) : desired
  let feet = clamp(dive, 0.35, bed - 0.45)
  const local = station(s.lake, x, z, bed, plants(x, z, s.lake.month, bed))
  let env = water(s.lake, local, feet)
  if (!viable(s.id, env)) {
    // Keep the part of a rise or dive that remains in usable water.
    let safe = clamp(previous?.feet ?? home.z, 0.35, bed - 0.45)
    if (!viable(s.id, water(s.lake, local, safe))) safe = Math.min(home.z, bed - 0.45)
    if (!viable(s.id, water(s.lake, local, safe))) return holdPosition(group, fish, previous)
    for (let i = 0; i < 5; i++) {
      const mid = (safe + feet) / 2
      if (viable(s.id, water(s.lake, local, mid))) safe = mid
      else feet = mid
    }
    feet = safe
    env = water(s.lake, local, feet)
  }
  Object.assign(fish, { x, z, feet, bed, env, group, bearing })
  return true
}

// Contrast, vibration and a rod lift can change detection even when an
// offering is too large or too fast to take. Distances here are metres.
export function detection(s, fish, lure, action, verticalSpeed = 0) {
  const { id, env } = fish
  const senses = [0.17, 0.08, 0.26, 0.37, 0.48, 0.07][id]
  const contrast = senses + (1 - senses) * fade(0, 0.55, Math.sqrt(env.light))
  const signal = [1, 1.08, 0.99, 0.67, 1.1, 0.74][lure]
  const motion = action < 0 ? 0.65 : [0.94, 1.08, 1.04, 0.86, 0.93][action]
  const chase = id === 3 ? 1 + s.autumn * 0.3 * Math.min(0, s.lake.trend) : 1
  return sight[id] * contrast * (1 - env.silt * 0.68) * signal * chase *
    Math.min(1.15, motion + Math.abs(verticalSpeed) * 0.07)
}

export function response(s, fish, lure, action, point, z, bed, verticalSpeed = 0) {
  return interest(s, fish, lure, action, point, z, bed, verticalSpeed) * hookFit(s, lure, fish)
}

function interest(s, fish, lure, action, point, z, bed, verticalSpeed) {
  const { id } = s, { env } = fish
  const gap = z - fish.feet
  // Crappie watch overhead. A high popper is out of reach to deep fish.
  const vertical = [5.2, 2.8, 4.5, 5.5, 4, 2][id]
  if (Math.abs(gap) > vertical) return 0
  let reach = detection(s, fish, lure, action, verticalSpeed)
  const distance = Math.hypot(point.x - fish.x, point.z - fish.z, gap * 0.3048)
  if (distance >= reach) return 0
  // Look through the lane, not just at the predator's hiding spot.
  const middleX = (point.x + fish.x) / 2, middleZ = (point.z + fish.z) / 2
  if (depth(middleX, middleZ) <= (z + fish.feet) / 2) return 0
  const barrier = Math.max(plants(point.x, point.z, s.lake.month, bed),
    plants(middleX, middleZ, s.lake.month))
  reach *= 1 - (id === 2 ? 0.76 : 0.43) * barrier
  if (distance >= reach) return 0
  const intercept = fade(reach, 0, distance) * fade(vertical, 0, Math.abs(gap))
  const guarding = fish.group.home.nest && distance < 0.9
  return intercept * attraction(s, lure, action, z, bed, fish) * viable(id, env) *
    (guarding ? 1.7 : 1) * (id === 4 ? fade(2, 0, gap) ** 2 : 1)
}

export class Population {
  constructor() {
    this.cells = new Map()
    this.near = []
    this.time = 0
    this.resting = new Map()
    this.inspections = new Map()
    this.still = 0
    this.travel = new Float64Array(6)
  }
  advance(w, pos, dt) {
    const lastTime = this.time
    this.time += dt
    for (const [key, until] of this.resting) if (until <= this.time) this.resting.delete(key)
    for (const [key, look] of this.inspections) if (this.time - look.last > 12) this.inspections.delete(key)
    const key = [w.month, w.day, w.read, w.mean, w.trend, w.cloud, w.wind, w.rain, w.rate, w.snow, w.ice, w.snowCover,
      w.precip, w.winds, w.temps, w.windFrom, w.today,
      Math.round((w.altitude ?? 0) * 50), Math.round((w.azimuth ?? 0) * 100),
      Math.round((w.moon?.strength ?? 0) * 100)].join()
    let last
    if (key !== this.key) {
      last = new Map(this.near.map(f => [f.key, f]))
      this.key = key
      this.lake = lakeState(w)
      this.specs = profiles(this.lake)
      balance(this.specs)
      this.cells.clear()
    }
    // Day length sets cohesion. Snow can dim a school without scattering
    // it. Ease the offset continuously across clock and weather samples.
    const daylight = fade(-0.08, 0.28, w.altitude ?? 0.5)
    this.daylight ??= daylight
    this.daylight += (daylight - this.daylight) * (1 - Math.exp(-dt / 45))
    const scatter = fade(0.16, -0.1, w.altitude ?? 0.5)
    this.dispersion ??= scatter
    this.dispersion += (scatter - this.dispersion) * (1 - Math.exp(-dt / 90))
    for (const s of this.specs) {
      const lightCycle = 0.32 + 0.68 * clamp(s.score)
      // Integrate the changing angular speed so a weather refresh cannot
      // retroactively change the phase of an entire school.
      const cooling = s.id === 0 ? 1 : (1 - s.cold * (s.id === 2 ? 0.48 : 0.64)) / (1 - s.cold * 0.42)
      this.travel[s.id] += dt * lightCycle * cooling
    }
    const cx = Math.floor(pos.x / spacing), cz = Math.floor(pos.z / spacing)
    this.near.length = 0
    for (let i = cx - 9; i <= cx + 9; i++) {
      for (let j = cz - 9; j <= cz + 9; j++) {
        const index = i * 1000 + j
        if (!this.cells.has(index)) this.cells.set(index, residents(i, j, this.specs))
        for (const group of this.cells.get(index)) {
          for (const fish of group.fish) {
            if (fish.key === this.hooked?.key || this.resting.has(fish.key)) continue
            const run = fish.id === 1 && group.home.spawning ? this.time * 0.25 : 0
            const previous = last ? last.get(fish.key) : fish
            const tracked = previous?.seen === lastTime ? previous : null
            if (position(group, fish, this.travel[fish.id] + run, this.dispersion, this.daylight, dt, tracked)) {
              fish.seen = this.time
              this.near.push(fish)
            }
          }
        }
      }
    }
  }
  encounter(sim, dt) {
    const { point, z, bed, lure } = sim
    // A lift changes the vertical signal even during a fast retrieve.
    // Only a lift without winding is a stationary jig.
    const action = sim.reel ? sim.action : sim.lifting ? 4 : -1
    const moving = sim.reel || sim.lifting || Math.abs(sim.verticalSpeed ?? 0) > 0.08
    this.still = moving ? 0 : this.still + dt
    const site = station(this.lake, point.x, point.z, bed, plants(point.x, point.z, this.lake.month, bed))
    const target = water(this.lake, site, z)
    const coldPause = lure === 2 ? fade(16, 5, target.temp) : 0
    const pause = fade(lure === 3 ? 16 : 6 + 12 * coldPause, 0.8 + 5 * coldPause, this.still)
    if (!pause || target.oxygen < 1.7) return
    let roll = -Math.log1p(-sim.rng()) / (dt * 0.46)
    for (const fish of this.near) {
      if (Math.abs(fish.x - point.x) > 9 || Math.abs(fish.z - point.z) > 9) continue
      const s = this.specs[fish.id]
      if (!viable(s.id, target)) continue
      const rate = interest(s, fish, lure, action, point, z, bed, sim.verticalSpeed)
      if (!rate) continue
      // A refusal belongs to a resident, never to a frame or a cast.
      // After a sustained look it loses interest until the lure moves on.
      let look = this.inspections.get(fish.key)
      if (!look || look.lure !== lure) {
        look = { lure, duration: 0 }
        this.inspections.set(fish.key, look)
      }
      look.last = this.time
      look.duration += dt
      const patience = fish.id === 3 ? coldPause : 0
      roll -= rate * hookFit(s, lure, fish) * pause * fade(6 + 12 * patience, 1 + 5 * patience, look.duration)
      if (roll < 0) {
        this.hooked = fish
        return fish
      }
    }
  }
  release() {
    this.still = 0
    if (this.hooked) this.resting.set(this.hooked.key, this.time + 45)
    this.hooked = null
  }
}
