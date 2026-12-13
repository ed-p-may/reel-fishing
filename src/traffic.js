import * as T from 'three'
import { buoyPoint, buoySeason } from './habitat.js'
import { visitor } from './models.js'

export function visitorsFor(w) {
  const daylight = w.altitude > 0.08
  const fair = daylight && !w.rain && !w.snow && !w.fog && w.wind < 18 && w.temp !== null
  const summer = buoySeason(w.month)
  const boats = []
  if (fair && w.month >= 4 && w.month <= 11 && w.temp >= 43) {
    boats.push('angler')
    if (w.temp >= 57 && w.month >= 5 && w.month <= 10) boats.push('kayak', 'cruiser')
    if (summer && w.temp >= 69 && w.wind < 11) boats.push('board')
  }
  return { boats, bathing: summer && fair && w.temp >= 72 && w.wind < 13, summer }
}

// Closed routes sampled against the depth grid. A loop keeps a visitor off land
// without steering them through the docks or the marked swim area.
export const routes = [
  [-200, -536, 225, 145],
  [-80, 115, 153, 545],
  [-191, 681, 121, 129],
  [319, -301, 162, 165],
  [-222, -460, 212, 245],
]
const speed = { angler: 1.1, kayak: 1.7, cruiser: 5.8, board: 1.05 }
const pick = (items) => items[Math.floor(Math.random() * items.length)]
function swimArea(scene) {
  const ropes = new T.Group(),
    bathers = new T.Group()
  scene.add(ropes, bathers)
  const ball = (parent, r, c) => {
    const m = new T.Mesh(new T.SphereGeometry(r, 12, 8), new T.MeshStandardMaterial({ color: c }))
    parent.add(m)
    return m
  }
  const line = []
  for (const [a, b, n] of [
    [[0, -9], [28, -9], 12],
    [[28, -9], [28, 9], 9],
    [[28, 9], [0, 9], 12],
  ]) {
    for (let j = 0; j <= n; j++) {
      const p = buoyPoint(a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n)
      const v = new T.Vector3(p.x, 0.06, p.z)
      if (j > 0) {
        const mid = line.at(-1).clone().lerp(v, 0.5)
        mid.y = -0.019
        line.push(mid)
      }
      line.push(v)
      ball(ropes, j === n ? 0.26 : 0.12, j % 2 ? 0xff7140 : 0xfff7e2).position.copy(v)
    }
  }
  ropes.add(
    new T.Line(
      new T.BufferGeometry().setFromPoints(line),
      new T.LineBasicMaterial({ color: 0xeedfc8 }),
    ),
  )
  const swimmers = [0x45bad8, 0xf47355, 0xffca56].map((color, i) => {
    const g = new T.Group()
    bathers.add(g)
    ball(g, 0.123, [0xbf8965, 0x814c38, 0xd69772][i]).position.y = 0.096
    const cap = ball(g, 0.129, color)
    cap.scale.y = 0.69
    cap.position.y = 0.172
    const back = ball(g, 0.18, 0x314650)
    back.scale.set(1.18, 0.75, 1.75)
    back.position.set(0, -0.069, 0.32)
    for (const side of [-1, 1]) {
      const lens = ball(g, 0.043, 0x19343f)
      lens.position.set(0.053 * side, 0.116, -0.1)
      lens.scale.y = 0.6
    }
    const arms = [-1, 1].map((s) => {
      const arm = ball(g, 0.06, 0xb78060)
      arm.scale.x = 3.4
      arm.position.x = s * 0.24
      return arm
    })
    return (t) => {
      const phase = t * 0.18 + i * 2.25
      const p = buoyPoint(12 + i * 6, 6 * Math.sin(phase))
      g.position.set(p.x, 0.016 * Math.sin(t * 4 + i), p.z)
      g.rotation.y = -0.64 + (Math.PI / 2) * Math.tanh(6 * Math.cos(phase))
      arms.forEach((arm, j) => {
        const a = 4 * t + j * Math.PI + i
        arm.position.y = 0.09 * Math.sin(a) - 0.04
        arm.position.z = 0.14 - 0.22 * Math.cos(a)
        arm.rotation.y = (j ? 1 : -1) * 1.3 * Math.cos(a)
        arm.rotation.z = (j ? 1 : -1) * 0.64 * Math.sin(a)
      })
    }
  })
  return (conditions, t) => {
    ropes.visible = conditions.summer
    bathers.visible = conditions.bathing
    if (bathers.visible) swimmers.forEach((f) => f(t))
  }
}
export function traffic(scene) {
  const cache = {},
    beach = swimArea(scene)
  let current = null,
    wait = 12 + Math.random() * 48
  return (w, dt, t, viewer) => {
    const conditions = visitorsFor(w)
    beach(conditions, t)
    if (current) {
      const {
        kind,
        model,
        route: [x, z, a, b],
        angle,
      } = current
      const dx = -a * Math.sin(angle),
        dz = b * Math.cos(angle)
      current.angle += (dt * speed[kind]) / Math.hypot(dx, dz)
      current.remaining -= dt
      model.hull.position.set(
        x + a * Math.cos(angle),
        0.023 * Math.sin(t * 2),
        z + b * Math.sin(angle),
      )
      model.hull.rotation.y = Math.atan2(-dx, -dz)
      model.stroke(t)
      if (
        !conditions.boats.includes(kind) ||
        (current.remaining <= 0 && model.hull.position.distanceTo(viewer) > 125)
      ) {
        model.hull.visible = false
        current = null
        wait = 50 + Math.random() * 145
      }
    } else if (conditions.boats.length && (wait -= dt) <= 0) {
      const kind = pick(conditions.boats),
        route = pick(routes)
      const angle = Math.random() * Math.PI * 2
      if (
        Math.hypot(
          route[0] + route[2] * Math.cos(angle) - viewer.x,
          route[1] + route[3] * Math.sin(angle) - viewer.z,
        ) < 120
      )
        return
      const model = (cache[kind] ??= visitor(scene, kind))
      model.hull.position.set(
        route[0] + route[2] * Math.cos(angle),
        0,
        route[1] + route[3] * Math.sin(angle),
      )
      model.hull.visible = true
      current = { kind, model, route, angle, remaining: 100 + Math.random() * 110 }
    }
    return current
  }
}
