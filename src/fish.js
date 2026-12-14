import * as T from 'three'
import { detailRenderer } from './detail.js'
import { random, clamp } from './lake.js'

// Fractions of total length. Each station describes centre height, vertical
// radius and half breadth. The fork and fin outlines extend beyond the body.
const forms = [
  {
    h: 0.11,
    w: 0.059,
    fork: 0.05,
    eye: [0.104, 0.022, 0.015],
    gill: 0.207,
    jaw: 0.121,
    colors: ['26392f', '719675', 'bac8b5', 'e9d5cc', 'fff5d9'],
    fin: '92785e',
    dorsal: [
      [0.402, 0.54, 0.084, 0],
      [0.733, 0.78, 0.029, 0],
    ],
    anal: 0.67,
    pelvic: 0.47,
  },
  {
    h: 0.137,
    w: 0.067,
    fork: 0.074,
    eye: [0.114, 0.037, 0.022],
    gill: 0.238,
    jaw: 0.099,
    colors: ['303e21', '849431', 'edc84f', 'ffe895', 'fff8db'],
    fin: 'b59344',
    dorsal: [
      [0.267, 0.464, 0.145, 13],
      [0.51, 0.688, 0.084, 0],
    ],
    anal: 0.58,
    pelvic: 0.286,
  },
  {
    h: 0.071,
    w: 0.046,
    fork: 0.089,
    eye: [0.163, 0.021, 0.014],
    gill: 0.259,
    jaw: 0.214,
    colors: ['2b3b23', '566832', '829044', 'd6cd79', 'fff0c5'],
    fin: 'ac8243',
    dorsal: [[0.658, 0.776, 0.077, 0]],
    anal: 0.677,
    pelvic: 0.476,
  },
  {
    h: 0.149,
    w: 0.081,
    fork: 0.025,
    eye: [0.123, 0.042, 0.021],
    gill: 0.271,
    jaw: 0.245,
    colors: ['223627', '58723e', 'a7b16a', 'e2dfab', 'fff8e7'],
    fin: '847945',
    dorsal: [
      [0.306, 0.511, 0.085, 10],
      [0.504, 0.71, 0.095, 0],
    ],
    anal: 0.596,
    pelvic: 0.304,
  },
  {
    h: 0.193,
    w: 0.061,
    fork: 0.055,
    eye: [0.135, 0.049, 0.027],
    gill: 0.257,
    jaw: 0.158,
    colors: ['263d39', '628478', 'bed1b4', 'dce6ce', 'fffbdf'],
    fin: '7d9886',
    dorsal: [
      [0.359, 0.505, 0.115, 8],
      [0.492, 0.714, 0.12, 0],
    ],
    anal: 0.467,
    pelvic: 0.291,
  },
  {
    h: 0.212,
    w: 0.077,
    fork: 0.048,
    eye: [0.132, 0.05, 0.027],
    gill: 0.268,
    jaw: 0.086,
    colors: ['273c39', '377477', 'a9aa54', 'eca347', 'ffcb79'],
    fin: '83845e',
    dorsal: [
      [0.258, 0.516, 0.095, 10],
      [0.51, 0.704, 0.099, 0],
    ],
    anal: 0.487,
    pelvic: 0.276,
  },
]
export function anatomy(id, length) {
  const form = forms[id],
    pike = id === 2,
    deep = id >= 4
  const rng = random(Math.round(length * 100) + id * 701)
  const h = form.h * (0.95 + 0.1 * rng()),
    w = form.w * (0.89 + 0.22 * rng())
  const lip = [-0.012, 0, -0.011, 0.027, 0.029, 0.01][id]
  const stations = [
    [0, lip, 0, 0],
    [
      pike ? 0.005 : 0.009,
      lip - 0.003,
      pike ? 0.018 : deep || id === 3 ? 0.024 : 0.017,
      pike ? 0.031 : 0.018,
    ],
    [
      pike ? 0.083 : 0.055,
      lip * 0.4,
      pike ? 0.019 : h * (id === 3 ? 0.518 : 0.345),
      w * (pike ? 0.93 : 0.55),
    ],
    [pike ? 0.134 : 0.11, lip * 0.13, pike ? 0.027 : h * (id === 3 ? 0.62 : 0.54), w * 0.81],
    [0.196, 0.001, h * 0.79, w * 0.94],
    [0.31, 0.005, h * 0.983, w],
    [0.39, 0.005, h, w * 0.98],
    [0.53, 0.004, h * (pike ? 0.98 : 0.91), w * 0.84],
    [0.66, 0.002, h * (deep ? 0.57 : pike ? 0.85 : 0.69), w * 0.57],
    [0.744, 0.003, h * (pike ? 0.63 : 0.39), w * 0.34],
    [0.81, 0.006, deep ? 0.048 : pike ? 0.024 : 0.038, 0.014],
    [0.858, 0.005, deep ? 0.051 : pike ? 0.029 : 0.042, 0.009],
    [0.88, 0.005, 0, 0],
  ]
  function section(x) {
    let i = 0
    while (i < stations.length - 2 && x > stations[i + 1][0]) i++
    const a = stations[i],
      b = stations[i + 1],
      t = clamp((x - a[0]) / (b[0] - a[0]))
    return [1, 2, 3].map((k) =>
      cubic(
        t,
        stations[Math.max(0, i - 1)][k],
        a[k],
        b[k],
        stations[Math.min(stations.length - 1, i + 2)][k],
      ),
    )
  }
  // Ramanujan's ellipse approximation at the widest cross-section.
  let girth = 0
  for (let i = 0; i <= 88; i++) {
    const [, a, b] = section(i / 100)
    girth = Math.max(girth, Math.PI * length * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))))
  }
  return { ...form, id, length, h, w, lip, section, girth, rng }
}
function texture(width, height, draw) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const ctx = c.getContext('2d')
  ctx.scale(width, height)
  draw(ctx)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
