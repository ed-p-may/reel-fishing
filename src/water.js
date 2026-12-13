import { clamp, depth, pier } from './lake.js'

// Approximate seasonal anchors at the deep station. Month, air normal (°F),
// surface/deep °C, mixed depth, gradient base and oxygen loss depth (feet),
// deep DO (mg/L). See context/ecology/water.md for the actual observations.
const year = [
  [1, 25, 1.6, 3.6, 1, 9, 29, 1],
  [2, 24, 0.9, 4, 1, 7, 32, 1],
  [3, 32, 2, 3.7, 2, 8, 31, 2],
  [4, 42, 4.5, 4.5, 52, 53, 52, 11],
  [4.7, 49, 6, 6, 52, 53, 52, 11.4],
  [5.55, 56, 16, 7, 5, 28, 43, 3],
  [6.45, 65, 21, 7, 10, 28, 38, 5],
  [6.9, 67.5, 22.6, 7.8, 14, 29, 28, 0.1],
  [7, 68, 23, 8, 15, 29, 28, 0.4],
  [7.8, 70, 25, 8, 16, 27, 25, 0.3],
  [8.75, 67, 24, 9, 15.7, 27, 28, 0.1],
  [9.55, 60, 20, 9, 19, 32, 27, 0.5],
  [10.2, 52, 15.5, 8.5, 26, 33, 29, 0.9],
  [10.74, 46, 10.4, 10.3, 52, 53, 52, 8],
  [11.8, 36, 5.3, 5.3, 52, 53, 52, 11],
  [12.5, 30, 3.3, 4, 13, 24, 43, 8],
]
year.push([13, ...year[0].slice(1)])
export const fade = (a, b, x) => {
  const f = clamp((x - a) / (b - a))
  return f * f * (3 - 2 * f)
}
const recent = (values, decay) =>
  (values ?? []).reduce((sum, value) => sum * decay + value, 0)

// Benson & Krause freshwater saturation (USGS WQ 2011.03), mg/L.
// Approximate local pressure at 278 m. Compute once per weather sample.
function saturation(temp) {
  const k = 1 / (273.15 + temp)
  return 0.967 * Math.exp(-139.34411 + k * (157570.1 + k * (-66423080 +
    k * (12438000000 - 862194900000 * k))))
}

export function lakeState(w) {
  const month = w.month ?? 6
  const days = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month]
  const date = month + ((w.day ?? 15) - 1) / days
  const end = year.findIndex(([m]) => m > date)
  const a = year[end - 1], b = year[end]
  const fraction = (date - a[0]) / (b[0] - a[0])
  const [, normal, surface, deep, mixed, base, loss, bottom] =
    a.map((v, i) => v + (b[i] - v) * fraction)
  const wind = w.wind ?? 0
  const bearing = Number.isFinite(w.windFrom) ? w.windFrom * Math.PI / 180 : null
  const windLoad = clamp(recent(w.winds?.map(v => Math.max(0, v - 16)), 0.6) / 30)
  const trend = clamp((w.trend ?? 0) / 12, -1, 1)
  const anomaly = clamp(((w.mean ?? normal) - normal) * 0.17 + trend * 0.6, -3, 3)
  const frozen = (w.ice ?? fade(4.5, 1.1, surface + anomaly * 0.35)) * fade(5, 3.8, surface)
  const storm = windLoad * (1 - frozen)
  const heat = clamp(surface + anomaly - storm * 0.65, 0.4, 29)
  const snow = w.snowCover ?? clamp((w.snow ? 0.55 : 0) +
    recent(w.precip?.map((v, i) => w.temps?.[i] < 32 ? v : 0), 0.8) * 2)
  const runoff = (w.today ?? 0) + recent(w.precip?.map((v, i) => w.temps?.[i] < 32 ? 0 : v), 0.58)
  const flow = clamp(0.28 + runoff * 1.35 + (w.rate ?? 0) * 0.4)
  const plume = clamp((runoff + (w.rate ?? 0) * 0.4) / 1.4)
  const sun = w.altitude ?? 0.5
  const transmission = 1 - frozen * (0.32 + 0.62 * snow)
  const light = fade(-0.13, 0.52, sun) * (1 - 0.64 * (w.cloud ?? 0.5)) *
    (w.rain ? 0.79 : 1) * transmission
  // Moonlight reaches the water without contributing daytime heat.
  const nightLight = 0.009 * (w.moon?.strength ?? 0) * fade(-0.04, -0.55, sun) *
    transmission * (1 - (w.cloud ?? 0.5)) ** 2
  // Accumulated insolation lags noon. A western sun alone cannot warm a
  // shaded or wind-mixed bay. Use the same continuous signal in habitat.
  const west = -Math.sin(w.azimuth ?? Math.PI)
  const afternoon = west > 0
  const solarGain = fade(-0.68, 0.72, west) * fade(-0.4, 0.14, sun)
  const storedHeat = solarGain * (1 - 0.58 * (w.cloud ?? 0.5)) * (w.rain ? 0.6 : 1)
  const cooling = fade(8.5, 10.8, date) * clamp(storm - trend * 0.65)
  const mix = 1 - fade(0.4, 4, surface - deep)
  const top = heat * (1 - frozen) + 0.8 * frozen
  // Lycott stations 4 and 7S: Lily Brook tracked the lake surface to
  // within 2°C in summer. A cool week can reverse the small warm bias.
  const air = ((w.mean ?? normal) - 32) / 1.8
  const contrast = clamp(air - top, -5, 5)
  const summer = fade(14, 20, top)
  const lily = 0.5 + 0.5 * anomaly
  const inletTemp = top + contrast * (1 - summer) + lily * summer
  const turn = cooling * fade(15, 9, heat)
  const low = deep + (top - deep) * clamp(mix * fade(5, 7, deep) + turn)
  return {
    date, wind, bearing, storm, trend, plume, flow, nightLight, frozen, snow, light, afternoon, solarGain, storedHeat, sun,
    azimuth: w.sun?.bearing ?? w.azimuth ?? Math.PI, month,
    top, low, seasonal: surface, mixed: mixed + storm * 3, base: base + storm * 3,
    loss: loss + 2 * storm, bottom: bottom + (9 - bottom) * turn,
    inletTemp: clamp(inletTemp, 0.5, 29), northTemp: clamp(air, 0.5, 28),
    surfaceDO: saturation(top), recovery: fade(10.2, 10.74, date) * fade(11.8, 10.74, date),
  }
}

