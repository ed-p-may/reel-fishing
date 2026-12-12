import { depth, docks, offset, pier, start } from './lake.js'
import { buoySeason, inSwimArea } from './habitat.js'

// Boat names match the Blender roots. Distances are metres except for chart draft.
export const fleetTypes = {
  Row: { name: 'Rowboat', drive: 'Oars', seated: true, speed: 2.65, boost: 3.6, turn: 1.32, draft: 0.55, beam: 1.5, length: 4.28, deck: 0.41 },
  Utility: { name: 'Motor rowboat', drive: 'Oars · Shift for outboard', seated: true, speed: 2.85, boost: 10.2, turn: 1.18, draft: 0.95, beam: 1.51, length: 4.24, deck: 0.41 },
  Bass: { name: 'Bass boat', drive: 'Electric trolling motor', speed: 2.15, boost: 3.45, turn: 1.08, draft: 1.25, beam: 2.09, length: 5.38, deck: 0.485 },
  Canoe: { name: 'Canoe', drive: 'Single paddle', seated: true, speed: 2.75, boost: 4.25, turn: 1.48, draft: 0.43, beam: 0.93, length: 4.48, deck: 0.41 },
  Kayak: { name: 'Kayak', drive: 'Double paddle', seated: true, speed: 3.12, boost: 4.9, turn: 1.93, draft: 0.30, beam: 0.845, length: 3.32, deck: 0.35 },
  Dual: { name: 'Fish / ski', drive: 'Outboard · Shift for speed', adjustable: true, seatRise: 0.427, seated: true, speed: 6.8, boost: 18.5, turn: 0.96, draft: 1.48, beam: 2.36, length: 5.82, deck: 0.514 },
  Pontoon: { name: 'Pontoon', drive: 'Low-speed motor', speed: 1.9, boost: 3.05, turn: 0.69, draft: 1.2, beam: 2.49, length: 6.6, deck: 0.566 },
}

export function placements(random = Math.random) {
  const sites = docks.slice(1).map(dock => ({ dock, rank: random(), side: random() < 0.5 ? -1 : 1 }))
  sites.sort((a, b) => a.rank - b.rank)
  const result = [{ kind: 'Row', dock: start, side: 1 }]
  // Reserve deep berths before the paddle craft. Leave some piers open for arrivals.
  for (const [kind, count] of Object.entries({ Dual: 1, Bass: 4, Pontoon: 3, Utility: 6, Row: 5, Canoe: 6, Kayak: 7 })) {
    const spec = fleetTypes[kind]
    let left = count
    for (const site of sites) {
      const { dock, side } = site
      if (site.taken || (kind === 'Dual' && Math.hypot(dock.x - start.x, dock.z - start.z) < 580)) continue
      let clear = true
      for (let s = 8; s <= 40; s += 0.5) {
        const p = offset(dock, s, side * 2.7)
        if (depth(p.x, p.z) < spec.draft) {
          clear = false
          break
        }
      }
      if (!clear) continue
      site.taken = true
      result.push({ kind, dock, side })
      if (!--left) break
    }
  }
  return result
}

export function canSail(p, yaw, ride, fleet, month) {
  const spec = ride.userData.spec
  if (depth(p.x, p.z) < spec.draft || pier(p.x, p.z) || (buoySeason(month) && inSwimArea(p.x, p.z))) return false
  // Check a strip along each side so a wide boat can't cross a pier or swimmer line.
  for (const along of [-0.36, 0, 0.36]) {
    const middle = offset(p, along * spec.length, 0, yaw)
    for (const side of [-0.46, 0.46]) {
      const { x, z } = offset(middle, 0, side * spec.beam, yaw)
      if (!depth(x, z) || pier(x, z) || (buoySeason(month) && inSwimArea(x, z))) return false
    }
  }
  for (const other of fleet) {
    if (other === ride) continue
    const dx = p.x - other.position.x
    const dz = p.z - other.position.z
    if (Math.abs(dx) > 8 || Math.abs(dz) > 8) continue
    const hull = other.userData.spec
    const angle = -other.rotation.y
    // Project both footprints onto both sets of axes. Switching which hull
    // is active must never turn a legal parking spot into a collision.
    const c = Math.abs(Math.cos(yaw - angle))
    const s = Math.abs(Math.sin(yaw - angle))
    function separated(a, first, second) {
      const across = Math.abs(dx * Math.cos(a) + dz * Math.sin(a))
      const along = Math.abs(dx * Math.sin(a) - dz * Math.cos(a))
      return 2 * across >= first.beam + second.beam * c + second.length * s ||
        2 * along >= first.length + second.length * c + second.beam * s
    }
    if (!separated(yaw, spec, hull) && !separated(angle, hull, spec)) return false
  }
  return true
}