function dot(c, x, y, r, color, ry = r) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x, y, r, ry, 0, 0, Math.PI * 2)
  c.fill()
}
// Paint both flanks in body coordinates, with colour washed from back to belly.
export function skin({ id, h, colors, eye, gill, jaw, lip, rng, section }, width = 2048) {
  return texture(width, width / 2, (c) => {
    c.translate(0, 0.5)
    c.scale(1, -2)
    for (let i = 0; i < Math.ceil(0.88 * width); i++) {
      const x = i / width,
        [y, r] = section(x)
      const grad = c.createLinearGradient(0, y + r, 0, y - r - 0.0001)
      colors.forEach((color, j) => grad.addColorStop(j / 4, '#' + color))
      c.fillStyle = grad
      c.fillRect(x, -0.25, 1 / width, 0.5)
    }
    function wash(x, y, a, b, col) {
      c.save()
      c.translate(x, y)
      c.scale(a, b)
      const g = c.createRadialGradient(0, 0, 0.1, 0, 0, 1)
      g.addColorStop(0, col)
      g.addColorStop(1, col.slice(0, 7) + '00')
      dot(c, 0, 0, 1, g)
      c.restore()
    }
    if (id === 0) {
      wash(0.409, 0.001, 0.62, 0.043, '#ee5475d1')
      wash(0.16, -0.012, 0.072, 0.067, '#ef5767db')
      for (let i = 0; i < 440; i++)
        dot(c, rng() * 0.87, (rng() ** 0.63 - 0.24) * 0.146, 0.0015 + rng() * 0.003, '#101a18ee')
    }
    if (id === 1 || id === 5) {
      for (let i = 0; i < 7; i++) {
        const x = 0.222 + i * 0.09 + rng() * 0.02
        const [, r] = section(x)
        for (let j = 0; j < 14; j++)
          wash(
            x + j * 0.001,
            r * (1.09 - j * 0.098),
            (0.047 - 0.0024 * j) * (id === 5 ? 0.8 : 1),
            r * 0.31,
            id === 5 ? '#14372e68' : '#17280a79',
          )
      }
    }
    if (id === 2) {
      // Irregular interconnected olive markings narrow toward the tail.
      for (let i = 0; i < 5; i++)
        for (let x = gill + rng() * 0.03; x < 0.88; x += 0.035 + rng() * 0.031) {
          const [, r] = section(x),
            y = (i - 1.9) * r * 0.31 + rng() * 0.009
          const a = 0.023 + rng() * 0.013,
            b = r * (0.13 + rng() * 0.09)
          c.lineWidth = 0.002 + rng() * 0.004
          c.strokeStyle = '#23341abf'
          c.beginPath()
          c.moveTo(x - a, y)
          c.bezierCurveTo(x - a * 0.7, y + b * 1.8, x + a * 0.38, y + b * 0.62, x + a, y + 0.002)
          c.bezierCurveTo(x + a * 0.6, y - b * 1.6, x - a * 0.5, y - b * 0.8, x - a, y)
          c.stroke()
        }
    }
    if (id === 3) {
      for (let x = 0.22; x < 0.87; x += 0.006) {
        const y = 0.003 * Math.sin(x * 52)
        wash(x, y, 0.019, 0.015 + rng() * 0.02, '#14261b96')
        if (rng() < 0.55) dot(c, x, y, 0.005 + rng() * 0.006, '#1c2a1eae', rng() * 0.023)
      }
    }
    if (id === 4) {
      for (let i = 0; i < 170; i++) {
        const x = 0.19 + rng() * 0.66,
          y = (rng() - 0.39) * 0.32
        wash(x + 0.014, y + 0.012, 0.019, 0.014, '#162e29b3')
        for (let j = 0; j < 9; j++)
          dot(
            c,
            x + rng() * 0.042,
            y + rng() * 0.032,
            0.002 + rng() * 0.006,
            '#142d26af',
            0.002 + rng() * 0.008,
          )
      }
    }
    if (id === 5) {
      wash(0.28, -0.095, 0.25, 0.148, '#ff6514ed')
      wash(0.173, -0.038, 0.127, 0.11, '#228997ff')
      wash(gill + 0.009, 0.031, 0.064, 0.028, '#193c55ce')
    }
    for (let i = 0; i < 1300; i++) {
      dot(
        c,
        rng() * 0.88,
        (rng() - 0.5) * h * 2,
        rng() * 0.009,
        rng() < 0.5 ? '#20280819' : '#ffefbf1d',
        rng() * 0.006,
      )
    }
    // Staggered scales catch light along their trailing edges.
    const scale = [0.006, 0.011, 0.008, 0.012, 0.013, 0.014][id]
    for (let j = -34; j < 34; j++)
      for (let x = gill - 0.006 + (j % 2) * scale * 0.5; x < 0.88; x += scale) {
        const y = j * scale * 0.77 + 0.003 * Math.sin(12 * x) + scale * (rng() - 0.5) * 0.24
        c.lineWidth = scale * 0.12
        c.strokeStyle = rng() < 0.57 ? '#19272055' : '#0e2c2740'
        c.beginPath()
        c.arc(x, y, scale * 0.63, -0.99, 0.99)
        c.stroke()
        dot(
          c,
          x + scale * 0.4,
          y,
          scale * (0.07 + 0.12 * rng()),
          rng() < 0.19 ? '#fffddd72' : '#fffddc26',
          scale * 0.32,
        )
      }
    function stroke(col, width, points) {
      c.beginPath()
      c.moveTo(...points[0])
      c.bezierCurveTo(...points.slice(1).flat())
      c.lineWidth = width
      c.strokeStyle = col
      c.stroke()
    }
    const [ex, ey] = eye
    stroke('#121f1880', 0.0012, [
      [gill, h * 0.22],
      [0.45, h * 0.27],
      [0.62, 0.003],
      [0.865, 0.004],
    ])
    const flap = [
      [gill - 0.046, h * 0.66],
      [gill + 0.035, h * 0.21],
      [gill, -h * 0.62],
      [gill - 0.064, -h * 0.81],
    ]
    stroke('#ffeba08a', 0.007, flap)
    stroke('#132d24cb', 0.0035, flap)
    stroke('#1b321f82', 0.003, [
      [ex + 0.023, ey],
      [gill - 0.052, h * 0.29],
      [gill, -h * 0.31],
      [gill - 0.116, -h * 0.63],
    ])
    if (id === 5) {
      // A tapered extension of the operculum, tucked into its trailing edge.
      c.beginPath()
      c.moveTo(gill - 0.018, 0.053)
      c.bezierCurveTo(gill + 0.006, 0.047, gill + 0.059, 0.055, gill + 0.057, 0.032)
      c.bezierCurveTo(gill + 0.051, 0.014, gill + 0.02, 0.022, gill - 0.012, 0.013)
      const edge = c.createLinearGradient(gill - 0.017, 0, gill + 0.052, 0)
      edge.addColorStop(0, '#21426400')
      edge.addColorStop(0.56, '#183353')
      edge.addColorStop(1, '#152947')
      c.fillStyle = edge
      c.fill()
    }
    const mouth = [
      [0.001, lip + 0.005],
      [0.032, lip + 0.003],
      [jaw - 0.014, -h * 0.38],
      [jaw, -h * 0.284],
    ]
    const swimming = width < 2048
    const jawWidth = swimming ? .39 : 1
    stroke('#fff5caac', (id === 3 ? .031 : .012) * jawWidth, mouth)
    stroke(swimming ? '#3e301eb4' : '#331b16', (id === 3 ? .018 : .0045) * jawWidth, mouth)
    if (id === 3 || id === 4)
      stroke('#634530bd', 0.003, [
        [0.031, lip - 0.025],
        [0.091, -h * 0.34],
        [jaw, -h * 0.56],
        [jaw + 0.007, -h * 0.27],
      ])
    if (id === 2)
      stroke('#15251ced', 0.012, [
        [ex, ey],
        [ex, 0.002],
        [ex, -0.02],
        [ex + 0.006, -0.058],
      ])
    if (swimming) {
      // Instanced shoals have no separate eye meshes. Reserve white at the
      // unused right margin so the same atlas can carry tinted fins.
      const r = eye[2] * .9
      wash(ex, ey + r * .36, r * 1.95, r * 1.84, '#18251dd1')
      wash(ex + r * .25, ey - r, r * 1.46, r * .54, '#eed2879c')
      dot(c, ex, ey, r * 1.16, '#2a261e')
      dot(c, ex, ey, r, '#9f843d')
      wash(ex, ey - r * .54, r, r * .56, '#fee299d4')
      dot(c, ex, ey, r * .77, '#040c12')
      wash(ex, ey + r * .45, r, r * .6, '#88acc891')
      dot(c, ex - r * .27, ey + r * .32, r * .19, '#e8fff4')
      c.fillStyle = '#fff'
      c.fillRect(0.9, -0.25, 0.1, 0.5)
    }
    dot(c, ex * 0.53, ey * 0.6 + lip * 0.56, 0.0036, '#262920')
  })
}
function cubic(t, a, b, c, d) {
  const v = (c - a) * 0.5,
    u = (d - b) * 0.5
  return b + t * (v + t * (3 * (c - b) - 2 * v - u + t * (2 * (b - c) + v + u)))
}
function surface(parent, cols, rows, point, material) {
  const positions = [],
    uv = [],
    indices = []
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const u = i / cols,
        v = j / rows,
        [x, y, z, s = u, t = v] = point(u, v)
      const k = positions.length / 3,
        l = k + cols + 1
      positions.push(x - 0.5, y, z)
      uv.push(s, t)
      if (i < cols && j < rows) indices.push(k, k + 1, l, l, k + 1, l + 1)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  const mesh = new T.Mesh(g, material)
  parent.add(mesh)
  return mesh
}
function model(form) {
  const fish = new T.Group()
  const { id, section, eye, h, fork, rng } = form
  const material = new T.MeshPhongMaterial({
    map: skin(form),
    specular: form.id === 3 ? 0x39484b : 0x556267,
    shininess: 48,
  })
  // Broad skylight reflected in the wet flank, broken up by staggered rows of scales.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 incident=normalize(vViewPosition);
      vec3 reflection=reflect(-incident,normal);
      vec2 sc=vMapUv*vec2(98.,62.);
      sc+=.32*sin(sc.yx*.63)+.19*cos(sc.xy*1.6);
      sc.x+=mod(floor(sc.y),2.)*.5;
      float grain=pow(max(0.,cos(6.283*length(fract(sc)-.5))),2.);
      float skyStripe=exp(-22.*pow(abs(reflection.y+.32*reflection.x-.52),2.));
      float edge=pow(1.-abs(dot(incident,normal)),3.);
      outgoingLight+=vec3(.63,.88,1.)*(skyStripe*(.069+.093*grain)+edge*.14)*(.21+length(outgoingLight)*.79);
      #include <opaque_fragment>`,
    )
  }
  surface(
    fish,
    164,
    60,
    (u, v) => {
      const x = 0.88 * u,
        [cy, r, w] = section(x),
        a = v * Math.PI * 2,
        y = cy + r * Math.sin(a)
      return [x, y, w * Math.cos(a), x, 0.5 + 2 * y]
    },
    material,
  )
  function bead(x, y, z, r, rz, color) {
    const m = new T.Mesh(
      new T.SphereGeometry(1, 28, 20),
      new T.MeshPhongMaterial({ color, shininess: 75 }),
    )
    m.position.set(x - 0.5, y, z)
    m.scale.set(r, r, rz)
    fish.add(m)
  }
  const [x, y, r] = eye,
    [cy, ry, rz] = section(x)
  for (const side of [-1, 1]) {
    const z = rz * Math.sqrt(1 - ((y - cy) / ry) ** 2)
    bead(x, y, side * z, r * 1.12, r * 0.69, 0x25261b)
    bead(x, y, side * (z + r * 0.28), r, r * 0.56, 0xe7b75c)
    bead(x - 0.001, y, side * (z + r * 0.51), r * 0.69, r * 0.47, 0x060e14)
    bead(x - r * 0.24, y + r * 0.32, side * (z + r * 0.94), r * 0.14, r * 0.07, 0xfffff3)
  }
  // A translucent membrane with individual fin rays and scalloped margins.
  function fin(outline, rays, paired = false, lower = false, spiny = false) {
    const map = texture(512, 256, (c) => {
      const grad = c.createLinearGradient(0, 0, 0, 1)
      grad.addColorStop(0, '#ffefa685')
      grad.addColorStop(0.1, '#' + (lower && id === 1 ? 'd6470a' : form.fin) + 'ab')
      grad.addColorStop(1, '#' + (lower && id === 1 ? 'f08526' : form.fin))
      c.fillStyle = grad
      c.fillRect(0, 0, 1, 1)
      for (let i = 0; i <= rays; i++) {
        c.fillStyle = '#26251880'
        c.fillRect(i / rays, 0, 0.32 / rays, 1)
        c.fillStyle = '#f8df97a9'
        c.fillRect(i / rays, 0, 0.094 / rays, 1)
      }
      if ((id === 0 && !paired) || id === 4)
        for (let j = 0; j < (id === 4 ? 96 : 62); j++)
          dot(
            c,
            rng(),
            rng(),
            0.008 + rng() * (id === 4 ? 0.05 : 0.021),
            '#16231cba',
            0.02 + rng() * 0.026,
          )
      if (id === 1 && spiny) dot(c, 0.84, 0.35, 0.104, '#121725ce', 0.225)
      if (id === 5 && rays === 14 && !lower) dot(c, 0.84, 0.24, 0.11, '#131b29cb', 0.19)
    })
    const mat = new T.MeshPhongMaterial({
      map,
      opacity: 0.86,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      shininess: 31,
    })
    const mesh = surface(
      fish,
      rays * 6,
      7,
      (u, v) => {
        const edge = Math.abs(Math.sin(u * rays * Math.PI))
        return outline(u, v * (1 - edge * (spiny ? 0.136 : 0.025)))
      },
      mat,
    )
    mesh.userData.paired = paired
  }
  const deep = id >= 4
  const tailHeight = [0.103, 0.121, 0.105, 0.125, 0.148, 0.147][id]
  fin((u, v) => {
    const a = 2 * u - 1,
      tip = 1 - fork * (1 - Math.pow(Math.abs(a), 1.65)) - 0.017 * Math.pow(a, 18)
    return [
      0.824 + (tip - 0.824) * v,
      0.005 + a * (0.034 + (tailHeight - 0.034) * v),
      0.016 * Math.sin(u * Math.PI) * v,
    ]
  }, 20)
  function median(from, to, size, spines, sign) {
    fin(
      (u, v) => {
        const x = from + (to - from) * u,
          [y, r] = section(x)
        const sweep = size * (0.46 + 0.23 * u) * v * (1 - u ** 6)
        const arch = spines
          ? (0.95 - 0.68 * u + 0.22 * Math.sin(Math.PI * u)) * (1 - u ** 7)
          : Math.pow(Math.sin(Math.PI * (0.19 + 0.81 * u)), 0.54)
        return [x + sweep, y + sign * (r - 0.012 + v * size * arch), 0.017 * v * Math.sin(u * 3)]
      },
      spines || 14,
      false,
      sign < 0,
      !!spines,
    )
  }
  for (const args of form.dorsal) median(...args, 1)
  median(form.anal, deep ? 0.701 : 0.763, deep ? 0.125 : 0.067, 0, -1)
  for (const side of [-1, 1])
    for (const pelvic of [true, false]) {
      const x = pelvic ? form.pelvic : form.gill + 0.012
      const [y, r, w] = section(x)
      fin(
        (u, v) => {
          const span = Math.sin(Math.PI * u) ** 0.52
          const reach = (pelvic ? 0.082 : id === 5 ? 0.23 : 0.152) * (0.68 + 0.32 * span)
          return [
            x + v * reach + u * 0.022,
            y -
              (pelvic ? r * 0.85 : r * 0.16) +
              (u - 0.5) * (0.033 + 0.043 * v) -
              v * (pelvic ? 0.053 : 0.023),
            side *
              (w * (pelvic ? 0.29 : 0.91) +
                v * (0.009 + 0.029 * span) +
                0.017 * Math.sin(v * Math.PI)),
          ]
        },
        11,
        true,
        true,
      )
    }
  return fish
}

