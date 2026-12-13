import * as T from 'three'
import { clamp, height, offset, pier } from './lake.js'
import { anatomy, animatedFish } from './fish.js'
const { smoothstep, lerp } = T.MathUtils
const duration = 2.95

// All poses, including the return to the water, use one continuous timeline.
export function landingPose(time) {
  return {
    hold: smoothstep(time, 0, 0.93),
    reach: smoothstep(time, 0.81, 1.64),
    lift: smoothstep(time, 1.72, 2.75),
    approach: smoothstep(time, 0.64, 1.68),
    close: smoothstep(time, 1.28, duration),
  }
}

// At the ramp the casting origin can be several metres back on the boards.
// Find water beyond the pier or bow before lifting the fish over it.
export function landingWater(pos, yaw, range) {
  let distance = range
  for (; distance < range + 8; distance += 0.25) {
    const p = offset(pos, distance, 0, yaw)
    if (!pier(p.x, p.z) && height(p.x, p.z) < 0) return { ...p, distance }
  }
  return { ...offset(pos, range, 0, yaw), distance: range }
}

// Walk up to the lip only along uninterrupted decking.
export function landingSteps(pos, yaw, range) {
  let travel = 0
  if (!pier(pos.x, pos.z)) return 0
  for (let s = 0.45; s < Math.min(4.35, range); s += 0.05) {
    const p = offset(pos, s, 0, yaw)
    if (!pier(p.x, p.z)) break
    travel = s - 0.39
  }
  return travel
}
// Turn toward the nearer clear gunwale for a boat landing. The boat remains
// at its actual location throughout, including for casts across the beam.
export function gunwale(pos, yaw, boat) {
  if (!boat) return
  const direction = boat.rotation.y + yaw
  const sign = Math.sin(direction) > 0 ? 1 : -1
  for (const s of [sign, -sign]) {
    const side = (s * Math.PI) / 2 - direction
    const delta = Math.atan2(Math.sin(side), Math.cos(side))
    const p = offset(pos, boat.userData?.spec ? boat.userData.spec.beam / 2 + 0.22 : 0.98 * boat.scale.x, 0, yaw + delta)
    if (!pier(p.x, p.z) && height(p.x, p.z) < 0) return { ...p, delta }
  }
}
export function landFish(scene, sim, pos, player, ui, sky, specimen, boat, fishSplash) {
  const form = specimen?.form ?? anatomy(sim.fish.id, sim.length)
  const { fish, animate, dispose } = specimen ?? animatedFish(form)
  // Draw the translucent fins after the water, which writes its own depth.
  for (const part of fish.children)
    if (part.material.transparent) {
      part.renderOrder = 2
      part.material.depthWrite = true
    }
  const waterBeads = new T.InstancedMesh(
    new T.SphereGeometry(1, 6, 6),
    new T.MeshPhongMaterial({ color: 0xc0edfa, transparent: true, opacity: 0.67, shininess: 82 }),
    16,
  )
  const drop = new T.Object3D()
  waterBeads.frustumCulled = false
  waterBeads.renderOrder = 3
  scene.add(waterBeads)
  const length = sim.length * 0.0254
  const water = landingWater(pos, sim.yaw, sim.range)
  const rail = gunwale(pos, sim.yaw, boat)
  const travel = landingSteps(pos, sim.yaw, water.distance)
  let walked = 0
  // Mount the model by the jaw. Its local longitudinal axis runs nose to tail.
  const jaw = new T.Group()
  jaw.add(fish)
  fish.rotation.set(0, 0, 0)
  fish.scale.setScalar(1)
  fish.position.set(0.5, -form.lip, 0)
  jaw.scale.setScalar(length)
  scene.add(jaw)
  ui.landed(form)
  const face = new T.Vector3(),
    hand = new T.Vector3(),
    eye = new T.Vector3(),
    target = new T.Vector3(),
    look = new T.Vector3()
  let time = 0,
    returning = false,
    angle = 0,
    tilt = 0,
    zoom = 1
  const landing = {
    heading: sim.yaw,
    get ready() {
      return !returning && time >= duration
    },
    get onLine() {
      return !returning && landing.lift < 0.95
    },
    release() {
      if (landing.ready) returning = true
    },
    orbit(dx, dy) {
      angle = clamp(angle + dx * 0.005, -0.68, 0.75)
      tilt = clamp(tilt + dy * 0.003, -0.22, 0.26)
    },
    zoomBy(delta) {
      zoom = clamp(zoom + delta * 0.0008, 0.55, 1.45)
    },
    advance(dt) {
      const last = time
      time = clamp(time + dt * (returning ? (time > 0.65 ? -1.65 : -0.72) : 1), 0, duration)
      const progress = travel * (returning ? 1 : smoothstep(time, 0, 1.64))
      landing.step = progress - walked
      walked = progress
      const faceRail = smoothstep(time, returning ? 0.015 : 0.81, returning ? 0.36 : 1.6)
      landing.heading = sim.yaw + (rail?.delta || 0) * faceRail
      const width = boat?.userData?.spec?.beam ?? 1.5
      landing.shift = rail ? faceRail * (boat.userData?.seated ? 0.055 : width / 2 - 0.41) : 0
      const impact = returning && rail ? rail : water
      if ((!returning && last < 0.46 && time >= 0.46) || (returning && last > 0.62 && time <= 0.62)) {
        sky.splash(impact.x, impact.z, 1.23)
        fishSplash?.(returning, impact, sim.length)
      }
      if (returning && time === 0) {
        dispose()
        scene.remove(jaw, waterBeads)
        waterBeads.dispose()
        waterBeads.geometry.dispose()
        waterBeads.material.dispose()
        ui.endCatch()
        sim.reset()
        return false
      }
      if (last !== time) ui.showCatch(landing.ready)
      Object.assign(landing, landingPose(time))
      if (returning) landing.reach = smoothstep(time, 0.32, 0.85)
      landing.openHand = returning
        ? smoothstep(1.24 - time, 0, 0.39)
        : landing.hold * (1 - smoothstep(time, 1.42, 1.75))
      landing.lower = returning
        ? (rail ? 0.57 : 1) * smoothstep(time, 0.19, 0.89) * (1 - smoothstep(time, 1.28, 2.31))
        : 0
      return true
    },
    update(camera, t) {
      const { lift, approach, close } = landing
      const feet = player.root.position.y
      player.jaw.getWorldPosition(hand)
      const emerge = smoothstep(time, 0.32, 1.12)
      jaw.position.set(water.x, lerp(-0.09, Math.max(length + 0.13, feet + 1), emerge), water.z)
      if (returning) {
        const drop = smoothstep(1.17 - time, 0, 0.63)
        const point = rail || water
        jaw.position.set(point.x, -0.09, point.z).lerp(hand, 1 - drop)
        jaw.position.y +=
          Math.max(0.035, rail ? 0 : water.distance - walked - 1) * 0.55 * drop * (1 - drop)
      } else {
        jaw.position.lerp(hand, approach)
        // Clear the dock or gunwale while drawing the line in.
        jaw.position.y += Math.sin(Math.PI * approach) * (0.12 + length * 0.28)
      }
      const turn = returning ? smoothstep(1.16 - time, 0, 0.65) : 1 - smoothstep(time, 0, 0.55)
      if (returning && time < 0.46) {
        const dive = 1 - time / 0.46
        jaw.position.x += Math.sin(landing.heading) * dive * 0.68
        jaw.position.z -= Math.cos(landing.heading) * dive * 0.68
        jaw.position.y -= dive * 0.33
      }
      const swing = (1 - lift) * 0.29 + 0.045
      jaw.rotation.set(
        swing * Math.cos(t * 4),
        -landing.heading +
          lerp(
            lerp(0.76, 1.89, approach) + 0.13 * Math.sin(t * 2.7),
            returning ? -Math.PI / 2 : Math.PI / 2,
            turn,
          ),
        lerp(-Math.PI / 2 + swing * Math.sin(t * 5), returning ? 0.26 : -0.19, turn),
        'YXZ',
      )
      animate(t, returning ? 1 - lift : (1 - lift) * 0.84)

      waterBeads.count = 0
      if (!returning && time > 0.48 && time < 2.22) {
        for (let i = 0; i < 16; i++) {
          const dt = time - 0.48 - i * 0.066
          if (dt < 0 || dt > 0.58) continue
          drop.position.copy(jaw.position)
          drop.position.y -= length * (0.54 + 0.44 * Math.abs(Math.sin(i))) + dt * dt * 4.9
          if (drop.position.y < 0) continue
          drop.position.x += Math.sin(18 * i) * 0.052 - dt * Math.sin(sim.yaw)
          drop.position.z += Math.cos(18 * i) * 0.052 + dt * Math.cos(sim.yaw)
          drop.scale.set(0.005, 0.009 + dt * 0.012, 0.005)
          drop.updateMatrix()
          waterBeads.setMatrixAt(waterBeads.count++, drop.matrix)
        }
        waterBeads.instanceMatrix.needsUpdate = true
      }
      // Move beside the line, then settle at eye height. Use local coordinates
      // so the same camera move works on different shores and boat headings.
      const side = smoothstep(time, 0, returning ? 0.34 : 1.08)
      const gap = rail && returning ? 0.84 : water.distance - walked
      const distance = lerp(
        returning
          ? 2.38 + 0.65 * (1 - smoothstep(time, 0.26, 0.65))
          : 2.17 + clamp(gap * 0.51, 0, 2.4) * (1 - approach),
        Math.max(0.565, length * 0.885 + 0.325) * zoom,
        close,
      )
      const width =
        Math.max(1, 1.17 / camera.aspect) * (1 + 0.34 * close * clamp(1.15 - camera.aspect))
      const azimuth = lerp(returning ? 0.39 : 0.24, 0.22 + angle, close)
      // Track outside the end posts so that the dock cannot hide the water entry.
      const shore = returning ? 1 - smoothstep(time, 0.52, 1.54) : 0
      const center =
        lerp(-0.47 * gap, lerp(-0.84, -0.372, close), approach) - shore * (gap * 0.43 + 0.15)
      const shoulder = boat?.userData?.seated ? 0.83 + (boat.userData.spec.seatRise || 0) : 1.62
      const y = Math.max(feet + shoulder - length * 0.255, length * 0.57)
      eye.set(
        distance * width * Math.cos(azimuth),
        lerp(Math.max(1.23, feet + 1.72) - shore * 0.93, y + tilt - 0.082, close) - feet,
        center - distance * width * Math.sin(azimuth),
      )
      player.root.localToWorld(eye)
      eye.y = Math.max(eye.y, 0.1, height(eye.x, eye.z) + 0.22)
      camera.getWorldDirection(look).multiplyScalar(3.3).add(camera.position)
      target.copy(jaw.position)
      target.y -= length * 0.34
      target.y = Math.max(target.y, 0.09 + Math.max(0, feet) * 0.42)
      if (!returning) {
        target.x = lerp(target.x, player.root.position.x, 0.31 * (1 - approach))
        target.z = lerp(target.z, player.root.position.z, 0.31 * (1 - approach))
      }
      target.y +=
        (returning ? 0.68 * (0.64 + 0.36 * approach) : 0.35 + 0.08 * approach) * (1 - close)
      const portrait = smoothstep(1.1 - camera.aspect, 0, 0.65)
      const framing = clamp((0.35 - length) * 1.2) + (1 - Math.min(1, zoom))
      face.set(-0.055, y - feet - 0.08 * portrait, -0.368 - 0.28 * framing + 0.068 * portrait)
      player.root.localToWorld(face)
      // Lift the portrait composition above the bottom captions, and
      // bring the eye up the line as the fish clears the surface.
      target.lerp(face, close)
      target.y -= portrait * 0.26 * close
      if (!returning) target.y += 0.51 * (1 - approach)
      camera.position.lerp(eye, side)
      camera.lookAt(look.lerp(target, side))
      return jaw.position
    },
  }
  return landing
}
