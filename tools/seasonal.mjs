// Build the reference once, outside the player's clock and resident population.
import { species } from '../src/ecology.js'
import { Population } from '../src/population.js'
import { clock } from '../src/weather.js'

const width = 40, height = 54, step = 40 // metres per cell, centered on the main Bowl

function survey(month, samples) {
  // Noon Eastern on the 15th. March through October use daylight time in 2026.
  const hour = month >= 3 && month <= 10 ? 16 : 17
  const w = { ...clock(new Date(Date.UTC(2026, month - 1, 15, hour))), wind: 3, cloud: 0.25 }
  const population = new Population()
  // Each advance visits a 19 × 19 block of 12 m home cells. Tile those
  // blocks without overlap and keep the clock still as we cross the lake.
  for (let x = -684; x <= 684; x += 228) {
    for (let z = -1140; z <= 1140; z += 228) {
      population.advance(w, { x, z }, 0)
      for (const fish of population.near) {
        const col = fish.x / step + width / 2
        const row = fish.z / step + height / 2
        if (col < 0 || col >= width || row < 0 || row >= height) continue
        const sample = samples[fish.id]
        sample.depths.push(fish.feet)
        // Smooth over nearby cells so one school's exact position doesn't
        // masquerade as a permanent fishing spot.
        for (let j = Math.max(0, Math.floor(row) - 3); j <= Math.min(height - 1, row + 3); j++) {
          for (let i = Math.max(0, Math.floor(col) - 3); i <= Math.min(width - 1, col + 3); i++) {
            const r2 = (i + 0.5 - col) ** 2 + (j + 0.5 - row) ** 2
            sample.density[j * width + i] += Math.exp(-r2 / 3)
          }
        }
      }
    }
  }
}

export function seasonMaps() {
  const maps = species.map(() => [])
  for (const [season, start] of [['Spring', 3], ['Summer', 6], ['Fall', 9], ['Winter', 12]]) {
    const samples = species.map(() => ({ depths: [], density: new Float64Array(width * height) }))
    for (let m = start; m < start + 3; m++) survey((m - 1) % 12 + 1, samples)
    samples.forEach(({ depths, density }, id) => {
      if (!depths.length) throw new Error('Empty ' + season + ' survey for ' + species[id].name)
      depths.sort((a, b) => a - b)
      const quartile = q => Math.round(depths[Math.floor(q * depths.length)])
      const peak = Math.max(...density)
      const pixels = Buffer.from(density.map(value => Math.round(255 * Math.sqrt(value / peak))))
      maps[id].push({ season, lo: quartile(0.25), hi: quartile(0.75), pixels: pixels.toString('base64') })
    })
  }
  return { width, height, step, maps }
}
