import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { depth, initLake, offset, start, siteDocks } from '../src/lake.js'
import { lakeState, station, water } from '../src/water.js'
import { profiles, holding, viable, weight } from '../src/ecology.js'
import { Population, response, habitat, detection } from '../src/population.js'
import { Fishing } from '../src/fishing.js'
import { clock, decode } from '../src/weather.js'

initLake(Buffer.concat(['bowl', 'hills', 'cover', 'sentinel'].map(n => readFileSync('data/' + n + '.bin'))).buffer)
siteDocks()
const july = { month: 7, day: 25, altitude: 1, cloud: 0.1, wind: 3 }
const winter = { month: 1, day: 12, altitude: 0.48, cloud: 0.1 }
const basin = { x: -150, z: -100 }
const column = (w, d) => {
  const lake = lakeState(w)
  return water(lake, station(lake, basin.x, basin.z), d)
}

test('historical Bowl profiles bracket mixing, oxygen squeeze, turnover and winter inversion', () => {
  const april = { month: 4, day: 21 }
  assert.ok(Math.abs(column(april, 0).temp - column(april, 40).temp) < 0.2)
  const aug = { month: 8, day: 24 }
  for (const [feet, temp, oxygen] of [[2, 23.8, 8.3], [16, 23.7, 8.3], [21.3, 15.7, 9.7],
    [24.6, 13.1, 9.8], [29.5, 9.5, 0.2]]) {
    const sample = column(aug, feet)
    assert.ok(Math.abs(sample.temp - temp) < 3, JSON.stringify(sample))
    assert.ok(Math.abs(sample.oxygen - oxygen) < 2, JSON.stringify(sample))
  }
  assert.equal(viable(0, column(aug, 16)), 0)
  assert.ok(viable(0, column(aug, 24.6)) > 0.9)
  assert.equal(viable(0, column(aug, 30)), 0)
  assert.ok(column({ month: 10, day: 6 }, 35).oxygen < 3)
  assert.ok(column({ month: 10, day: 24 }, 35).oxygen > 7)
  assert.ok(column(winter, 0).temp < column(winter, 10).temp)
  assert.ok(column(winter, 45).oxygen < column(winter, 5).oxygen)
})

test('sun angle, snow, rain history, wind mixing and warming differ at matched sites', () => {
  const mild = { month: 10, day: 24, cloud: 0.01, altitude: 0.68, wind: 2 }
  const east = lakeState({ ...mild, azimuth: 1.9 })
  const west = lakeState({ ...mild, azimuth: 4.4 })
  assert.ok(station(west, 580, -300).warming > station(east, 580, -300).warming)
  const open = column({ ...winter, ice: 0 }, 5)
  const clear = column({ ...winter, ice: 1 }, 5)
  const snow = column({ ...winter, ice: 1, snowCover: 1 }, 5)
  assert.ok(open.light > clear.light && clear.light > snow.light * 5)
  const rain = { ...july, rain: true, rate: 0.05 }
  const old = lakeState({ ...rain, precip: [1, 1, 1, 0, 0, 0, 0] })
  const wet = lakeState({ ...rain, precip: [0, 0, 0, 0, 1, 1, 1] })
  const core = station(wet, 568, -104)
  assert.ok(core.silt > 0.9 && core.silt > station(old, 568, -104).silt * 4)
  assert.ok(station(wet, -325, 600).silt < 0.001)
  assert.ok(water(wet, core, 2).light < water(old, station(old, 568, -104), 2).light)
  const windy = { ...july, winds: [12, 10, 15, 20, 22, 31, 33] }
  assert.ok(column(windy, 0).temp < column(july, 0).temp)
  assert.ok(column(windy, 21).temp > column(july, 21).temp)
})

function census(w) {
  const population = new Population()
  const fish = Array.from({ length: 6 }, () => [])
  for (let x = -600; x < 800; x += 228) for (let z = -970; z < 1100; z += 228) {
    population.advance(w, { x, z }, 0)
    for (const f of population.near) {
      assert.ok(f.feet > 0 && f.feet < depth(f.x, f.z))
      assert.ok(viable(f.id, f.env) > 0)
      if (f.id === 2 && f.group.home.spawning) assert.ok([2, 3].includes(f.group.fish.length))
      else if (f.id === 2 || f.id === 3 || f.group.home.nest) assert.equal(f.group.fish.length, 1)
      fish[f.id].push(f)
    }
  }
  return { population, fish }
}

