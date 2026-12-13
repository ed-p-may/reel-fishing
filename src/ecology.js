import { clamp } from './lake.js'
import { habitatWeight } from './habitat.js'
import { fade, lakeState, water } from './water.js'

// Order is shared with the specimen models and historical catches. Inches,
// typical school size and cruise speed (m/s) are estimates, not a census.
export const species = [
  { name: 'Rainbow trout', min: 10, max: 21, group: 3, speed: 0.58 },
  { name: 'Yellow perch', min: 6, max: 14, group: 15, speed: 0.27 },
  { name: 'Chain pickerel', min: 14, max: 26, group: 1, speed: 0.07 },
  { name: 'Largemouth bass', min: 9, max: 21, group: 1, speed: 0.24 },
  { name: 'Black crappie', min: 6, max: 15, group: 9, speed: 0.22 },
  { name: 'Bluegill', min: 4, max: 10, group: 12, speed: 0.13 },
]

export function refuge(lake) {
  const basin = { exposure: lake.light, silt: 0, warming: 0 }
  let lo = 0, hi = 0
  for (let d = 1; d <= 52; d++) {
    const { temp, oxygen } = water(lake, basin, d)
    if (temp < 21.1 && oxygen >= 5) {
      if (!lo) lo = d
      hi = d
    }
  }
  return { lo, hi }
}

export function profiles(lake) {
  const { top, light, trend, date } = lake
  const spring = fade(3, 4, date) * fade(7.6, 6.1, date)
  const fall = fade(8.7, 9.8, date) * fade(12.5, 11, date)
  const cold = fade(14, 4, top)
  const summer = fade(15, 22, top)
  const twilight = fade(-0.16, 0.04, lake.sun) * fade(0.6, 0.09, lake.sun)
  const day = fade(0, 0.35, light)
  const perchDay = 0.65 * fade(-0.08, 0.28, lake.sun) + 0.35 * day
  const stable = fall * fade(-1, 0, trend) * fade(17, 11, top)
  const trout = refuge(lake)
  // Open the shallows gradually as the whole upper layer cools.
  const compression = fade(14, 21, top)
  const upper = Math.max(trout.lo, 1 + compression * (lake.mixed + 1))
  const troutLimit = Math.min(trout.hi, 13 + (trout.hi - 13) * compression)
  const pickerelRun = spring * fade(3, 5, top) * fade(11, 9, top)
  const perchRun = spring * fade(5, 7, top) * fade(12, 11, top)
  const shallow = spring * fade(5, 11, top) * fade(24, 18, top)
  const crappieShallow = spring * fade(2, 7, top) * fade(25, 19, top)
  const blueSpawn = fade(17, 21, top) * fade(9, 8.7, date)
  const autumn = fall * fade(17, 11, top)
  const late = fall > 0.25 && top < 14
  const rows = [
    [upper, troutLimit, 0.52 + 0.37 * day + 0.24 * twilight,
      'Silver spoon', upper > 1 ? 'Let the spoon sink into cool, oxygenated water. Check oxygen before fishing deeper.' :
        'Search deep points and open water. Pause between slow turns to sweep different depths.'],
    [5 + 3 * cold, 21 + 11 * cold,
      0.21 + 0.82 * perchDay + 0.12 * twilight, 'Marabou jig',
      perchRun > 0.1 ? 'Look for spawners in 2 to 10 ft near weeds and brush. Non-spawning schools stay out on deeper flats.' :
        'Hop a jig along a gentle flat. If deep oxygen drops, fish higher off the bed or move shallower.'],
    [2 + 3 * cold - 3 * pickerelRun + 2 * summer, 9 + 6 * cold - 7 * pickerelRun + 4 * summer, 0.58 + 0.3 * day + 0.25 * twilight,
      cold > 0.5 ? 'Silver spoon' : 'Minnow jerkbait',
      pickerelRun > 0.1 ? 'Check flooded weeds in 1 to 3 ft near ice-out. Work a spoon through the gaps.' :
        'Twitch and pause across weed gaps. In winter, check deeper weed edges and drop-offs.'],
    [1 + (1 + 8 * cold) * (1 - shallow), 8 + (4 + 9 * cold) * (1 - shallow),
      (1 - cold * 0.72) * (0.82 + twilight * 0.38), late || cold > 0.4 ? 'Soft worm' :
        twilight > 0.5 ? 'Surface popper' : 'Perch crankbait',
      late ? 'Fish breaks beside green weeds. Try shallow shelves on mild afternoons and deeper drops after cold snaps.' :
        cold > 0.4 ? 'Drag a worm slowly down a drop-off and let it sit.' : 'Work shaded weed edges and dock pilings where baitfish gather.'],
    [2 + (4 + 2 * cold) * (1 - crappieShallow), 8 + (8 + 6 * cold) * (1 - crappieShallow), 0.83 + 0.4 * twilight - 0.29 * light,
      'Marabou jig', 'Look for suspended schools off weed edges or breaks. Jiggle a small jig just above the fish.'],
    [2 + 9 * cold * (1 - spring) - blueSpawn, 8 + 11 * cold * (1 - spring) + 5 * summer, (0.25 + day * 0.74 + (0.15 + 0.42 * summer) * twilight) * (1 - cold * 0.5),
      'Marabou jig', 'Work a tiny jig inside weed pockets. Bigger bluegill often suspend just beyond the outer edge.'],
  ]
  return rows.map(([lo, hi, score, lure, tip], id) => ({
    ...species[id], id, lo: Math.max(1, lo), hi, lure, tip,
    score: score * (1 - [0.62, 0.78, 0.56, 0.41, 0.2, 0.82][id] * fade(-0.05, -0.2, lake.sun)),
    lake, cold: id === 0 ? troutCold(top) : cold, summer, twilight, stable, late, autumn, spring, fall,
  }))
}
export const activity = w => profiles(lakeState(w))

