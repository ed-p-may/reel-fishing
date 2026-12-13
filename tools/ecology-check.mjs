// Offline comparison only. Run from the checkout root, never in the game.
import { basin, census, fieldChecks } from './ecology-field.mjs'
import { compareTrips, effort, groupTrips } from './ecology-trips.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initLake, siteDocks, offset, start, random } from '../src/lake.js'
import { lakeState, water } from '../src/water.js'
import { species, viable } from '../src/ecology.js'
import { Population, habitat, response } from '../src/population.js'
import { fleetTypes } from '../src/fleet.js'
import { Fishing, lures, actions } from '../src/fishing.js'

initLake(Buffer.concat(['bowl', 'hills', 'cover', 'sentinel'].map(n => readFileSync('data/' + n + '.bin'))).buffer)
siteDocks()
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length
const round = x => +x.toFixed(2)
const range = xs => [Math.min(...xs), Math.max(...xs)].map(round)
const summer = { month: 7, day: 25, altitude: 1, cloud: 0.1, wind: 3 }

const dock = { ...offset(start, 7), yaw: start.yaw }
const weeds = { x: 490, z: -101, yaw: -Math.PI / 2, boat: { spec: fleetTypes.Bass } }
const scenarios = [
  ['winter', { month: 1, day: 12, altitude: 0.45 }, 0, 2, 0],
  ['spring', { month: 5, day: 20, altitude: 0.5 }, 5, 2, 3],
  ['summer', summer, 0, 10, 0],
  ['fall', { month: 10, day: 24, altitude: 0.5 }, 5, 4, 3],
  ['weeds', { ...summer, altitude: 0.07, azimuth: 4.98 }, 2, 0, 2, weeds],
]
const protocols = new Set(scenarios.flatMap(([key, , lure]) => [key + '-' + lure, key + '-4']))
const fieldTrips = process.argv.includes('--trips')
  ? groupTrips(readFileSync('_private/ecology-trips.json', 'utf8'), protocols) : new Map()

// Source, date split and limitations in context/ecology/factual-audit.md.
// Complete 1–13 m rows of the 2020 GZA oxygen table, transposed by date.
const oxygen = [
  [4, 29, [11.2, 11.3, 11.2, 11.2, 11.1, 11.1, 11.1, 11.1, 11, 10.9, 10.9, 10.5, 10.3]],
  [5, 19, [10.2, 10.3, 10.3, 10.5, 10.3, 10.1, 9.7, 9.5, 9.2, 8.8, 8.4, 8, 7.1]],
  [6, 18, [8.8, 9.2, 9.2, 9.1, 12.4, 12.3, 11, 8.6, 4.1, 0.3, 0, 0, 0]],
  [7, 27, [8.8, 8.8, 8.8, 8.6, 8.8, 12.4, 11.6, 9.6, 7.4, 0.3, 0, 0, 0]],
  [8, 28, [8.2, 8.2, 8.2, 8.2, 8.2, 8.2, 10.3, 6.1, 4.3, 0.1, 0, 0, 0]],
  [9, 17, [9.2, 9, 9, 9, 9, 9, 8.9, 8.4, 5.6, 0.1, 0, 0, 0]],
  [10, 15, [8.1, 8.1, 8.1, 8.1, 8.1, 8.1, 8.1, 8.1, 8, 8, 0, 0, 0]],
  [11, 10, [8.9, 8.8, 8.9, 8.6, 8.4, 8.2, 7.9, 7.5, 7.5, 7.5, 7.1, 6.7, 5.9]],
]
// Lycott Appendix D, dates outside the anchor set. Depths in metres.
const temperature = [
  [8, 23, [28.5, 28, 25.5, 20.1, 16.8, 16.7]],
  [9, 28, [18.1, 17.3, 14.7, 11.3, 10, 9.4]],
  [11, 25, [5.2, 5.3, 5.2, 5.2, 5.2, 5.2]],
  [2, 13, [0.8, 3.8, 3.8, 3.8, 3.7, 3.7]],
]
function compare(field, rows, metres) {
  const errors = []
  for (const [month, day, observed] of rows) {
    const lake = lakeState({ month, day })
    const simulated = metres.map(m => basin(lake, m)[field])
    const absolute = observed.map((v, i) => Math.abs(simulated[i] - v))
    errors.push(...absolute)
    console.log(field, month + '/' + day, JSON.stringify({ observed, simulated: simulated.map(round), mae: round(mean(absolute)) }))
  }
  console.log(field, 'n', errors.length, 'MAE', round(mean(errors)), 'absolute error range', range(errors))
}
compare('oxygen', oxygen, Array.from({ length: 13 }, (_, i) => i + 1))
compare('temp', temperature, [0, 5, 7, 8, 9, 10])

// Under ice, reported separately. Appendix D dates this a day earlier than E.
compare('oxygen', [[2, 13, [16.85, 16.22, 13.36, 12.23, 8.81, 8.17]]], [0, 5, 7, 8, 9, 10])

// Compare inlet-to-basin differences so a hot year doesn't masquerade
// as an inlet effect. Station 4 is inflow, not already mixed lake water.
for (const [month, day, brook, basin] of [[6, 14, 23, 21.2], [7, 5, 24.1, 23.7], [8, 15, 28.1, 28.5]]) {
  const lake = lakeState({ month, day })
  console.log('Lily minus basin', month + '/' + day, round(brook - basin), round(lake.inletTemp - lake.top))
}

fieldChecks(oxygen, temperature)

