// Offline only. Sources, sampling limits and units in context/ecology/field-validation.md.
import { species } from '../src/ecology.js'
import { Population } from '../src/population.js'
import { lakeState, water } from '../src/water.js'

const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length
export const round = x => +x.toFixed(3)
const range = xs => [Math.min(...xs), Math.max(...xs)].map(round)
const report = (label, data) => console.log('field', label, JSON.stringify(data))

export function errors(observed, modeled) {
  if (!observed.length || observed.length !== modeled.length ||
      ![...observed, ...modeled].every(Number.isFinite)) throw Error('Expected complete paired observations')
  const residuals = modeled.map((v, i) => v - observed[i])
  return { n: observed.length, observed: range(observed), modeled: range(modeled),
    bias: round(mean(residuals)), mae: round(mean(residuals.map(Math.abs))), error: range(residuals) }
}

export function * census(pop, w) {
  for (let x = -684; x <= 684; x += 228) for (let z = -1140; z <= 1140; z += 228) {
    pop.advance(w, { x, z }, 0)
    yield * pop.near
  }
}

export function basin(lake, metres) {
  return water(lake, { exposure: lake.light, silt: 0, warming: 0 }, metres / 0.3048)
}

// MassDEP Table 3 and tissue appendices. One deepest-station average per
// field visit. Total length (mm), deliberately selected samples, no effort.
const visits = [
  { year: 2006, day: 19, temp: 16.4, oxygen: 9.5, mean: 65.0043, trend: 3,
    bass: [282, 275, 277, 328, 242, 272, 339, 278, 267, 375, 390, 512],
    perch: [297, 245, 220, 215, 198, 189, 201, 190, 193, 270, 180, 175, 163, 167, 242,
      169, 199, 186, 200, 267, 168, 161, 183, 160, 200, 163, 195, 158, 165, 247] },
  { year: 2008, day: 16, temp: 12.2, oxygen: 4.7, mean: 71.5743, trend: -7,
    bass: [378, 282, 323, 359, 508, 258, 483, 312, 414, 341, 349, 363, 418, 386, 510],
    perch: [183, 242, 178, 177, 193, 219, 197, 202, 226, 228, 183, 251, 168, 203, 170,
      204, 178, 181, 198, 208, 175, 165, 181, 167, 162, 175, 190, 197, 210, 196] },
]

function column(lake, field, first, last) {
  const values = []
  for (let m = first; m <= last; m++) values.push(basin(lake, m)[field])
  return mean(values)
}

function lengths(mm) {
  const sorted = mm.toSorted((a, b) => a - b)
  const mid = Math.floor(mm.length / 2)
  return { n: mm.length, mm: range(mm), median: round((sorted[mid] + sorted[mm.length - 1 - mid]) / 2) }
}

function checkJune() {
  for (const field of ['temp', 'oxygen']) {
    const observed = visits.map(v => v[field])
    for (const forcing of ['season', 'air']) {
      const modeled = visits.map(v => {
        const lake = lakeState({ month: 6, day: v.day, ...(forcing === 'air' && { mean: v.mean, trend: v.trend }) })
        const value = column(lake, field, 1, 15)
        const sensitivity = [0, 1].flatMap(first => [14, 15].map(last => column(lake, field, first, last)))
        report([v.year, field, forcing].join(' '), { observed: v[field], modeled: round(value),
          error: round(value - v[field]), endpointRange: range(sensitivity) })
        return value
      })
      report('June ' + field + ' ' + forcing, errors(observed, modeled))
    }
  }
  for (const v of visits) {
    const sizes = species.map(() => [])
    for (const fish of census(new Population(), { month: 6, day: v.day })) {
      sizes[fish.id].push(fish.length * 25.4)
    }
    for (const [id, sample] of [[1, v.perch], [3, v.bass]]) {
      const { name, min, max } = species[id]
      report(v.year + ' ' + name, { selected: lengths(sample), residents: lengths(sizes[id]),
        outsideLimits: sample.filter(mm => mm < min * 25.4 || mm > max * 25.4).length })
    }
  }
}

// GHCN-Daily seven preceding days. TMAX/TMIN midpoint, °F and rounded
// trend as in weather.decode. Air-only sensitivity on previously seen years.
function airCheck(field, rows, metres, weeks, label) {
  const observed = [], seasonal = [], forced = []
  if (rows.length !== weeks.length) throw Error('Missing weather week')
  for (const [i, [month, day, samples]] of rows.entries()) {
    const [date, mean, trend] = weeks[i]
    if (date !== month * 100 + day || samples.length !== metres.length) throw Error('Mismatched profile')
    const base = lakeState({ month, day }), air = lakeState({ month, day, mean, trend })
    observed.push(...samples)
    seasonal.push(...metres.map(m => basin(base, m)[field]))
    forced.push(...metres.map(m => basin(air, m)[field]))
  }
  report(label, { visits: rows.length, season: errors(observed, seasonal), air: errors(observed, forced) })
}

