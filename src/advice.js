import { profiles, holding, viable } from './ecology.js'
import { diveDepth, lures } from './fishing.js'
import { habitat, response } from './population.js'
import { lakeState, water } from './water.js'

// Permanent landmarks in lake metres. Each short list sets a teaching focus,
// independent of which residents happen to be within casting range.
export const spots = [
  { name: 'Dock drop-off', x: -445, z: -739, species: [3, 4, 0],
    lesson: 'Tight contour lines mark a sharp drop. Cast past the break and lift your rod tip as the bottom climbs back toward you.' },
  { name: 'Deep basin', x: -70, z: -155, species: [0, 4],
    lesson: 'Watch for suspended fish over deep water. Track your lure depth on the cast profile as it falls.' },
  { name: 'Lily Brook inlet', x: 490, z: -101, species: [5, 2, 3, 0],
    lesson: 'This inlet runs shallow. Cast across the flow and start reeling before your lure hits bottom.' },
  { name: 'Island weed edge', x: -330, z: 460, species: [2, 3, 4],
    lesson: 'The shelf drops off east of the island. Cast along a contour to keep your lure at a steady height above the bed.' },
  { name: 'South flat', x: -230, z: 875, species: [1, 5, 4],
    lesson: 'Wide contours show a gentle flat. Fan casts left and right to locate a moving school.' },
]

// Lure and retrieve IDs follow fishing.js. Try only combinations that the
// player can fish at the selected depth. A twitching plug dives to 78%.
// The remaining lures can be counted down or fished on the surface.
function techniques(s) {
  switch (s.id) {
    case 0: return [[0, 0]]
    case 1: return [[5, 4]]
    case 2: return [[2, 2], [0, 2]]
    case 3: return s.cold > 0.4 || s.late ? [[3, 4]] :
      [...(s.twilight > 0.5 ? [[4, 2]] : []), [1, 2], [2, 2], [3, 4]]
    case 4: return [[5, 3]]
    case 5: return [[5, 3]]
  }
}

function reason(s, site, feet, spawning) {
  switch (s.id) {
    case 0: return feet > 13 ? 'Trout hold in cool, oxygenated water. Use a slow reel to keep the spoon in that band.' :
      'Trout still chase in cold water. Try a few brisk turns, then pause to let the spoon flutter.'
    case 1: return spawning && site.bed <= 10 ?
      'Perch scatter eggs over weeds and brush. Work a jig close to the bed in 2 to 10 ft.' :
      site.bed - feet > 3 ? 'Perch may suspend above the bed. Work short lifts through that depth.' :
      'Look for perch feeding along the bottom. Let the jig settle back down after each lift.'
    case 2: return spawning && site.bed < 5 ?
      'Pickerel pair up near ice-out. Check gaps in the shallowest weeds, often in 1 to 3 ft.' :
      site.cover > 0.2 ? 'Pickerel ambush from thick weeds. Twitch through an open gap, pause, and probe the next pocket.' :
      'With sparse weeds, work a twitch and pause along the drop so a pickerel can ambush.'
    case 3:
      if (feet === 0) return 'Bass often come shallow in dim light. Pop twice and let the rings settle.'
      if (s.autumn > 0.25 && s.lake.trend < -0.3)
        return 'Cooling fall water slows bass down. Fish slowly along the deeper side of the break.'
      if (s.cold > 0.4 || s.late) return 'Cold bass rarely chase far. Give the worm one gentle lift, then let it sit.'
      return 'Bass patrol edges and cover here. Mix short pauses into your retrieve.'
    case 4: return 'Crappie feed upward. Keep the jig just above the pale fish arches on your cast profile.'
    case 5: return 'Bluegill may nip a big worm and miss the hook. Jiggle a small jig right in the school.'
  }
}

function plan(s, site) {
  // Sample possible stations across sizes and depth preferences, never live fish.
  const samples = []
  for (const size of [0.15, 0.4, 0.65, 0.85]) {
    for (const variety of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const home = holding(s, site, size, variety)
      if (!home) continue
      const env = water(s.lake, site, home.z)
      samples.push({ ...site, id: s.id, feet: home.z, env, group: { home },
        length: s.min + size * (s.max - s.min) })
    }
  }
  const spawning = samples.some(fish => fish.group.home.spawning)
  let best
  for (const [lure, action] of techniques(s)) {
    const item = lures[lure]
    const fixed = item.dive ? Math.floor(diveDepth(item, action)) : 0
    const first = item.sink > 0 ? 1 : fixed
    const last = item.sink > 0 ? site.bed : fixed
    for (let feet = first; feet < site.bed && feet <= last; feet++) {
      const env = water(s.lake, site, feet)
      if (!viable(s.id, env) || (s.id === 0 && env.oxygen < 5)) continue
      let score = 0
      for (const fish of samples) {
        score += fish.group.home.quality * response(s, fish, lure, action, site, feet, site.bed)
      }
      if (score <= (best?.score ?? 0)) continue
      best = { name: s.name, id: s.id, lure, action, feet, env, score,
        seconds: item.sink > 0 ? Math.round(10 * feet / item.sink) / 10 : 0,
        why: reason(s, site, feet, spawning), slow: s.score <= 0.56 }
    }
  }
  return best
}

function conditions(lake, site, w) {
  if (site.silt > 0.12)
    return 'Runoff muddies this inlet and cuts visibility. Cast near the clearer outer edge.'
  if (water(lake, site, site.bed).oxygen < 3)
    return 'Oxygen is low on the bottom. Fish higher in the water column even when deep water is cold.'
  if (lake.sun < -0.16)
    return 'Fish slow down and see less in the dark. Make shorter casts right over likely cover.'
  if (w.rain) return 'Rain dims the water. Keep your lure close to the fish and watch for strikes on the pause.'
  if (site.warming > 0.5 && lake.afternoon) return 'Afternoon sun has warmed this shelf. Work the shallow edge before dark.'
  if (lake.sun < 0.18) return 'In dim light, try higher in the water column before fishing deep.'
  if (site.cover > 0.4) return 'Heavy weeds shelter baitfish but block strikes. Aim for clean lanes beside the green marks.'
  if (lake.top < 10) return 'Cold water slows bass more than trout. Give bass extra time between lifts.'
  return ''
}

export function advice(spot, w) {
  const lake = lakeState(w)
  const site = habitat(lake, spot.x, spot.z)
  const specs = profiles(lake)
  const plans = spot.species.map(id => plan(specs[id], site)).filter(Boolean)
    .sort((a, b) => b.score - a.score).slice(0, 2)
  const season = ['Winter', 'Spring', 'Summer', 'Fall'][Math.floor(lake.month % 12 / 3)]
  const trend = w.temps?.length ? (w.trend > 0 ? 'Warming' : w.trend < 0 ? 'Cooling' : 'Steady') + ' week' : 'Seasonal estimate'
  return { site, plans, season, trend, note: conditions(lake, site, w) }
}
