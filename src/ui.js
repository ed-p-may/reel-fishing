import { bookReader } from './book-reader.js'
import { water, lakeState } from './water.js'
import { rampStart, beachStart, roads } from './access.js'
import { chartMarkers, lesson } from './lessons.js'
import { profile } from './profile.js'
import { restSeconds, sprintSeconds } from './motion.js'
import { swimSeconds, breathSeconds } from './swimming.js'
import { plants } from './habitat.js'
import { gis, docks, depth } from './lake.js'
import { anatomy, showFish } from './fish.js'
import { icon } from './art.js'
import { activity, lures, actions, castRange } from './fishing.js'
const $ = (id) => document.getElementById(id)
const key = (s) => '<kbd>' + s + '</kbd>'
const button = (id, title, sym) =>
  '<button id="' +
  id +
  '" aria-label="' +
  title +
  '" title="' +
  title +
  '">' +
  icon(sym) +
  '</button>'
const ft = (n) => n.toFixed(1) + ' ft'
const contours = [...gis.lines].sort((a, b) => a[0] - b[0] || b[1].length - a[1].length)
const fullChart = { x: -60, z: 132, span: 2620 }
function drawMap(canvas, pos, yaw, large, fleet) {
  const c = canvas.getContext('2d'),
    w = canvas.width,
    h = canvas.height
  const k = large ? h / fullChart.span : w / 590
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.fillStyle = '#405446'
  c.fillRect(0, 0, w, h)
  c.translate(w / 2, h / 2)
  c.scale(k, k)
  c.translate(large ? -fullChart.x : -pos.x, large ? -fullChart.z : -pos.z)
  function line(points, color, width, fill) {
    c.beginPath()
    points.forEach(([x, y]) => c.lineTo(x, y))
    if (fill) {
      c.fillStyle = fill
      c.fill()
    }
    c.strokeStyle = color
    c.lineWidth = width / k
    c.stroke()
  }
  for (const path of [
    ...gis.roads,
    ...roads,
    [
      [-658, -780],
      [-489, -728],
    ],
  ])
    line(path, '#b4b39c', large ? 1.6 : 2.5)
  for (const [x, z, a, b] of gis.houses) {
    c.fillStyle = '#eddeac5c'
    c.fillRect(x - a / 2, z - b / 2, a, b)
  }
  for (const [d, path] of contours) {
    line(
      path,
      d ? '#afdbd675' : '#ecdca8',
      d ? 1.55 : 4,
      d
        ? 'hsl(' + (184 + d * 0.31) + ', 42%, ' + (41 - d * 0.43) + '%)'
        : path.length > 100
          ? '#58a49e'
          : '#405446',
    )
  }
  for (const d of docks) {
    c.fillStyle = '#f4c783'
    c.fillRect(d.x - 6 / k, d.z - 6 / k, 12 / k, 12 / k)
  }
  for (const m of fleet) {
    c.beginPath()
    c.arc(m.position.x, m.position.z, 5 / k, 0, 7)
    c.fillStyle = 'white'
    c.fill()
  }
  for (const spot of [beachStart, rampStart]) {
    c.beginPath()
    c.arc(spot.x, spot.z, 6 / k, 0, Math.PI * 2)
    c.fillStyle = '#ffe1a2'
    c.fill()
  }
  if (large) {
    c.font = '500 36px Arial'
    c.textAlign = 'center'
    c.fillStyle = '#fff'
    for (const [x, z, label] of [
      [-707, -780, 'Boat ramp'],
      [80, -320, '40 ft'],
      [-150, -90, '52 ft'],
      [85, 510, '30 ft'],
      [-529, 669, 'Kwuniikwat'],
      [240, 990, 'Town Beach'],
      [610, 50, 'East shore'],
    ])
      c.fillText(label, x, z)
  }
  c.translate(pos.x, pos.z)
  c.scale(1 / k, 1 / k)
  c.rotate(yaw)
  line(
    [
      [0, -24],
      [16, 17],
      [0, 11],
      [-16, 17],
      [0, -24],
    ],
    '#183236',
    3,
    '#ffda8e',
  )
}
export function interfaceUI(sim, w, fleet, sound, { icon: bait, preview }) {
  document.body.insertAdjacentHTML(
    'beforeend',
    `
 <div id="hud">
 <button id="place" title="Lake conditions and fishing guide (G)">
 <span id="title">Stockbridge Bowl</span><span id="weather"></span></button>
 <nav>${button('topo', 'Contours, fishing notes and cast profile (B)', 'topo')}${button('sound', 'Lake sounds', 'muted')}${button('guide', 'Field guide (G)', 'book')}${button('log', 'Catch log (L)', 'fish')}${button('help', 'Controls (?)', 'help')}</nav>
 <button id="chart" aria-label="Depth chart" title="Depth chart (M)"><canvas id="mini" width="360" height="360"></canvas><b>N</b><span>${key('M')} Map</span></button>
 <button class="touch" id="stick" aria-label="Move or steer"><i></i></button><section id="gear"><button id="tackle"></button><button id="action" title="Change retrieve (R)"></button></section>
 <canvas id="profile" hidden width="632" height="364" aria-label="Cast cross-section"></canvas>
 <section id="center"><div id="boarding"><button id="boat"></button><button id="stance" hidden></button><button id="jump" hidden>${key('J')} Jump in</button></div><button class="touch" hidden id="mask"></button><aside id="notice"></aside><div class="touch" id="rod"><button id="lift">Lift</button> <button id="cancel">Line in</button></div><div id="meter"><i></i></div><button id="cast"></button><small id="sub"></small></section>
 </div><div id="condition" hidden><span id="conditionLabel"></span><progress aria-labelledby="conditionLabel" max="${swimSeconds}"></progress>
 <div id="air" hidden><span id="airLabel"></span><progress aria-labelledby="airLabel" max="${breathSeconds}"></progress></div></div>
 <section id="landing" hidden aria-label="Landed fish">
 <div role="status"><span id="catchName"></span><div id="catchStats"></div></div>
 <button id="letGo">${key('E')} Release fish</button></section>
 <dialog id="panel"><header><h1></h1>${button('close', 'Close', 'close')}</header><article></article></dialog>`,
  )
  let disposeDetail,
    log = [],
    mode = '',
    messageUntil = 0,
    previous = '',
    audio = false
  try {
    log = JSON.parse(localStorage.getItem('bowl.log') || '[]')
  } catch {}
  const panel = $('panel'),
    content = panel.querySelector('article'),
    heading = panel.querySelector('h1')
  const drawProfile = profile($('profile'), sim)
  function weather() {
    const sym = w.rain ? 'rain' : w.cloud > 0.55 ? 'cloud' : w.altitude < 0 ? 'moon' : 'sun'
    $('weather').innerHTML =
      (w.status === 'Live' ? '<i></i>' : '') +
      w.status +
      ' &nbsp; ' +
      w.time +
      (w.temp == null
        ? ' · ' + w.summary
        : '<em></em>' + icon(sym) + w.temp + '°F<em></em>' + icon('wind') + w.wind + ' mph')
  }
  function gear() {
    $('tackle').innerHTML =
      bait(sim.lure) +
      '<span>' +
      lures[sim.lure].name +
      '<small>Tackle box ' +
      key('T') +
      '</small></span>'
    $('action').innerHTML = key('R') + ' ' + actions[sim.action] + ' <b>›</b>'
  }
  function notice(msg) {
    $('notice').textContent = msg
    messageUntil = Date.now() + 2450
  }
  function close() {
    if (mode === 'over') return
    disposeDetail?.()
    disposeDetail = null
    mode = ''
    panel.close()
    document.querySelector('#game canvas').focus({ preventScroll: true })
    content.innerHTML = ''
  }
  function specimen(record, id) {
    const form = anatomy(id, record.length)
    panel.className = 'catch'
    heading.textContent = 'Catch log'
    content.innerHTML = `
      <div class="specimen"><span>Drag to rotate</span></div>
      <div class="measure"><h2></h2><div><strong>${Number(record.length).toFixed(1)}″</strong> Length</div>
      <div><strong>${form.girth.toFixed(1)}″</strong> Est. girth</div></div>
      <div class="method"></div>
      <button class="primary" id="release">Back to log</button>`
    content.querySelector('h2').textContent = record.name
    content.querySelector('.method').textContent = [
      record.lure,
      record.action,
      ft(record.depth),
      record.date,
    ].join(' · ')
    $('release').onclick = () => {
      close()
      open('log')
    }
    const viewer = content.querySelector('.specimen')
    try {
      disposeDetail = showFish(viewer, form)
    } catch (error) {
      console.warn('Unable to open fish viewer', error)
      viewer.outerHTML = '<p>3D view unavailable. You can try again from the catch log.</p>'
    }
  }
  function open(name, spot) {
    if (mode === 'over') return
    if (mode === name) {
      close()
      return
    }
    disposeDetail?.()
    disposeDetail = null
    if (sim.state === 'charge') sim.reset()
    sim.reel = false
    const showNotes = ui.topo || mode === 'lesson'
    mode = name
    const titles = {
      tackle: 'Tackle box',
      chart: 'Stockbridge Bowl',
      guide: 'Field guide',
      reference: 'Lake Ecology',
      help: 'On the lake',
      log: 'Catch log',
    }
    heading.textContent = spot?.name ?? titles[name]
    panel.className = name
    if (name === 'tackle') {
      content.innerHTML =
        '<p>Choose a lure.' +
        (sim.state === 'idle' ? '' : ' Switching brings your line in.') +
        '</p>' +
        lures
          .map(
            (l, i) =>
              `<button class="choice ${sim.lure === i ? 'chosen' : ''}" data-lure="${i}">${bait(i)}<span><strong>${l.name}</strong>${l.tip}</span></button>`,
          )
          .join('')
      content.querySelectorAll('button').forEach(
        (b) =>
          (b.onclick = () => {
            const id = +b.dataset.lure
            if (id !== sim.lure) sim.reset()
            sim.lure = id
            gear()
            close()
          }),
      )
    }
    if (name === 'tackle' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      try {
        disposeDetail = preview(content.querySelectorAll('.choice'))
      } catch {
        // A second WebGL context is optional. Keep every lure selectable.
        content.querySelector('.lureMotion')?.remove()
        content.querySelector('.examining')?.classList.remove('examining')
      }
    }
    if (name === 'reference') {
      if (!panel.open) panel.showModal()
      disposeDetail = bookReader(content, w, spot, () => open('guide'))
    }
    if (name === 'guide') {
      const lake = lakeState(w)
      const samples = [1, 10, 20, 25, 30, 45].map(d => {
        const env = water(lake, { silt: 0, exposure: lake.light, warming: 0 }, d)
        return '<tr><td>' + d + ' ft</td><td>' + Math.round(32 + 1.8 * env.temp) +
          '°F</td><td>' + env.oxygen.toFixed(1) + ' mg/L</td></tr>'
      }).join('')
      const trend = w.temps.length
        ? w.trend === 0
          ? 'steady'
          : (w.trend < 0 ? 'down ' : 'up ') + Math.abs(w.trend) + '°F'
        : ''
      content.innerHTML =
        `<button class="openBook">${icon('book')}<span>Lake Ecology<small>Read about Stockbridge Bowl and its six fish species</small></span>${key('I')}</button>` +
        `<h2>${w.summary} · ${w.time}</h2>` +
        (trend
          ? `<p>Air ${w.temp}°F · Wind ${w.wind} mph · 7-day average ${Math.round(w.mean)}°F (${trend}) · ${w.wet.toFixed(2)} in rain/snow past week.</p><div class="days">${w.temps.map((t) => '<span style="--h:' + Math.max(4, 9 + t - Math.min(...w.temps)) + 'px">' + Math.round(t) + '°</span>').join('')}</div>`
          : '<p>Weather unavailable. Estimates use local time and season.</p>') +
        '<h2>Deep basin (estimated)</h2><table class="column"><thead><tr><th>Depth</th><th>Water</th><th>Oxygen</th></tr></thead><tbody>' + samples + '</tbody></table>' +
        '<p>Estimated from season and recent weather; no live water or ice sensors. Low oxygen pushes fish off the bottom. ' +
        (lake.plume > 0.25 ? 'Runoff is clouding the Lily Brook inlet; try the clearer outer edge. ' : '') +
        'Press B during a cast to see conditions at your lure.</p><h2>Where to fish</h2><p>Starting depth ranges. Schools move around, and a good spot can be quiet.</p>' +
        activity(w)
          .sort((a, b) => b.score - a.score)
          .map(
            (s) =>
              `<div class="species"><h2>${s.name}<small>${s.score > 0.95 ? 'Active' : s.score > 0.56 ? 'Fair' : 'Slow'}</small></h2><b>${s.hi ? Math.round(s.lo) + ' to ' + Math.round(s.hi) + ' ft · ' + s.lure : 'No cool, oxygenated layer'}</b><p>${s.tip}</p><button class="readFish" data-fish="${s.id}">Read about ${s.name.toLowerCase()} ›</button></div>`,
          )
          .join('') +
        '<h2>Weed beds</h2><p>Look along milfoil edges east of the island and across the eastern shelf, and around lilies in the sheltered south outlet. Steep banks and winter cold hold fewer weeds. Green strokes on the cast profile show estimated cover.</p>' +
        '<footer>Species and habitat · MassWildlife<br>Weather · <a target="_blank" rel="noopener" href="https://open-meteo.com/">Open-Meteo</a> · ' +
        w.status +
        '</footer>'
      content.querySelector('.openBook').onclick = () => open('reference')
      for (const button of content.querySelectorAll('.readFish'))
        button.onclick = () => open('reference', Number(button.dataset.fish))
    }
    if (name === 'lesson') {
      function equip(lure, action) {
        sim.lure = lure
        sim.action = action
        gear()
        close()
        notice(lures[lure].name + ' · ' + actions[action])
      }
      lesson(content, spot, w, bait, sim.state === 'idle' ? equip : null, () => open('chart'))
    }
    if (name === 'chart')
      content.innerHTML =
        '<div class="destinations"><button class="primary" id="ramp">Boat ramp</button><button class="primary" id="beach">Town Beach</button><button class="primary" id="home">Fishing dock</button></div><div class="mapArea"><canvas id="map" width="900" height="1250"></canvas></div><button id="notesToggle"></button><p id="probe">Point or tap to check depth or identify a boat.</p><p>Show fishing notes to tap a book, or hide them to check depths underneath.<br>North up · 5 ft contours · Gold circles mark starts, gold squares mark docks, white dots mark boats.</p><footer>MassWildlife survey depths. Winter drawdown and ice are not modeled. For play only.</footer>'
    if (name === 'help')
      content.innerHTML = `<p>For Lincoln · Merry Christmas!</p><h2>Explore</h2>
   <p>${key('W A S D')} Walk or steer &nbsp; Hold ${key('Shift')} to jog or boost boat speed. Double-tap and hold ${key('W')} to jog forward.<br>Hold ${key('Option / Alt')} + ${key('W')} to sprint for up to ${sprintSeconds} seconds. Ease off to refill stamina. If it hits zero, Lincoln rests for ${restSeconds} seconds.<br>Drag to aim, right-drag to look around, scroll to zoom. Arrow keys turn and tilt the camera. ${key('V')} Take Lincoln's hat on or off. ${key('E')} Board a boat, climb back in, or step ashore. ${key('J')} Jump overboard when your line is in. Use the map to jump to the boat ramp, Town Beach, or the starting dock.</p>
   <p class="touch">Drag the stick to move, push to the edge to jog or boost boat speed, and push past the forward edge to sprint. Tap the boat button to board or step ashore, and hold the cast button to cast or reel.</p><h2>Boats</h2><p>White dots on the map mark boats. Hover or tap one to check its draft and fishing stance. The starting rowboat uses oars only; on a motor rowboat, hold ${key('Shift')} to run the outboard.</p>
   <p>Take a kayak or single-paddle canoe into shallow coves; you cast seated from both, which cuts range by 28%. Stand to cast from a bass boat or pontoon. One fast fish/ski boat sits out on the lake; press ${key('C')} aboard it to switch between sitting and standing.</p><h2>Water</h2><p>You can wade and cast in the shallows. Beyond chest-deep water, the rod stows and you have ${swimSeconds} seconds of swim stamina. Reach shallow water, a dock, or a boat to recover. Swim forward and tilt down to dive, level out to stay at depth, or tilt up to surface. Press ${key('X')} or tap Look closer to see through Lincoln’s eyes. Follow bubbles down and press ${key('E')} or tap Open chest when you’re near the lock. You have ${breathSeconds} seconds of breath. If it runs out, Lincoln surfaces automatically and catches his breath. Swim stamina keeps counting down. Wet clothes slow walking until they dry.</p>
   <h2>Fish</h2><p>${key('B')} Toggle lakebed contours. With your line in, tap a floating book on the water or map to open local notes on species, depths, and lures. Solid lines mark 10 ft steps, dashed lines mark 5 ft steps. Once you cast, a live profile shows the bottom, your lure in gold, and weeds in green.</p><p>Face open water. Hold ${key('Space')} or the cast button to charge, then release. Let sinking lures count down, then hold to reel and release to pause.</p>
   <p>${key('T')} Pick a lure &nbsp; ${key('R')} Cycle retrieves<br>${key('F')} Lift the rod &nbsp; ${key('Esc')} Bring in line</p>
   <h2>Land a fish</h2><p>Press ${key('Space')} on the amber strike prompt to set the hook. Mint means fish on. Reel when the fish rests and ease off as tension climbs. When Lincoln holds up a catch, drag to turn the fish and scroll to zoom. Press ${key('E')} or tap Release fish to let it go (Space will not dismiss a catch). Open the catch log anytime to inspect past fish in 3D.</p>
   <p>${key('G')} Field guide &nbsp; ${key('I')} Lake Ecology<br>${key('M')} Depth chart &nbsp; ${key('L')} Log<br>${key('H')} Hide controls &nbsp; ${key('?')} Help</p>
   <footer>Local play · Stockbridge, Massachusetts<br>Clock follows Eastern time; weather updates every 15 minutes; open water year-round.</footer>`
    if (name === 'log') {
      content.innerHTML = log.length
        ? ''
        : '<p>Your first fish will appear here with the lure, retrieve and depth that worked.</p>'
      const species = activity(w)
      for (const record of log) {
        const row = document.createElement('button')
        row.className = 'species entry'
        row.innerHTML = '<h2><small></small></h2><div></div>'
        row.querySelector('h2').prepend(record.name)
        row.querySelector('small').textContent = record.length + ' in  ›'
        row.lastChild.textContent = [
          record.lure,
          record.action,
          ft(record.depth),
          record.date,
        ].join(' · ')
        const match = species.find((s) => s.name === record.name)
        row.disabled = !match
        row.onclick = () => specimen(record, match.id)
        content.append(row)
      }
    }
    if (!panel.open) panel.showModal()
    content.scrollTop = 0
    if (name === 'chart') {
      const chart = $('map')
      drawMap(chart, ui.pos, ui.yaw, true, fleet)
      chartMarkers(chart, fullChart, spot => open('lesson', spot))
      function notes(visible) {
        chart.parentNode.classList.toggle('hideNotes', !visible)
        $('notesToggle').setAttribute('aria-pressed', String(visible))
        $('notesToggle').innerHTML = icon('book') + (visible ? ' Hide fishing notes' : ' Show fishing notes')
      }
      notes(showNotes)
      $('notesToggle').onclick = () => notes(chart.parentNode.classList.contains('hideNotes'))
      chart.onpointermove = chart.onpointerdown = (e) => {
        const rect = chart.getBoundingClientRect(),
          scale = fullChart.span / rect.height
        const x = (e.clientX - rect.left - rect.width / 2) * scale + fullChart.x
        const z = (e.clientY - rect.top - rect.height / 2) * scale + fullChart.z
        const boat = fleet.reduce((best, m) => {
          const gap = Math.hypot(m.position.x - x, m.position.z - z)
          return gap < best.gap ? { gap, m } : best
        }, { gap: 9 * scale }).m
        if (boat) {
          const { spec } = boat.userData
          $('probe').textContent = spec.name + ' · ' + spec.drive + ' · ' +
            (spec.adjustable ? 'Sit or stand' : spec.seated ? 'Seated' : 'Standing') +
            ' · ' + spec.draft + ' ft draft'
          return
        }
        const bottom = depth(x, z),
          away = Math.hypot(ui.pos.x - x, ui.pos.z - z) / 0.3048
        $('probe').textContent =
          (bottom ? ft(bottom) + ' deep' : 'On land') +
          ' · ' +
          Math.round(away) +
          ' ft away' +
          (bottom
            ? ' · ' +
              (plants(x, z, w.month) > 0.55
                ? 'Thick cover'
                : plants(x, z, w.month) > 0.22
                  ? 'Patchy cover'
                  : 'Sparse cover')
            : '')
      }
      for (const id of ['ramp', 'beach', 'home'])
        $(id).onclick = () => {
          close()
          ui.home(false, id)
        }
    }
  }
  const ui = {
    topo: false,
    gameOver() {
      mode = 'over'
      $('hud').hidden = false
      $('condition').hidden = true
      panel.className = 'over'
      heading.textContent = 'Game over'
      content.innerHTML =
        '<p>Lincoln ran out of stamina and drowned. Start again at the boat ramp.</p><button class="primary" id="restart">Start again at the ramp</button>'
      panel.showModal()
      $('restart').onclick = () => {
        mode = ''
        close()
        ui.home(true)
      }
    },
    gear,
    weather,
    notice,
    open,
    close,
    get paused() {
      return panel.open
    },
    landed(form) {
      $('hud').inert = true
      $('hud').classList.add('landing')
      $('condition').hidden = true
      $('catchName').textContent = sim.fish.name
      $('catchStats').textContent =
        sim.length.toFixed(1) + '″ long  ·  ' + form.girth.toFixed(1) + '″ est. girth'
      $('landing').hidden = false
      log.unshift({
        name: sim.fish.name,
        length: sim.length,
        lure: lures[sim.lure].name,
        action: sim.strikeMove,
        depth: sim.strikeDepth,
        date:
          new Date().toLocaleDateString('en-US', { timeZone: 'America/New_York' }) + ' · ' + w.time,
      })
      try {
        localStorage.setItem('bowl.log', JSON.stringify(log))
      } catch {
        notice('Catch log is session only')
      }
    },
    showCatch(ready) {
      $('landing').classList.toggle('ready', ready)
      $('letGo').disabled = !ready
    },
    endCatch() {
      $('landing').hidden = true
      $('hud').inert = false
      $('hud').classList.remove('landing')
    },
    frame(pos, yaw, boatHint, t, onBoat, swimmer, transferring, runner) {
      ui.pos = pos
      ui.yaw = yaw
      drawProfile(ui.topo, pos)
      const condition = $('condition'),
        { water, wet, stamina, swimming } = swimmer
      const showRun = !onBoat && !water && runner.stamina < sprintSeconds
      condition.hidden = transferring || (!wet && !showRun)
      if (!condition.hidden) {
        const meter = condition.querySelector('progress')
        const air = $('air')
        air.hidden = !swimming
        if (swimming) {
          const status = swimmer.rising ? 'Surfacing' : swimmer.recovering ? 'Catching breath' : 'Breath'
          const label = status + ' · ' + Math.ceil(swimmer.breath) + ' s' +
            (swimmer.depth ? ' · ' + ft(swimmer.depth / 0.3048) + ' deep' : '')
          if ($('airLabel').textContent !== label) $('airLabel').textContent = label
          air.lastChild.value = swimmer.breath
          air.classList.toggle('low', swimmer.breath < 5)
        }
        const wetText = 'Wet clothes · ' + Math.ceil(38 * wet) + '% slower on foot'
        let text
        if (showRun) {
          const status = runner.sprinting ? 'Sprint' : 'Recovering'
          text = runner.resting
            ? 'Catching breath · ' + Math.ceil(runner.resting) + ' s'
            : status + ' · ' + Math.ceil(runner.stamina) + ' s stamina'
          if (wet && !runner.resting)
            text =
              status + ' · ' + Math.ceil(runner.stamina) + ' s · Wet −' + Math.ceil(38 * wet) + '%'
          meter.hidden = false
          meter.max = sprintSeconds
          meter.value = runner.stamina
          condition.classList.toggle('low', !!runner.resting || runner.stamina < 4)
        } else {
          text = swimming
            ? 'Swimming · ' + Math.ceil(stamina) + ' s stamina'
            : water
              ? 'Wading · ' + ft(water / 0.3048)
              : wetText
          meter.hidden = !swimming && stamina >= swimSeconds
          meter.max = swimSeconds
          meter.value = stamina
          condition.classList.toggle('low', swimming && stamina < 20)
        }
        if (condition.firstChild.textContent !== text) condition.firstChild.textContent = text
      }
      $('cast').hidden = swimming || transferring || !!runner.resting
      const stance = $('stance')
      stance.hidden = !onBoat?.spec.adjustable || sim.state !== 'idle'
      if (!stance.hidden && stance.dataset.pose !== String(onBoat.seated)) {
        stance.dataset.pose = String(onBoat.seated)
        stance.innerHTML = key('C') + (onBoat.seated ? ' Stand' : ' Sit')
      }
      $('jump').hidden = !onBoat || sim.state !== 'idle'
      $('gear').hidden = swimming

      if (!ui.lastMap || t > ui.lastMap + 0.18) {
        drawMap($('mini'), pos, yaw, false, fleet)
        ui.lastMap = t
      }
      const state = sim.state
      if (Date.now() > messageUntil) $('notice').textContent = ''
      let label = 'Hold ' + key('Space') + ' to cast',
        sub = '',
        meter = null
      if (state === 'idle' && onBoat) sub = onBoat.spec.name + (onBoat.seated ? ' · Seated' : ' · Standing') + ' · ' + ft(depth(pos.x, pos.z)) + ' deep'
      if (state === 'charge') {
        label = 'Release to cast'
        meter = sim.charge
        sub = Math.round(castRange(sim.charge, onBoat?.seated) * 3.281) + ' ft'
      }
      if (state === 'flight') label = 'Casting…'
      if (state === 'fish') {
        label = sim.reel ? 'Release to pause' : 'Hold ' + key('Space') + ' to reel'
        sub = ft(sim.z) + ' deep · ' + ft(sim.bed) + ' bottom'
      }
      if (state === 'bite') {
        label = 'Strike! ' + key('Space') + ' Set hook'
        meter = 1 - sim.elapsed / 3.25
      }
      if (state === 'fight') {
        label =
          sim.tension > 0.72
            ? 'Ease off!'
            : sim.surge
              ? 'Let it run'
              : 'Hold ' + key('Space') + ' to reel'
        meter = sim.tension
        sub =
          'Fish on · ' +
          Math.round(sim.tension * 100) +
          '% tension · ' +
          Math.round(sim.range * 3.281) +
          ' ft out'
      }
      const cue = state === 'fight' && sim.tension > 0.72 ? 'danger' : state
      if ($('center').dataset.state !== cue) $('center').dataset.state = cue
      $('meter').style.display = meter === null ? 'none' : 'block'
      if (meter !== null) {
        const el = $('meter').firstChild
        el.style.width = meter * 100 + '%'
        el.style.background = state === 'fight' && meter > 0.72 ? '#fc8460' : '#ffda85'
      }
      $('rod').hidden = state !== 'fish' && state !== 'fight'
      if (sim.snap) boatHint = ''
      const id = label + sub + boatHint
      if (id !== previous) {
        previous = id
        $('cast').innerHTML = label
        $('sub').textContent = sub
        $('boat').innerHTML = state === 'idle' && boatHint ? key('E') + ' ' + boatHint : ''
      }
    },
  }
  for (const id of ['tackle', 'guide', 'log', 'help', 'chart']) $(id).onclick = () => open(id)
  $('topo').setAttribute('aria-pressed', 'false')
  $('topo').onclick = () => {
    ui.topo = !ui.topo
    $('topo').setAttribute('aria-pressed', String(ui.topo))
    notice(ui.topo ? 'Lakebed · Tap a book for fishing notes' : 'Contours off')
  }
  $('place').onclick = () => open('guide')
  $('action').onclick = () => {
    sim.action = (sim.action + 1) % actions.length
    gear()
    notice(actions[sim.action])
  }
  $('sound').onclick = () => {
    audio = !audio
    sound(audio)
    $('sound').innerHTML = icon(audio ? 'sound' : 'muted')
    notice(audio ? 'Lake sounds on' : 'Lake sounds off')
  }
  $('close').onclick = close
  panel.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  panel.onclick = (e) => {
    if (e.target === panel && e.clientX < panel.getBoundingClientRect().left) close()
  }
  gear()
  weather()
  return ui
}
