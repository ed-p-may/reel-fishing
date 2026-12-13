import { station, water } from './water.js'
import { depth, offset } from './lake.js'
import { plants } from './habitat.js'

// Cross-section along the original casting bearing. Keep the axes fixed through the retrieve.
export function sounding(pos, yaw, range, month) {
  const samples = []
  let bottom = 0
  for (let i = 0; i <= 140; i++) {
    const p = offset(pos, (i * range) / 140, 0, yaw)
    const bed = depth(p.x, p.z)
    bottom = Math.max(bottom, bed)
    samples.push({ bed, cover: plants(p.x, p.z, month, bed) })
  }
  return { samples, range, limit: Math.max(5, Math.ceil(bottom / 5) * 5) }
}

export function profile(canvas, sim) {
  const c = canvas.getContext('2d')
  c.scale(2, 2)
  const x0 = 18,
    y0 = 51,
    width = 256,
    span = 90
  let section, previous
  return (enabled, pos) => {
    if (!enabled || !['fish', 'bite', 'fight'].includes(sim.state)) {
      canvas.hidden = true
      section = null
      return
    }
    canvas.hidden = false
    if (!section || section.range < sim.range) {
      section = sounding(pos, sim.yaw, sim.range * 1.1, sim.w.month)
      previous = null
    }
    const { range, samples, limit } = section
    const id = [sim.range, sim.z, sim.state, Math.floor(sim.population.time * 6)].join()
    if (id === previous) return
    previous = id
    const y = (d) => y0 + (span * d) / limit
    const label = (text, x, y, color, size = 12, align = 'left') => {
      c.fillStyle = color
      c.textAlign = align
      c.font = '500 ' + size + 'px system-ui'
      c.fillText(text, x, y)
    }
    function path(coords, stroke, w = 1, fill) {
      c.beginPath()
      for (const p of coords) c.lineTo(...p)
      if (fill) {
        c.fillStyle = fill
        c.fill()
      }
      if (stroke) {
        c.lineWidth = w
        c.strokeStyle = stroke
        c.stroke()
      }
    }
    c.clearRect(0, 0, 316, 182)
    const gold = '#ffda91',
      ink = '#edf8ed'
    label('Lure  ' + sim.z.toFixed(1) + ' ft', x0, 25, gold, 14)
    label('Bottom  ' + sim.bed.toFixed(1) + ' ft', 297, 25, ink, 14, 'right')
    const { x: east, z: south } = sim.point
    const lake = sim.population.lake
    const site = station(lake, east, south, sim.bed, plants(east, south, lake.month, sim.bed))
    const env = water(lake, site, sim.z)
    label('Est. ' + Math.round(env.temp * 1.8 + 32) + '°F  ·  O₂ ' + env.oxygen.toFixed(1) +
      ' mg/L' + (env.silt > 0.28 ? '  ·  Silty' : ''), x0, 40, env.oxygen < 3 ? '#ffac83' : '#b1d7de', 11)
    const grad = c.createLinearGradient(0, y0, 0, 148)
    grad.addColorStop(0, '#28787d')
    grad.addColorStop(1, '#113d49')
    c.fillStyle = grad
    c.fillRect(x0, y0, width, 99)
    for (let d = 0; d <= limit; d += limit > 25 ? 10 : 5) {
      path(
        [
          [x0, y(d)],
          [x0 + width, y(d)],
        ],
        d ? '#c5ebf438' : '#92dadc',
      )
      label(d, x0 + width + 7, y(d) + 4, '#add0cf', 10)
    }
    const floor = samples.map((s, i) => [x0 + (width * i) / 140, y(s.bed)])
    path([...floor, [x0 + width, 150], [x0, 150]], null, 1, '#665a47')
    path(floor, '#d4b583', 1.2)
    samples.forEach(({ bed, cover }, i) => {
      if (cover < 0.15) return
      const [u, v] = floor[i]
      path(
        [
          [u, v],
          [u + Math.sin(i) * 2, v - Math.min(v - y0, cover * (12 + 5 * Math.sin(i * 7)))],
        ],
        '#a4c388',
        1.4,
      )
    })
    // A narrow slice through actual residents, with no species labels.
    const eastward = Math.sin(sim.yaw), southward = -Math.cos(sim.yaw)
    for (const fish of sim.population.near) {
      const dx = fish.x - pos.x, dz = fish.z - pos.z
      const along = dx * eastward + dz * southward
      if (along < 0 || along > range || Math.abs(dx * southward - dz * eastward) > 2) continue
      if (fish.feet >= samples[Math.round(140 * along / range)].bed) continue
      const u = x0 + width * along / range, v = y(fish.feet)
      path([[u - 2, v + 1], [u, v - 0.5], [u + 2, v + 1]], '#d3f3ef', 1.35)
    }
    const x = x0 + (width * sim.range) / range,
      yy = y(sim.z)
    const tip = [x0 + 12, y0 - 5]
    const entry = x0 + (x - x0) * Math.max(0.3, 1 - sim.z / (sim.z + 4))
    path([[x0, y0], tip], ink, 2)
    path([tip, [entry, y0], [x, yy]], ink, 1.4)
    c.setLineDash([3, 3])
    path(
      [
        [x, yy],
        [x, y(sim.bed)],
      ],
      gold,
    )
    c.setLineDash([])
    c.beginPath()
    c.arc(x, yy, 4.4, 0, Math.PI * 2)
    c.fillStyle = gold
    c.fill()
    c.lineWidth = 1.4
    c.strokeStyle = '#482c16'
    c.stroke()
    label(Math.round(sim.range / 0.3048) + ' ft out', x0, 170, ink)
    const clear = Math.max(0, sim.bed - sim.z)
    label(
      clear < 0.05 ? 'On bottom' : clear.toFixed(1) + ' ft above bottom',
      297,
      170,
      gold,
      12,
      'right',
    )
  }
}