// The lake and catch log use the same specimen and deformation.
export function animatedFish(form) {
  const fish = model(form)
  const moving = []
  fish.traverse((m) => {
    if (!m.isMesh || m.geometry.type === 'SphereGeometry') return
    const { position, uv } = m.geometry.attributes
    const rest = position.array.slice()
    // Store the fixed bend, fin and gill amplitudes once per specimen.
    const amplitude = new Float32Array(rest.length)
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i) + 0.5,
        z = position.getZ(i)
      amplitude[3 * i] = 0.186 * Math.max(0, x - 0.24) ** 2
      amplitude[3 * i + 1] = m.userData.paired ? Math.sign(z) * uv.getY(i) * 0.022 : 0
      amplitude[3 * i + 2] = z * 0.055 * Math.exp(-((x - form.gill) ** 2) * 380)
    }
    moving.push({ position, rest, amplitude })
  })

  function animate(t, effort = 0) {
    const breathing = Math.sin(t * 3.7)
    const burst = effort + 0.42 * Math.max(0, Math.sin(t * 2.4)) ** 14
    const beat = t * 3.6 + Math.sin(t * 8.5) * burst
    for (const { position, rest, amplitude } of moving) {
      for (let i = 0; i < position.count; i++) {
        const k = 3 * i,
          x = rest[k] + 0.5
        const wave = amplitude[k] * (0.7 + burst * 1.38) * Math.sin(beat - 7 * x)
        const fan = amplitude[k + 1] && amplitude[k + 1] * Math.sin(t * 3.2 + 3 * x)
        position.setY(
          i,
          rest[k + 1] + amplitude[k] * (0.49 + burst * 2.23) * Math.sin(beat * 0.71 - 5 * x),
        )
        position.setZ(i, rest[k + 2] + wave + fan + amplitude[k + 2] * breathing)
      }
      position.needsUpdate = true
    }
  }
  function dispose() {
    fish.removeFromParent()
    fish.traverse((m) => {
      if (!m.isMesh) return
      m.geometry.dispose()
      m.material.map?.dispose()
      m.material.dispose()
    })
  }
  return { fish, form, animate, dispose }
}

