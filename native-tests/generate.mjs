import { readFileSync, writeFileSync } from 'node:fs'
import { beachStart, patches, ramp, rampStart } from '../src/access.js'
import { grade } from '../src/ground.js'
import { hillEdge, hillHeight, surveyEdge } from '../src/hills.js'
import { brightness, forest, height, initLake, offset, patchHeight, siteDocks, start } from '../src/lake.js'

const inputs = ['bowl', 'hills', 'cover', 'sentinel'].map(name =>
  readFileSync(new URL('../data/' + name + '.bin', import.meta.url)))
initLake(Uint8Array.from(Buffer.concat(inputs)).buffer)
siteDocks()

const starts = Object.entries({
  Dock: { ...offset(start, 7), yaw: start.yaw, feet: 0.52 },
  Ramp: { ...rampStart, feet: height(rampStart.x, rampStart.z) },
  Beach: { ...beachStart, feet: height(beachStart.x, beachStart.z) },
}).map(([name, { x, z, yaw, feet }]) => ({ name, x, z, yaw, feet }))

const samples = []
function sample(name, x, z) {
  const y = height(x, z)
  const woods = forest(x, z)
  samples.push({
    name, x, z, height: y, grade: grade(x, z), hill: hillHeight(x, z),
    patch: patchHeight(x, z), forest: Number.isFinite(woods) ? woods : null, brightness: brightness(x, z),
  })
}

function shore(name, location, reach) {
  for (let along = -reach; along < reach; along += 0.5) {
    const a = offset(location, along), b = offset(location, along + 0.5)
    if (height(a.x, a.z) >= 0 && height(b.x, b.z) < 0) {
      sample(name + ' dry', a.x, a.z)
      sample(name + ' submerged', b.x, b.z)
      return
    }
  }
  throw new Error('No shoreline crossing for ' + name)
}

shore('fishing dock', start, 2)
shore('west ramp', ramp, 25)
shore('Town Beach', beachStart, 80)
for (const { name, x, z } of starts) sample(name + ' start', x, z)

for (const [i, [left, top, right, bottom]] of patches.entries()) {
  const x = (left + right) / 2 + 0.375, z = (top + bottom) / 2 + 0.625
  const name = i === 0 ? 'west patch ' : 'east patch '
  for (const d of [-0.5, 0, 0.5, 1.5, 2]) {
    sample(name + 'left ' + d, left + d, z)
    sample(name + 'right ' + d, right - d, z)
    sample(name + 'top ' + d, x, top + d)
    sample(name + 'bottom ' + d, x, bottom - d)
  }
  sample(name + 'interior', x, z)
}

for (const coordinate of [surveyEdge - 0.5, surveyEdge, hillEdge - 0.5, hillEdge, 1730, 2035, 2340]) {
  sample('east ' + coordinate, coordinate, 47.75)
  sample('north ' + coordinate, -113.25, -coordinate)
}
for (const [x, z] of [[0, 0], [101.5, 0], [0, 101.5], [-101.5, 0], [0, -101.5], [-412.25, 101.125],
  [8000, -8000], [-8000, 8000], [8050, 8300]]) {
  sample('grid axes or extent', x, z)
}

const raw = inputs.map((data, grid) => {
  const size = [1501, 501, 400, 500][grid]
  return [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1],
    [size >> 1, size >> 1], [27, 153], [153, 27]].map(([column, row]) => {
    const i = column + row * size
    return { grid, column, row, value: grid < 2 ? data.readInt16LE(i * 2) : data[i] }
  })
}).flat()
const fixture = { starts, raw, samples }
const lines = rows => '[\n' + rows.map(row => '    ' + JSON.stringify(row)).join(',\n') + '\n  ]'
writeFileSync(new URL('./terrain.json', import.meta.url), '{\n' +
  Object.entries(fixture).map(([name, rows]) => '  "' + name + '": ' + lines(rows)).join(',\n') +
  '\n}\n')
