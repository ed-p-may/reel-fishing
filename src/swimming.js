import { clamp, height, pier, offset } from './lake.js'

export const swimSeconds = 90
export const drySeconds = 75
export function immersion(pos, aboard) {
  return aboard || pier(pos.x, pos.z) ? 0 : Math.max(0, -height(pos.x, pos.z))
}

export class Swimmer {
  stamina = swimSeconds
  wet = 0
  swimming = false
  water = 0

  tick(dt, water) {
    this.water = water
    // Keep a small gap between entering and leaving swimming mode on uneven ground.
    this.swimming = water > (this.swimming ? 1.21 : 1.33)
    this.wet = water
      ? Math.max(this.wet, clamp(0.26 + water * 0.6))
      : Math.max(0, this.wet - dt / drySeconds)
    this.stamina = clamp(this.stamina + dt * (this.swimming ? -1 : 4), 0, swimSeconds)
  }
  speed(jog, sprint = false) {
    if (this.swimming) return 1.17
    if (this.water) return 1.68 - 0.81 * clamp(this.water / 1.33)
    return (sprint ? 6.6 : jog ? 4.2 : 2.65) * (1 - 0.38 * this.wet)
  }
}

// Clear the beam first, then try the bow and stern if moored between other boats.
export function jumpTarget(boat, fleet) {
  const spec = boat.userData?.spec
  const side = spec ? spec.beam / 2 + 1.08 : 1.85
  const end = spec ? spec.length / 2 + 0.81 : 2.85
  for (const [along, right] of [
    [0, side],
    [0, -side],
    [end, 0],
    [-end, 0],
  ]) {
    const p = offset(boat.position, along, right, -boat.rotation.y)
    if (
      immersion(p, false) > 0.1 &&
      !fleet.some((m) => m !== boat && Math.hypot(p.x - m.position.x, p.z - m.position.z) < 2.4)
    )
      return p
  }
}
