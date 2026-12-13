import { profiles, holding, viable } from './ecology.js'
import { diveDepth, lures } from './fishing.js'
import { habitat, response } from './population.js'
import { lakeState, water } from './water.js'

// Permanent landmarks in lake metres. Each short list sets a teaching focus,
// independent of which residents happen to be within casting range.
export const spots = [
  { name: 'Dock drop-off', x: -445, z: -739, species: [3, 4, 0],
    lesson: 'Close contours mark a steep drop. Cast past the break and lift the rod as the bottom rises toward you.' },
  { name: 'Deep basin', x: -70, z: -155, species: [0, 4],
    lesson: 'Look for fish hanging in open water. Watch the lure depth on the cast profile as it sinks.' },
  { name: 'Lily Brook inlet', x: 490, z: -101, species: [5, 2, 3, 0],
    lesson: 'This inlet is shallow. Cast across the flow and start the retrieve before the lure hits bottom.' },
  { name: 'Island weed edge', x: -330, z: 460, species: [2, 3, 4],
    lesson: 'The shelf drops away east of the island. Follow a contour to keep the lure at the same height above the bed.' },
  { name: 'South flat', x: -230, z: 875, species: [1, 5, 4],
    lesson: 'Wide contour spacing means a gentle slope. Fan your casts left and right to search for a school.' },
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

function reason(s, site, feet) {
  switch (s.id) {
    case 0: return s.lo > 13 ? 'Trout need cool water with enough oxygen. Start a slow reel to stay in that layer.' :
      'Cool water lets trout cruise higher. Pause between slow turns to let the spoon flutter.'
    case 1: return site.bed - feet > 3 ? 'Perch can gather above the bottom. Try short lifts through that layer.' :
      'Perch often feed near the bed. Let the jig fall back after each lift.'
    case 2: return site.cover > 0.2 ? 'Pickerel hide in plants. Twitch through a gap, pause, then try the next gap along the edge.' :
      'With little cover, try a short burst along the break. Pause so a pickerel can close in.'
    case 3:
      if (feet === 0) return 'Bass may rise in low light. Pop twice and wait for the ripples to settle.'
      if (s.autumn > 0.25 && s.lake.trend < -0.3)
        return 'Cooling fall weather shortens the chase. Work slowly along the deeper side of the break.'
      if (s.cold > 0.4 || s.late) return 'Cold bass make shorter chases. Give the worm one lift, then let it rest.'
      return 'Bass often wait at a change in depth or cover. Break up the retrieve with short pauses.'
    case 4: return 'Crappie look up. Keep the jig just above the pale arches on the cast profile.'
    case 5: return 'Bluegill take small lures. Use tiny movements and keep the jig close to the school.'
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
        why: reason(s, site, feet), slow: s.score <= 0.56 }
    }
  }
  return best
}

function conditions(lake, site, w) {
  if (site.silt > 0.12)
    return 'Runoff clouds the inlet. Fish see a shorter distance here. Try the clearer outer edge with closer casts.'
  if (water(lake, site, site.bed).oxygen < 3)
    return 'Oxygen is low near the bottom. Search higher, even where the deep water is cold.'
  if (lake.sun < -0.16)
    return 'In the dark, many fish feed less and see less. Make shorter passes close to the target.'
  if (w.rain) return 'Rain dims the surface. Keep the lure close to the fish and watch for a take on the pause.'
  if (site.warming > 0.5 && lake.afternoon) return 'Sun has warmed this shelf. Check the shallow end again before dusk.'
  if (lake.sun < 0.18) return 'In low light, check above the usual daytime depth before going deeper.'
  if (site.cover > 0.4) return 'Plants shelter small fish but can block a strike. Find an open lane beside the green marks.'
  if (lake.top < 10) return 'Cold water slows pursuit. Give fish time to reach the lure between lifts.'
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