// Temperature suitability and oxygen availability are independent. The lower
// end of each ramp rules out prolonged residence, not short physiological survival.
export function viable(id, { temp, oxygen }) {
  const warm = [21.1, 28, 31, 33, 30, 33][id]
  const floor = [4, 1.8, 1.7, 2, 1.7, 1.7][id]
  return fade(warm, warm - 3, temp) * fade(floor, floor + 2, oxygen)
}

// A modest reduction in near-freezing water, evaluated at the fish.
export const troutCold = temp => 0.35 * fade(10, 0, temp)

function breeding(id, lake, size) {
  const { date, top } = lake
  if (!id || size <= 0.23 || date < 3 || date >= 9 || lake.frozen > 0.5) return false
  if (id === 5) {
    // Stagger repeated bouts by cohort. No measured lunar cue for the Bowl.
    const phase = (date - 3) * 30 + size * 16
    return top >= 19 && top <= 27 && phase % 24 < 12
  }
  // Overlapping spring windows. Larger adults enter and leave a little earlier.
  const temp = top + 4 * (size - 0.5)
  const start = [0, 7, 4, 16, 14][id]
  const end = [0, 11, 10, 21, 20][id]
  return date < (id <= 2 ? 6 : 7.5) && temp >= start && temp <= end
}

// One candidate holding station. Size and individual variation belong to the
// group before habitat selection, so a bluegill's size can change where it lives.
export function holding(s, site, size, variety) {
  const { id, lake, cold, summer, stable } = s
  const { bed, cover, silt, slope, prey, shade } = site
  // Adjacent cohorts do not all start or finish spawning on the same day.
  const spawning = breeding(id, lake, size)
  const nest = spawning && id >= 3 && variety < 0.45
  const edge = 4 * cover * (1 - cover)
  const adult = fade(0.32, 0.7, size)
  const room = bed - 0.65
  if (room < 0.6 || !s.hi) return null
  let target = s.lo + (s.hi - s.lo) * variety
  let quality = 1
  switch (id) {
    case 0:
      target = Math.max(1, target)
      // A cooler inlet only helps if the mixed water itself is habitable.
      if (site.inflow > 0.08 && site.inletTemp < lake.top && bed < s.lo) {
        target = Math.min(room, 1 + variety * 4)
        quality = site.inflow * 3 * (1 - silt * 0.85)
      } else quality = fade(s.lo - 2, s.lo + 1, bed) * (1 - silt * 0.7)
      quality *= 0.48 + prey
      break
    case 1:
      target = room - 0.3 - variety * 1.6
      quality = 0.42 + 0.4 * prey + (1 - slope) * 0.48
      if (spawning) quality *= (0.4 + cover) * fade(14, 10, bed) * (1.2 - slope)
      break
    case 2:
      target = room * (0.42 + variety * 0.46 + 0.1 * summer)
      quality = 0.09 + cover * 1.8 + edge + 0.3 * slope * cold
      quality *= (0.45 + prey) * (1 - summer * fade(22, 27, lake.top + site.warming) *
        fade(9, 2, bed) * (0.9 - 0.35 * shade))
      if (spawning) quality *= fade(5, 3, bed) * (0.1 + cover) * (1.2 - slope)
      else quality += cold * (0.12 + 0.68 * slope + 0.6 * prey) * fade(2, 11, bed)
      break
    case 3:
      target += 3 * site.exposure * summer - stable * site.warming
      target -= s.twilight * summer * (1 + 0.65 * lake.solarGain)
      target -= 2 * lake.trend * s.autumn
      quality = (0.26 + edge + shade * summer + slope * (0.4 + cold)) * (0.35 + prey)
      quality *= 1 + s.spring * cold * site.warming * 0.5
      quality *= 1 + s.autumn * (slope + edge + site.warming * stable * 0.35 - 0.55)
      break
    case 4:
      target -= s.twilight * 3
      target += 2 * variety * s.fall
      quality = (0.44 + edge + slope * 0.55) * (0.35 + prey) * (1 - 0.12 * silt)
      break
    case 5:
      target += adult * (5 * summer + 2 * site.exposure) - (1 - adult) * 3 * (1 - cold)
      quality = (1 - adult) * (0.08 + 2 * cover + shade) + adult * (0.46 + edge + prey * 0.42)
      if (cold) quality += cold * slope
  }
  if (site.dock && [3, 4, 5].includes(id)) quality *= 1.9
  if (nest) {
    quality *= fade(id === 3 ? 4.5 : 7, 3, bed) * (1.2 - slope)
    target = room - 0.15
  }
  if (id === 1 && !spawning) {
    quality *= 0.25 + 0.75 * fade(2 + cold * 3, 8 + cold * 5, bed)
    // Nonbreeders remain on deeper feeding flats during the spring run.
    quality *= 1 - 0.5 * s.spring * fade(18, 10, bed)
  }
  if (id === 3) quality *= 1 - s.autumn * fade(7 + cold * 5 - stable * Math.min(4, 2 * site.warming), 1, bed)
  if ((id === 4 || id === 5) && !nest) {
    const winter = cold * (1 - s.spring) * (1 - s.fall * 0.85)
    // Cover already tracks seasonal dieback. Winter shelter depends on
    // remaining stems and depth, independent of suspended storm sediment.
    quality *= 1 - winter * fade(11, 2, bed) * (0.9 - 0.5 * cover)
    quality *= 1 + s.spring * cold * (site.warming + 0.65) * fade(13, 3, bed)
  }
  let z = clamp(target, 0.55, room)
  let env = water(lake, site, z)
  // Displace bottom feeders and deep schools up the slope or off the bed.
  while (env.oxygen < (id === 0 ? 5 : 3.5) && z > 1.5) env = water(lake, site, --z)
  const gap = id <= 2 && spawning ? 0 : Math.max(0, s.lo - bed, bed - s.hi)
  if (id === 4 && !nest) quality *= fade(1, Math.max(3, s.lo), bed)
  const offshore = id === 0 || id === 4 ? 1 : id === 5 ? adult * fade(9, 18, lake.top) : 0
  quality *= offshore + (1 - offshore) * Math.exp(-gap / (id === 2 || id === 1 ? 3 : 6))
  if (id === 4 && !nest && bed > 4 && z > bed - 1.5) z = bed - 1.5
  if (id === 0) quality *= fade(21.1, 17, env.temp)
  env = water(lake, site, z)
  quality *= viable(id, env) * habitatWeight(id, cover, bed, z)
  return quality > 0.01 ? { z, quality, nest, spawning, temp: env.temp } : null
}