function specimenScene(form) {
  const scene = new T.Scene()
  const { fish, animate, dispose } = animatedFish(form)
  scene.add(fish, new T.HemisphereLight(0xf2ffff, 0xfff0d5, 1.64))
  function light(color, intensity, x, y, z) {
    const lamp = new T.DirectionalLight(color, intensity)
    lamp.position.set(x, y, z)
    scene.add(lamp)
  }
  light(0xffefcc, 1.63, -2, 4, 3)
  light(0xafeeff, 2.3, 1, 2, -2)
  return { scene, fish, animate, dispose }
}

// One broadside print. The log and tackle box keep the shared renderer.
export function fishPlate(canvas, form) {
  const renderer = detailRenderer()
  const { scene, dispose } = specimenScene(form)
  try {
    const half = form.id >= 4 ? 0.65 : 0.56
    const h = half * canvas.height / canvas.width
    const camera = new T.OrthographicCamera(-half, half, h, -h, 0.01, 10)
    camera.position.z = 2
    renderer.setPixelRatio(1)
    renderer.setSize(canvas.width, canvas.height, false)
    renderer.render(scene, camera)
    canvas.getContext('2d').drawImage(renderer.domElement, 0, 0)
    canvas.hidden = false
  } finally {
    dispose()
    renderer.renderLists.dispose()
  }
}