test('all species experience a seasonal and daily cycle in actual survey water', () => {
  const summaries = []
  for (const w of [winter, { month: 4, day: 30 }, { month: 5, day: 28 }, { month: 6, day: 14 },
    july, { ...july, altitude: 0.08 }, { ...july, altitude: -0.5 }, { month: 9, day: 19 },
    { month: 10, day: 24 }, { month: 11, day: 22 }]) {
    const { population, fish } = census(w)
    summaries.push(fish.map((group, id) => {
      assert.ok(group.length, 'no residents ' + id + ' in ' + JSON.stringify(w))
      return {
        count: group.length,
        depth: group.reduce((sum, f) => sum + f.feet, 0) / group.length,
        nests: group.filter(f => f.group.home.nest).length,
        activity: population.specs[id].score,
      }
    }))
  }
  const [jan, spring, may, june, summer, dusk, night] = summaries
  for (const id of [1, 2, 3, 4, 5]) {
    const counts = summaries.map(row => row[id].count)
    assert.ok(Math.max(...counts) < Math.min(...counts) * 1.4, "seasonal abundance " + id)
  }
  assert.ok(summer[0].depth > 19 && spring[0].depth < 12)
  for (const id of [1, 2, 3, 4, 5]) assert.ok(jan[id].depth > summer[id].depth, 'winter depth ' + id)
  assert.ok(may[3].nests && may[4].nests && june[5].nests)
  assert.ok(night[1].activity < summer[1].activity && dusk[4].activity > summer[4].activity)
  for (const id of [0, 1, 2, 3, 4, 5]) assert.ok(night[id].activity < dusk[id].activity)
})

test('habitat and presentation distinguish species, size, cover and seasons', () => {
  const lake = lakeState(july), specs = profiles(lake)
  const bare = { ...habitat(lake, -400, -190), cover: 0, bed: 8, shade: 0 }
  const weeds = { ...bare, cover: 0.8, shade: 0.6 }
  for (const id of [2, 3, 5]) {
    assert.ok(holding(specs[id], weeds, 0.4, 0.5).quality > holding(specs[id], bare, 0.4, 0.5).quality)
  }
  const blue = specs[5]
  assert.ok(holding(blue, bare, 0.8, 0.45).z > holding(blue, bare, 0.2, 0.45).z)
  assert.ok(weight(blue, 5, 3, 4, 10) > weight(blue, 3, 1, 4, 10) * 10)
  const bass = trend => profiles(lakeState({ month: 10, day: 24, trend, altitude: 0.55, azimuth: 4 }))[3]
  assert.ok(weight(bass(0), 1, 1, 6, 20) > weight(bass(-10), 1, 1, 6, 20))
  const crappie = { ...bare, id: 4, feet: 10, length: 10, env: column(july, 10), group: { site: bare, home: {} } }
  assert.equal(response(specs[4], crappie, 5, 3, bare, 12, 20), 0)
  assert.ok(response(specs[4], crappie, 5, 3, bare, 9, 20) > 0)
})

test('empty water, real resident, release cooldown and weather refresh', () => {
  const pop = new Population()
  const pos = offset(start, 7)
  pop.advance(july, pos, 0.1)
  const sim = { rng: () => 0, point: basin, z: 22, bed: 50, lure: 0, action: 0, reel: true }
  assert.equal(pop.encounter(sim, 0.05), undefined)
  const f = pop.near.find(f => f.id === 0)
  assert.ok(f)
  Object.assign(sim, { point: f, z: f.feet, bed: f.bed })
  assert.ok(pop.encounter(sim, 0.05))
  const key = pop.hooked.key
  pop.release()
  pop.advance({ ...july, read: 2 }, pos, 1)
  assert.ok(!pop.near.some(f => f.key === key))
  pop.advance(july, pos, 46)
  assert.ok(pop.near.some(f => f.key === key))
})

test('a natural cast can encounter a resident, while mismatched casts can be blank even at zero roll', () => {
  const sim = new Fishing(july, () => {}, () => 0)
  const pos = offset(start, 7)
  const outcomes = new Set()
  for (let i = -8; i <= 8; i++) {
    sim.reset()
    sim.press()
    sim.tick(1, pos)
    sim.release(pos, start.yaw + i / 10)
    for (let k = 0; k < 950 && !['idle', 'bite'].includes(sim.state); k++) {
      if (sim.state === 'fish') sim.reel = sim.elapsed > 10
      sim.tick(0.08, pos)
    }
    outcomes.add(sim.state)
  }
  assert.ok(outcomes.has('bite') && outcomes.has('idle'))
})

