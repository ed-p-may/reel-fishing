import { offset, pier } from './lake.js'
import { Vector3, Quaternion, MathUtils } from 'three'
const { clamp, lerp, smoothstep, damp } = MathUtils
const tau = Math.PI * 2
const ahead = new Vector3(0, 0, 1),
  up = new Vector3(0, 1, 0),
  lateral = new Vector3(1, 0, 0)

export const sprintSeconds = 20
export const restSeconds = 5

export class Runner {
  stamina = sprintSeconds
  resting = 0
  sprinting = false

  tick(dt, sprinting) {
    this.sprinting = sprinting && !this.resting
    if (this.resting) {
      this.resting = Math.max(0, this.resting - dt)
      if (this.resting < 1e-8) this.resting = 0
      this.stamina = sprintSeconds * (1 - this.resting / restSeconds)
    } else if (this.sprinting) {
      this.stamina -= dt
      if (this.stamina < 1e-8) {
        this.stamina = 0
        this.sprinting = false
        this.resting = restSeconds
      }
    } else {
      this.stamina = Math.min(sprintSeconds, this.stamina + 2 * dt)
    }
  }
}

// Distance between successive landings of the same foot, in metres.
export function strideLength(run, water, sprint = 0) {
  return lerp(1.82, 3 + sprint, run) * (1 - 0.27 * smoothstep(water, 0, 0.85))
}

// Phase zero is right midstance. While loaded, a foot travels backwards
// relative to the pelvis at exactly the speed of the ground. Match both
// position and velocity at toe-off and contact with a Hermite return.
const support = (run, sprint) => lerp(0.198, 0.1 - 0.034 * sprint, run)

// Count both heels as each swings into the loaded part of footPath.
export function footContacts(phase, run, sprint) {
  return Math.floor(phase / Math.PI + 2 * support(run, sprint))
}

function footPath(phase, run, water, sprint) {
  let p = phase / tau
  p -= Math.round(p)
  // The longer sprint travels farther in flight. Keep the loaded foot
  // within reach of the hip as it moves backwards at ground speed.
  const length = strideLength(run, water, sprint),
    edge = support(run, sprint)
  if (Math.abs(p) <= edge) return { z: length * p, lift: 0, pitch: 0 }
  const swing = 1 - 2 * edge,
    u = ((p < 0 ? p + 1 : p) - edge) / swing
  // Shorten the free swing at full speed. The planted portion and its
  // tangents stay fixed, leaving room for the knee to flex during flight.
  // Let the recovering heel trail the hip until the other foot is loaded.
  const arc = Math.max(0, Math.sin(Math.PI * u))
  const z =
    length *
      (edge * (1 - 2 * smoothstep(u, 0, 1)) +
        swing * u * (1 - u) * (1 - 2 * u) * (1 - (0.61 - 0.19 * sprint) * run * arc)) +
    (0.076 + 0.045 * sprint) * run * arc ** 4
  const lift =
    arc ** 1.6 *
    (0.155 + (0.114 + 0.078 * sprint) * run + 0.12 * smoothstep(water, 0, 0.75)) *
    (1 + (0.29 + 0.28 * run) * Math.cos(Math.PI * u))
  // Point down on push-off and present the heel on the returning foot.
  const pitch =
    arc ** 1.32 * (0.21 + 0.38 * run - (1.1 + (1.64 + 0.23 * sprint) * run) * (1 - u) ** 1.48)
  return { z, lift: Math.max(lift, 0.177 * Math.max(0, -Math.sin(pitch))), pitch }
}

const thigh = Math.hypot(0.41, 0.022),
  calf = Math.hypot(0.373, 0.022)
const thighOffset = Math.atan2(0.022, 0.41),
  calfOffset = Math.atan2(0.022, 0.373)
const angle = (cos) => Math.acos(clamp(cos, -1, 1))

