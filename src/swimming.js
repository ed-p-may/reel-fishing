import { clamp, height, pier, offset } from './lake.js'

export const swimSeconds = 90
export const breathSeconds = 20
export const strokeSeconds = 1.8
export const drySeconds = 75
export function immersion(pos, aboard) {
  return aboard || pier(pos.x, pos.z) ? 0 : Math.max(0, -height(pos.x, pos.z))
}

export class Swimmer {
  stamina = swimSeconds
  wet = 0
  swimming = false
  water = 0

  depth = 0
  breath = breathSeconds
  rising = false
  recovering = false
  phase = 0
  effort = 0
  tilt = 0
  beat = null

  get catchingBreath() {
    return this.recovering && this.breath < 6
  }

  // The ordinary chase view looks slightly down. Keep that view on the surface.
  angle(pitch) {
    if (!this.swimming || this.rising || this.recovering) return 0
    if (!this.depth) return pitch > 0.26 ? pitch : 0
    return Math.abs(pitch) < 0.055 ? 0 : pitch
  }

  tick(dt, water, forward = 0, pitch = 0, speed = Math.abs(forward)) {
    this.water = water
    // Keep a small gap between entering and leaving swimming mode on uneven ground.
    this.swimming = water > (this.swimming ? 1.21 : 1.33)
    this.wet = water
      ? Math.max(this.wet, clamp(0.26 + water * 0.6))
      : Math.max(0, this.wet - dt / drySeconds)
    this.stamina = clamp(this.stamina + dt * (this.swimming ? -1 : 4), 0, swimSeconds)
    this.beat = null
    if (!this.swimming) {
      this.depth = this.tilt = this.phase = this.effort = 0
      this.breath = breathSeconds
      this.rising = this.recovering = false
      return
    }

    const angle = this.angle(pitch)
    // Leave room for outstretched hands and the downward part of the kick.
    const limit = !this.depth && water <= 2.15 ? 0 : Math.max(0, water - 1.55)
    const thrust = Math.max(0, forward) * Math.sin(angle)
    // Finish surfacing when released just below the waterline.
    const dive = this.depth < 0.56 && (thrust <= 0 || limit < 0.56) ? -0.92 : thrust
    this.depth = clamp(this.depth + dt * (this.rising ? -this.riseSpeed : dive), 0, limit)
    if (this.depth) {
      this.breath = Math.max(0, this.breath - dt)
      if (!this.rising && this.breath < 1e-8) {
        this.breath = 0
        this.rising = true
        this.riseSpeed = Math.max(2, this.depth / 1.05)
      }
    } else {
      if (this.rising) {
        this.recovering = true
        this.effort = 0
      }
      this.rising = false
      this.breath = Math.min(breathSeconds, this.breath + dt * 5)
      if (this.breath === breathSeconds) this.recovering = false
    }

    const direction = speed ? Math.max(0, forward) / speed : 0
    const tilt = this.rising ? -1.05 : this.depth < limit ? angle * direction : 0
    this.tilt += (tilt - this.tilt) * (1 - Math.exp(-dt * 6))
    const effort = this.rising ? 1 : this.catchingBreath ? 0 : clamp(speed / 0.92)
    this.effort += (effort - this.effort) * (1 - Math.exp(-dt * 5))
    const phase = this.phase
    this.phase = (phase + dt * (0.62 + 0.38 * this.effort) / strokeSeconds) % 1
    if (phase < 0.23 && this.phase >= 0.23) this.beat = 'pull'
    if (phase < 0.63 && this.phase >= 0.63) this.beat = 'kick'
  }
  speed(jog, sprint = false) {
    if (this.swimming) {
      if (this.catchingBreath) return 0
      // Momentum peaks after each pull and whip, then coasts through the glide.
      const cycle = 2 * Math.PI * (this.phase - 0.3)
      return 1.17 + this.effort * (0.21 * Math.cos(2 * cycle) - 0.12 * Math.cos(cycle))
    }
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