test('Eastern clock distinguishes dawn and afternoon independently of the host zone', () => {
  const dawn = clock(new Date('2026-10-24T12:00Z'))
  const late = clock(new Date('2026-10-24T20:00Z'))
  assert.equal(dawn.day, 24)
  assert.ok(!lakeState(dawn).afternoon && lakeState(late).afternoon)
})

test('frozen water is shielded from wind and the afternoon heat maximum lags solar noon', () => {
  const ice = { ...winter, ice: 1 }
  assert.deepEqual(column(ice, 5), column({ ...ice, winds: [35, 35, 35], wind: 28 }, 5))
  const sun = time => {
    const lake = lakeState({ ...july, ...clock(new Date('2026-07-25T' + time + 'Z')) })
    return station(lake, 568, -104, 3).warming
  }
  assert.ok(Math.abs(sun('16:59') - sun('17:00')) < 0.04)
  assert.ok(sun('21:00') > sun('17:00'))
  assert.ok(sun('00:10') > sun('09:35'))
})

test('only part of a spring population spawns, and bluegill guards have neighbours', () => {
  const run = census({ month: 4, day: 23 }).fish
  for (const id of [1, 2]) {
    const active = run[id].filter(f => f.group.home.spawning)
    assert.ok(active.length && active.length < run[id].length)
    assert.ok(active.every(f => !f.group.home.nest && f.group.fish.length > 1))
  }
  const guards = census({ month: 6, day: 14 }).fish[5].filter(f => f.group.home.nest)
  const close = guards.filter(f => guards.some(g => g !== f && Math.hypot(f.x - g.x, f.z - g.z) < 3))
  assert.ok(close.length > 0.85 * guards.length)
})

test('trout redistribute progressively and use alternate summer low-light routes', () => {
  for (const [month, day] of [[5, 29], [9, 27]]) {
    const mean = d => {
      const fish = census({ month, day: d }).fish[0]
      return fish.reduce((sum, f) => sum + f.feet, 0) / fish.length
    }
    assert.ok(Math.abs(mean(day) - mean(day + 1)) < 3)
  }
  const light = new Map(census(july).fish[0].map(f => [f.key, f]))
  const night = census({ ...july, altitude: -0.4 }).fish[0].filter(f => light.has(f.key))
  const shifts = night.filter(f => Math.hypot(light.get(f.key).x - f.x, light.get(f.key).z - f.z) > 5)
  assert.ok(shifts.length && shifts.length < night.length)
})

test('detection, intercept lanes and autumn pursuit respond independently of appetite', () => {
  const [trout, , pickerel] = profiles(lakeState(july))
  const f = { id: 0, env: column(july, 3) }
  assert.ok(detection(trout, f, 0, 1) > detection(trout, f, 3, -1))
  assert.ok(detection(trout, f, 5, 4, -4) > detection(trout, f, 5, -1))
  const fall = trend => profiles(lakeState({ month: 10, day: 24, trend }))[3]
  const bass = { ...f, id: 3 }
  assert.ok(detection(fall(0), bass, 1, 1) > detection(fall(-10), bass, 1, 1))
  const fish = { ...f, id: 2, feet: 1, length: 20, x: -359.38, z: 867.7, group: { home: {} } }
  const passes = []
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12
    const x = fish.x + 1.7 * Math.cos(a), z = fish.z + 1.7 * Math.sin(a)
    if (depth(x, z) > 1) passes.push(response(pickerel, fish, 2, 2, { x, z }, 1, depth(x, z)))
  }
  assert.ok(Math.max(...passes) > Math.min(...passes))
})

test('a cooling inlet can open a shallow trout refuge, heavy silt weakens it, and docks provide shade', () => {
  const visit = (mean, precip) => {
    const lake = lakeState({ ...july, mean, precip })
    const site = habitat(lake, 568, -104)
    return holding(profiles(lake)[0], site, 0.5, 0.4)
  }
  const refuge = visit(52, [0.38])
  assert.ok(refuge.z < 3 && refuge.quality > visit(52, [1, 1, 1]).quality)
  assert.equal(visit(77, [0.38]), null)
  const lake = lakeState(july)
  const dock = offset(start, 7)
  const side = offset(start, 7, 3)
  const under = habitat(lake, dock.x, dock.z)
  assert.ok(under.dock && under.exposure < habitat(lake, side.x, side.z).exposure)
})

