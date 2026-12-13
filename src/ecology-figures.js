import { depth, gis } from './lake.js'
import { water } from './water.js'
import { refuge } from './ecology.js'

function figure(label, height, drawing, caption) {
  return `<figure><svg viewBox="0 0 600 ${height}" role="img" aria-label="${label}">
    ${drawing}</svg><figcaption>${caption}</figcaption></figure>`
}

function shoal(x, y, count, size = 1, color = '#eef8dc') {
  return Array.from({ length: count }, (_, i) => {
    const dx = 20 * (i % 3) + 8 * Math.sin(i * 7)
    const dy = 13 * Math.floor(i / 3) + 5 * Math.sin(i * 5)
    return `<path transform="translate(${x + dx} ${y + dy}) scale(${size})" fill="${color}"
      d="M-8 0Q-2 -5 5 -1L9 -3L8 0L9 3L5 1Q-2 5 -8 0"/>`
  }).join('')
}

// West to east along Z = -100 m. Only the bed is a spatial measurement.
export function bowlSection() {
  const line = Array.from({ length: 576 }, (_, i) =>
    (12 + i) + ',' + (73 + depth(-500 + 2 * i, -100) * 3.2).toFixed(1)).join(' ')
  const trees = Array.from({ length: 115 }, (_, i) => {
    const x = i * 5.4
    const h = 5 + 13 * Math.sin(i * 2.3) ** 2 + 23 * (Math.abs(x - 300) / 300) ** 5
    return `<path d="M${x - 7} 73l5 -${h} 6 ${h}" fill="#2a6660"/>`
  }).join('')
  return figure('West bank falls sharply to 51 feet. The eastern shelf stays above the summer trout layer.', 258, `
    <defs>
      <linearGradient id="lakeBlue" x2="0" y2="1"><stop stop-color="#317c84"/><stop offset="1" stop-color="#0a3147"/></linearGradient>
      <linearGradient id="morning" x2="0" y2="1"><stop stop-color="#98c9ce"/><stop offset="1" stop-color="#ffeac4"/></linearGradient>
    </defs>
    <rect width="600" height="75" fill="url(#morning)"/>
    <circle cx="424" cy="35" r="20" fill="#fff2bc"/>
    <path d="M0 19Q47 5 128 31T255 32Q302 14 354 35T482 37Q551 -7 600 14V76H0" fill="#78a5a3"/>
    <path d="M0 52Q95 18 206 46T426 48T600 39V76H0" fill="#518987"/>
    ${trees}
    <rect y="73" width="600" height="185" fill="url(#lakeBlue)"/>
    <rect y="125.5" width="600" height="26.2" fill="#75d4ae" opacity=".65"/>
    <path d="M0 73H600M0 201H600" stroke="#b9e5dc" stroke-dasharray="5 5" opacity=".6"/>
    ${shoal(158, 138, 3, 1.28)}${shoal(369, 100, 5, .82)}
    <path d="M0 73L${line}L600 73V258H0Z" fill="#756752" stroke="#e3cf9e" stroke-width="3"/>
    <path d="M0 79L${line}L600 79V258H0Z" transform="translate(0 8)" fill="#494c40"/>
    <path d="M0 73H600" stroke="#e7f9ec" stroke-width="2"/>
    <g fill="#fffae0" font-size="17">
      <text x="85" y="101">West bank</text><text x="464" y="147">East shelf</text>
      <text x="226" y="144" fill="#082e38" font-weight="600">Trout layer</text>
      <text x="150" y="195">40 ft</text><text x="183" y="174">Low oxygen</text>
    </g>`, 'A section across Stockbridge Bowl. The bed follows the game survey, with height exaggerated. The green band projects the July 25, 1988 basin estimate (16–25 ft) across the lake. The fish are illustrative.')
}

