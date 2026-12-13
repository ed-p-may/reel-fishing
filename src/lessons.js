import { advice, spots } from './advice.js'
import { icon } from './art.js'
import { actions, lures } from './fishing.js'
import { depth, offset } from './lake.js'
import { sounding } from './profile.js'

function marker(spot, select) {
  const node = document.createElement('button')
  node.className = 'lessonPin'
  node.title = 'Fishing notes · ' + spot.name
  node.setAttribute('aria-label', node.title)
  node.innerHTML = icon('book')
  node.onclick = () => select(spot)
  return node
}

// Project a short stem onto the same survey bed as the contour labels.
export function lakeMarkers(camera, select) {
  const point = camera.position.clone()
  const markers = spots.map(spot => {
    const node = marker(spot, select)
    node.hidden = true
    document.getElementById('hud').append(node)
    return { ...spot, y: -depth(spot.x, spot.z) * 0.3048, node }
  })
  return enabled => {
    for (const { x, y, z, node } of markers) {
      if (!enabled || Math.hypot(camera.position.x - x, camera.position.z - z) > 105) {
        node.hidden = true
        continue
      }
      point.set(x, y, z).project(camera)
      const left = (1 + point.x) * innerWidth / 2
      const top = (1 - point.y) * innerHeight / 2
      // Short landscape screens have open space between the title and toolbar.
      const minY = left > 280 && left < innerWidth - 280 ? 60 : 135
      node.hidden = point.z < -1 || point.z > 1 || top < minY || top > innerHeight - 80 ||
        left < 24 || left > innerWidth - (innerWidth < 571 ? 75 : 24)
      if (node.hidden) continue
      node.style.transform = 'translate(' + Math.round(left) + 'px,' + Math.round(top) + 'px)'
    }
  }
}

export function chartMarkers(chart, center, select) {
  const scale = 100 / center.span
  for (const spot of spots) {
    const node = marker(spot, select)
    node.style.left = (50 + (spot.x - center.x) * scale * chart.height / chart.width) + '%'
    node.style.top = (50 + (spot.z - center.z) * scale) + '%'
    chart.parentNode.append(node)
  }
}

// A 36 m section through the marker along the local depth gradient.
// Reuse the cross-section sampler so plants and the bed match the cast view.
function section(site, month, feet) {
  const yaw = site.bearing
  const { samples, limit } = sounding(offset(site, -18, 0, yaw), yaw, 36, month)
  const y = d => (10 + 83 * d / limit).toFixed(1)
  let bed = '', stems = ''
  samples.forEach(({ bed: d, cover }, i) => {
    const x = 336 * i / (samples.length - 1)
    bed += x.toFixed(1) + ',' + y(d) + ' '
    if (i % 2 === 0 && cover > 0.15)
      stems += 'M' + x + ' ' + y(d) + 'l' + Math.sin(i) * 2 + ' -' + Math.min(cover * 15, y(d) - 10)
  })
  return `<svg class="lessonBed" viewBox="0 0 336 104" aria-hidden="true">
    <defs><linearGradient id="column" x2="0" y2="1"><stop stop-color="#347d82"/><stop offset="1" stop-color="#123341"/></linearGradient></defs>
    <rect width="336" height="104" fill="url(#column)"/>
    <path d="M0 10H336" stroke="#bcf2e7"/>
    <path d="M0 ${y(feet)}H336" stroke="#ffda91" stroke-dasharray="5 4"/>
    <path d="M0 106 L${bed}L336 106" fill="#635748" stroke="#e3c599" stroke-width="1.5"/>
    <path d="${stems}" stroke="#b4d68d" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M168 0V${y(feet)}" stroke="#ffedcb"/>
    <circle cx="168" cy="${y(feet)}" r="5" fill="#ffda91" stroke="#3e3426" stroke-width="2"/>
  </svg>`
}

export function lesson(content, spot, w, bait, equip, back) {
  const { site, plans, season, trend, note } = advice(spot, w)
  const cover = site.cover > 0.55 ? 'Thick' : site.cover > 0.22 ? 'Patchy' : 'Sparse'
  content.innerHTML = `
    <div class="lessonTime">${season} · ${w.time} · ${trend}</div>
    <p>${spot.lesson}</p>
    ${note ? '<p class="lessonNote">' + note + '</p>' : ''}
    <div class="targets">${plans.map(p => '<button>' + p.name + '</button>').join('')}</div>
    <div class="methodPlan" aria-live="polite">Try another spot. Conditions here are poor for these fish.</div>
    <footer>${w.status} · Simulated conditions. This spot can be empty.</footer>
    <button class="allNotes">View all spots on map ›</button>`
  content.querySelector('.allNotes').onclick = back
  const targets = content.querySelectorAll('.targets button')
  const detail = content.querySelector('.methodPlan')
  function show(i) {
    targets.forEach((node, k) => node.setAttribute('aria-pressed', String(k === i)))
    const { lure, action, feet, why, env, slow, seconds } = plans[i]
    const item = lures[lure]
    const start = seconds ? 'Let it sink for about ' + seconds + ' seconds after splashdown.' :
      item.dive ? 'Reel to dive. Watch the depth as you approach the mark.' : 'Keep it on the surface.'
    detail.innerHTML = `
      <div class="lessonDepth"><b>${feet ? 'Try ' + feet + ' ft' : 'Surface'}</b><span>${site.bed.toFixed(1)} ft bottom · ${cover} cover</span></div>
      ${section(site, w.month, feet)}
      <div class="waterReadout">At target depth · ${Math.round(32 + 1.8 * env.temp)}°F · ${env.oxygen.toFixed(1)} mg/L oxygen</div>
      <div class="lessonBait">${bait(lure)}<strong>${item.name} · ${actions[action]}</strong></div>
      <p>${slow ? '<b>Slow bite.</b> ' : ''}${start} ${why}</p>
      ${equip ? '<button class="primary">Use this lure and retrieve</button>' : '<p>Bring in your line to change tackle.</p>'}`
    if (equip) detail.querySelector('button').onclick = () => equip(lure, action)
  }
  targets.forEach((node, i) => { node.onclick = () => show(i) })
  if (targets.length) show(0)
}