test('retrieving without winding can lift the lure and records the rod action on a strike', () => {
  const sim = new Fishing(july, () => {}, () => 0)
  const pos = offset(start, 7)
  sim.population.advance(july, pos, 0)
  const fish = sim.population.near.find(f => f.feet > 1 && f.bed > f.feet + 0.3)
  const x = fish.x - pos.x, z = fish.z - pos.z
  Object.assign(sim, { state: 'fish', elapsed: 3, range: Math.hypot(x, z), yaw: Math.atan2(x, -z),
    z: fish.feet + 0.1, lure: 5, landing: 1.7 })
  sim.tick(0.04, pos, true)
  assert.ok(sim.verticalSpeed < 0)
  assert.equal(sim.strikeMove, 'Rod lift')
})

test('a thaw week cannot instantly restore deep oxygen or erase the ice history', () => {
  const midwinter = { ...winter, day: 15 }
  const before = column({ ...midwinter, mean: 39 }, 23)
  const after = column({ ...midwinter, mean: 42 }, 23)
  assert.ok(after.oxygen < 8 && Math.abs(after.oxygen - before.oxygen) < 1)
  assert.ok(lakeState({ ...midwinter, mean: 42 }).frozen > 0.5)
})

test('spring sun attracts fish into sheltered water, summer bluegill have a low-light window', () => {
  const w = { month: 4, day: 12, altitude: 0.8, cloud: 0.05, azimuth: 4.2 }
  const calm = lakeState(w), windy = lakeState({ ...w, wind: 23 })
  for (const id of [4, 5]) {
    const shore = lake => holding(profiles(lake)[id], habitat(lake, 568, -104), 0.35, 0.7)
    assert.ok(shore(calm).quality > shore(windy).quality)
  }
  assert.ok(profiles(lakeState({ ...july, altitude: 0.08 }))[5].score > profiles(lakeState(july))[5].score)
})

test('a rejected lure loses appeal until the fish has had time away or sees a different lure', () => {
  const pop = new Population()
  const pos = offset(start, 7)
  pop.advance(july, pos, 0)
  const trout = pop.near.find(f => f.id === 0)
  const sim = { point: trout, z: trout.feet, bed: trout.bed, lure: 0, action: 0, reel: true, rng: () => 0.99 }
  pop.near = [trout]
  for (let i = 0; i < 70; i++) assert.equal(pop.encounter(sim, 0.1), undefined)
  sim.rng = () => 0
  assert.equal(pop.encounter(sim, 0.1), undefined)
  sim.lure = 5
  assert.equal(pop.encounter(sim, 0.1), trout)
  pop.release()
  pop.advance(july, pos, 13)
  assert.equal(pop.inspections.size, 0)
  pop.near = []
  sim.reel = false
  for (let i = 0; i < 70; i++) pop.encounter(sim, 0.1)
  pop.near = [trout]
  sim.z = trout.feet
  assert.equal(pop.encounter(sim, 0.1), undefined)
  sim.lifting = true
  assert.equal(pop.encounter(sim, 0.1), trout)
})

test('spring feeding flats remain distinct from spawning margins, and guardians persist across June', () => {
  const april = census({ month: 4, day: 23 })
  const perch = april.population.specs[1]
  assert.match(perch.tip, /1 to 5 ft/)
  const feeders = april.fish[1].filter(f => !f.group.home.spawning)
  assert.ok(feeders.filter(f => f.feet <= perch.hi + 2.8).length > feeders.length * 0.8)
  const june = census({ month: 6, day: 30, mean: 53 })
  const july = census({ month: 7, day: 1, mean: 53 })
  for (const id of [3, 4, 5]) {
    const nests = new Set(june.fish[id].filter(f => f.group.home.nest).map(f => f.key))
    const remaining = july.fish[id].filter(f => f.group.home.nest && nests.has(f.key))
    assert.ok(remaining.length > nests.size * 0.65, 'nest continuity ' + id)
  }
})

