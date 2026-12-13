import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { initLake, siteDocks } from '../src/lake.js'
import { seasonMaps } from './seasonal.mjs'

const terrain = Buffer.concat(await Promise.all(
  ['bowl.bin', 'hills.bin', 'cover.bin', 'sentinel.bin'].map(name => readFile('data/' + name)),
))
initLake(terrain.buffer)
siteDocks()
const js = await build({
  define: { __SEASON_MAPS__: JSON.stringify(seasonMaps()) },
  bundle: true,
  loader: { '.webp': 'dataurl' },
  entryPoints: ['src/game.js'],
  format: 'iife',
  target: 'es2022',
  write: false,
  minify: true,
  legalComments: 'inline',
})
const data = gzipSync(terrain, { level: 9 }).toString('base64')
const angler = gzipSync(await readFile('data/lincoln.glb'), { level: 9 }).toString('base64')
const boats = gzipSync(await readFile('data/boats.glb'), { level: 9 }).toString('base64')
const relics = gzipSync(await readFile('data/relics.glb'), { level: 9 }).toString('base64')
const sounds = (await readFile('data/sounds.mp3')).toString('base64')
const css = await readFile('src/style.css', 'utf8')
const html = (await readFile('src/game.html', 'utf8'))
  .replace('/*CSS*/', () => css)
  .replace('/*ANGLER*/', () => angler)
  .replace('/*BOATS*/', () => boats)
  .replace('/*RELICS*/', () => relics)
  .replace('/*SOUNDS*/', sounds)
  .replace('/*DATA*/', data)
  .replace('/*GAME*/', () => js.outputFiles[0].text.replaceAll('</script', '<\\/script'))
const license = await readFile('node_modules/three/LICENSE', 'utf8')
await writeFile('Stockbridge Bowl.html', html + '\n<!-- ' + license + ' -->')