// Case L also checks encounter geometry for every species, including fish
// absent from the angling sample. This is a response check, never a catch.
const checked = new Set()
const cases = {
  A: [{ month: 4, day: 10 }, { month: 4, day: 28 }],
  B: [{ month: 5, day: 22 }, { month: 6, day: 14 }],
  C: [{}, { cloud: 0.95 }],
  D: [{ month: 8, day: 23 }, { month: 8, day: 30, mean: 78 }],
  E: [{ altitude: 0.07, azimuth: 1.3 }, { altitude: 0.07, azimuth: 4.98 }],
  F: [{ altitude: -0.5 }, { altitude: -0.5, cloud: 1 }],
  G: [{}, { rain: true, rate: 0.05 }, { precip: [1, 1, 1] }, { precip: [1, 1, 1, 0, 0, 0, 0] }],
  H: [8, 10].map(month => ({ month, day: 12, trend: -10, winds: [30, 34, 35], wind: 26 })),
  I: [{ month: 9, day: 14 }, { month: 9, day: 28 }],
  J: [{ month: 10, day: 24, trend: -10 }, { month: 10, day: 24 }, { month: 11, day: 20 }],
  K: [{ ice: 0 }, { ice: 1 }, { ice: 1, snowCover: 1 }].map(w => ({ month: 1, altitude: 0.45, ...w })),
}
for (const [letter, variants] of Object.entries(cases)) {
  for (const [index, variant] of variants.entries()) {
    const w = { ...summer, ...variant }
    const pop = new Population()
    const bins = species.map(() => ({ n: 0, depth: 0, group: 0, nests: 0, shallow: 0 }))
    for (const fish of census(pop, w)) {
      assert.ok(fish.feet > 0 && fish.feet < fish.bed && viable(fish.id, fish.env))
      if (letter === 'C' && !index && !checked.has(fish.id)) {
        const s = pop.specs[fish.id]
        const lure = [0, 5, 0, 3, 5, 5][fish.id]
        const rate = z => response(s, fish, lure, 0, fish, z, fish.bed)
        assert.ok(rate(fish.feet) > 0)
        assert.equal(rate(fish.feet + 6), 0)
        checked.add(fish.id)
      }
      const b = bins[fish.id]
      b.n++
      b.depth += fish.feet
      b.group += fish.group.fish.length
      b.nests += Number(fish.group.home.nest)
      b.shallow += Number(fish.bed <= 8)
    }
    const result = bins.map(({ n, depth, group, nests, shallow }, id) => {
      assert.ok(n > 0, letter + index + ' ' + species[id].name)
      return [n, depth / n, group / n, nests, shallow / n, pop.specs[id].score].map(round)
    })
    console.log(letter + index, JSON.stringify(result))
    if (letter === 'G') {
      for (const [x, z] of [[568, -104], [490, -101], [-325, 600]]) {
        const site = habitat(pop.lake, x, z)
        const env = water(pop.lake, site, 2)
        assert.ok(site.bed > 2)
        console.log('station', x, z, 'wind/temp/silt/light', [site.wind, env.temp, env.silt, env.light].map(round))
      }
    }
  }
}

assert.equal(checked.size, species.length)

// Same fan, seeds and weather within a pair. Land with a prompt hook set
// and ease off during surges. Keep moving residents and cooldowns per outing.
function trip(pos, w, lure, action, delay, seed) {
  const sim = new Fishing(w, () => {}, random(seed))
  const landed = species.map(() => 0)
  let blank = 0, longest = 0, seconds = 0
  const depths = []
  const dt = 0.08
  for (let cast = 0; cast < 10; cast++) {
    sim.reset()
    sim.lure = lure
    sim.action = action
    sim.press()
    sim.tick(1, pos)
    seconds++
    sim.release(pos, pos.yaw + (cast - 4.5) * 0.13, pos.boat)
    assert.equal(sim.state, 'flight')
    for (let step = 0; !['idle', 'caught'].includes(sim.state); step++) {
      assert.ok(step < 1600)
      if (sim.state === 'fish') {
        sim.reel = sim.elapsed >= delay
        depths.push(sim.z)
      }
      if (sim.state === 'bite') sim.press()
      if (sim.state === 'fight') sim.reel = !sim.surge || sim.tension < 0.38
      sim.tick(dt, pos)
      seconds += dt
    }
    if (sim.state === 'caught') {
      landed[sim.fish.id]++
      blank = 0
    } else longest = Math.max(longest, ++blank)
  }
  return { landed, longest, seconds, depth: mean(depths) }
}
const simulations = new Map()
for (const [season, w, lure, delay, moveId, pos = dock] of scenarios) {
  for (const [id, move, pause] of [[lure, moveId, delay], [4, 1, 0]]) {
    const trips = [148, 526, 983].map(seed => trip(pos, w, id, move, pause, seed))
    const stats = effort(trips)
    simulations.set(season + '-' + id, stats)
    const { landed } = stats
    const total = landed.reduce((a, b) => a + b)
    const minutes = stats.hours * 60
    console.log('L', season, lures[id].name, actions[move], pause, JSON.stringify({
      landed, total, minutes: round(minutes), perHour: round(total * 60 / minutes),
      depth: round(mean(trips.map(t => t.depth))), blanks: trips.map(t => t.longest),
      zeros: trips.filter(t => !t.landed.some(Boolean)).length,
    }))
  }
}

compareTrips(fieldTrips, simulations)
if (!fieldTrips.size) console.log('field trips unavailable (use --trips for private trials)')