test('small warming increments keep offshore bluegill distribution continuous', () => {
  const offshore = mean => census({ month: 5, day: 12, mean }).fish[5].filter(f => f.bed > 20).length
  assert.ok(Math.abs(offshore(56.2) - offshore(56.1)) < 50)
})

test('raising the rod during a fast retrieve retains the action in the catch log', () => {
  const sim = new Fishing(july, () => {}, () => 0)
  const pos = offset(start, 7)
  sim.population.advance(july, pos, 0)
  const fish = sim.population.near.find(f => f.feet > 1 && f.bed > f.feet + 0.5)
  const dx = fish.x - pos.x, dz = fish.z - pos.z
  Object.assign(sim, { state: 'fish', elapsed: 3, range: Math.hypot(dx, dz), yaw: Math.atan2(dx, -dz),
    z: fish.feet + 0.2, lure: 5, reel: true, action: 1, landing: 1.7 })
  sim.tick(0.04, pos, true)
  assert.equal(sim.strikeMove, 'Fast reel + rod lift')
})

test('one wind warms two banks differently and completed hourly rain persists after a storm', () => {
  const west = offset(start, 7)
  for (const windFrom of [90, 270]) {
    const lake = lakeState({ month: 4, day: 22, wind: 22, azimuth: 4.2, altitude: 0.7, windFrom })
    const a = station(lake, west.x, west.z)
    const b = station(lake, 568, -104)
    assert.ok(windFrom === 90 ? a.warming < b.warming : a.warming > b.warming)
  }
  const forecast = decode({
    current: { weather_code: 0, precipitation: 0, wind_speed_10m: 10, wind_direction_10m: 90,
      temperature_2m: 61, cloud_cover: 0, time: 9000 },
    daily: { time: [-6, -5, -4, -3, -2, -1, 0, 3600], temperature_2m_mean: Array(7).fill(60),
      precipitation_sum: Array(7).fill(0) },
    hourly: { time: [3600, 7200, 10800], rain: [1, 0.5, 2], showers: [0, 0.25, 0] },
  })
  assert.equal(forecast.windFrom, 90)
  assert.equal(forecast.rain, false)
  assert.equal(forecast.today, 0.75)
  assert.ok(lakeState({ ...july, ...forecast }).plume > 0.5)
})

test('perch disperse gradually at dusk, while snow at noon mainly reduces visibility', () => {
  const pop = new Population()
  const pos = offset(start, 7)
  const perch = () => pop.near.filter(f => f.id === 1)
  pop.advance({ ...july, altitude: 0.15 }, pos, 0)
  const before = new Map(perch().map(f => [f.key, [f.x, f.z]]))
  pop.advance({ ...july, altitude: -0.12 }, pos, 0.04)
  const tracked = perch().filter(f => before.has(f.key))
  assert.ok(tracked.length > 10)
  for (const f of tracked) {
    const [x, z] = before.get(f.key)
    assert.ok(Math.hypot(f.x - x, f.z - z) < 0.15)
  }
  pop.advance({ ...july, altitude: -0.12 }, pos, 350)
  assert.ok(pop.dispersion > 0.95)
  const snow = new Population()
  snow.advance({ ...winter, ice: 1, snowCover: 1 }, pos, 0)
  assert.equal(snow.dispersion, 0)
  assert.ok(snow.specs[1].score > 0.6)
})

test('stable and warming fall weather give no automatic bass appetite or reach advantage', () => {
  const spring = lakeState({ month: 5, day: 2, altitude: 0.6, azimuth: 4.2 })
  const fall = lakeState({ month: 10, day: 24, altitude: 0.6, azimuth: 4.2 })
  const bass = { id: 3, env: column(july, 4) }
  for (const trend of [0, 6, 12]) {
    const a = profiles({ ...spring, top: 10, trend: trend / 12 })[3]
    const b = profiles({ ...fall, top: 10, trend: trend / 12 })[3]
    for (const action of [-1, 1, 2]) {
      assert.equal(weight(a, 2, action, 4, 9), weight(b, 2, action, 4, 9))
      assert.equal(detection(a, bass, 2, action), detection(b, bass, 2, action))
    }
  }
})

