import * as T from 'three'
import { random } from './lake.js'

// A small symbol leaves the launch notices readable even when the
// lettering falls below a pixel. The game supplies all printed copy.
function symbol(ctx, title, x, y, r) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(r, r)
  ctx.lineWidth = 0.12
  ctx.beginPath()
  if (title === 'BOATING') {
    ctx.moveTo(-1, 0)
    ctx.lineTo(1, 0)
    ctx.lineTo(0.64, 0.43)
    ctx.lineTo(-0.66, 0.43)
    ctx.fill()
    ctx.fillRect(-0.42, -0.46, 0.62, 0.39)
  } else if (title === 'FISHING' || title === 'MassWildlife') {
    ctx.ellipse(0.16, 0, 0.8, 0.4, 0, 0, 6.29)
    ctx.moveTo(-0.46, 0)
    ctx.lineTo(-1, -0.43)
    ctx.lineTo(-1, 0.43)
    ctx.fill()
  } else if (title === 'CLEAN' || title === 'STOP') {
    ctx.arc(0, 0.16, 0.58, 0, Math.PI)
    ctx.lineTo(0, -0.88)
    ctx.fill()
  } else {
    for (const a of [-0.19, 0.19]) {
      ctx.moveTo(-1, a)
      for (let i = 1; i <= 20; i++) ctx.lineTo(i / 10 - 1, a + 0.13 * Math.sin(0.63 * i))
    }
    ctx.stroke()
    if (title === 'NO SWIMMING') {
      ctx.strokeStyle = '#9f3626'
      ctx.beginPath()
      ctx.arc(0, 0, 1, 0, Math.PI * 2)
      ctx.moveTo(-0.71, -0.71)
      ctx.lineTo(0.71, 0.71)
      ctx.stroke()
    }
  }
  ctx.restore()
}

export function boltInset(width, height) {
  return width < 0.5 ? 0.048 : Math.min(0.044, height * 0.062)
}