// At a fixed offset from the center of view, find actual contour crossings.
// Projection keeps the labels on the bed at the survey elevation.
export function contourLabels(camera) {
  const nodes = []
  for (let i = 0; i < 5; i++) {
    const tag = document.createElement('span')
    tag.className = 'contour'
    document.getElementById('hud').append(tag)
    nodes.push(tag)
  }
  const dir = camera.position.clone(),
    point = dir.clone()
  return (enabled) => {
    let used = 0
    if (enabled) {
      camera.updateMatrixWorld()
      dir.set(0.44, 0, 0.5).unproject(camera).sub(camera.position)
      dir.y = 0
      dir.normalize()
      const sample = (l) => {
        point.copy(camera.position).addScaledVector(dir, l)
        return depth(point.x, point.z)
      }
      let previous = sample(4),
        last = Infinity
      for (let l = 5; l < 135 && used < nodes.length; l++) {
        const current = sample(l)
        if (Math.floor(previous / 5) !== Math.floor(current / 5)) {
          const level = 5 * Math.floor(Math.max(previous, current) / 5)
          const dist = l - 1 + (level - previous) / (current - previous)
          point.copy(camera.position).addScaledVector(dir, dist)
          point.y = -level * 0.3048
          point.project(camera)
          const y = ((1 - point.y) * innerHeight) / 2
          if (point.z < 1 && y > 110 && y < innerHeight - 160 && last - y > 25) {
            const tag = nodes[used++]
            tag.style.transform =
              'translate(' +
              Math.round(((point.x + 1) * innerWidth) / 2) +
              'px,' +
              Math.round(y) +
              'px) translate(-50%,-50%)'
            const label = level + '′'
            if (tag.textContent !== label) tag.textContent = label
            tag.hidden = false
            last = y
          }
        }
        previous = current
      }
    }
    for (let i = used; i < nodes.length; i++) nodes[i].hidden = true
  }
}
