import test from 'node:test'
import assert from 'node:assert/strict'
import { lakeState } from '../src/water.js'
import { errors, troutScreen } from '../tools/ecology-field.mjs'
import { groupTrips, effort } from '../tools/ecology-trips.mjs'

test('signed water errors retain opposite misses and reject incomplete pairs', () => {
  const result = errors([6, 10], [8, 8])
  assert.equal(result.bias, 0)
  assert.equal(result.mae, 2)
  assert.deepEqual(result.error, [-2, 2])
  assert.throws(() => errors([0, 1], [0]))
  assert.throws(() => errors([null], [0]))
})

test('paired screen retains true zeros and excludes suspect probe readings', () => {
  const lake = lakeState({ month: 8, day: 23 })
  const screen = troutScreen(lake, [0, 7, 8, 10], [28.5, 25.5, 20.1, 16.7], [15.1, null, 0, 7.08])
  assert.deepEqual(screen.excluded, [7])
  assert.deepEqual(screen.observed, [10])
  assert.deepEqual(screen.extra, [8])
  assert.deepEqual(screen.missed, [10])
})

const trial = { year: 2025, id: 1, protocol: 'summer-0', casts: 10, seconds: 600,
  depth: 12, landed: [0, 0, 0, 0, 0, 0], other: 0 }
const parse = rows => groupTrips(JSON.stringify(rows), new Set(['summer-0', 'summer-4']))

test('pool hours including blank trips, keep years and presentations separate', () => {
  const groups = parse([trial, { ...trial, id: 2, seconds: 900, landed: [0, 2, 0, 0, 0, 0] },
    { ...trial, id: 3, seconds: 300, other: 1 }, { ...trial, id: 4, year: 2026 },
    { ...trial, id: 5, protocol: 'summer-4', depth: 0 }])
  assert.equal(groups.size, 3)
  const stats = effort(groups.get('2025 summer-0'))
  assert.equal(stats.hours, 0.5)
  assert.deepEqual(stats.perHour, [0, 4, 0, 0, 0, 0])
  assert.equal(stats.blankSix, 2 / 3)
  assert.equal(stats.blankAll, 1 / 3)
  assert.deepEqual(stats.sixFishPerHourRange, [0, 8])
})

test('reject data leaks, duplicate trips and incomparable effort without printing records', () => {
  for (const patch of [{ year: 2026 }, { id: 2, privateNote: 'sensitive' }, { id: 2, casts: 0 },
    { id: 2, seconds: 0 }, { id: 2, landed: [1] }, { id: 2, other: 11 }, { id: 2, protocol: 'sensitive' }]) {
    assert.throws(() => parse([trial, { ...trial, ...patch }]), { message: 'Invalid or duplicate trip at row 2' })
  }
  assert.throws(() => groupTrips('sensitive'), { message: 'Invalid field trip JSON' })
})