test('a cold bass can take a long jerkbait pause while a warm-water fish loses interest', () => {
  function afterPause(w) {
    const pop = new Population()
    pop.advance(w, offset(start, 7), 0)
    const bass = pop.near.find(f => f.id === 3 && f.feet < 15)
    assert.ok(bass)
    pop.near = [bass]
    const sim = { point: bass, z: bass.feet, bed: bass.bed, lure: 2, reel: false, rng: () => 0.99 }
    for (let i = 0; i < 80; i++) assert.equal(pop.encounter(sim, 0.1), undefined)
    sim.rng = () => 0
    return pop.encounter(sim, 0.1)
  }
  assert.ok(afterPause(winter))
  assert.equal(afterPause(july), undefined)
})

test('a trout school at a shoal retains separation and keeps swimming through the turn', () => {
  const pos = { x: 500.446, z: -437.535 }
  const pop = new Population()
  const start = new Map()
  for (let t = 0; t <= 21; t++) {
    pop.advance({ month: 6, day: 14, altitude: 0.7, cloud: 0.1 }, pos, t ? 1 : 0)
    const trout = pop.near.filter(f => f.id === 0 &&
      Math.hypot(f.group.site.x - pos.x, f.group.site.z - pos.z) < 0.02)
    assert.ok(trout.length >= 5)
    for (const f of trout) {
      assert.ok(f.feet < f.bed && viable(f.id, f.env))
      for (const g of trout) if (f !== g) assert.ok(Math.hypot(f.x - g.x, f.z - g.z) > 0.15)
      if (!t) start.set(f.key, [f.x, f.z])
      if (t === 21) {
        const [x, z] = start.get(f.key)
        assert.ok(Math.hypot(f.x - x, f.z - z) > 0.25)
      }
    }
  }
})

function trackTrout(pos, weather, steps, dt, home = false) {
  const pop = new Population()
  let previous = new Map()
  let distance = 0
  for (let i = 0; i <= steps; i++) {
    pop.advance(weather(i), pos, i ? dt : 0)
    const current = new Map()
    for (const f of pop.near) {
      if (f.id !== 0) continue
      const site = f.group.site
      if (home && Math.hypot(site.x - pos.x, site.z - pos.z) > 0.02) continue
      const last = previous.get(f.key)
      if (last) {
        const x = f.x - last.x, z = f.z - last.z
        const step = Math.hypot(x, z)
        assert.ok(step <= dt * 0.8, 'trout exceeds cruising turn speed')
        assert.ok(x * Math.cos(f.bearing) + z * Math.sin(f.bearing) >= step - 1e-6, 'backwards')
        distance += step
      }
      current.set(f.key, { x: f.x, z: f.z })
    }
    assert.ok(current.size)
    previous = current
  }
  assert.ok(distance > 0.1)
}

test('trout turn with the corrected route at four shallow-boundary encounters', () => {
  trackTrout({ x: -446, z: -493 }, () => ({ month: 6, day: 14, altitude: 0.7, cloud: 0.1 }), 200, 0.05)
  for (const [month, day] of [[6, 14], [7, 25], [8, 24], [9, 19]]) {
    const pos = month === 6 ? { x: 147.467, z: 340.085 } : { x: -389.498, z: 83.346 }
    trackTrout(pos, () => ({ month, day, altitude: 0.7, cloud: 0.1 }), 200, 0.05, true)
  }
})

test('trout commute continuously through dawn and dusk clock refreshes', () => {
  for (const hour of ['09:35', '23:25']) {
    const start = Date.parse('2026-07-25T' + hour + 'Z')
    trackTrout(basin, i => ({ ...july, ...clock(new Date(start + Math.floor(i / 4) * 15000)) }),
      240, 0.05)
  }
})

test('nighttime trout stay visible inside usable water over a minute of vertical motion', () => {
  const w = { ...july, altitude: -0.5 }
  const pop = new Population()
  let count = 0
  for (let x = -600; x < 800; x += 228) for (let z = -970; z < 1100; z += 228) {
    pop.advance(w, { x, z }, 1)
    const keys = pop.near.filter(f => f.id === 0).map(f => f.key)
    if (!keys.length) continue
    count += keys.length
    for (let t = 1; t <= 60; t++) {
      pop.advance(w, { x, z }, 1)
      const school = pop.near.filter(f => f.id === 0)
      assert.deepEqual(school.map(f => f.key), keys)
      for (const f of school) assert.ok(viable(0, f.env) && f.feet < f.bed)
    }
  }
  assert.ok(count > 500)
})