export function basinChart(lake, time) {
  const { lo, hi } = refuge(lake)
  const label = lo ? `${lo}–${hi} ft` : 'No qualifying depth'
  const rows = [1, 10, 16, 21, 25, 30, 40, 50].map((d, i) => {
    const env = water(lake, { silt: 0, warming: 0, exposure: lake.light }, d)
    const deg = Math.round(32 + env.temp * 1.8)
    const ok = d >= lo && d <= hi
    return `<g transform="translate(0 ${58 + 30 * i})">
      ${ok ? '<rect width="600" y="-18" height="29" fill="#d5e9dc"/>' : ''}
      <text x="69" y="3" text-anchor="end">${d} ft</text>
      <rect x="96" y="-10" width="${(deg - 30) * 2.8}" height="12" fill="#b66832"/>
      <text x="267" y="3">${deg}°</text>
      <rect x="337" y="-10" width="${env.oxygen * 13}" height="12" fill="#217475"/>
      <text x="572" y="3" text-anchor="end">${env.oxygen.toFixed(1)}</text></g>`
  }).join('')
  return figure('Simulated deep basin. Water suitable for trout at ' + time + ' is ' + label, 287,
    `<rect width="600" height="287" fill="#edf2ed"/><g fill="#193f42" font-size="18">
      <g font-weight="600"><text x="17" y="26">Depth</text><text x="96" y="26">Water temperature (°F)</text>
      <text x="337" y="26">Oxygen (mg/L)</text></g>${rows}</g>`,
    `Game estimate at ${time}. Water suitable for trout · ${label}. Green rows meet both tests. Temperature bars start at 30°F and oxygen bars at zero. Each row is a sample depth.`)
}

export function runoff() {
  return figure('A creek carries silt into a small part of the lake. Fish lie along the clearer edge.', 206, `
    <defs><radialGradient id="mud"><stop stop-color="#c5975d"/><stop offset=".45" stop-color="#ab925a" stop-opacity=".85"/>
    <stop offset="1" stop-color="#b6a167" stop-opacity="0"/></radialGradient></defs>
    <rect width="600" height="206" fill="#185965"/>
    <ellipse cx="459" cy="102" rx="285" ry="187" fill="url(#mud)"/>
    <path d="M445 -8Q486 52 444 90L452 130Q422 172 459 210H610V-8Z" fill="#84915a"/>
    <path d="M610 45C538 37 531 111 437 108" stroke="#956f49" stroke-width="37" fill="none"/>
    <path d="M345 0Q176 102 345 206" fill="none" stroke="#f1e8bf" stroke-width="2" stroke-dasharray="6 6"/>
    <g fill="#fffee7" font-size="18"><text x="22" y="48">Clearer water</text>
    <text x="175" y="91">Edge</text><text x="306" y="112" fill="#192e28" font-weight="600">Silty core</text>
    <text x="479" y="152" fill="#182c26" font-weight="600">Lily Brook</text></g>
    ${shoal(196, 119, 6)}${shoal(83, 160, 3, 1.2)}`,
    'Looking down on an inlet after rain. The dashed curve marks a gradual change in clarity. The actual game uses distance from the mouth, with no hard boundary.')
}

export function encounter() {
  return figure('A suspended school can see the higher jig. The lower jig passes beneath the school.', 214, `
    <rect width="600" height="214" fill="#195765"/>
    <path d="M0 117Q140 193 308 182T600 154V215H0Z" fill="#6c6151" stroke="#cdb990" stroke-width="3"/>
    <path d="M20 125q12 -38 -7 -74M35 131q-13 -45 21 -67M54 139q22 -13 17 -55M76 146q-8 -50 23 -75M91 151q27 -40 12 -54M112 157q-8 -58 21 -79M150 169q27 -25 12 -55" fill="none" stroke="#9ab875" stroke-width="6"/>
    <path d="M244 105L365 34V99Z" fill="#80ccb1" opacity=".38"/>
    <g transform="translate(540 0) scale(-1 1)">${shoal(250, 99, 7, 1.35)}</g>
    <path d="M334 0V63M383 0V151" stroke="#d3ede4" stroke-width="1.5" fill="none"/>
    <circle cx="334" cy="63" r="7" fill="#ffd575"/><circle cx="383" cy="151" r="7" fill="#ffd575"/>
    <g fill="#fff8df" font-size="18"><text x="403" y="57">Above the school</text>
      <text x="403" y="142">Too low</text><text x="203" y="154">Crappie</text></g>`,
    'Two passes through the same stretch. The shading shows the advantage of a high presentation for crappie. The game checks height and distance separately.')
}