// Approximate mouths on the playable shoreline, from Lycott fig. 10.
// The southern outlet never receives this tributary plume.
export const mouths = [[580, -92, 1], [-315, -905, 0.5]]
// Distance over water in the direction the wind comes from, sampled
// more closely at shore. Unknown bearings use the full wind estimate.
function localWind(lake, x, z) {
  if (lake.bearing === null || lake.wind <= 2) return lake.wind
  const east = Math.sin(lake.bearing), south = -Math.cos(lake.bearing)
  for (const m of [12, 32, 75, 160, 320]) {
    if (depth(x + east * m, z + south * m) === 0) return lake.wind * (0.2 + 0.8 * m / 400)
  }
  return lake.wind
}

export function station(lake, x, z, bed = depth(x, z), cover = 0) {
  let silt = 0, inflow = 0, inletTemp = lake.inletTemp
  for (const mouth of mouths) {
    const [mx, mz, load] = mouth
    const distance = Math.hypot(x - mx, z - mz)
    const r = distance / (30 + 120 * lake.plume)
    const flow = lake.flow * load * Math.exp(-((distance / (32 + lake.flow * 105)) ** 2))
    if (flow > inflow) {
      inflow = flow
      inletTemp = mouth === mouths[0] ? lake.inletTemp : lake.northTemp
    }
    silt = Math.max(silt, lake.plume * load * Math.exp(-r * r))
  }
  const shallow = fade(16, 2, bed)
  const sunward = depth(x + Math.sin(lake.azimuth) * 19, z - Math.cos(lake.azimuth) * 19)
  const dock = bed < 30 && !!pier(x, z)
  const shade = dock ? 1 : clamp((sunward === 0 ? fade(1.25, 0.12, lake.sun) : 0) + cover * 0.55)
  const exposure = lake.light * (1 - shade * 0.84)
  const wind = shallow ? localWind(lake, x, z) : lake.wind
  const warming = (0.38 * exposure + 2.22 * lake.storedHeat * (1 - shade * 0.5)) * shallow *
    fade(17, 2, wind) * (1 - lake.frozen)
  return { bed, cover, dock, wind, silt, inflow, inletTemp, exposure, shade, warming }
}

export function water(lake, site, feet) {
  const f = fade(lake.mixed, lake.base, feet)
  const temperature = lake.top + (lake.low - lake.top) * f
  const silt = site.silt * fade(14, 2, feet)
  const temp = temperature + site.warming * fade(16, 0, feet) +
    ((site.inletTemp ?? lake.inletTemp) - temperature) * (site.inflow ?? 0) * fade(14, 2, feet) * 0.72
  const winter = Math.max(lake.frozen, fade(4.6, 1.5, lake.seasonal))
  // The October 24 profile was nearly isothermal but oxygen still fell
  // toward the bed. Let that residual deficit clear over the following month.
  const depletion = winter * fade(1, lake.loss + 6, feet) +
    (1 - winter) * Math.max(fade(lake.loss - 3, lake.loss + 3, feet), lake.recovery * clamp(feet / 46))
  const peak = fade(1, 6, lake.top - lake.low) * 6 * f * (1 - f)
  const oxygen = (lake.surfaceDO + peak) * (1 - depletion) + lake.bottom * depletion
  const light = (site.exposure + lake.nightLight) * Math.exp(-feet * (0.092 + 0.34 * site.silt))
  return { temp, oxygen, light, silt }
}