function checkClarity() {
  // NALMS-F617370. Collapse the three same-day readings before averaging.
  const days = [[3.6, 4, 3.2], [4.42], [2.4], [3.9], [5.282]]
  const lake = lakeState({ month: 7, day: 15 })
  const k = -Math.log(basin(lake, 1).light / basin(lake, 0).light)
  for (const factor of [1.44, 1.7]) {
    report('Secchi proxy m', { factor, readings: days.flat().length, kPerM: round(k),
      ...errors(days.map(mean), days.map(() => factor / k)) })
  }
}

function checkLily() {
  // Lycott E-1 and E-15. Inflow 4 vs surface 7S. Exclude all three
  // previously used summer pairs here. Dry or frozen is never zero NTU.
  const pairs = [
    [3, 17, 2.5, 0.2, 2.2, 1.6], [4, 21, 8.2, 6, 4.4, 4.2],
    [5, 26, 17.7, 16.1, 3.1, 2.9], [10, 24, 7.4, 10.9, 2.8, 4.2],
  ]
  const modeled = pairs.map(([month, day]) => {
    const lake = lakeState({ month, day })
    return lake.inletTemp - lake.top
  })
  const observed = pairs.map(([, , inlet, lake]) => inlet - lake)
  report('Lily minus basin °C', { ...errors(observed, modeled), deltas: observed.map(round),
    prediction: modeled.map(round), deltaNTU: pairs.map(([, , , , inlet, lake]) => round(inlet - lake)) })
}

export function fieldChecks(oxygen, temperature) {
  checkJune()
  checkTrout()
  checkClarity()
  checkLily()
  airCheck('oxygen', oxygen, Array.from({ length: 13 }, (_, i) => i + 1), [
    [429, 41.36, 4], [519, 53.8057, 16], [618, 61.1471, -1], [727, 74.5057, -2],
    [828, 68.36, -5], [917, 58.0229, -8], [1015, 51.4914, -2], [1110, 50.1671, 12],
  ], 'GZA 2020 oxygen')
  airCheck('temp', temperature, [0, 5, 7, 8, 9, 10], [
    [823, 66.4186, -13], [928, 58.1643, -8], [1125, 36.7186, -8], [213, 18.0629, -3],
  ], 'Lycott 1988–89 temperature')
}

// Apply the two refuge() thresholds at measured depths, including the
// surface. This checks the water column, not the 1–52 ft movement bounds.
export function troutScreen(lake, depths, temp, oxygen) {
  if (depths.length !== temp.length || depths.length !== oxygen.length) throw Error('Incomplete profile')
  const qualifies = (t, o) => t < 21.1 && o >= 5
  const observed = [], predicted = [], missed = [], extra = [], excluded = []
  for (const [i, m] of depths.entries()) {
    const model = basin(lake, m)
    if (![temp[i], oxygen[i]].every(Number.isFinite)) {
      excluded.push(m)
      continue
    }
    const suitable = qualifies(temp[i], oxygen[i]), simulated = qualifies(model.temp, model.oxygen)
    if (suitable) observed.push(m)
    if (simulated) predicted.push(m)
    if (suitable && !simulated) missed.push(m)
    if (simulated && !suitable) extra.push(m)
  }
  return { n: depths.length - excluded.length, observed, predicted, missed, extra, excluded }
}

function checkTrout() {
  // Lycott D. Omit repeated 19.9 values. Include the entire paired part
  // of each cast so errors below the original 10 m check stay visible.
  const profiles = [
    ['1988-08-15',
      [28.7, 28.7, 29, 28.8, 28.8, 28.6, 25, 20, 13.4, 14.3, 10, 10.6, 9, 8.6, 8.2],
      [14.1, 14.1, 13.65, 14.1, 13.1, 15.75, 17.05, null, null, null, 0.18, 2.9, 0.93, 0.9, 0.29]],
    ['1988-08-23',
      [28.5, 28.5, 28.5, 28.3, 28, 28, 27.8, 25.5, 20.1, 16.8, 16.7, 15, 14.7, 14, 10.2],
      [15.1, 15.1, 15.03, 14.81, 14.23, 15.3, 15.41, null, null, null, 7.08, 2.88, 0.26, 0, 0]],
    ['1989-01-05', [0.9, 1.5, 2.4, 3.2, 3, 2.9, 2.4, 2.5, 2.5, 2.4, 2.2, 2.2],
      [13.68, 13.17, 12.29, 8.71, 7.65, 8.03, 6.21, 4.14, 4.36, 3.79, 1.12, 0]],
    ['1989-02-13', [0.8, 4.1, 4, 4.1, 4, 3.8, 3.7, 3.8, 3.8, 3.7, 3.7, 3.7, 3.8, 3.8, 4],
      [16.85, 17.1, 16.84, 16.16, 16.04, 16.22, 13.87, 13.36, 12.23, 8.81, 8.17, 6.43, 6.02, 0.74, 0]],
  ]
  for (const [date, temp, oxygen] of profiles) {
    const [, month, day] = date.split('-').map(Number)
    report('trout m ' + date, troutScreen(lakeState({ month, day }), temp.map((_, m) => m), temp, oxygen))
  }
}