export function seasonFigure(maps, locations) {
  const panels = maps.map(({ season, lo, hi }, i) => {
    const range = lo + '–' + hi + ' ft'
    const ticks = [0, 10, 20, 30, 40].map(d => `
      <path d="M33 ${12 + d * 2.4}h117" stroke="#c6e3dc" stroke-opacity=".28" stroke-dasharray="3 4"/>
      <text x="24" y="${16 + d * 2.4}" text-anchor="end" fill="#dceee4" font-size="12">${d}</text>`).join('')
    return `<div class="season">
      <strong>${season}</strong>
      <canvas class="seasonMap" width="320" height="432" role="img" aria-label="${season} concentration near ${locations[i].toLowerCase()}"></canvas>
      <span>${locations[i]}</span>
      <div class="seasonDepth">${range}</div>
      <svg viewBox="0 0 150 120" role="img" aria-label="Middle half of fish at ${range} below the surface">
        ${ticks}
        <rect x="49" y="${12 + lo * 2.4}" width="60" height="${(hi - lo) * 2.4}" rx="2" fill="#ffcf7c"/>
      </svg>
    </div>`
  }).join('')
  return `<figure class="seasonFigure">
    <div class="seasonKey"><span>↑ North</span><span>Fewer <i></i> More fish</span></div>
    <div class="seasonGrid">${panels}</div>
    <figcaption>Gold marks the busiest areas on each map. Each map has its own color scale. The bars show the middle half of fish depths across the main Bowl, measured from the surface. Each season combines three simulated midday snapshots, one per month, in dry weather with a light breeze.</figcaption>
  </figure>`
}

// Use the chart's shoreline and island to clip the smoothed density field.
export function drawSeasonMaps(canvases, { width, height, step, maps }, fish) {
  const lake = new Path2D()
  const contours = new Path2D()
  for (const [d, points] of gis.lines) {
    if (d && d !== 10 && d !== 30) continue
    const path = d ? contours : lake
    path.moveTo(...points[0])
    for (const [x, z] of points) path.lineTo(x, z)
  }
  const grid = document.createElement('canvas')
  grid.width = 256
  grid.height = height
  const c = grid.getContext('2d')
  const ramp = c.createLinearGradient(0, 0, 256, 0)
  ramp.addColorStop(0, '#12374d')
  ramp.addColorStop(0.45, '#238585')
  ramp.addColorStop(0.7, '#9fd5a9')
  ramp.addColorStop(1, '#ffcd59')
  c.fillStyle = ramp
  c.fillRect(0, 0, 256, 1)
  const color = c.getImageData(0, 0, 256, 1).data
  grid.width = width
  const image = c.createImageData(width, height)
  canvases.forEach((canvas, i) => {
    const pixels = atob(maps[fish][i].pixels)
    for (let p = 0; p < pixels.length; p++) {
      const offset = pixels.charCodeAt(p) * 4
      image.data.set(color.subarray(offset, offset + 4), p * 4)
    }
    c.putImageData(image, 0, 0)
    const ctx = canvas.getContext('2d')
    const scale = canvas.width / (width * step)
    ctx.translate(canvas.width / 2, canvas.height / 2)
    ctx.scale(scale, scale)
    ctx.clip(lake, 'evenodd')
    ctx.drawImage(grid, -width * step / 2, -height * step / 2, width * step, height * step)
    ctx.lineWidth = 5
    ctx.strokeStyle = '#f1ffdf66'
    ctx.stroke(contours)
    ctx.strokeStyle = '#133f4c'
    ctx.lineWidth = 13
    ctx.stroke(lake)
  })
}
