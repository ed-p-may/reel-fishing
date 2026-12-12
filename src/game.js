import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { traffic } from './traffic.js'
import { aquaticPlants } from './aquatic.js'
import * as T from 'three'
import { initLake, siteDocks } from './lake.js'
import { observe, clock } from './weather.js'
import { lincoln, boats, geese } from './models.js'
import { landscape } from './land.js'
import { lighting } from './sky.js'

import { play } from './play.js'
async function embedded(id) {
  const bytes = Uint8Array.from(atob(document.getElementById(id).textContent), (c) =>
    c.charCodeAt(0),
  )
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}
async function run() {
  const [terrain, character] = await Promise.all([
    embedded('data'),
    embedded('angler').then((bytes) => new GLTFLoader().parseAsync(bytes, '')),
  ])
  initLake(terrain)
  siteDocks()
  const weather = clock()
  let controls
  observe(weather, () => controls?.weather())
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  document.getElementById('game').append(renderer.domElement)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(54, 1, 0.075, 16500)
  const sky = lighting(scene, renderer, camera)
  const timber = landscape(scene, weather.month, sky.survey)
  const visitors = traffic(scene)
  const vegetation = aquaticPlants(scene)
  const player = lincoln(scene, weather.month, character.scene),
    fleet = boats(scene, timber),
    birds = geese(scene)
  controls = play(scene, camera, renderer, player, fleet, sky, weather)
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5, 2100 / innerWidth))
    renderer.setSize(innerWidth, innerHeight)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  resize()
  addEventListener('resize', resize)
  document.getElementById('loading').remove()
  let prev = performance.now(),
    t = 0
  function frame(now) {
    // The first frame timestamp can predate initialization in a busy tab.
    const dt = T.MathUtils.clamp((now - prev) * 0.001, 0, 0.08)
    prev = now
    t += dt
    fleet.forEach((m, i) => {
      m.userData.setRain(!!weather.rain)
      m.position.y = 0.028 * Math.sin(t * 1.65 + i)
      m.rotation.z = 0.025 * Math.sin(t * 1.78 + i) + (m.userData.heel || 0)
      m.userData.heel = 0
    })
    const close = controls.update(dt, t)
    vegetation(camera.position, weather.month)
    visitors(weather, dt, t, camera.position)
    birds.forEach((f) => f(t, weather))
    sky.update(weather, t, dt)
    sky.render(close)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
run().catch((e) => {
  console.error(e)
  document.getElementById('loading').textContent =
    'Use a current browser with WebGL 2 · ' + e.message
})
