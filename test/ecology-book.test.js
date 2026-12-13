import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { seasonMaps } from '../tools/seasonal.mjs'
import { initLake, siteDocks } from '../src/lake.js'
import { lakeState, water } from '../src/water.js'
import { refuge, species } from '../src/ecology.js'
import { chapters } from '../src/ecology-book.js'

initLake(Buffer.concat(['bowl', 'hills', 'cover', 'sentinel'].map(n => readFileSync('data/' + n + '.bin'))).buffer)
siteDocks()
const survey = seasonMaps()
const summer = { month: 7, day: 25, time: '1:00 PM', altitude: 1, cloud: 0.1, wind: 3 }
const winter = { month: 1, day: 15, time: '8:00 AM', altitude: 0.1 }

test('every guide species has a matching portrait and all book links resolve offline', () => {
  const pages = chapters(summer, survey)
  const ids = new Set(pages.map(p => p.id))
  assert.equal(ids.size, pages.length)
  const fish = pages.filter(p => p.fish != null)
  assert.equal(fish.length, species.length)
  for (const [id, s] of species.entries()) {
    const page = fish.find(p => p.fish === id)
    assert.equal(page.title, s.name)
    assert.ok(s.name.toLowerCase().includes(page.id))
    assert.ok(page.body.includes('aria-label="' + s.name + ' in side view"'))
  }
  for (const { body } of pages) {
    assert.doesNotMatch(body, /NaN|undefined|https?:\/\//)
    for (const [, id] of body.matchAll(/data-page="([^"]+)"/g)) assert.ok(ids.has(id), id)
    for (const [svg] of body.matchAll(/<svg [^>]+>/g)) assert.match(svg, /role="img" aria-label="[^"]+"/)
  }
})

test('the basin chart follows the seasonal model and the survey illustration stays historical', () => {
  const pages = [winter, summer].map(w => {
    const book = chapters(w, survey)
    const chart = book.find(p => p.id === 'layers').body
    const lake = lakeState(w)
    const { lo, hi } = refuge(lake)
    assert.ok(chart.includes(w.time))
    assert.ok(chart.includes(lo + ' to ' + hi + ' ft'))
    for (const d of [1, 21, 40]) {
      const env = water(lake, { exposure: lake.light, silt: 0, warming: 0 }, d)
      const row = chart.split('>' + d + ' ft</text>')[1].split('</g>')[0]
      assert.ok(row.includes('>' + Math.round(32 + 1.8 * env.temp) + '°</text>'))
      assert.ok(row.includes('>' + env.oxygen.toFixed(1) + '</text>'))
    }
    return { chart, section: book.find(p => p.id === 'bowl').body }
  })
  assert.notEqual(pages[0].chart, pages[1].chart)
  assert.equal(pages[0].section, pages[1].section)
})

test('each species gets four mapped depth bands from its own main-basin census', () => {
  const pages = chapters(winter, survey)
  const { width, height, maps } = survey
  assert.equal(maps.length, species.length)
  for (const [id, seasons] of maps.entries()) {
    const { body } = pages.find(p => p.fish === id)
    assert.deepEqual(seasons.map(m => m.season), ['Spring', 'Summer', 'Fall', 'Winter'])
    assert.equal(body.match(/class="seasonMap"/g).length, 4)
    assert.equal(new Set(seasons.map(m => m.pixels)).size, 4)
    for (const { lo, hi, pixels } of seasons) {
      assert.ok(lo >= 0 && lo < hi && hi <= 40)
      assert.ok(body.includes(lo + ' to ' + hi + ' ft'))
      const grid = Buffer.from(pixels, 'base64')
      assert.equal(grid.length, width * height)
      assert.equal(Math.max(...grid), 255)
      assert.equal(grid[0], 0)
    }
  }
  const [trout, perch, pickerel, bass, crappie, bluegill] = maps
  assert.ok(trout[1].lo > trout[3].hi && trout[1].lo > pickerel[1].hi)
  for (const fish of [perch, bass, crappie, bluegill]) assert.ok(fish[3].lo > fish[1].lo)
  // In summer, the central basin favors trout and the east shelf favors bluegill.
  const at = (fish, x, z) => Buffer.from(fish[1].pixels, 'base64')[
    Math.floor(z / survey.step + height / 2) * width + Math.floor(x / survey.step + width / 2)]
  assert.ok(at(trout, 20, -100) > at(trout, 460, -100))
  assert.ok(at(bluegill, 20, -100) < at(bluegill, 460, -100))
})
