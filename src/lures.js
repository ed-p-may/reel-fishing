import { detailRenderer } from './detail.js'
import * as T from 'three'
import { random } from './lake.js'
import { lures } from './fishing.js'

// Local X runs from the line tie to the tail. Each model is about one unit long.
const lengths = [0.081, 0.079, 0.116, 0.146, 0.087, 0.064]
const silver = 0xcedbe2
export function makeLure(id) {
  const body = new T.Group(),
    hinges = []
  const v = (...a) => new T.Vector3(...a)
  function part(geometry, color, x = 0, y = 0, z = 0, parent = body) {
    const m = new T.Mesh(
      geometry,
      new T.MeshPhongMaterial({ color, shininess: 60, specular: 0x697885, side: T.DoubleSide }),
    )
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }
  function oval(x, y, z, a, b, c, color) {
    const m = part(new T.SphereGeometry(1, 28, 18), color, x, y, z)
    m.scale.set(a, b, c)
    return m
  }
  function wire(points, r = 0.009, color = silver, parent = body) {
    const path = new T.CatmullRomCurve3(points.map((p) => v(...p)))
    return part(new T.TubeGeometry(path, 28, r, 6, false), color, 0, 0, 0, parent)
  }
  function ring(x, y) {
    const loop = part(new T.TorusGeometry(0.03, 0.006, 8, 28), silver, x, y)
    loop.rotation.y = 0.18
    const split = part(
      new T.TorusGeometry(0.03, 0.005, 7, 24, Math.PI * 1.72),
      0xf1ffff,
      x,
      y,
      0.009,
    )
    split.rotation.y = 0.18
  }
  function hook(x, y, triple = true) {
    const arm = new T.Group()
    arm.position.set(x, y, 0)
    body.add(arm)
    hinges.push(arm)
    ring(x, y)
    for (let i = 0; i < (triple ? 3 : 1); i++) {
      const bend = wire(
        [
          [0, -0.02, 0],
          [0, -0.168, 0],
          [0.035, -0.224, 0],
          [0.085, -0.214, 0],
          [0.111, -0.138, 0],
          [0.084, -0.166, 0],
        ],
        0.009,
        0xa0b5bc,
        arm,
      )
      bend.rotation.y = i * 2.094 + 0.26
    }
  }
  function eyes(x, y, z) {
    for (const s of [-1, 1]) {
      oval(x, y, s * z, 0.047, 0.047, 0.021, 0xe8ad39)
      oval(x, y, s * (z + 0.009), 0.036, 0.036, 0.021, 0x09101a)
      oval(x - 0.011, y + 0.012, s * (z + 0.028), 0.009, 0.009, 0.005, 0xfffff5)
    }
  }
  ring(0, 0)
  if (id === 3) {
    const path = new T.CatmullRomCurve3(
      [
        [0.02, 0, 0],
        [0.25, 0.064, 0],
        [0.64, -0.07, 0.032],
        [0.84, 0.059, 0],
        [0.936, 0.065, 0.01],
        [0.98, 0.005, 0.015],
        [0.957, -0.063, 0.008],
        [0.886, -0.078, 0],
      ].map((p) => v(...p)),
    )
    const worm = new T.TubeGeometry(path, 68, 0.035, 12, false)
    const a = worm.attributes.position
    for (let j = 0; j <= 68; j++) {
      const center = path.getPointAt(j / 68)
      for (let n = 0; n <= 12; n++) {
        const k = j * 13 + n
        const p = v()
          .fromBufferAttribute(a, k)
          .lerp(center, 0.91 * (j / 68) ** 3)
        a.setXYZ(k, p.x, p.y, p.z)
      }
    }
    worm.computeVertexNormals()
    oval(0.055, 0, 0, 0.062, 0.05, 0.049, 0x433d32)
    const plastic = part(worm, 0xb3452a)
    plastic.material.shininess = 105
    plastic.material.specular.setHex(0xffbaa4)
    for (let i = 0; i < 37; i++) {
      const t = i / 37
      const rib = part(new T.TorusGeometry(0.033, 0.009, 6, 10), i % 4 ? 0xc05a44 : 0xdc8761)
      rib.scale.setScalar(1 - 0.9 * t ** 3)
      rib.position.copy(path.getPointAt(t))
      rib.quaternion.setFromUnitVectors(v(0, 0, 1), path.getTangentAt(t))
    }
    wire([
      [0, 0, 0],
      [0.06, 0, 0],
      [0.092, 0.006, 0],
      [0.255, -0.021, 0],
      [0.325, -0.012, 0],
      [0.325, 0.05, 0],
      [0.285, 0.08, 0],
    ])
  } else if (id === 5) {
    const rng = random(927)
    oval(0.133, 0, 0, 0.121, 0.119, 0.112, 0xf35418)
    eyes(0.102, 0.02, 0.104)
    wire([
      [0.09, 0, 0],
      [0.58, 0, 0],
      [0.663, 0.055, 0],
      [0.622, 0.16, 0],
      [0.51, 0.164, 0],
      [0.555, 0.143, 0],
    ])
    for (let i = 0; i < 58; i++) {
      const a = (i % 7) * 0.897 + rng() * 0.33,
        y = Math.cos(a),
        z = Math.sin(a)
      const f = wire(
        [
          [0.18, 0, 0],
          [0.36, y * 0.05, z * 0.04],
          [0.53, y * 0.116 - 0.029, z * 0.09],
          [0.67 + rng() * 0.33, y * (0.122 + rng() * 0.069) - 0.113, z * (0.057 + rng() * 0.11)],
        ],
        0.007 + rng() * 0.015,
        [0xffce27, 0xf48c14, 0xfff7af, 0xffab16][i % 4],
      )
      const tips = f.geometry.attributes.position
      for (let j = 0; j < tips.count; j++) {
        const k = Math.floor(j / 7) / 28
        const p = v()
          .fromBufferAttribute(tips, j)
          .lerp(f.geometry.parameters.path.getPointAt(k), 0.995 * k ** 1.55)
        tips.setXYZ(j, p.x, p.y, p.z)
      }
      f.material.transparent = true
      f.material.opacity = 0.43 + 0.48 * rng()
      f.geometry.computeVertexNormals()
      hinges.push(f)
    }
    oval(0.25, 0, 0, 0.073, 0.069, 0.069, 0xa41e16)
  } else {
    const spoon = id === 0,
      pop = id === 4,
      deep = id === 1
    const radius = [0.142, 0.161, 0.079, 0, 0.128][id]
    const g = new T.CylinderGeometry(1, 1, 1, 64, 52, true)
    const { position: p } = g.attributes,
      colors = []
    const mix = new T.Color()
    for (let i = 0; i < p.count; i++) {
      const u = p.getY(i) + 0.5,
        y = p.getX(i),
        z = p.getZ(i)
      const f = pop ? Math.pow(1 - u, 0.64) : Math.sin(Math.PI * u) ** 0.59
      const h = f * radius * (deep ? 1.44 - u : spoon ? 0.57 + u * 0.83 : 1)
      p.setXYZ(
        i,
        0.016 + u * 0.89,
        h * y,
        (spoon ? -0.064 * (1 - y * y) + 0.006 * z : z * h * 0.75) * (spoon ? f : 1),
      )
      const [back, side, belly] = [
        [0x547180, 0xf1ffff, 0x99acb2],
        [0x233b2d, 0xc4d037, 0xff7624],
        [0x142e58, 0xbadfea, 0xfff8dc],
        [],
        [0x867945, 0xffe4a8, 0xfffbef],
      ][id]
      mix.set(side).lerp(new T.Color(y > 0 ? back : belly), y * y)
      if ((spoon && Math.abs(u + 0.14 * y - 0.53) < 0.078) || (pop && u < 0.24)) mix.set(0xd32818)
      if (
        deep &&
        u > 0.25 &&
        u < 0.85 &&
        y > -0.24 &&
        Math.abs(((u * 7) % 1) - 0.5) < 0.18 * (y + 0.42)
      )
        mix.set(0x324128)
      if (id === 2 && Math.abs(y - 0.1) < 0.1) mix.set(0x5896ae)
      if ((id === 2 || deep) && u > 0.23 && Math.abs(y) < 0.69)
        mix.multiplyScalar(0.87 + 0.22 * Math.sin(117 * u + y * 3) * Math.cos(14 * y))
      if (spoon && mix.g > 0.2) mix.multiplyScalar(0.72 + 0.42 * Math.cos(9 * y + u * 2))
      colors.push(...mix)
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.computeVertexNormals()
    const shell = part(g, 0xffffff)
    shell.material.vertexColors = true
    shell.material.specular.setHex(0xc8e2ef)
    shell.material.shininess = 48
    if (spoon) {
      shell.material.shininess = 87
      shell.material.specular.setHex(0xffffff)
      for (const s of [-1, 1]) {
        const pts = []
        for (let j = 0; j <= 16; j++) {
          const u = j / 16
          pts.push([
            0.016 + u * 0.89,
            s * Math.sin(Math.PI * u) ** 0.59 * radius * (0.57 + u * 0.83),
            0,
          ])
        }
        wire(pts, 0.006, 0xf4ffff)
      }
    }
    if (pop) {
      // Deep red cup, silver rim and feather dressing.
      const lip = part(new T.TorusGeometry(0.119, 0.012, 8, 28), 0xff6845, 0.002)
      lip.rotation.y = Math.PI / 2
      lip.scale.x = 0.77
      const cup = new T.SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(
        -Math.PI / 2,
      )
      const throat = part(cup, 0x88151a, 0.003)
      throat.scale.set(0.064, 0.119, 0.092)
      for (let j = -3; j <= 3; j++)
        wire(
          [
            [0.874, 0, 0],
            [0.968, j * 0.01, 0.018],
            [1.06, j * 0.018 - 0.018, 0.01],
          ],
          0.006,
          j % 2 ? 0xffe2ab : 0xe14023,
        )
    }
    if (!spoon) {
      eyes(0.145, 0.026, deep ? 0.115 : pop ? 0.085 : 0.041)
      hook(0.43, -radius * 0.89)
      if (!pop) {
        const bill = oval(0.071, -radius, 0, deep ? 0.196 : 0.127, 0.014, 0.078, 0xaad7e2)
        bill.rotation.z = 0.55
        bill.material.transparent = true
        bill.material.opacity = 0.78
        for (const s of [-1, 1]) {
          const z = (deep ? 0.118 : 0.055) * s
          wire(
            [
              [0.209, 0.044, z * 0.95],
              [0.244, 0, z],
              [0.191, -0.058, z * 0.85],
            ],
            0.009,
            0x455158,
          )
          if (!deep)
            wire(
              [
                [0.13, 0.049, z * 0.53],
                [0.48, 0.075, z * 0.53],
                [0.78, 0.049, z * 0.42],
              ],
              0.007,
              0x80c9ec,
            )
          if (!deep)
            wire(
              [
                [0.226, 0.01, z],
                [0.45, 0.017, z * 1.08],
                [0.817, 0.006, z * 0.55],
              ],
              0.007,
              0xe5f7fe,
            )
        }
      }
    }
    hook(0.91, 0)
  }
  return { body, hinges }
}

// Bake tackle-box portraits from the playable meshes with the existing WebGL context.
export function tackle(renderer, scene) {
  const models = lures.map((_, i) => makeLure(i))
  const studio = new T.Scene(),
    cam = new T.OrthographicCamera(-0.66, 0.66, 0.33, -0.33, 0.01, 5)
  const key = new T.DirectionalLight(0xffefd7, 2.1),
    rim = new T.DirectionalLight(0xb0ebff, 2.6)
  key.position.set(-2, 5, 3)
  rim.position.set(2, 1, -3)
  studio.add(key, rim, new T.HemisphereLight(0xfaffff, 0xffdec0, 1.68))
  const canvas = document.createElement('canvas')
  canvas.width = 320
  canvas.height = 160
  const ctx = canvas.getContext('2d')
  const portraits = []
  cam.position.set(-0.53, 0.32, 2.5)
  cam.lookAt(0.47, -0.084, 0)
  // The game canvas is still hidden at startup. Render each mesh once before
  // the loop starts and retain a transparent thumbnail for the HUD.
  const target = new T.WebGLRenderTarget(320, 160, { samples: 4 })
  target.texture.colorSpace = T.SRGBColorSpace
  const data = ctx.createImageData(320, 160)
  const bg = renderer.getClearColor(new T.Color()),
    alpha = renderer.getClearAlpha()
  renderer.setClearColor(0, 0)
  for (const { body } of models) {
    studio.add(body)
    renderer.setRenderTarget(target)
    renderer.render(studio, cam)
    renderer.setRenderTarget(null)
    renderer.readRenderTargetPixels(target, 0, 0, 320, 160, new Uint8Array(data.data.buffer))
    ctx.putImageData(data, 0, 0)
    portraits.push(canvas.toDataURL())
    scene.add(body)
    body.visible = false
  }
  renderer.setClearColor(bg, alpha)
  target.dispose()
  // Reuse the log's transparent renderer while the drawer is open. One canvas
  // follows mouse or keyboard focus, with the remaining thumbnails still.
  function preview(buttons) {
    const display = detailRenderer()
    display.setPixelRatio(1)
    display.setSize(384, 192, false)
    const canvas = display.domElement
    canvas.className = 'lureMotion'
    canvas.setAttribute('aria-hidden', 'true')
    let animated, frame, selection
    function focus(button) {
      if (selection === button) return
      selection?.classList.remove('examining')
      selection = button
      selection.classList.add('examining')
      selection.prepend(canvas)
      animated?.removeFromParent()
      animated = models[+button.dataset.lure].body.clone()
      animated.position.set(0, 0, 0)
      animated.visible = true
      animated.scale.setScalar(1)
      const source = models[+button.dataset.lure]
      for (const hinge of source.hinges)
        animated.children[source.body.children.indexOf(hinge)].rotation.z = 0
      studio.add(animated)
    }
    function tick(now) {
      const a = now * 0.0016
      animated.rotation.set(
        (selection.dataset.lure === '0' ? 0.62 : 0.43) * Math.cos(a),
        0.64 * Math.sin(a * 0.79),
        0.049 * Math.sin(a * 1.3),
      )
      cam.position.set(-1.05, 0.37, 2.5)
      cam.lookAt(
        0.46 * Math.cos(animated.rotation.y),
        -0.076,
        -0.46 * Math.sin(animated.rotation.y),
      )
      display.render(studio, cam)
      frame = requestAnimationFrame(tick)
    }
    for (const button of buttons) button.onpointerenter = button.onfocus = () => focus(button)
    focus([...buttons].find((b) => b.classList.contains('chosen')) || buttons[0])
    tick(0)
    return () => {
      cancelAnimationFrame(frame)
      animated.removeFromParent()
      canvas.remove()
      canvas.className = ''
      canvas.removeAttribute('aria-hidden')
    }
  }
  let previous
  return {
    preview,
    icon: (i) => '<img class="bait" alt="" src="' + portraits[i] + '">',
    show(i, t, point, yaw, roll, pitch, scale = 1) {
      if (previous) previous.visible = false
      if (!point) return
      const { body, hinges } = models[i]
      body.visible = true
      previous = body
      body.position.copy(point)
      body.rotation.set(roll, -yaw + Math.PI / 2, pitch, 'YZX')
      body.scale.setScalar(lengths[i] * scale)
      hinges.forEach((arm, j) => {
        arm.rotation.z =
          i === 5 ? 0.074 * Math.sin(t * 7 + j * 0.84) : 0.16 * Math.cos(t * 6 + j) - pitch * 0.82
      })
    },
  }
}