export function gait(body, legs, phase, run, water, amount, footLevel, sprint = 0) {
  const cycle = Math.cos(2 * phase)
  // Keep the pelvis high through support, then let it rise in flight.
  const flight = (1 - cycle) / 2
  const hip =
    lerp(0.85 + 0.048 * cycle, 0.895 + 0.015 * sprint + 0.049 * flight ** 3, run) -
    0.13 * run * (1 - run)
  body.position.y = lerp(
    body.position.y,
    hip - 0.88 * body.scale.y * Math.cos(body.rotation.x),
    amount,
  )
  const inv = body.quaternion.clone().invert()
  legs.forEach(({ leg, knee, ankle }, i) => {
    const { z, lift, pitch } = footPath(phase + (i ? 0 : Math.PI), run, water, sprint)
    const x = (i ? 1 : -1) * (0.118 - 0.035 * run)
    const ground = footLevel?.(x, z) ?? 0
    const v = new Vector3(x, 0.101 + lift + ground, z)
      .sub(body.position)
      .applyQuaternion(inv)
      .divide(body.scale)
      .sub(leg.position)
    // Solve in the leg's plane. The narrower body scale would otherwise
    // shorten a swinging shin as it rotates from vertical to horizontal.
    const roll = Math.atan2(v.x, -v.y)
    const vertical = lerp(
      1,
      Math.hypot(body.scale.x * Math.sin(roll), body.scale.y * Math.cos(roll)) / body.scale.y,
      run,
    )
    const depth = lerp(1, body.scale.z / body.scale.y, run)
    const y = Math.hypot(v.x, v.y) * vertical
    const sagittal = -v.z * depth
    // Ease into full extension, otherwise the knee locks abruptly when
    // the longer swing passes the limit of the two-bone reach.
    const reach = thigh + calf
    const cushion = 0.017 * run
    const target = Math.hypot(sagittal, y)
    const d =
      cushion && target > reach - cushion
        ? reach - cushion * Math.exp((reach - cushion - target) / cushion)
        : target
    const flex = angle((d * d + thigh * thigh - calf * calf) / (2 * d * thigh))
    const bend = angle((d * d - thigh * thigh - calf * calf) / (2 * thigh * calf))
    const forward = Math.atan2(sagittal, y)
    function segment(joint, pitch, length) {
      const along = Math.cos(pitch) / vertical
      const ahead = Math.sin(pitch) / depth
      joint.position.setLength(length * lerp(1, Math.hypot(along, ahead), amount))
      return Math.atan2(ahead, along)
    }
    const thighPitch = segment(knee, forward + flex, thigh)
    const calfPitch = segment(ankle, forward + flex - bend, calf)
    const upper = new Quaternion()
      .setFromAxisAngle(ahead, roll)
      .multiply(new Quaternion().setFromAxisAngle(lateral, thighPitch - thighOffset))
    const lower = new Quaternion().setFromAxisAngle(
      lateral,
      thighOffset + calfOffset + calfPitch - thighPitch,
    )
    const foot = body.quaternion
      .clone()
      .multiply(upper)
      .multiply(lower)
      .invert()
      .multiply(new Quaternion().setFromAxisAngle(lateral, pitch))
    leg.quaternion.slerp(upper, amount)
    knee.quaternion.slerp(lower, amount)
    ankle.quaternion.slerp(foot, amount)
  })
}