// Lure order matches fishing.js. Relative conspicuousness and willingness
// to take the offered size are separate from whether a fish sees it.
const appeal = [
  [1, 0.48, 0.72, 0.35, 0.08, 0.69],
  [0.64, 0.38, 0.14, 0.19, 0.03, 1],
  [0.9, 0.89, 1, 0.32, 0.92, 0.38],
  [0.62, 0.94, 0.92, 1, 0.9, 0.73],
  [0.3, 0.18, 0.34, 0.06, 0.02, 1],
  [0.05, 0.03, 0.1, 0.32, 0.24, 0.77],
]
const moves = [
  [1, 0.66, 0.8, 0.48, 0.6],
  [0.7, 0.19, 0.4, 0.9, 1],
  [0.8, 1, 1, 0.35, 0.53],
  [0.85, 0.85, 1, 0.58, 0.86],
  [0.79, 0.14, 0.34, 1, 0.71],
  [0.5, 0.07, 0.12, 1, 0.79],
]
export function attraction(s, lure, action, z, bed, fish) {
  const { id, lake } = s
  const cold = id === 0 ? troutCold(fish?.env?.temp ?? lake.top) : s.cold
  const suspended = fish?.bed - fish?.feet > 3
  const bottom = id === 1 && !suspended ? 0.18 + 0.82 * fade(4, 1, bed - z) : 1
  const pause = [0.63, 0.31, 0.76, 0.91, 0.38, 0.85][lure]
  const rest = [0.66, 0.85, 0.95, 0.9, 1, 0.94][id] + cold * (id === 3 ? 0.5 : 0.17)
  const motion = action < 0 ? pause * rest : moves[id][action]
  const chase = action === 1 ? (1 - cold * (id === 2 ? 0.46 : 0.87)) : 1
  const appetite = id === 3 ? 1 + s.autumn * 0.26 * Math.min(0, lake.trend) : 1
  return s.score * appeal[id][lure] * motion * chase * appetite * bottom
}

// A fish can inspect or nip the tail without getting its mouth around a hook.
export function hookFit(s, lure, fish) {
  const size = fish?.length ?? s.max
  if (s.id === 5) return fade(3, 9, size) * [1, 1, 0.02, 0.06, 0.04, 1][lure]
  if (s.id === 1 && lure !== 5) return fade(5, 12, size)
  if (s.id === 2 && (lure === 2 || lure === 3)) return 0.6 + 0.4 * fade(14, 24, size)
  return 1
}

export function weight(s, lure, action, z, bed, fish) {
  return attraction(s, lure, action, z, bed, fish) * hookFit(s, lure, fish)
}
