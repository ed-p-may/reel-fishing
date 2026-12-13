import assert from 'node:assert/strict'
import test from 'node:test'
import { clock } from '../src/weather.js'
import { lakeState } from '../src/water.js'

const degrees = 180 / Math.PI
const at = time => clock(new Date('2026-' + time + ':00Z'))
function near(value, expected, tolerance) {
  assert.ok(Math.abs(value - expected) < tolerance, value + ' expected near ' + expected)
}

// NASA/JPL Horizons observer tables, targets 10 and 301, coord@399,
// geodetic -73.318,42.335,0.27797, UTC, AIRLESS, quantities 4,10,13.
// Compare before refraction. Azimuth is true north clockwise, diameter in arcseconds.
test('Stockbridge solar arc and winter noon match Horizons', () => {
  for (const [time, az, el, diameter] of [
    ['06-21T09:20', 57.1083, -0.3150, 1887.89],
    ['06-21T17:00', 183.4426, 71.0747, 1887.93],
    ['06-21T23:30', 293.1348, 9.5094, 1887.84],
    ['12-21T17:00', 182.1521, 24.1957, 1950.20],
  ]) {
    const { sun } = at(time)
    near(sun.azimuth * degrees, az, 0.01)
    near(sun.geometric * degrees, el, 0.01)
    near(sun.radius * degrees * 7200, diameter, 1)
  }
  const { sun } = at('06-21T09:20')
  assert.ok(sun.direction.y > 0 && sun.direction.x > 0 && sun.direction.z < 0)
  near(Math.atan2(sun.direction.x, -sun.direction.z) * degrees, 58.33, 0.01)
  near(sun.altitude * degrees, 0.22, 0.03)
})

test('topocentric lunar positions, apparent sizes and phases match Horizons', () => {
  for (const [time, az, el, percent, diameter] of [
    ['03-08T07:00', 157.3776, 23.1147, 77.5796, 1798.12],
    ['06-21T17:00', 93.8616, 1.4869, 48.7816, 1851.63],
    ['09-23T02:00', 178.9914, 29.9198, 86.2479, 1828.67],
    ['12-01T10:00', 155.5021, 50.6196, 48.0368, 1918.53],
    ['12-09T01:00', 269.6355, -43.3102, 0.1933, 1752.24],
    ['12-13T22:00', 203.6288, 26.4777, 19.5669, 1789.28],
    ['12-23T21:00', 53.4200, 0.7878, 99.8883, 2009.04],
    ['12-24T05:00', 177.9512, 74.5034, 99.8740, 2044.74],
    ['12-24T12:00', 296.1445, 9.9511, 99.7085, 2016.00],
  ]) {
    const { moon } = at(time)
    near(moon.azimuth * degrees, az, 0.01)
    near(moon.geometric * degrees, el, 0.01)
    near(moon.radius * degrees * 7200, diameter, 1)
    near(moon.fraction * 100, percent, 0.01)
    near((1 - moon.direction.dot(moon.light)) / 2, moon.fraction, 1e-9)
  }
})

test('the bright limb changes sides and moonlight requires a risen moon', () => {
  const waxing = at('12-17T00:00'), waning = at('12-01T10:00')
  function right({ moon }) {
    return moon.direction.x * moon.light.z - moon.direction.z * moon.light.x
  }
  assert.ok(right(waxing) > 0 && right(waning) < 0)
  const full = { ...at('12-24T05:00'), cloud: 0, ice: 0 }
  const down = at('06-21T09:20').moon
  assert.ok(lakeState(full).nightLight > lakeState({ ...full, moon: waxing.moon }).nightLight)
  assert.equal(lakeState({ ...full, moon: down }).nightLight, 0)
  assert.equal(lakeState({ ...full, cloud: 1 }).nightLight, 0)
})

test('the sky keeps moving by one second across the Eastern spring clock change', () => {
  const before = clock(new Date('2026-03-08T06:59:59Z'))
  const after = at('03-08T07:00')
  assert.equal(before.time, '1:59 AM')
  assert.equal(after.time, '3:00 AM')
  for (const body of ['sun', 'moon']) {
    const travel = before[body].direction.angleTo(after[body].direction) * degrees
    assert.ok(travel > 0.003 && travel < 0.005)
  }
})