export function showFish(container, form) {
  const renderer = detailRenderer()
  const canvas = renderer.domElement
  container.append(canvas)
  const camera = new T.PerspectiveCamera(29, 2, 0.01, 10)
  const { scene, fish, animate, dispose } = specimenScene(form)
  let yaw = 0,
    tilt = 0,
    start,
    frame
  // Scale of the broadside centre plane, independent of drag rotation.
  const scale = document.createElement('span')
  scale.className = 'fishScale'
  const inches = form.length > 12 ? 5 : 2
  scale.textContent = inches + ' in'
  container.append(scale)
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    start = { x: e.clientX, y: e.clientY, yaw, tilt }
  }
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return
    yaw = start.yaw + ((e.clientX - start.x) * 6) / canvas.clientWidth
    tilt = clamp(start.tilt + (e.clientY - start.y) * 0.009, -1.1, 1.1)
  }
  const resize = new ResizeObserver(() => {
    const width = container.clientWidth,
      height = container.clientHeight
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    const span = Math.max(1.2 / camera.aspect, form.id >= 4 ? 0.76 : 0.635)
    scale.style.width = ((height / span) * inches) / form.length + 'px'
    camera.position.z = span / (2 * Math.tan((camera.fov * Math.PI) / 360))
    camera.updateProjectionMatrix()
  })
  resize.observe(container)
  function tick(now) {
    const t = now * 0.001
    fish.rotation.set(
      tilt + 0.055 * Math.cos(t * 1.5),
      yaw + 0.16 * Math.sin(t * 1.14),
      0.027 * Math.cos(t * 1.6),
      'YXZ',
    )
    fish.position.y = 0.002 + 0.009 * Math.sin(t * 1.65)
    animate(t)
    renderer.render(scene, camera)
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return () => {
    cancelAnimationFrame(frame)
    resize.disconnect()
    scale.remove()
    canvas.onpointerdown = canvas.onpointermove = null
    dispose()
    renderer.renderLists.dispose()
    canvas.remove()
  }
}