// Blade and wrist targets share the same coordinates in metres.
// A single transform drives each shaft, the wrist targets and blade wash.
export function rowingRig(boat, shafts, canoe) {
  const { kind, spec } = boat.userData
  const kayak = kind === 'Kayak'
  const powered = shafts.length === 0
  let seated = 0
  let phase = 0,
    effort = 0,
    sit = 0,
    motor = 0,
    direction = 1,
    steer = 0
  const clearance = [1, 1]
  let paddleSide = 1
  function besidePier(side) {
    // Sample the sweep at both ends and midway through the pull.
    for (const reach of [1.15, 2.42]) {
      for (const along of [-1.42, -0.34, 0.67]) {
        const p = offset(boat.position, along, side * reach, -boat.rotation.y)
        if (pier(p.x, p.z)) return true
      }
    }
    return false
  }
  const grips = [new Vector3(), new Vector3()]
  const axes = [new Vector3(), new Vector3()]
  const pose = { reach: 0, seat: 0, turn: 0, lean: 0, twist: 0, grips, axes }
  function update(dt, aboard, travel = 0, turn = 0, boost = false, wash, leaving = false) {
    if (canoe && aboard && !sit) paddleSide = besidePier(1) ? -1 : 1
    sit = clamp(sit + dt * (aboard ? 1.8 : -4.6), 0, 1)
    const working = smoothstep(sit, 0, 1)
    const wantsSeat = spec ? !leaving && boat.userData.seated : aboard
    seated = clamp(seated + dt * (wantsSeat ? 2.75 : -3.6), 0, 1)
    pose.seat = spec ? smoothstep(seated, 0, 1) : working
    pose.deck = spec?.deck ?? 0.41
    pose.seatRise = spec?.seatRise || 0
    pose.kayak = kayak
    pose.driving = powered ? 0 : working
    // Let a seated angler keep the bench when the blades stow for casting.
    if (powered) {
      // The walk-through console has a swivel seat and a wheel on the starboard side.
      if (spec.adjustable) {
        boat.getObjectByName('HelmSeat').position.z = 0.62 * (1 - pose.seat)
        effort = damp(effort, aboard && (travel || turn) ? 1 : 0, 12, dt)
        pose.reach = 1
        pose.driving = effort * working * pose.seat
        for (const j of [0, 1]) {
          const a = (j ? 0 : Math.PI) + turn * 0.46
          grips[j].set(0.14 + 0.15 * Math.cos(a), 1.27 + 0.15 * Math.sin(a), -0.46)
          axes[j].set(-Math.sin(a), Math.cos(a), 0)
        }
      }
      pose.lean = -0.055 * working
      pose.twist = -0.12 * turn * working
      return pose
    }
    // Ease into the half-turn before stowing the oars for motor travel.
    motor = clamp(motor + dt * (!canoe && kind !== 'Row' && boost && aboard ? 2.5 : -2.5), 0, 1)
    const manual = 1 - smoothstep(motor, 0, 1)
    const rowing = working * (kind === 'Row' ? 1 : manual)
    effort = damp(effort, aboard && (travel || turn) ? 1 : 0, 7, dt)
    steer = damp(steer, turn, 6, dt)
    direction = damp(direction, travel < 0 ? -1 : 1, 7, dt)
    const rate = canoe ? (boost ? 1.21 : 0.79) : kind === 'Row' && boost ? 0.77 : 0.54
    phase = (phase + dt * effort * tau * rate) % tau
    const stroke = Math.cos(phase) * effort
    const drive = Math.sin(phase)
    pose.turn = canoe ? 0 : Math.PI * rowing
    pose.reach = canoe ? working : smoothstep(rowing, 0.68, 1)
    pose.lean = (-0.11 - 0.347 * stroke * direction) * manual
    pose.twist = canoe ? -0.26 * stroke * direction * paddleSide : 0
    for (const [i, shaft] of shafts.entries()) {
      const s = i ? 1 : -1
      if (!canoe && aboard) clearance[i] = besidePier(s) ? 0 : Math.min(1, clearance[i] + dt * 2.6)
      const deployed = rowing * smoothstep(clearance[i], 0, 1)
      const dir = new Vector3()
      const pivot = shaft.position
      if (kayak) {
        // Double blade rotates about its midpoint. Each end dips once per cycle.
        const dip = 0.71 * stroke * smoothstep(deployed, 0.82, 1)
        const sweep = 0.48 * drive * direction * effort
        dir.set(Math.sqrt(1 - dip * dip - sweep * sweep), dip, sweep)
        pivot.set(0, 0.78 - 0.035 * effort, -0.38)
        pose.twist = -0.32 * drive * effort
        for (const j of [0, 1]) {
          grips[j].copy(pivot).addScaledVector(dir, j ? 0.345 : -0.345)
          axes[j].copy(dir)
        }
        // Lift past the backrest before swinging the double paddle across the deck.
        pivot.x = -0.345 * (1 - smoothstep(deployed, 0.47, 1))
        pivot.z *= smoothstep(deployed, 0, 0.65)
        pivot.y = 0.348 + (pivot.y - 0.348) * smoothstep(deployed, 0, 0.36)
          + 0.11 * Math.sin(Math.PI * deployed)
      } else if (canoe) {
        const lift = smoothstep(-drive, -0.13, 0.75) * effort
        pivot.set(0.055 + 0.06 * lift, 1.28 + 0.13 * lift, -0.31 + 0.095 * stroke * direction)
        const sweep = -0.405 * stroke * (travel ? direction : -steer * paddleSide) + 0.1 * steer
        dir.set(0.465 + 0.21 * lift, -0.888 + sweep * sweep * 0.5, sweep).normalize()
        pivot.lerp(new Vector3(-0.248, 0.73, -0.33), 1 - effort)
        dir.lerp(new Vector3(0.992, -0.125, 0), 1 - effort).normalize()
        pivot.x *= paddleSide
        dir.x *= paddleSide
        const high = paddleSide > 0 ? 0 : 1
        axes[0].copy(dir)
        axes[1].copy(dir)
        grips[high].copy(pivot)
        grips[1 - high].copy(pivot).addScaledVector(dir, 0.65)
        pivot.lerp(new Vector3(0.254 * paddleSide, 0.437, -0.87), 1 - deployed)
      } else {
        // Back-water on the inside oar when steering in place.
        const sweep = -0.42 * stroke * lerp(direction, -s * Math.sign(steer), Math.abs(steer))
        const dip = -0.189 - 0.254 * effort * smoothstep(drive, -0.18, 0.44)
        pivot.set(s * 0.713, 0.59, 0.34)
        dir.set(s * Math.sqrt(1 - dip * dip - sweep * sweep), dip, sweep)
        axes[1 - i].copy(dir)
        grips[1 - i].copy(pivot).addScaledVector(dir, -0.557)
        grips[1 - i].lerp(new Vector3(s * 0.17, 0.75, 0.32), 1 - clearance[i])
        // Lift clear of the gunwale before swinging out from between the knees.
        pivot.lerp(new Vector3(s * 0.42, 0.426, -0.54), 1 - deployed)
        pivot.y += 0.29 * smoothstep(deployed, 0, 0.1) * (1 - smoothstep(deployed, 0.53, 1))
      }
      // Stow alongside the hull to clear the casting platform.
      dir.lerp(ahead, 1 - (kayak ? smoothstep(deployed, 0.36, 0.92) : deployed)).normalize()
      shaft.quaternion.setFromUnitVectors(up, dir)
      // Keep the broad face square to the pull, feather on recovery.
      const broad = new Vector3().crossVectors(dir, ahead)
      if (broad.lengthSq() > 0.0001) {
        const unrolled = lateral.clone().applyQuaternion(shaft.quaternion)
        broad.normalize()
        if (broad.dot(unrolled) < 0) broad.negate()
        const roll = Math.atan2(unrolled.clone().cross(broad).dot(dir), unrolled.dot(broad))
        const feather = canoe ? 0 : 1.39 * smoothstep(-drive, -0.04, 0.64) * deployed
        shaft.rotateY(roll * (canoe ? 1 : smoothstep(deployed, 0, 0.32)) + feather)
      }
      if (wash && deployed > 0.95) {
        if (kayak) {
          for (const j of [0, 1]) {
            const tip = pivot.clone().addScaledVector(dir, j ? 1.26 : -1.26)
            tip.applyEuler(boat.rotation).add(boat.position)
            if (tip.y < 0) wash(j, tip, effort * clamp(-tip.y * 9, 0, 1))
          }
          return pose
        }
        const tip = pivot.clone().addScaledVector(dir, canoe ? 1.72 : 1.82)
        tip.applyEuler(boat.rotation).add(boat.position)
        if (tip.y < 0) wash(i, tip, effort * clamp(-tip.y * 7, 0, 1))
      }
    }
    return pose
  }
  function stow() {
    seated = phase = effort = sit = motor = steer = 0
    direction = 1
    clearance.fill(1)
    update(0, false)
  }
  stow()
  return { update, stow, pose, canoe }
}