// Paint in the plane of each sign. The lettering and border share the same
// filtered image, so they remain registered at oblique angles.
export function signFace(width, height, rows, rain, seed, pitch, crest) {
  const canvas = document.createElement('canvas')
  canvas.width = !rows ? 256 : width < 0.5 ? 320 : 1024
  canvas.height = Math.round(canvas.width * height / width)
  const ctx = canvas.getContext('2d')
  const w = canvas.width, h = canvas.height
  const ivory = '#faf3df', ink = '#254f34'
  ctx.fillStyle = ivory
  ctx.fillRect(0, 0, w, h)
  if (rows) {
    const dy = h / rows.length
    rows.forEach((items, j) => {
      const dx = w / items.length
      items.forEach(([bg, ...lines], k) => {
        const pale = bg[1] === 'e' || bg[1] === 'f'
        const x = k * dx, y = j * dy
        const border = Math.min(11, dx * 0.028)
        ctx.fillStyle = bg === '#ecebe1' ? ivory : bg
        ctx.fillRect(x + 2, y + 2, dx - 4, dy - 4)
        ctx.strokeStyle = ctx.fillStyle = pale ? ink : ivory
        ctx.lineWidth = Math.max(2, border * (width < 0.5 ? 1.06 : 0.45))
        ctx.strokeRect(x + border, y + border, dx - 2 * border, dy - 2 * border)
        if (items.length > 2) {
          ctx.fillStyle = '#332413'
          ctx.fillRect(x, y, dx, 3)
          ctx.fillRect(x, y, 3, dy)
          ctx.fillStyle = pale ? ink : ivory
        }
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        const kiosk = items.length > 2, small = width < 0.5
        const center = y + dy * (kiosk ? 0.63 : small ? 0.555 : 0.5)
        const step = kiosk ? dx * 0.19 : small ? dy * 0.28 : (dy - 5 * border) / lines.length
        if (kiosk) symbol(ctx, lines[0], x + dx / 2, y + dy * 0.26, dx * 0.14)
        lines.forEach((line, i) => {
          const size = small ? dx * (i ? 0.246 : 0.355) :
            kiosk ? dx * (line.length > 9 ? 0.119 : 0.15) :
              Math.min(step * (i ? 0.56 : 0.68), dx * (line.length > 29 && !crest ? 0.048 : 0.158))
          ctx.font = 'bold ' + size + 'px Arial'
          ctx.fillText(line, x + dx / 2, center + (i + 0.5 - lines.length / 2) * step,
            dx - (crest || line.length > 29 ? 11.9 : kiosk ? 7.8 : 6.1) * border)
        })
      })
    })
  } else {
    // The original lake and three evergreens, painted on a turned disk.
    ctx.fillStyle = '#498193'
    ctx.fillRect(31, 153, 194, 34)
    ctx.fillStyle = '#8cb6bc'
    for (let i = 0; i < 9; i++) ctx.fillRect(37 + i * 18, 159 + 8 * (i % 3), 14, 2)
    ctx.fillStyle = ink
    for (const [x, top, r] of [[72, 71, 29], [129, 29, 36], [183, 62, 28]]) {
      ctx.beginPath()
      ctx.moveTo(x, top)
      for (const s of [1, -1]) {
        for (let i = 0; i < 9; i++) {
          const j = s > 0 ? i : 8 - i
          const reach = j / 8
          ctx.lineTo(x + s * r * (0.23 + 0.77 * reach) * (j % 2 ? 0.59 : 1), top + (153 - top) * (0.32 + reach * 0.68))
        }
      }
      ctx.fill()
    }
  }
  const rng = random(seed)
  if (rows) {
    const inset = boltInset(width, height) * w / width
    for (const x of pitch ? [0.5 - pitch / width, 0.5 + pitch / width] : [0.5]) {
      for (const y of [inset, h - inset]) {
        const size = (0.018 + 0.011 * rng()) * w / width
        const stain = ctx.createRadialGradient(w * x, y, 0, w * x + size * (rng() - 0.5) * 0.34, y + size * 0.23, size)
        stain.addColorStop(0, '#412907d6')
        stain.addColorStop(1, '#aa470500')
        ctx.fillStyle = stain
        ctx.fillRect(w * x - size, y - size, size * 2, size * 2)
        for (let j = 0; j < 9; j++) {
          ctx.fillStyle = '#8d4d1d53'
          ctx.fillRect(w * x + (rng() - 0.5) * size, y, 1.1 + rng() * 2, rng() * size * (2.3 + rng() * 3.1))
        }
      }
    }
  }
  if (crest) {
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = '#87512223'
      ctx.fillRect(w * (0.44 + 0.12 * rng()), 0, 1.8 + rng() * 2.4, rng() * h * 0.26)
    }
  }
  for (let i = 0; i < w * h / 57; i++) {
    const x = rng() * w, y = rng() * h
    const edge = Math.min(x, y, w - x, h - y)
    ctx.fillStyle = rng() > 0.54 ? '#653d1b' : '#fefbee'
    ctx.globalAlpha = edge < 16 ? rng() * 0.84 : rng() * 0.08
    ctx.fillRect(x, y, 0.7 + rng() * 2.4, 1 + rng() * 2.5)
  }
  for (let i = 0; i < w / 2; i++) {
    const horizontal = rng() < 0.6
    const edge = rng() ** 2 * 14
    const x = horizontal ? w * rng() : rng() < 0.5 ? edge : w - edge
    const y = horizontal ? rng() < 0.5 ? edge : h - edge : h * rng()
    ctx.globalAlpha = rng() * 0.77
    ctx.fillStyle = rng() < 0.77 ? '#69452b' : ivory
    ctx.fillRect(x, y, 1 + 4 * rng(), 1 + 6 * rng())
  }
  for (let i = 0; i < w / 12; i++) {
    ctx.fillStyle = '#613515'
    ctx.globalAlpha = 0.015 + rng() * 0.084
    ctx.fillRect(rng() * w, rng() * h * 0.2, 0.5 + rng() * 1.3, rng() ** 2 * h * 0.74)
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  const material = new T.MeshLambertMaterial({ map: texture })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rain = rain
    shader.fragmentShader = 'uniform float rain;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
      float glaze=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),3.);
      vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      // Let the damp enamel pick up the brighter sky above the trees.
      float skyline=reflected.y+.055*sin(13.*reflected.x)+.023*cos(21.*reflected.z);
      float band=smoothstep(-.19,.087,skyline);
      outgoingLight*=1.28-.72*rain;
      float lightLevel=clamp(length(outgoingLight)*5.,0.,1.);
      float film=(.015+.24*glaze+.39*band)*(.05+.95*smoothstep(.03,.35,diffuseColor.r));
      outgoingLight+=lightLevel*vec3(.71,.8,.85)*(.007+.044*glaze+rain*film)*(.7+.3*vMapUv.y);
      #include <opaque_fragment>`,
    )
  }
  const mesh = new T.Mesh(rows ? new T.PlaneGeometry(width, height) : new T.CircleGeometry(width / 2, 48), material)
  mesh.receiveShadow = true
  return mesh
}
