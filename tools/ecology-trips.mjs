// Only de-identified, complete ten-cast case L trials enter this comparison.
import { species } from '../src/ecology.js'
import { errors, round } from './ecology-field.mjs'

const total = xs => xs.reduce((sum, x) => sum + x, 0)
const count = x => Number.isSafeInteger(x) && x >= 0

export function groupTrips(text, protocols) {
  let records
  try { records = JSON.parse(text) } catch { throw Error('Invalid field trip JSON') }
  if (!Array.isArray(records) || !records.length) throw Error('Expected whole trips')
  const seen = new Set(), groups = new Map()
  for (const [index, row] of records.entries()) {
    const { year, id, protocol, casts, seconds, depth, landed, other } = row ?? {}
    if (Object.keys(row ?? {}).length !== 8 || !count(year) || year < 1900 || year > 9999 ||
        !count(id) || seen.has(id) || !protocols.has(protocol) || casts !== 10 ||
        !Number.isFinite(seconds) || seconds <= 0 || seconds > 86400 ||
        !Number.isFinite(depth) || depth < 0 || depth > 52 ||
        !Array.isArray(landed) || landed.length !== species.length || !landed.every(count) ||
        !count(other) || total(landed) + other > casts) throw Error('Invalid or duplicate trip at row ' + (index + 1))
    seen.add(id)
    const key = year + ' ' + protocol
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push({ seconds, depth, landed, other })
  }
  return groups
}

export function effort(trips) {
  const hours = total(trips.map(t => t.seconds)) / 3600
  const landed = species.map((_, i) => total(trips.map(t => t.landed[i])))
  const zeros = trips.filter(t => !t.landed.some(Boolean))
  const depths = trips.map(t => t.depth)
  const rates = trips.map(t => total(t.landed) * 3600 / t.seconds)
  return { n: trips.length, hours, landed, perHour: landed.map(n => n / hours),
    sixFishPerHourRange: [Math.min(...rates), Math.max(...rates)], depthRangeFt: [Math.min(...depths), Math.max(...depths)],
    blankSix: zeros.length / trips.length, blankAll: zeros.filter(t => !t.other).length / trips.length }
}

export function compareTrips(groups, simulations) {
  for (const [key, trips] of groups) {
    const observed = effort(trips)
    const simulation = simulations.get(key.split(' ')[1])
    const delta = simulation.perHour.map((v, i) => v - observed.perHour[i])
    console.log('private trips', key, JSON.stringify({ observed, simulation, speciesRateErrors: delta,
      acrossSpecies: errors(observed.perHour, simulation.perHour),
      blankSixError: simulation.blankSix - observed.blankSix },
    (_, v) => typeof v === 'number' ? round(v) : v))
  }
}
