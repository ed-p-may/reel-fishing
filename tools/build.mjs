import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
const js = await build({
  bundle: true,
  entryPoints: ['src/game.js'],
  format: 'iife',
  target: 'es2022',
  write: false,
  minify: true,
  legalComments: 'inline',
})
const bytes = await Promise.all(
  ['bowl.bin', 'hills.bin', 'cover.bin', 'sentinel.bin'].map((name) => readFile('data/' + name)),
)
const data = gzipSync(Buffer.concat(bytes), { level: 9 }).toString('base64')
const angler = gzipSync(await readFile('data/lincoln.glb'), { level: 9 }).toString('base64')
const boats = gzipSync(await readFile('data/boats.glb'), { level: 9 }).toString('base64')
const css = await readFile('src/style.css', 'utf8')
const html = (await readFile('src/game.html', 'utf8'))
  .replace('/*CSS*/', () => css)
  .replace('/*ANGLER*/', () => angler)
  .replace('/*BOATS*/', () => boats)
  .replace('/*DATA*/', data)
  .replace('/*GAME*/', () => js.outputFiles[0].text.replaceAll('</script', '<\\/script'))
const license = await readFile('node_modules/three/LICENSE', 'utf8')
await writeFile('Stockbridge Bowl.html', html + '\n<!-- ' + license + ' -->')
