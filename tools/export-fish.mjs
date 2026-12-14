// One-time art conversion. Normal Mac builds only consume data/angling.glb.
// Use a local Playwright installation with Chrome and the locked project dependencies.
import { build } from 'esbuild'
import { writeFileSync } from 'node:fs'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { outputFiles } = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    import * as T from 'three'
    import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
    import { anatomy, animatedFish } from './src/fish.js'
    import { makeLure } from './src/lures.js'
    import { shoals } from './src/shoals.js'
    import { species } from './src/ecology.js'
    window.library = async () => {
      const pool = new T.Group(), library = new T.Scene()
      shoals(pool)
      species.forEach(({max}, id) => {
        const { fish } = animatedFish(anatomy(id, max))
        fish.name = 'Catch' + id
        fish.children.forEach((part, i) => {
          part.name = (part.userData.paired ? 'Paired' : 'Part') + id + '_' + i
        })
        const { body, hinges } = makeLure(id)
        body.name = 'Bait' + id
        hinges.forEach((part,i) => part.name = 'Hinge' + id + '_' + i)
        const source = pool.children[id]
        const shoal = new T.Mesh(source.geometry, source.material)
        shoal.name = 'Shoal' + id
        library.add(fish, body, shoal)
      })
      library.traverse(m => {
        if (!m.isMesh) return
        const {map, color, side, opacity, transparent, vertexColors} = m.material
        if (map && !transparent) map.userData.mimeType = 'image/jpeg'
        m.material = new T.MeshStandardMaterial({map, color, side, opacity, transparent, vertexColors, roughness: .38})
        m.geometry.normalizeNormals()
      })
      const buffer = await new GLTFExporter().parseAsync(library, {binary:true, maxTextureSize:1024})
      const reader = new FileReader()
      return new Promise((resolve,reject) => {
        reader.onload = () => resolve(reader.result.split(',')[1])
        reader.onerror = reject
        reader.readAsDataURL(new Blob([buffer]))
      })
    }` }, bundle: true, write: false,
})
const browser = await chromium.launch({channel: 'chrome', headless: true})
try {
  const page = await browser.newPage({offline:true})
  await page.addScriptTag({content:outputFiles[0].text})
  const bytes = Buffer.from(await page.evaluate(() => window.library()), 'base64')
  if (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(8) !== bytes.length) throw Error('Incomplete library')
  writeFileSync('data/angling.glb', bytes)
  console.log(bytes.length, 'bytes')
} finally {
  await browser.close()
}
