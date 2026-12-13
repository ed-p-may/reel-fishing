import { landscapeMaps } from './textures.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { traffic } from './traffic.js'
import { benthos } from './benthos.js'
import { relics } from './relics.js'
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
  const [terrain, craft, character, maps, finds] = await Promise.all([
    embedded('data'),
    embedded('boats').then((bytes) => new GLTFLoader().parseAsync(bytes, '')),
    embedded('angler').then((bytes) => new GLTFLoader().parseAsync(bytes, '')),
    landscapeMaps(),
    embedded('relics').then((bytes) => new GLTFLoader().parseAsync(bytes, '')),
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
  const updateGround = landscape(scene, weather.month, sky.survey, maps)
  const visitors = traffic(scene)
  const bottom = benthos(scene, maps, sky.survey.time)
  const discoveries = relics(scene, finds.scene, maps, sky)
  const vegetation = aquaticPlants(scene)
  const player = lincoln(scene, weather.month, character.scene),
    fleet = boats(scene, craft.scene, maps.ash),
    birds = geese(scene)
  const finishes = new Set()
  craft.scene.traverse(part => {
    if (!part.isMesh || part.material.transparent || part.material.name === 'Fabric') return
    part.material.userData.dryRoughness = part.material.roughness
    finishes.add(part.material)
  })
  let raining
  controls = play(scene, camera, renderer, player, fleet, sky, weather, discoveries)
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
      const distance = camera.position.distanceToSquared(m.position)
      m.visible = distance < 420 ** 2
      m.userData.details.visible = distance < 95 ** 2
      m.position.y = 0.028 * Math.sin(t * 1.65 + i)
      m.rotation.z = 0.025 * Math.sin(t * 1.78 + i) + (m.userData.heel || 0)
      m.userData.heel = 0
    })
    const close = controls.update(dt, t)
    updateGround(camera.position)
    vegetation(camera.position, weather.month)
    bottom(camera.position, weather.month)
    const visitor = visitors(weather, dt, t, camera.position)
    let flock
    for (const bird of birds) {
      const point = bird(t, weather)
      if (!point) continue
      if (!flock || point.distanceToSquared(camera.position) < flock.distanceToSquared(camera.position))
        flock = point
    }
    controls.environment(dt, weather, flock, visitor)
    if (raining !== !!weather.rain) {
      // Copies share materials, so update each finish once when conditions change.
      raining = !!weather.rain
      for (const material of finishes) {
        material.roughness = weather.rain ? material.userData.wetRoughness ?? (material.name === 'Carpet' ? 0.8 : material.name === 'Polymer' ? 0.27 : material.userData.wetTint ? 0.16 : 0.22) : material.userData.dryRoughness
        if (material.userData.wetTint)
          material.color.setScalar(weather.rain ? material.userData.wetTint : 1)
      }
    }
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
