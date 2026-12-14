// One-time asset conversion. Run with Node 24 and Playwright's ESM entry point.
// The normal game and Mac build need neither Chrome nor the browser sources.
import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
import { brotliCompressSync, constants } from 'node:zlib'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const bundle = await build({
  entryPoints: ['tools/shore-scene.js'], bundle: true, write: false,
  plugins: [{
    name: 'expose-land-builders',
    setup(builder) {
      builder.onLoad({ filter: /\/src\/sites\.js$/ }, ({ path }) => ({
        contents: readFileSync(path, 'utf8') + '\nexport { limits }',
      }))
      builder.onLoad({ filter: /\/src\/land\.js$/ }, ({ path }) => ({
        contents: readFileSync(path, 'utf8') + '\nexport { ground, shoreline, rng }',
      }))
    },
  }],
})
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ offline: true })
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  const lake = Buffer.concat(['bowl', 'hills', 'cover', 'sentinel'].map(n => readFileSync('data/' + n + '.bin')))
  const length = await page.evaluate(bytes => window.bake(Uint8Array.from(atob(bytes),
    c => c.charCodeAt(0)).buffer), lake.toString('base64'))
  const chunks = []
  for (let offset = 0; offset < length; offset += 2 ** 21) {
    const encoded = await page.evaluate(i => window.shore.subarray(i, i + 2 ** 21).toBase64(), offset)
    chunks.push(Buffer.from(encoded, 'base64'))
  }
  const data = brotliCompressSync(Buffer.concat(chunks), {
    params: { [constants.BROTLI_PARAM_QUALITY]: 5 },
  })
  console.log(length, 'bytes compressed to', data.length)
  writeFileSync(process.argv[2] || 'data/shore.bin', data)
} finally {
  await browser.close()
}
