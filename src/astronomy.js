import { Body, Equator, Horizon, KM_PER_AU, Observer, Refraction, SiderealTime } from 'astronomy-engine'
import { Matrix4, Vector3 } from 'three'

export const lake = new Observer(42.335, -73.318, 277.97)
const rad = Math.PI / 180
// EPSG:26986 meridian convergence at the lake. True north points slightly east of grid north.
const convergence = -1.2212 * rad

function direction(bearing, altitude) {
  return new Vector3(
    Math.sin(bearing) * Math.cos(altitude),
    Math.sin(altitude),
    -Math.cos(bearing) * Math.cos(altitude),
  )
}
const pole = direction(-convergence, lake.latitude * rad)

function position(body, date, radiusKm) {
  // Topocentric, equator of date. Observer parallax matters especially at moonrise.
  const { ra, dec, dist } = Equator(body, date, lake, true, true)
  const { altitude, azimuth } = Horizon(date, lake, ra, dec)
  const bearing = azimuth * rad - convergence
  const apparent = (altitude + Refraction('normal', altitude)) * rad
  return {
    azimuth: azimuth * rad,
    bearing,
    altitude: apparent,
    geometric: altitude * rad,
    direction: direction(bearing, apparent),
    radius: Math.asin(radiusKm / (dist * KM_PER_AU)),
    distance: dist,
  }
}

export function skyAt(date) {
  const sun = position(Body.Sun, date, 695700)
  const moon = position(Body.Moon, date, 1737.4)
  // Illuminate the lunar sphere in vacuum, then lift it and its terminator
  // together by the refraction angle. The observer faces the near hemisphere.
  const sight = direction(moon.bearing, moon.geometric)
  moon.light = direction(sun.bearing, sun.geometric)
    .multiplyScalar(sun.distance)
    .addScaledVector(sight, -moon.distance)
    .normalize()
  moon.fraction = (1 - moon.light.dot(sight)) / 2
  moon.strength = moon.fraction ** 2 * Math.sqrt(Math.max(0, moon.direction.y))
  const right = direction(moon.bearing + Math.PI / 2, 0)
  moon.light.applyAxisAngle(right, moon.altitude - moon.geometric)
  const sidereal = (15 * SiderealTime(date) + lake.longitude) * rad
  const stars = new Matrix4().makeRotationAxis(pole, sidereal)
  return { sun, moon, stars, altitude: sun.altitude, azimuth: sun.azimuth }
}
