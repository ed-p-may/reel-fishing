import { shoals } from './shoals.js'
import { Runner, strideLength } from './motion.js'
import { beachStart, rampStart } from './access.js'
import { obstructed } from './sites.js'
import { tackle } from './lures.js'
import { anatomy, animatedFish } from './fish.js'
import { landFish } from './landing.js'
import { lakeMarkers } from './lessons.js'
import { contourLabels } from './profile.js'
import { Swimmer, immersion, jumpTarget } from './swimming.js'
import { canSail } from './fleet.js'
import * as T from 'three'
import { start, offset, height, pier, clamp, gis } from './lake.js'
import { Fishing } from './fishing.js'
import { interfaceUI } from './ui.js'
import { lakeSounds } from './soundscape.js'
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const messages = {
  miss: 'It slipped away',
  hook: 'Hook set',
  snap: 'The line broke',
  land: 'Aim toward open water',
  lost: 'The fish got away',
  return: 'Line in',
}
export function play(scene, camera, renderer, player, fleet, sky, weather, discoveries) {
  let landing,
    run = 0,
    sprint = 0,
    pace = 0,
    craftView = 0,
    castView = 0,
    fightView = 0,
    fastForward = false,
    lastForward = -Infinity,
    stickRun = false,
    stickSprint = false
  let transfer,
    viewLift = 0,
    orbit = 0,
    runner = new Runner(),
    swimmer = new Swimmer()
  let pos = offset(start, 7),
    yaw = start.yaw,
    pitch = 0.15,
    zoom = 3.32,
    ride = null,
    stride = 0,
    feet = 0.52,
    drag
  const keys = new Set(),
    audio = lakeSounds()
  const swim = shoals(scene)
  const tackleBox = tackle(renderer, scene)
  let hooked
  const sim = new Fishing(weather, (name) => {
    audio.cue(name, sim)
    if (name === 'splash' || name === 'bite') sky.splash(sim.point.x, sim.point.z)
    if (name === 'snap') {
      sim.snap = 1
      sky.splash(sim.point.x, sim.point.z)
    }
    if (name === 'hook') {
      hooked = animatedFish(anatomy(sim.fish.id, sim.length))
      hooked.fish.scale.setScalar(sim.length * 0.0254)
      scene.add(hooked.fish)
    }
    if (name === 'catch') {
      clearMotion()
      worldFocus()
      sim.lift = 0
      sim.reel = false
      landing = landFish(scene, sim, pos, player, ui, sky, hooked, ride, audio.fishSplash)
      hooked = null
    }
    if (messages[name]) ui.notice(messages[name])
  })
  const ui = interfaceUI(sim, weather, fleet, audio.toggle, tackleBox)
  let forward = 0,
    sideways = 0,
    facing = 0,
    activeRig
  function clearMotion() {
    forward = sideways = facing = 0
    keys.clear()
    fastForward = stickRun = stickSprint = false
    lastForward = -Infinity
    drag = null
  }
  document.getElementById('letGo').onclick = () => {
    landing?.release()
    worldFocus()
  }
  renderer.domElement.tabIndex = -1
  document.getElementById('hud').addEventListener('click', (e) => {
    if (e.detail > 0 && !ui.paused) worldFocus()
  })
  function worldFocus() {
    renderer.domElement.focus({ preventScroll: true })
  }
  const labels = contourLabels(camera)
  const showNotes = lakeMarkers(camera, spot => ui.open('lesson', spot))
  ui.home = (restart = false, location = 'dock') => {
    transfer = null
    if (restart) {
      swimmer = new Swimmer()
      runner = new Runner()
    }
    swimmer.tick(0, 0)
    clearMotion()
    if (ride) {
      ride = null
    }
    sim.snap = 0
    sim.reset()
    const target = location === 'beach' ? beachStart : location === 'ramp' ? rampStart : null
    pos = target ? { x: target.x, z: target.z } : offset(start, 7)
    yaw = target?.yaw ?? start.yaw
    feet = target ? height(pos.x, pos.z) : 0.52
    orbit = 0
    viewLift = 0
    craftView = 0
    pitch = 0.15
    zoom = 3.32
    if (target) ui.notice('Walk down to the water to cast')
    if (!target && !nearest()) {
      const m = fleet[0],
        p = offset(start, 8, 2.7)
      m.position.set(p.x, 0, p.z)
      m.rotation.y = -yaw
      m.userData.mooring.visible = false
    }
  }
  const line = new T.Line(
    new T.BufferGeometry().setFromPoints(Array.from({ length: 69 }, () => new T.Vector3())),
    new T.LineBasicMaterial({ color: 0xfff9e5, transparent: true, opacity: 0.76 }),
  )
  line.frustumCulled = false
  line.renderOrder = -1 // Draw the submerged portion before the transparent lake.
  const float = new T.Mesh(
    new T.SphereGeometry(0.058, 16, 12),
    new T.MeshBasicMaterial({ color: 0xff763d, transparent: true }),
  )
  const clearance = new T.Line(
    new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, -1, 0)]),
    new T.LineDashedMaterial({
      color: 0xffda91,
      dashSize: 0.17,
      gapSize: 0.13,
      transparent: true,
      opacity: 0.82,
    }),
  )
  clearance.computeLineDistances()
  clearance.renderOrder = -1
  scene.add(line, float, clearance)
  function nearest() {
    if (swimmer.depth) return
    let nearestBoat,
      reach = 4.35
    for (const boat of fleet) {
      const d = distance(boat.position, pos)
      if (d < reach) {
        nearestBoat = boat
        reach = d
      }
    }
    return nearestBoat
  }
  function shore() {
    for (let l = 1.2; l <= 5; l += 0.55)
      for (let j = 0; j < 28; j++) {
        const p = offset(pos, l, 0, yaw + j * 0.2244)
        if (pier(p.x, p.z) || (height(p.x, p.z) > 0.03 && !obstructed(p.x, p.z))) return p
      }
  }
  function boatHint() {
    if (transfer || runner.resting) return ''
    if (discoveries.near(pos, swimmer)) return 'Open chest'
    if (ride) return shore() ? 'Step ashore' : ''
    const boat = nearest()
    return boat ? (swimmer.water ? 'Climb into ' : 'Board ') + boat.userData.spec.name : ''
  }
  function jump() {
    if (!ride || transfer || sim.state !== 'idle') return
    const to = jumpTarget(ride, fleet)
    if (!to) return ui.notice('Move into open water first')
    ui.notice('')
    transfer = { from: pos, to, fromY: feet, toY: 0, departing: ride, jump: true, progress: 0 }
    ride = null
  }
  function switchBoat() {
    if (transfer || runner.resting) return
    if (discoveries.open(pos, swimmer)) return
    if (swimmer.depth) return ui.notice('Surface first to board')
    if (sim.state !== 'idle') {
      ui.notice('Bring in your line first')
      return
    }
    if (ride) {
      const land = shore()
      if (!land) {
        ui.notice('Move closer to shore')
        return
      }
      transfer = { from: pos, to: land, fromY: feet, toY: floorAt(land.x, land.z), departing: ride, progress: 0 }
      ride = null
    } else {
      const boat = nearest()
      if (!boat) return ui.notice('Stand beside a boat to board')
      const to = { x: boat.position.x, z: boat.position.z }
      transfer = { from: pos, to, boat, fromY: feet, toY: boat.userData.spec.deck, progress: 0 }
    }
  }
  function toggleSeat() {
    if (!ride?.userData.spec.adjustable || sim.state !== 'idle' || ui.paused) return
    ride.userData.seated = !ride.userData.seated
    worldFocus()
  }
  document.getElementById('stance').onclick = toggleSeat
  function press() {
    if (!ui.paused && !swimmer.swimming && !transfer && !runner.resting) sim.press()
  }
  function release() {
    sim.release(pos, yaw, ride?.userData)
  }
  const cast = document.getElementById('cast')
  cast.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return
    cast.setPointerCapture(e.pointerId)
    press()
  }
  cast.onpointerup = (e) => {
    if (e.isPrimary && e.button === 0) release()
  }
  cast.onlostpointercapture = cast.onpointercancel = () => {
    if (sim.state === 'charge') sim.reset()
    sim.reel = false
  }
  cast.onclick = (e) => {
    if (e.detail === 0) {
      press()
      release()
    }
  }
  document.getElementById('jump').onclick = jump
  document.getElementById('boat').onclick = switchBoat
  let closeLook = false, autoView = 0
  const mask = document.getElementById('mask')
  mask.onclick = () => {
    if (!ui.paused && !mask.hidden) closeLook = !closeLook
  }
  document.getElementById('cancel').onclick = () => sim.reset()
  const stick = document.getElementById('stick'),
    liftButton = document.getElementById('lift')
  liftButton.onpointerdown = (e) => {
    liftButton.setPointerCapture(e.pointerId)
    keys.add('KeyF')
  }
  liftButton.onlostpointercapture = () => keys.delete('KeyF')
  const steer = (x, z) => {
    for (const [k, value] of Object.entries({ KeyW: -z, KeyS: z, KeyD: x, KeyA: -x })) {
      if (value > 9) keys.add(k)
      else keys.delete(k)
    }
    const distance = Math.hypot(x, z)
    stickRun = distance > 30
    stickSprint = distance > 52
    stick.firstChild.style.transform =
      'translate(' + clamp(x, -22, 22) + 'px,' + clamp(z, -22, 22) + 'px)'
  }
  stick.onpointerdown = (e) => {
    stick.setPointerCapture(e.pointerId)
    stick.onpointermove(e)
  }
  stick.onpointermove = (e) => {
    if (!stick.hasPointerCapture(e.pointerId)) return
    const rect = stick.getBoundingClientRect()
    steer(e.clientX - rect.left - rect.width / 2, e.clientY - rect.top - rect.height / 2)
  }
  stick.onlostpointercapture = () => steer(0, 0)
  const world = renderer.domElement
  world.onpointerdown = (e) => {
    drag = [e.clientX, e.clientY, e.buttons === 2]
    world.setPointerCapture(e.pointerId)
  }
  world.onpointermove = (e) => {
    if (!drag || ui.paused) return
    if (landing) {
      landing.orbit(e.clientX - drag[0], e.clientY - drag[1])
      drag = [e.clientX, e.clientY, drag[2]]
      return
    }
    if (drag[2]) orbit += (e.clientX - drag[0]) * 0.004
    else yaw += (e.clientX - drag[0]) * 0.004
    pitch = clamp(pitch + (e.clientY - drag[1]) * 0.003, -1.38, 0.85)
    drag = [e.clientX, e.clientY, e.buttons === 2]
  }
  world.oncontextmenu = (e) => e.preventDefault()
  world.onlostpointercapture = () => {
    drag = null
  }
  world.onwheel = (e) => {
    if (landing) return landing.zoomBy(e.deltaY)
    zoom = clamp(zoom + e.deltaY * 0.004, 2.25, 6.8)
  }
  addEventListener('keydown', (e) => {
    const k = e.code
    if (ui.paused && e.target instanceof HTMLInputElement) return
    if (
      k === 'KeyV' &&
      !e.repeat &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      (!ui.paused || landing)
    )
      player.toggleHat()
    if (landing) {
      // Includes auto-repeat and Space on the focused Release button.
      if (k === 'Space') e.preventDefault()
      if (k === 'KeyE' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) landing.release()
      return
    }
    if (e.metaKey || e.ctrlKey) return
    // Accept Option before or after W without swallowing unrelated shortcuts.
    if (e.altKey) {
      const moving = ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(k)
      const steering = keys.has('KeyW') && k.startsWith('Arrow')
      if (!moving && !steering && !k.startsWith('Alt') && !k.startsWith('Shift')) return
      if (!ui.paused) e.preventDefault()
    }
    // A held Space repeats on the last clicked button even after a dialog closes.
    if (k === 'Space' && !ui.paused) {
      if (e.target instanceof HTMLButtonElement && !keys.has(k)) return
      e.preventDefault()
    }
    if (e.repeat) return
    if (ui.paused) {
      if (k === 'KeyI') ui.open('reference')
      else if (['KeyT', 'KeyG', 'KeyM', 'KeyL', 'Slash'].includes(k)) ui.close()
      return
    }
    if (k === 'Space') worldFocus()
    if (k === 'KeyW' && !ride && !swimmer.water && sim.state === 'idle') {
      fastForward = e.timeStamp - lastForward < 320
      lastForward = e.timeStamp
    }
    keys.add(k)
    if (k === 'Space') press()
    if (k === 'Escape') {
      sim.reset()
      document.getElementById('hud').hidden = false
    }
    if (k === 'KeyE') switchBoat()
    if (k === 'KeyJ') jump()
    if (k === 'KeyX') mask.click()
    if (k === 'KeyC') toggleSeat()
    if (k === 'KeyR') document.getElementById('action').click()
    if (k === 'KeyB') document.getElementById('topo').click()
    if (k === 'KeyH') {
      const hud = document.getElementById('hud')
      hud.hidden = !hud.hidden
    }
    const name = { KeyM: 'chart', KeyT: 'tackle', KeyG: 'guide', KeyI: 'reference', KeyL: 'log', Slash: 'help' }[k]
    if (name) ui.open(name)
  })
  addEventListener('keyup', (e) => {
    if (e.code === 'KeyW') fastForward = false
    if (landing && e.code === 'Space') {
      e.preventDefault()
      return
    }
    const gameplayKey = keys.delete(e.code)
    if (gameplayKey && e.code.startsWith('Alt')) e.preventDefault()
    if (gameplayKey && e.code === 'Space' && !ui.paused) {
      e.preventDefault()
      release()
    }
  })
  addEventListener('blur', () => {
    clearMotion()
    cast.onpointercancel()
  })
  function floorAt(x, z) {
    const ground = height(x, z)
    return pier(x, z) ? Math.max(0.52, ground) : ground
  }
  function footLevel(right, z) {
    const p = offset(pos, -z, right, yaw - facing)
    return clamp(floorAt(p.x, p.z) - feet, -0.14, 0.14)
  }
  const held = (k) => +keys.has(k)
  function move(dt) {
    yaw += (held('ArrowRight') - held('ArrowLeft')) * dt * 1.52
    pitch = clamp(pitch + (held('ArrowDown') - held('ArrowUp')) * dt * 0.62, -1.38, 0.85)
    if (sim.state !== 'idle' || runner.resting || swimmer.rising) {
      forward = sideways = 0
      return
    }
    const x = held('KeyD') - held('KeyA'),
      f = held('KeyW') - held('KeyS')
    const boost = !!(held('ShiftLeft') || held('ShiftRight') || stickRun)
    const running = !ride && !swimmer.water && (boost || fastForward)
    const sprinting =
      !ride && !swimmer.water && f > 0 && !!(held('AltLeft') || held('AltRight') || stickSprint)
    const spec = ride?.userData.spec
    const target = spec
      ? boost ? spec.boost : spec.speed
      : swimmer.speed(running, sprinting) / Math.max(1, Math.hypot(f, x))
    if (ride) {
      yaw += x * dt * spec.turn
      if (canSail(pos, yaw, ride, fleet, weather.month)) ride.rotation.y = -yaw
      else yaw = -ride.rotation.y
      sideways = 0
    }
    const response = !ride ? 11 : spec.boost > 6 ? 2.3 : 6
    forward = T.MathUtils.damp(forward, f * target, f ? response : 19, dt)
    sideways = T.MathUtils.damp(sideways, ride ? 0 : x * target, x ? response : 19, dt)
    if (ride) {
      ride.userData.heel = -x * clamp(forward / 16, -1, 1) * 0.095
    }
    const speed = Math.hypot(forward, sideways)
    const input = { travel: f, turn: x, boost: boost && !!f, sprinting }
    if (speed < 0.025 || !dt) return input
    const angle = forward > 0 ? swimmer.angle(pitch) : 0
    const heading = swimmer.swimming ? yaw + orbit : yaw
    const n = Math.ceil((speed * dt) / 0.22)
    for (let i = 0; i < n; i++) {
      const p = offset(pos, (forward * Math.cos(angle) * dt) / n, (sideways * dt) / n, heading)
      if (swimmer.depth && (pier(p.x, p.z) || discoveries.blocked(p, swimmer.depth))) break
      if (Math.abs(p.x) > 1380 || Math.abs(p.z) > 1390) break
      if (ride) {
        if (!canSail(p, yaw, ride, fleet, weather.month)) {
          forward = 0
          break
        }
        ride.position.set(p.x, ride.position.y, p.z)
      } else if (
        !pier(p.x, p.z) &&
        (obstructed(p.x, p.z) ||
          gis.houses.some(([x, z, w, l, a]) => {
            const dx = p.x - x,
              dz = p.z - z
            return (
              Math.abs(dx) < 100 &&
              Math.abs(dz) < 100 &&
              Math.abs(dx * Math.cos(a) + dz * Math.sin(a)) < w / 2 + 0.2 &&
              Math.abs(dz * Math.cos(a) - dx * Math.sin(a)) < l / 2 + 0.2
            )
          }))
      )
        break
      pos = p
    }
    return input
  }
  const tip = new T.Vector3()
  const end = new T.Vector3(),
    anchor = new T.Vector3()
  function bladeWash(i, point, amount) {
    sky.bladeWash(i, point, amount)
    audio.blade(i, point, amount)
  }
  let wakeAt = 0
  function drawLine(t) {
    const { state, lure, reel, point, snap } = sim
    const taut = state === 'bite' || state === 'fight'
    const flight = state === 'flight'
    const slack = state === 'idle' || state === 'charge'
    clearance.visible = float.visible = false
    tackleBox.show()
    if (hooked && state !== 'fight') {
      hooked.dispose()
      hooked = null
    }
    line.visible = !swimmer.swimming && !transfer && !(activeRig?.pose.driving >= 0.25)
    if (!line.visible) return
    player.tip.getWorldPosition(tip)
    line.material.color.setHex(snap ? 0xffdec5 : taut ? 0xffebae : 0xfafff6)
    line.material.opacity = taut || snap ? 0.96 : 0.74
    if (slack) {
      if (snap) {
        // Tension releases at the broken end first, then travels back up the blank.
        end.set(point.x, 0, point.z).lerp(tip, 1 - 0.82 * snap ** 4)
        end.y += Math.sin(snap * Math.PI) * 0.63 - 0.52 * (1 - snap)
        connectLine(end, 0.18 + snap * 0.46, Math.sin(snap * 14) * snap * 0.35)
      } else {
        end.copy(tip)
        end.y -= 0.58 - 0.42 * pace
        end.x += 0.046 * Math.cos(t * 3.7) + 0.085 * pace * Math.sin(stride)
        end.z += 0.061 * Math.sin(t * 3.6)
        tackleBox.show(lure, t, end, yaw, 0.2 * Math.sin(t * 4), -1.55 + Math.sin(t * 3.7) * 0.12)
        connectLine(end, 0.006)
      }
      return
    }
    if (flight) {
      const p = sim.progress
      end.set(point.x, 0, point.z)
      // Pay out from the moving guide, without jumping to the player's feet.
      const k = 1 - p
      end.x += (tip.x - pos.x) * k
      end.z += (tip.z - pos.z) * k
      end.y = (tip.y - 0.58) * k + Math.sin(p * Math.PI) * (2.6 + sim.range * 0.055)
      tackleBox.show(lure, t, end, sim.yaw, t * 13, p * 4 - 1.55, 1 + 1.7 * p)
      connectLine(end, 0.4 * Math.sin(p * Math.PI), 0.052 * Math.sin(2 * p * Math.PI))
      return
    }
    const reach = sim.range,
      swim = Math.sin(t * 6.4)
    end.set(point.x, -0.3048 * sim.z, point.z)
    if (hooked) {
      const m = hooked.fish
      // Mount the mouth at the line end, with the tail trailing away from Lincoln.
      m.rotation.set(0.15 * swim, -sim.yaw + Math.PI / 2 + 0.35 * swim, -0.19 + 0.11 * swim, 'YZX')
      m.position
        .set(0.5, -hooked.form.lip, 0)
        .multiplyScalar(m.scale.x)
        .applyQuaternion(m.quaternion)
        .add(end)
      hooked.animate(t, sim.surge ? 1 : 0.55)
    } else {
      const pulse = sim.lift,
        fall = !reel && sim.z < sim.bed
      const wag = Math.sin(t * (reel ? 15 : 5))
      const roll = lure === 0 ? (fall ? 1 : 0.59) * wag : lure === 1 ? 0.56 * wag : 0.16 * wag
      const pitch =
        lure === 1 && reel
          ? 0.33
          : lure === 3
            ? -0.7 + pulse
            : lure === 5
              ? -0.46 + pulse
              : fall
                ? 0.28 * wag
                : -0.09
      tackleBox.show(lure, t, end, sim.yaw + wag * (lure === 2 ? 0.33 : 0.12) + pulse, roll, pitch)
    }
    if (t >= wakeAt && ((taut && sim.z < 3.7) || (reel && sim.z < 0.16))) {
      sky.splash(point.x, point.z, taut ? 1.12 : 0.2)
      wakeAt = t + (taut ? 0.42 : 0.38)
    }
    const sag = taut ? 0.015 : reel ? 0.075 : Math.min(0.38, reach * 0.04)
    // A small sight marker sits on the line at the water, or on the lure in survey view.
    // Intersect the same sagging parabola as connectLine, keeping the
    // wake and marker together even with a long slack retrieve.
    const dy = tip.y - end.y + 4 * sag
    const entry = clamp(
      (2 * tip.y) / Math.max(0.001, dy + Math.sqrt(Math.max(0, dy * dy - 16 * sag * tip.y))),
      0.02,
      1,
    )
    anchor.lerpVectors(tip, end, entry)
    const bite = state === 'bite'
    const strike = bite ? Math.sin(sim.elapsed * 17) : 0
    anchor.y = bite ? 0.033 + 0.14 * strike : 0.032 + 0.016 * swim
    if (!ui.topo) sky.lineWake(anchor.x, anchor.z, bite ? 1.47 : taut ? 1.27 : reel ? 0.53 : 0.18)
    float.visible = true
    float.material.opacity = ui.topo || bite ? 1 : taut ? 0.86 : 0.64
    float.material.color.setHex(bite ? 0xffb629 : taut ? 0x95ffd2 : ui.topo ? 0xffd26e : 0xf7ca78)
    float.scale.setScalar(
      Math.max(0.68, reach * (ui.topo ? 0.09 : 0.052)) * (bite ? 1.8 + 0.39 * strike : 1),
    )
    float.position.copy(ui.topo ? end : anchor)
    clearance.visible = ui.topo && sim.bed - sim.z > 0.15
    if (clearance.visible) {
      clearance.position.copy(end)
      clearance.material.scale = clearance.scale.y = (sim.bed - sim.z) * 0.3048
    }
    connectLine(end, sag, taut ? 0.023 * swim : 0)
  }
  function connectLine(end, sag, whip = 0) {
    const a = line.geometry.attributes.position
    for (let i = 0; i < a.count; i++) {
      const f = i / (a.count - 1)
      a.setXYZ(
        i,
        tip.x +
          (end.x - tip.x) * f +
          Math.sin(Math.PI * f * (2.2 + 1.8 * f)) * (0.3 + 0.7 * f) * whip * Math.cos(yaw),
        tip.y + (end.y - tip.y) * f - 4 * f * (1 - f) * sag,
        tip.z +
          (end.z - tip.z) * f +
          Math.sin(Math.PI * f * (2.2 + 1.8 * f)) * (0.3 + 0.7 * f) * whip * Math.sin(yaw),
      )
    }
    a.needsUpdate = true
  }
  return {
    weather: ui.weather,
    environment: audio.environment,
    update(dt, t) {
      audio.pause(ui.paused)
      if (ui.paused) {
        clearMotion()
        return
      }
      if (activeRig !== ride?.userData.rig) forward = sideways = facing = pace = run = sprint = 0
      const oldRange = sim.range
      const old = pos
      const motion = transfer || landing ? null : move(dt)
      const travelled = distance(old, pos)
      if (!motion || (!travelled && dt)) forward = sideways = 0
      const onFoot = !!(travelled && !ride && !swimmer.swimming)
      const speed = dt ? travelled / dt : 0
      const dryLand = onFoot && !swimmer.water && !immersion(pos, ride)
      runner.tick(dt, !!(dryLand && motion?.sprinting))
      const walking = swimmer.speed(false)
      const jogging = swimmer.speed(true)
      const running = dryLand ? clamp((speed - walking) / (jogging - walking)) : 0
      const full = dryLand ? clamp((speed - jogging) / (swimmer.speed(true, true) - jogging)) : 0
      run = T.MathUtils.damp(run, running, 13, dt)
      sprint = T.MathUtils.damp(sprint, full, 13, dt)
      pace = T.MathUtils.damp(pace, ride ? 0 : clamp(speed / Math.max(0.1, Math.min(walking, 1.7))), 17, dt)
      if (onFoot) stride += (travelled * 2 * Math.PI) / strideLength(run, swimmer.water, sprint)
      // Hold the last foot heading when coming to rest. Ease back to
      // the aim direction on casting, boarding or entering a swim.
      const angle = travelled && !ride && !transfer && !landing
        ? -Math.atan2(sideways, forward)
        : sim.state === 'idle' && !transfer && !ride && !swimmer.swimming
          ? facing
          : 0
      const delta = angle - facing
      facing += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 14))
      facing = Math.atan2(Math.sin(facing), Math.cos(facing))
      const walk = Math.sin(stride) * pace
      let jumping = false,
        arc = 0
      if (transfer) {
        const { from, to, boat } = transfer
        const { departing, jump, fromY, toY } = transfer
        const spec = (boat || departing).userData.spec
        const duration = jump ? 0.64 : 0.55 + spec.beam * 0.16 + (swimmer.swimming ? 0.18 : 0)
        const u = (transfer.progress = clamp(transfer.progress + dt / duration))
        const f = T.MathUtils.smoothstep(u, departing?.userData.seated ? 0.23 : 0, 1)
        pos = { x: from.x + (to.x - from.x) * f, z: from.z + (to.z - from.z) * f }
        arc = T.MathUtils.lerp(fromY, toY, f) + (jump ? 0.46 : 0.13 + spec.deck * 0.16) * Math.sin(f * Math.PI)
        if (u === 1) {
          ride = boat || null
          if (ride) {
            yaw = -ride.rotation.y
            ride.userData.mooring.visible = false
            ui.notice(spec.name + ' · ' + spec.drive + (ride.userData.seated ? ' · Seated cast' : ' · Standing cast'))
          } else jumping = jump
          transfer = null
        }
      }
      const prior = swimmer.swimming
      const previousDepth = swimmer.depth
      if (!transfer) {
        swimmer.tick(dt, immersion(pos, ride), forward, pitch, Math.hypot(forward, sideways))
        if (swimmer.depth) discoveries.constrain(pos, swimmer, previousDepth, dt)
        if (swimmer.rising) pitch = T.MathUtils.damp(pitch, 0.15, 6, dt)
        if (previousDepth && !swimmer.depth && swimmer.recovering) pitch = 0.15
      }
      if (jumping || (swimmer.swimming && !prior)) {
        sky.splash(pos.x, pos.z)
        audio.swim('entry')
      }
      if (swimmer.swimming && !prior) sim.reset()
      if (swimmer.stamina <= 0) {
        ui.gameOver()
        return
      }
      const swimYaw = yaw + orbit - facing
      sky.wake(
        pos,
        swimmer.swimming ? swimYaw : yaw,
        dt && (ride || swimmer.water) ? distance(pos, old) / (dt * (ride ? 5 : 1.5)) : 0,
        ride?.userData.spec,
        swimmer.swimming && !transfer,
      )
      sim.snap = sim.state === 'idle' ? Math.max(0, (sim.snap || 0) - dt / 0.72) : 0
      if (swimmer.water && !swimmer.swimming && pace > 0.35 && !transfer && t > wakeAt) {
        const p = offset(pos, 0.36, 0.14 * Math.sign(Math.sin(stride)), yaw)
        sky.splash(p.x, p.z, 0.37)
        wakeAt = t + 0.57
      }
      const submerged = swimmer.depth > 0.38
      if ((previousDepth > 0.38) !== submerged) {
        sky.splash(pos.x, pos.z, submerged ? 0.67 : 0.93)
        audio.swim(submerged ? 'dive' : 'surface')
      }
      if (!transfer && swimmer.beat && swimmer.effort > 0.3) audio.swim(swimmer.beat, submerged)
      audio.underwater(submerged)
      sim.tick(dt, pos, held('KeyF'))
      sim.reeling = sim.reel && (sim.state === 'fish' || sim.state === 'fight')
      if (landing && !landing.advance(dt)) {
        worldFocus()
        landing = null
      }
      swim(sim.population, pos, ui.topo && !landing, swimmer.depth)
      sky.topo(ui.topo && !landing, sim.population.lake.plume)
      sky.lineWake()
      const y = transfer
        ? arc
        : ride
          ? ride.userData.spec.deck + ride.position.y
          : swimmer.swimming
            ? -swimmer.depth
            : floorAt(pos.x, pos.z)
      feet = ride || transfer || swimmer.swimming || prior ? y : feet + (y - feet) * clamp(dt * 15)
      if (landing?.step) {
        const next = offset(pos, landing.step, 0, sim.yaw)
        stride += landing.step * 3.75
        pos = next
      }
      audio.steps(pos, stride, run, sprint, swimmer.water, (onFoot || landing?.step) && !swimmer.swimming)
      const stance = landing?.shift ? offset(pos, landing.shift, 0, landing.heading) : pos
      player.root.position.set(stance.x, feet, stance.z)

      player.root.rotation.y = -(
        landing?.heading ?? (['idle', 'charge'].includes(sim.state) ? yaw : sim.yaw)
      )
      if (swimmer.swimming && !transfer) player.root.rotation.y = -yaw - orbit
      const lift = held('KeyF') && sim.state === 'fish'
      const cast =
        sim.state === 'charge'
          ? sim.charge
          : sim.state === 'flight'
            ? sim.charge * clamp(1 - sim.progress * 5)
            : 0
      const rig = (ride || transfer?.departing)?.userData.rig
      if (activeRig !== rig) {
        activeRig?.stow()
        activeRig = rig
      }
      sky.clearWash()
      const rowing = rig?.update(
        dt,
        !!ride && sim.state === 'idle' && !landing && !sim.snap,
        motion?.travel,
        motion?.turn,
        motion?.boost,
        bladeWash,
        !!transfer,
      )
      const seat = rowing?.seat || 0
      player.root.rotation.z = ride ? ride.rotation.z : 0
      const stepWeight = landing ? clamp(landing.step / (dt || 1)) : pace
      player.animate(
        t,
        landing ? Math.sin(stride) * stepWeight : walk,
        cast,
        lift ? 0.5 : sim.state === 'fight' ? 0.36 + 0.14 * Math.sin(t * 8) : sim.lift,
        swimmer,
        sim,
        dt,
        transfer,
        run,
        landing,
        stride,
        {
          facing,
          sprint,
          resting: runner.resting,
          pace: swimmer.swimming ? 0 : stepWeight,
          rowing,
          footLevel,
        },
      )
      if (!transfer) sky.stroke(player, swimmer, dt)
      sky.feet(
        player.shoes,
        feet,
        !seat && !transfer && !swimmer.water,
        yaw - facing,
        ride ? null : floorAt,
      )
      const narrow = clamp(1 - camera.aspect)
      const side =
        Math.min(1.05, camera.aspect * 0.72 + narrow * 0.87) *
        (0.15 + 0.85 * Math.max(0, Math.cos(orbit)))
      if (!drag?.[2]) orbit *= Math.exp(-8 * dt)
      viewLift = T.MathUtils.damp(viewLift, ui.topo ? 1 : 0, 6, dt)
      castView = T.MathUtils.damp(
        castView,
        sim.state === 'charge' ? sim.charge : sim.state === 'flight' ? 1 - sim.progress : 0,
        8,
        dt,
      )
      const craft = ride || transfer?.boat
      craftView = T.MathUtils.damp(craftView, craft ? craft.userData.spec.length : 0, 5, dt)
      const back =
        zoom +
        0.43 * craftView +
        0.47 * run +
        1.14 * sim.snap +
        narrow * 5.12 +
        viewLift * 3 +
        castView * 1.51
      // Ease across to a slight three-quarter angle so a taut line reads
      // against the water. Give the player immediate control when orbiting.
      const onLine = sim.state === 'bite' || sim.state === 'fight'
      fightView = T.MathUtils.damp(fightView, onLine && !ui.topo && !drag ? 1 : 0, 7, dt)
      const bearing = yaw + orbit - 0.39 * fightView * clamp(camera.aspect - 0.6)
      const reelSpeed = sim.reeling && dt ? Math.max(0, oldRange - sim.range) / dt : 0
      audio.update(dt, pos, bearing, sim, reelSpeed, ride?.userData, speed, motion)
      player.root.visible = true
      if (!swimmer.depth) closeLook = false
      let magnification = 1
      const viewName = closeLook ? 'Chase view' : 'Look closer'
      if (mask.textContent !== viewName) mask.textContent = viewName
      if (swimmer.swimming && !transfer) {
        // Pivot around the hips. Shorten the vertical boom near the waterline
        // so the camera follows through the surface even on a steep dive.
        const depth = swimmer.depth
        const follow = T.MathUtils.smoothstep(depth, 0, 0.95)
        // Below the closest comfortable boom length, use the rest of
        // the wheel travel to magnify the water beside Lincoln's shoulder.
        const inspect = (1 - T.MathUtils.smoothstep(zoom, 2.25, 2.95)) * follow
        const radius = Math.max(2.95, zoom) + narrow * 1.35
        const target = 0.05 - depth - 0.19 * follow
        const offsetAngle = swimmer.rising ? 0.22 : 0.16
        const elevation = Math.sin(pitch + offsetAngle) * radius
        const rise = T.MathUtils.lerp(
          Math.max(0.52, elevation),
          Math.min(depth - 0.05, elevation),
          follow,
        )
        const behind = Math.sqrt(Math.max(0.5, radius ** 2 - rise ** 2))
        const shoulder = Math.min(0.94, camera.aspect * 0.68, radius * 0.3) + 0.13 * inspect
        // Ease out of the raised contour view as the swimmer dives.
        const survey = viewLift * (1 - follow)
        const eye = offset(pos, -behind - survey * 3, shoulder, bearing)
        const look = offset(pos, survey * 3.7, shoulder, bearing)
        const eyeY = Math.max(height(eye.x, eye.z) + 0.36, target + rise + survey * 5.3)
        camera.position.set(eye.x, eyeY, eye.z)
        camera.lookAt(look.x, target, look.z)
        // Keep travel aligned with the view, with Lincoln below the center
        // of the frame. Limit the correction at the bed and waterline.
        const elevationAngle = Math.atan2(camera.position.y - target, behind)
        const aim = clamp(elevationAngle - pitch, -0.12, offsetAngle)
        if (swimmer.rising) camera.rotateX(0.14 * narrow * follow)
        else camera.rotateX(aim * follow * clamp(1 - Math.abs(swimmer.tilt - pitch)))
        // Switch to an unobstructed eye-level view in tight spaces.
        autoView = discoveries.obscured(pos, target, camera.position) ? 0.28 : Math.max(0, autoView - dt)
        mask.hidden = depth < 0.57 || autoView > 0
        if (depth >= 0.57 && (closeLook || autoView)) {
          player.root.visible = false
          camera.position.set(pos.x, -depth, pos.z)
          camera.rotation.set(-pitch, -bearing, 0, 'YXZ')
        } else magnification += inspect * 0.52
      } else {
        mask.hidden = true
        const eye = offset(pos, -back, side * (1 - 0.88 * seat) + viewLift * 0.8, bearing)
        const gaze = transfer?.boat && swimmer.swimming
          ? 0.44 + 1.4 * T.MathUtils.smoothstep(transfer.progress, 0.12, 0.92)
          : Math.max(0.44, feet + 1.475 - (0.65 - (rowing?.seatRise || 0)) * seat)
        const eyeY = Math.max(
          0.91,
          height(eye.x, eye.z) + 0.52,
          gaze + Math.tan(Math.max(-0.22, pitch)) * zoom + 0.21 * craftView + viewLift * 5.3,
        )
        camera.position.set(eye.x, eyeY, eye.z)
        const view = offset(eye, back + viewLift * 3.7, 0, bearing)
        camera.lookAt(
          view.x,
          gaze + 0.56 * sim.snap - 0.19 * run + castView * 0.71 - 1.15 * narrow,
          view.z,
        )
        // Beyond the usual fishing view, tilt in place instead of lowering the camera into the lake.
        if (pitch < -0.22) camera.rotateX(-0.22 - pitch)
      }
      if (camera.zoom !== magnification) {
        camera.zoom = magnification
        camera.updateProjectionMatrix()
      }
      discoveries.update(camera.position, dt)
      if (landing) {
        const mouth = landing.update(camera, t)
        tackleBox.show()
        float.visible = clearance.visible = false
        line.visible = landing.onLine
        player.tip.getWorldPosition(tip)
        connectLine(mouth, 0.024 + 0.125 * landing.lift)
        return landing.close
      }
      drawLine(t)
      labels(ui.topo)
      showNotes(ui.topo && sim.state === 'idle' && !swimmer.swimming && !transfer)
      ui.frame(pos, yaw, boatHint(), t, ride?.userData, swimmer, !!transfer, runner)
    },
  }
}
