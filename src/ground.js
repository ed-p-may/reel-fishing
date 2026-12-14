import * as T from 'three'
import { pavingClearance, walkRuns } from './pier-walk.js'
import { hillLayer, streetLayer } from './streets.js'
import { docks, offset, random } from './lake.js'

// A half-metre texel covers everything from the north launch to the
// southern beach. Neutral is 128, lighter texels are trodden routes,
// darker ones are contact shadows. Also used to keep the trails clear.
export function groundMarks(entries, grade) {
  const steps = [], paths = [], roots = []
  const size = 4096
  const data = new Uint8Array(size * size).fill(128)
  const map = new T.DataTexture(data, size, size, T.RedFormat)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const pixel = (x) => size / 2 + x * 2 - 0.5
  function stamp(x, z, r, strength) {
    const u = pixel(x),
      v = pixel(z),
      radius = r * 2
    for (let j = Math.max(0, Math.ceil(v - radius)); j <= v + radius && j < size; j++)
      for (let i = Math.max(0, Math.ceil(u - radius)); i <= u + radius && i < size; i++) {
        const d = 1 - ((j - v) ** 2 + (i - u) ** 2) / radius ** 2
        if (d <= 0) continue
        const k = j * size + i
        if (strength < 0 && data[k] > 154) continue
        const value = 128 + Math.round(strength * d * d)
        data[k] = strength < 0 ? Math.min(value, data[k]) : Math.max(value, data[k])
      }
  }
  function trail(x, z, X, Z, w, bank = false) {
    const path = []
    if (bank) paths.push(path)
    let previous
    const distance = Math.hypot(X - x, Z - z)
    for (let n = 0; n < distance; n += 0.26) {
      const t = n / distance
      const bend = Math.sin(t * 4.8) * Math.sin(t * 3.14) * Math.min(1.85, distance * 0.08)
      const u = x + t * (X - x) + (bend * (Z - z)) / distance,
        v = z + t * (Z - z) - (bend * (X - x)) / distance
      stamp(u, v, w + 0.11 * Math.sin(n * 1.3), 109)
      if (bank && Math.round(n / 0.26) % 2 === 0) {
        const y = grade(u, v)
        if (previous && n > 3.2 && y > 0.2) {
          const [a, b, c] = previous
          const rise = y - b
          const angle = Math.atan2(u - a, v - c)
          const step = rise > 0.145
          if (step) {
            const side = grade(a + 0.78 * Math.cos(angle), c - 0.78 * Math.sin(angle))
            const other = grade(a - 0.78 * Math.cos(angle), c + 0.78 * Math.sin(angle))
            // Place the riser on the lower end, then carry the fill
            // level through to the foot of the next step.
            const h = rise + 0.24 + Math.max(0, b - side, b - other)
            steps.push([a, b, c, angle, h, y + 0.053])
          }
          if (b > 0.13) path.push({ a, b, c, u, y, v, angle, step })
        }
        previous = [u, y, v]
      }
    }
  }
  for (const d of docks.slice(1)) {
    const end = offset(d, -19)
    let nearest = 40
    let target = end
    for (const { x, z } of entries) {
      const dist = Math.hypot(x - end.x, z - end.z)
      if (dist < nearest && Math.hypot(x - d.x, z - d.z) > dist) {
        target = { x, z }
        nearest = dist
      }
    }
    trail(d.x, d.z, target.x, target.z, 1.88, true)
  }
  trail(61, 947, 90, 972, 1.64)
  trail(86, 955, 63, 949, 1.28)
  // Interrupted wear where people cross the lawn between the tables,
  // chairs and beach. Keep dirt off the positive path mask.
  const rng = random(9975)
  for (const [x, z, X, Z] of [[80, 950, 78, 938], [79, 939, 96, 942], [87, 939, 94, 958]]) {
    for (let i = 0; i <= 48; i++) {
      const t = i / 48
      const amount = 0.62 + 0.29 * Math.sin(t * 23 + x) + 0.18 * Math.sin(t * 39)
      if (amount + rng() < 0.78) continue
      stamp(x + t * (X - x) + Math.sin(t * 6) + rng() - 0.5,
        z + t * (Z - z) + 0.71 * Math.cos(t * 8) + rng() - 0.5, 0.76 + rng() * 0.68, -74 * amount)
    }
  }
  function root(p, end, toe) {
    roots.push({ p, end, toe })
    stamp(p.x + 0.86 * end.x, p.z + 0.86 * end.z, 0.62, -74)
    stamp(p.x + 0.83 * toe.x, p.z + 0.83 * toe.z, 0.46, -58)
    stamp(p.x, p.z, 1.53, -119)
  }
  function sample(x, z) {
    const i = Math.round(pixel(x)),
      j = Math.round(pixel(z))
    return i >= 0 && j >= 0 && i < size && j < size ? data[j * size + i] : 128
  }
  const worn = (x, z) => sample(x, z) > 154
  return { map, sample, worn, stamp, steps, paths, root, roots }
}

// Slightly heaved soil between each hardwood root and its smaller fork.
// The perimeter tucks below grade. The survey and walking height stay put.
export function rootMounds(roots, grade) {
  const walk = walkRuns()
  const positions = [], colors = [], cover = [], indices = []
  for (const { p, end, toe } of roots) {
    const length = Math.hypot(end.x, end.z)
    const x = end.x / length, z = end.z / length
    for (let j = 0; j <= 9; j++) {
      const t = j / 9, reach = 0.18 + t
      const width = 0.39 - 0.18 * t
      for (let column = -3; column <= 3; column++) {
        const side = column * width / 3
        const X = p.x + (end.x * 0.69 + toe.x * 0.31) * reach - z * side
        const Z = p.z + (end.z * 0.69 + toe.z * 0.31) * reach + x * side
        const h = grade(X, Z)
        const rise = Math.sin(t * Math.PI) * (1 - (column / 3) ** 2)
        const bump = rise * (0.13 + 0.018 * Math.sin(X * 27 + Z * 34))
        const margin = pavingClearance(X, Z, walk)
        const taper = T.MathUtils.smoothstep(margin, 0.16, 0.52)
        const k = positions.length / 3
        positions.push(X, h - 0.043 + (h > 0.23 ? bump * taper : 0), Z)
        const shade = 0.89 - 0.47 * rise
        colors.push(0.13 * shade, 0.09 * shade, 0.061 * shade)
        cover.push(0.61, 0, -1, shade)
        if (j && column > -3) indices.push(k - 8, k - 7, k - 1, k - 1, k - 7, k)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('cover', new T.Float32BufferAttribute(cover, 4))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// Short bent stems beneath the taller clumps. Store light and dark
// marks in a linear texture so their contrast fades naturally in the mips.
export function thatchMap() {
  const rng = random(5031)
  const canvas = document.createElement('canvas')
  const n = 768
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#757575'
  ctx.fillRect(0, 0, n, n)
  for (let i = 0; i < 5400; i++) {
    const x = rng() * n, y = rng() * n
    const angle = 1.12 + 0.9 * Math.cos(6 * Math.PI * x / n) + 0.58 * Math.sin(10 * Math.PI * y / n)
    for (let j = 0; j < 5; j++) {
      const a = angle + 2.54 * (rng() - 0.5)
      const length = 4.5 + rng() * 16
      const u = Math.cos(a) * length, v = Math.sin(a) * length
      const bend = rng() * 0.6 - 0.3
      const shade = rng() < 0.51 ? '#393939' : rng() < 0.86 ? '#b6b6b6' : '#e8e8e8'
      const width = 0.75 + 0.81 * rng()
      for (let X = x > n - 34 ? x - n : x; X < n + 34; X += n)
        for (let Y = y > n - 34 ? y - n : y; Y < n + 34; Y += n) {
          ctx.beginPath()
          ctx.moveTo(X, Y)
          ctx.quadraticCurveTo(X + u * 0.5 - v * bend, Y + v * 0.5 + u * bend, X + u, Y + v)
          ctx.lineWidth = width
          ctx.strokeStyle = shade
          ctx.stroke()
        }
    }
  }
  // Reuse the other channels for broken leaf skins and buried twigs.
  // G stores their raised edges, B the contact beneath them.
  const packed = ctx.getImageData(0, 0, n, n)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, n, n)
  for (let i = 0; i < 289; i++) {
    const angle = rng() * Math.PI * 2
    const length = 5 + rng() ** 1.6 * 16
    const twig = i % 7 === 0
    const width = twig ? 0.71 : length * (0.16 + 0.22 * rng())
    const x = n * rng(), y = n * rng()
    const light = 104 + Math.floor(151 * rng())
    const shape = new Path2D()
    shape.moveTo(-length, 0)
    shape.lineTo(-0.34 * length, width)
    shape.lineTo(0.17 * length, width * 0.61)
    shape.lineTo(0.4 * length, width * 0.87)
    shape.lineTo(length, 0)
    shape.lineTo(0.19 * length, -width)
    shape.lineTo(-0.55 * length, -width * 0.63)
    shape.closePath()
    for (let X = x > n - 32 ? x - n : x; X < n + 32; X += n)
      for (let Y = y > n - 32 ? y - n : y; Y < n + 32; Y += n) {
        ctx.save()
        ctx.translate(X, Y)
        ctx.rotate(angle)
        ctx.strokeStyle = '#000075'
        ctx.lineWidth = 2.1
        ctx.stroke(shape)
        ctx.fillStyle = 'rgb(0,' + light + ',0)'
        ctx.fill(shape)
        ctx.beginPath()
        ctx.moveTo(-length, 0)
        ctx.lineTo(length * 0.72, -width * 0.14)
        ctx.lineWidth = 1
        ctx.strokeStyle = '#007600'
        ctx.stroke()
        ctx.restore()
      }
  }
  const leaves = ctx.getImageData(0, 0, n, n).data
  for (let i = 0; i < leaves.length; i += 4) {
    packed.data[i + 1] = leaves[i + 1]
    packed.data[i + 2] = leaves[i + 2]
    packed.data[i + 3] = 128
  }
  // A raw RGBA upload keeps the lawn RGB independent of alpha. The
  // fourth channel stores contact at the beach, at 4 × 2 cm per texel.
  const bytes = new Uint8Array(packed.data.buffer)
  const thatch = new T.DataTexture(bytes, n, n)
  thatch.flipY = thatch.generateMipmaps = true
  thatch.wrapS = thatch.wrapT = T.RepeatWrapping
  thatch.magFilter = T.LinearFilter
  thatch.minFilter = T.LinearMipmapLinearFilter
  thatch.anisotropy = 2
  thatch.needsUpdate = true
  // Above neutral is contact under stones. Below is shallow wear in the
  // dry sand. Drag each scuff through a short broken arc.
  for (let i = 0; i < 287; i++) {
    const a = rng() * Math.PI * 2
    const x = 56 + rng() * 656, y = 107 + rng() * 399
    const len = 0.09 + 0.72 * rng() ** 2
    const r = 0.028 + rng() * 0.078
    const pressure = 57 + rng() * 68
    for (let k = 0; k < 14; k++) {
      const t = k / 14, u = Math.round(x + 25 * len * t * Math.cos(a + 0.3 * t))
      const v = Math.round(y + 50 * len * t * Math.sin(a + 0.3 * t))
      const force = pressure * (1 - t * t) * (0.74 + 0.26 * rng())
      for (let j = -5; j <= 5; j++)
        for (let h = -3; h <= 3; h++) {
          const d = (h * h * 0.0016 + j * j * 0.0004) / (r * r)
          const b = ((v + j) * n + u + h) * 4 + 3
          if (d < 1) bytes[b] = Math.min(bytes[b], 128 - force * (1 - d))
        }
    }
  }
  function shadeSand(x, z, r) {
    if (x < 44 || x > 77 || z < 931 || z > 953) return
    const u = n / 2 + (0.86 * (x - 60) - 0.51 * (z - 942)) * 25 - 0.5
    const v = n * 0.75 - (0.51 * (x - 60) + 0.86 * (z - 942)) * 50 - 0.5
    const reach = 0.95 * r + 0.012
    for (let j = Math.max(0, Math.ceil(v - 50 * reach)); j <= v + 50 * reach && j < n; j++)
      for (let i = Math.max(0, Math.ceil(u - 25 * reach)); i <= u + 25 * reach && i < n; i++) {
        const d = ((i - u) * 0.04) ** 2 + ((j - v) * 0.02) ** 2
        const k = 4 * (j * n + i) + 3
        if (d < reach * reach) bytes[k] = Math.max(bytes[k], 255 - 127 * d / (reach * reach))
      }
  }
  return { thatch, shadeSand }
}

// World-scale materials keep their grain across both terrain resolutions.
// Use a second, rotated sample at a different scale to break tile landmarks.
const layers = streetLayer + `
uniform vec3 grotto;
uniform vec4 shadeAt, launch, walk[3];
uniform vec2 shadeSize;
uniform sampler2D turf, duff, wash, sand, pavement, lichen, marks, thatch;
uniform sampler2D turfNormal, duffNormal, washNormal, sandNormal;
uniform float dormant, rain, day;
varying vec4 habitat;
vec3 drifts(sampler2D albedo, vec2 st, float k) {
  return mix(texture2D(albedo,st).rgb,texture2D(albedo,mat2(.51,.67,-.67,.51)*st+.37).rgb,k);
}
float uneven(vec2 p) {
  return .5+.22*sin(.93*p.x+.44*p.y)+.18*sin(1.21*p.y-.82*p.x)+.1*cos(2.41*p.x+2.33*p.y);
}
`
const shading = `
  vec2 st=site.xz;
  float farBank=smoothstep(62.,210.,length(vViewPosition));
  float broad=uneven(st*.32+.44*uneven(st*.81));
  float tracks=texture2D(marks,st/2048.+.5).r-.502;
  float patchiness=uneven(st*1.26+.8*broad);
  float blend=smoothstep(.18,.77,patchiness);
  vec3 lawn=drifts(turf,st/2.6,blend);
  vec3 floorColor=drifts(duff,st/3.15,blend);
  vec3 gravel=drifts(wash,st/2.36,blend);
  float fringe=clamp(lawn.g*1.8+floorColor.g*.92,0.,1.)-.44;
  float grade=1.-max(0.,dot(normal,viewMatrix[1].xyz));
  float crag=smoothstep(.033,.185,grade+.08*(patchiness-.5)+.045*fringe);
  float woods=smoothstep(.16,.88,habitat.x-min(0.,tracks)*2.4+.4*(broad-.5)+.44*(patchiness-.5)+fringe*.44);
  // Positive cover is beach sand, negative cover is worn soil.
  float sandCover=max(0.,habitat.y);
  float border=sandCover+1.42*fringe+1.41*(patchiness-.5)+.96*(broad-.5);
  float beach=smoothstep(.08,.91,mix(sandCover,border,4.*sandCover*(1.-sandCover)));
  float street=roadMargin(st);
  // Round the turns without extending the drive's paint onto the street.
  float drive=2.*habitat.z-1.;
  float flare=max(0.,1.-abs(drive-street)/3.)*smoothstep(-3.,-2.,min(drive,street));
  float edge=clamp(max(drive,street)+.46*flare*flare,-1.,1.);
  float streetPixel=max(fwidth(street),.001);
  float edgePixel=max(fwidth(edge),.001);
  float edgeWidth=clamp(.5*edgePixel,.021,.43);
  float verge=edge+.55*fringe+.35*(patchiness-.5);
  float road=smoothstep(-edgeWidth,edgeWidth,verge);
  vec3 dry=mix(vec3(.67,1.16,.81),vec3(.77,.92,1.32),dormant);
  float mown=(1.-woods)*(1.-crag)*smoothstep(.35,.96,site.y);
  float swath=.5+.5*sin(st.x*1.97+st.y*1.16+1.83*broad);
  float meadow=smoothstep(.25,.78,broad+.46*(patchiness-.5)+.21*fringe);
  vec3 groundColor=lawn*dry*mix(vec3(.55,.71,.65),vec3(1.26,1.2,1.23),meadow);
  groundColor*=1.+mown*.116*(swath-.5);
  groundColor=mix(groundColor,gravel*.78,smoothstep(.66,.95,patchiness+.36*(broad-.5)+.25*fringe)*.59);
  vec3 fallen=mix(floorColor,gravel,.38)*mix(vec3(.53,.68,.51),vec3(.57,.56,.58),dormant);
  groundColor=mix(groundColor,fallen,woods);
  // Fine thatch and wind-blown duff below the taller grass.
  vec3 bits=texture2D(duff,st*.93).rgb;
  float groundNear=1.-smoothstep(3.,14.,length(vViewPosition));
  vec3 fineTurf=texture2D(turf,st*1.3).rgb;
  groundColor*=mix(vec3(1.),.61+2.3*fineTurf,groundNear*.37);
  float litter=groundNear*smoothstep(.49,.83,patchiness+.35*woods+fringe*.48);
  groundColor=mix(groundColor,bits*vec3(.43,.65,.74),litter*.38);
  // Dry patches expand into the coarse leaves and mineral soil at roots.
  float ragged=.23*(patchiness-.5)+.68*(bits.g-.17)+.58*(floorColor.g-.18)+.52*fringe;
  float root=smoothstep(.063,.117,-tracks+clamp(-tracks*18.,0.,1.)*ragged);
  float dryPatch=.17*patchiness+.25*meadow+.2*broad+1.41*(lawn.r-lawn.g)+.37*uneven(st*.67+.61*fringe);
  float thin=smoothstep(.66,.88,dryPatch+.69*(bits.g-.19)+.25*root);
  float tuft=clamp(.48+2.16*(fineTurf.g-.17),.18,.86);
  vec3 clippings=texture2D(thatch,mat2(.27,.23,-.23,.27)*st).rgb;
  float strands=clippings.r;
  float sod=1.-smoothstep(9.,32.,length(vViewPosition));
  float straw=(strands-.48)*(2.53+3.13*(1.-groundNear));
  groundColor*=max(.28,1.+sod*straw*(1.-woods));
  groundColor*=1.+sod*mown*(.58*fringe+.31*(patchiness-.5));
  groundColor*=mix(vec3(1.),vec3(1.06,1.02,.96),smoothstep(.41,.77,dryPatch));
  vec3 humus=mix(floorColor*vec3(.58,.71,.81),gravel*vec3(1.12,1.06,1.02),.67);
  float pressed=root*smoothstep(.11,.67,broad+.34*patchiness-.23*fringe);
  humus*=mix(.51+2.71*min(.32,bits.g),.81+.85*fineTurf.r,pressed);
  humus=mix(humus,min(bits,vec3(.3,.24,.18))*vec3(.64,.71,.83),.38*woods*(1.-pressed));
  humus=mix(humus,vec3(dot(humus,vec3(.24,.62,.14))),.38);
  groundColor=mix(groundColor,humus,max(root,max(.92*thin,woods*.78)));
  groundColor*=1.-.11*root;
  vec3 weights=pow(abs(normal*mat3(viewMatrix)),vec3(4.));
  weights/=max(.001,weights.x+weights.y+weights.z);
  vec3 outcrop=texture2D(lichen,st*.22).rgb*weights.y+
    texture2D(lichen,site.xy*.22).rgb*weights.z+texture2D(lichen,site.zy*.22).rgb*weights.x;
  vec3 bank=mix(gravel*.77,outcrop*1.88,.61);
  float pocket=smoothstep(.1,.72,woods+.49*(broad-.5)+fringe+.28*patchiness);
  bank=mix(bank,humus*(.59+1.07*strands),pocket*.93);
  vec3 debrisColor=min(bits*vec3(.41,.66,.78),vec3(.24,.24,.24));
  bank=mix(bank,debrisColor,pocket*smoothstep(.19,.48,bits.r+.48*fringe)*.86);
  groundColor=mix(groundColor,bank,crag);
  float scatter=sod*clamp(.49+.67*(patchiness-.5)+.6*woods+.5*root+.52*crag+.5*fringe,0.,1.);
  vec3 flakes=mix(vec3(.132,.082,.031),vec3(.45,.34,.17),clippings.g);
  scatter*=.64+.36*smoothstep(.08,.31,bits.g+.28*fringe);
  groundColor*=1.-.49*scatter*clippings.b;
  groundColor=mix(groundColor,flakes,scatter*smoothstep(.11,.66,clippings.g)*.91);
  groundColor*=1.-rain*(.35+.32*max(woods,root));
  float glaze=rain*max(woods*.28,root)*smoothstep(.39,.65,patchiness-.1*fringe)*smoothstep(.13,.36,.46*bits.g+.54*floorColor.g);
  float shore=1.-smoothstep(.13,.92,site.y+.27*fringe+.27*(patchiness-.5));
  groundColor=mix(groundColor,gravel,shore);
  vec3 grains=texture2D(sand,st*.62).rgb*vec3(1.24,1.1,.94);
  grains*=.67+texture2D(sand,st*1.53).r*.74;
  grains=mix(grains,gravel,.13+.52*smoothstep(.43,.84,patchiness+.94*fringe));
  float ripples=sin(st.x*12.+st.y*19.+11.*uneven(st*.73)+4.*patchiness);
  ripples*=smoothstep(.17,.74,patchiness+.69*fringe)*(.34+.66*broad);
  grains*=1.+.055*ripples*(1.-smoothstep(.07,.52,site.y));
  float debris=1.-smoothstep(.02,.17,site.y+fringe*.06+patchiness*.065);
  // Narrow wash lines follow the actual grade. Preserve the original sand
  // sample for the paths and lakebed, which share this material.
  float runup=site.y+.086*fringe+.074*(patchiness-.5)+.057*(broad-.5);
  float wrack=1.-smoothstep(.025,.145,abs(runup-.077)*2.7);
  float edgeWet=1.-smoothstep(.093,.157,runup+.09*(fineTurf.r-.16)+.21*(bits.g-.17));
  float dampBeach=mix(edgeWet,1.,rain);
  float scuff=smoothstep(.36,.74,broad+.72*(patchiness-.5)+.35*fringe);
  vec3 quartz=mix(grains*vec3(1.26,1.19,1.13),gravel*.92,.068+.35*debris);
  quartz*=1.+(.081*fringe+.19*(.5-scuff))*(1.-dampBeach);
  quartz*=1.-.31*wrack-.51*edgeWet-.48*rain*(1.-.68*edgeWet);
  groundColor=mix(groundColor,quartz,beach);
  float path=smoothstep(.018,.30,tracks+.14*fringe+.11*(patchiness-.5));
  groundColor=mix(groundColor,mix(grains*.83,gravel,.64),path*.92);
  float fine=texture2D(wash,st*1.29).r;
  groundColor*=1.+groundNear*(.41*path+.11*mown)*(clamp(fine*5.,.4,2.)-1.);
  // Store the expansion joints, striping and apron in the wearing surface.
  // Project along the launch axis, so they meet even on a crossfall.
  vec2 p=st-launch.xy;
  vec2 lane=vec2(dot(p,vec2(-launch.z,launch.w)),dot(p,launch.wz));
  float u=lane.x, r=lane.y;
  vec2 pixel=max(fwidth(lane),vec2(.001));
  vec2 sx=dFdx(st), sz=dFdy(st);
  float apron=0., sheen=0., drag=0., glint=0.;
  if(beach>.001 && site.y>-.1 && farBank<1.) {
    mat2 brush=mat2(1.37,1.91,-1.91,1.37);
    vec3 grit=textureGrad(sand,brush*st,brush*sx,brush*sz).rgb;
    mat2 shoreUV=mat2(.86/30.72,.51/15.36,-.51/30.72,.86/15.36);
    vec2 uv=shoreUV*(st-vec2(60.,942.))+vec2(.5,.25);
    float mark=(textureGrad(thatch,uv,shoreUV*sx,shoreUV*sz).a-.502)*2.;
    mark*=1.-smoothstep(.47,.50,max(abs(uv.x-.5),abs(uv.y-.5)));
    float contact=max(0.,mark);
    drag=max(0.,-mark)*beach*sod;
    float mineral=clamp(.73+.86*grit.r,.68,1.31);
    float fleck=smoothstep(.16,.32,fine+.13*fringe+.15*(broad-.5));
    float seam=smoothstep(.15,.38,bits.r+.16*fringe);
    float packedSand=smoothstep(.31,.73,scuff+.61*fringe+.68*(bits.g-.17));
    float scale=mix(.94-.68*packedSand,1.27,edgeWet);
    vec3 sandBed=groundColor*mix(1.,mineral,scale)*(1.-(.1+.33*edgeWet)*fleck*seam);
    sandBed=mix(sandBed,gravel*vec3(.8,.67,.5),edgeWet*fleck*.41);
    sandBed*=1.-.38*contact;
    sandBed*=mix(vec3(1.),vec3(1.22,1.02,.82),edgeWet);
    sandBed=mix(sandBed,sandBed*(.44+.82*grit.g),drag);
    sandBed*=1.-.19*edgeWet*seam+.11*(.5-packedSand);
    groundColor=mix(groundColor,sandBed,beach*(1.-path)*sod);
    float angle=1.-abs(dot(normal,normalize(vViewPosition)));
    float luster=smoothstep(.36,.66,broad+.72*(patchiness-.5)+.45*(fine-.17)+.26*drag);
    float gloss=mix(.3,.63,edgeWet)+rain*(.68+1.06*luster);
    glint=beach*dampBeach*gloss*(.11+1.07*angle*angle)*(.38+.66*fleck)*(1.-contact)*smoothstep(-.04,.028,site.y);
  }
  if(edge>-.91 && farBank<1.) {
    // Explicit gradients keep the mip level stable at the edge of this branch.
    vec2 distort=vec2(broad-.5,patchiness-.5);
    mat2 turn=mat2(.13,-.17,.17,.13);
    vec3 tar=textureGrad(pavement,st/5.+.029*distort,sx/5.,sz/5.).rgb;
    vec3 repairs=textureGrad(pavement,st*turn+.02*distort,sx*turn,sz*turn).rgb;
    // Carry the asphalt past the two turns. Blend across deep seams in
    // either sample so the same transverse break cannot repeat every 5 m.
    float throat=max(smoothstep(86.,121.,u),smoothstep(91.,111.,st.x));
    float connection=max(smoothstep(-2.9,-.34,street),throat*smoothstep(-1.,-.55,drive));
    vec3 aggregate=max(tar,repairs);
    tar=mix(tar,repairs,smoothstep(.43,.56,broad+.34*(patchiness-.5)+.24*fringe));
    tar=mix(tar,aggregate*.74+.055*gravel,connection);
    float chips=textureGrad(wash,st*3.4,sx*3.4,sz*3.4).r;
    float wear=clamp(.55+1.84*(fine-.2)+2.65*(chips-.2)+.26*(patchiness-.5),0.,1.);
    float shoulder=1.-smoothstep(.01,.21,edge+.35*fringe+.53*(chips-.17));
    float track=1.-smoothstep(.21,.63,abs(abs(abs(r)-2.76)-.84)+.33*(patchiness-.5));
    track*=1.-smoothstep(24.,62.,u);
    float line=0., rib=0.;
    float pit=smoothstep(.06,.29,chips*.69+fine*.31);
    float crust=smoothstep(.35,.67,patchiness+fringe*.83);
    float crack=1.-smoothstep(.022,.046,tar.r+.014*fringe);
    vec3 asphalt=tar*vec3(1.04,.99,.91)+gravel*(.15-.12*crack);
    asphalt*=1.+crack*(.23-.61*crack);
    asphalt+=gravel*.31*pit*crack*(1.-crack);
    if(u>-3. && u<176. && abs(r)<24. && habitat.z>0.) {
      asphalt*=1.-.14*track;
      float seam=u-3.12+.069*(pit-.5)+.118*(patchiness-.5);
      apron=road*(1.-smoothstep(-.42*pixel.x,.42*pixel.x,seam));
      normal=normalize(mix(normal,mat3(viewMatrix)*vec3(launch.z*.12,1.,-launch.w*.12),apron*.85));
      float groove=(fract((u+.012*fringe+.006*(pit-.42))/.169+.5)-.5)*.169;
      float joint=abs(fract((r+.03)/2.8+.5)-.5)*2.8;
      float cut=(1.-smoothstep(.008,.036+.42*pixel.y,joint))*.044/(.044+.42*pixel.y);
      float ridge=smoothstep(.019,.066,joint);
      // Filter each bevel at its own scale. Retain the fundamental
      // frequency of the grooves until a pitch spans only two pixels.
      float crisp=1.-smoothstep(.009,.046,pixel.x);
      float flank=1.-smoothstep(.006,.026,pixel.x);
      float worn=smoothstep(.27,.63,pit-.36*crust+.37*fringe+.21*(wear-.5));
      rib=(1.-smoothstep(.002,.032+.16*pixel.x,abs(groove)))*crisp*(1.-.43*worn*flank);
      rib*=ridge;
      float wave=(1.-crisp)*(1.-smoothstep(.052,.095,pixel.x))*ridge;
      float phase=6.2831853*groove/.169;
      float polish=mix(.63,1.,smoothstep(-.18,.19,site.y+.06*fringe));
      float bevel=(sin(121.*groove)*flank*rib*2.41+.17*wave*sin(phase))*polish;
      normal=normalize(normal+mat3(viewMatrix)*vec3(launch.z,0.,-launch.w)*bevel*apron*1.22);
      // Preserve the coverage of narrow cuts and paint when the
      // sampling footprint widens at a shallow viewing angle.
      vec3 slab=vec3(.174,.167,.149)*(.58+.85*wear)+.66*gravel;
      float silt=smoothstep(.14,.28,.31-site.y+.27*fringe+.23*(pit-.39)+.19*(broad-.5));
      slab=mix(slab,gravel*vec3(.89,.81,.65),.32*silt+.24*(1.-pit));
      slab*=1.-max((.29-.085*wear*pit-.1*rain)*rib+.062*(1.-crisp),.68*cut);
      // Pale top arris on the uphill lip. Lose it where traffic
      // has rounded the ridge or the bevel is smaller than a pixel.
      float rim=1.-smoothstep(.001,.014,abs(groove-.025));
      slab*=1.+.57*rim*flank*(1.-worn)*ridge;
      slab*=1.-.55*rain;
      slab*=1.-(.119-.049*rain)*wave*cos(phase)*polish;
      rib+=wave*(.19+.18*cos(phase));
      slab*=mix(vec3(.38,.44,.31),vec3(.93,.94,.89),1.-silt);
      slab*=.62+.38*smoothstep(.025,.22,site.y+.12*fringe+.085*(pit-.5));
      asphalt=mix(asphalt,slab,apron);
      float centre=1.-smoothstep(.044,.072+pixel.y*.46,abs(r)+.022*(chips-.2)+.026*smoothstep(.55,.8,pit+fringe));
      float stripe=1.-smoothstep(.055,.105+edgePixel*.38,abs(edge-.12)+.02*fringe);
      centre*=.116/(.116+.46*pixel.y);
      stripe*=.16/(.16+.38*edgePixel);
      line=max(centre*(1.-smoothstep(21.9,22.,u)),stripe*smoothstep(.45,.77,crust*wear)*(1.-smoothstep(165.,166.,u)));
      line*=(1.-apron)*mix(1.,.16*crust,shoulder);
      line*=mix(.24,.96,smoothstep(.18,.48,wear+.4*(pit-.63)));
      line*=mix(.43,1.,smoothstep(.13,.19,chips));
      float peel=smoothstep(.46,.69,fringe+.51*wear-.13*pit+.17*crust);
      line*=1.-smoothstep(.011,.051,abs(r))*peel;
      line*=1.-.39*smoothstep(9.,21.,u);
      line*=1.-.71*smoothstep(20.9,22.,u+.61*fringe);
      line*=smoothstep(-.09,.23,seam+.24*fringe+.48*(pit-.6));
      line*=1.-.84*smoothstep(.48,.73,fringe+.64*(1.-pit))*smoothstep(.013,.04,abs(r));
      asphalt=mix(asphalt,gravel*vec3(1.12,.97,.78),.61*pit*(1.-smoothstep(.05,.19,abs(seam)+.13*fringe)));
      float lip=1.-smoothstep(.009,.031+.42*pixel.x,abs(seam+.009*fringe));
      asphalt=mix(asphalt,vec3(.051,.04,.027),lip*(.94-.39*pit)*.04/(.04+.42*pixel.x));
    }
    asphalt=mix(asphalt,vec3(.71,.66,.55),line*.87);
    asphalt=mix(asphalt,gravel*vec3(.78,.69,.56),shoulder*crust*pit);
    float grazing=1.-abs(dot(normal,normalize(vViewPosition)));
    float film=smoothstep(.09,.86,.39*wear+.52*patchiness+.33*track);
    asphalt*=1.-.39*rain;
    float damp=max(rain,apron*smoothstep(.08,.31,.36-site.y+.23*fringe));
    float pool=smoothstep(.31,.87,film*.51+.29*wear+.41*fringe+.09*track);
    sheen=road*(1.-farBank)*(.16+.84*pool)*(.114+.49*damp)*(.18+grazing*grazing);
    sheen+=road*(1.-farBank)*(.061*track*crust+.14*(1.-smoothstep(.02,.11,tar.r)))*grazing*grazing;
    // A narrow damp rim catches the sky above the apron. The submerged
    // end loses contrast gradually where the sand covers the channels.
    float splash=1.-smoothstep(.051,.127,site.y+.047*fringe+.035*(wear-.5));
    float gloss=(.063+.17*wear)*damp+.133*splash+.064*rain*crust;
    asphalt*=mix(vec3(1.),vec3(.53,.43,.32),apron*splash);
    asphalt*=1.+apron*splash*(chips-.23)*1.04;
    asphalt=mix(asphalt,gravel*vec3(.41,.43,.35),apron*(1.-smoothstep(-.55,-.21,site.y+.18*fringe)));
    sheen=mix(sheen,.62*sheen+gloss*(1.-farBank)*(.37+grazing*grazing),apron);
    sheen*=smoothstep(-.22,.052,site.y+.051*fringe)*(1.-.71*rib*apron)*(.45+.94*pit);
    // Scatter the same broken stone across both sides of the paving cut.
    vec3 loose=textureGrad(wash,st*.45,sx*.45,sz*.45).rgb;
    float lip=abs(verge);
    float scatter=1.-smoothstep(.072,.124,abs(verge+.088)+.12*(.6-crust)+.71*(loose.g-.18));
    vec3 mixin=loose*vec3(.89,.78,.68)*(.32+1.87*wear);
    asphalt*=1.-.65*(1.-smoothstep(.029,.094,lip));
    float weathering=textureGrad(wash,st*.056,sx*.056,sz*.056).g;
    asphalt*=1.+(1.-apron)*.53*clamp(weathering-.19,-.18,.37);
    if(connection>0.){
      // Frost splits the asphalt along the wheel paths. Filter thin
      // cracks as they recede and break them up across repaired patches.
      float wander=uneven(st*8.4+4.*patchiness)-.5;
      float gap=street-1.03+.62*(broad-.5)+.24*(patchiness-.5)+.096*wander+.134*fringe+.065*(chips-.2);
      float split=min(abs(gap),abs(gap+.27*(patchiness-.43)+.035*wander)+.017);
      float fissure=1.-smoothstep(.005,.031+.42*streetPixel,split);
      float erosion=.64*patchiness+.36*uneven(st*2.81)+.41*fringe+.14*wear;
      fissure*=.045/(.045+.42*streetPixel)*smoothstep(.18,.57,erosion);
      fissure*=1.-smoothstep(-.44,.5,drive);
      // Tyres sweep wider than the verge on a turn.
      float arc=max(street,drive)+1.25*flare*flare;
      float offset=mix(1.27,1.61,smoothstep(-1.,1.,drive-street));
      float wheel=1.-smoothstep(.09,.49,abs(abs(arc-offset)-.54)+.16*fringe+.12*(broad-.5));
      float polish=1.+(.28*wear-.37)*wheel+.36*crack-.07*smoothstep(1.79,2.12,arc);
      polish*=1.-.29*flare*erosion;
      asphalt*=mix(1.,polish*(1.-.9*fissure),connection);
      // Finer aggregate is pressed into the tyre sweep at the corners.
      vec3 stone=textureGrad(wash,st*.88,sx*.88,sz*.88).rgb;
      float corner=smoothstep(-2.8,-.35,min(drive,street));
      float cut=verge+.09*(wear-.53)+.034*corner;
      float grit=smoothstep(-.55,-.34,cut+.18*corner+.16*wander+.21*fringe);
      float seam=1.-smoothstep(.009,.052+.45*edgePixel,abs(cut-.075));
      asphalt*=1.-.58*seam*connection;
      scatter=mix(scatter,grit*(1.-smoothstep(.02,.125+.4*edgePixel,cut))*smoothstep(-.87,-.47,edge),connection);
      // Broad flecks, broken faces and darker recesses in the coarse stone.
      vec2 cell=st*vec2(6.8,8.6)+fringe*.22;
      vec2 seed=fract(floor(cell)*mat2(.27,.73,.59,.21));
      vec2 pith=fract(cell)-.5+.48*(seed-.5);
      float face=1.-smoothstep(.094,.22,length(pith)+.1*(chips-.16));
      face*=1.-smoothstep(.02,.1,max(length(sx),length(sz)));
      vec3 shoulderStone=stone*vec3(.91,.9,.92)*(.25+1.25*pit+.37*loose.r);
      shoulderStone=mix(shoulderStone,vec3(.13,.12,.105)*max(.1,.4+seed.x+seed.y-3.*pith.y),face);
      mixin=mix(mixin,shoulderStone*(1.-.43*rain),connection);
      float rim=1.-smoothstep(.03,.37,lip);
      float rolled=1.-smoothstep(.04,.43,abs(arc-offset+.43*(broad-.5)+.19*fringe));
      float pooled=smoothstep(.17,.6,.55*weathering+.43*(loose.g-.14)+.15*rolled+.31*broad+.08*rim);
      float coat=(.013+.38*rain)*(.19+.56*rolled*erosion+.76*pooled+.17*pit);
      coat*=(.18+1.28*wear+.66*stone.g)*(.61+.49*erosion+.21*wheel);
      sheen=mix(sheen,road*(1.-.84*scatter)*(1.-farBank)*coat*(.23+.64*grazing)*(1.-fissure),connection);
    }
    groundColor=mix(mix(groundColor,asphalt,road),mixin,scatter*(.68+.32*pit));
  }
  // Soil and contact shadow beside the three runs of the pier walk.
  if(u>-1.3 && u<19.4 && r< -5.32 && r> -19.87){
    float foot=1.;
    for(int i=0;i<3;i++){
      vec4 b=walk[i];
      foot=min(foot,max(max(b.x-u,u-b.y),max(b.z+r,-r-b.w)));
    }
    float soil=1.-smoothstep(.0,.14,foot+.56*fringe+.36*(fine-.19)+.15*(patchiness-.5));
    soil*=smoothstep(.11,.58,patchiness+.46*fringe+.47*(broad-.5));
    soil=max(soil,smoothstep(.06,.63,patchiness+fringe)*(1.-smoothstep(.027,.122+.151*smoothstep(13.,16.,-r),foot+.31*fringe)));
    groundColor=mix(groundColor,gravel*vec3(.48,.44,.34),soil*(1.-road));
    groundColor*=.54+.46*smoothstep(.0,.102,foot+.16*(tuft-.48));
  }
  if(habitat.y<0.) {
    float wear=-habitat.y;
    float tear=clamp(.06+1.8*fringe+1.6*(fine-.19),-.27,.32);
    float bare=smoothstep(.09,.77,wear+min(1.,wear*5.)*tear);
    vec3 earth=mix(grains*vec3(1.23,.73,.38),floorColor*vec3(1.8,1.24,.95),.48);
    earth=mix(earth,vec3(dot(earth,vec3(.21,.72,.07))),.37);
    float rut=smoothstep(.36,.78,wear);
    float clods=clamp(texture2D(wash,st*3.6).g*5.,.26,1.86);
    earth*=mix(.74,.44,rut)*(.75+.73*clods)*(1.-.52*rain);
    earth*=vec3(1.,.93,.84);
    float grazing=1.-abs(dot(normal,normalize(vViewPosition)));
    earth+=vec3(.087,.074,.049)*rain*rut*smoothstep(.68,1.18,clods)*(.27+grazing*grazing);
    groundColor=mix(groundColor,earth,bare);
  }
  float wet=1.-smoothstep(.06,.34,site.y+.086*fringe+.09*(patchiness-.5));
  float value=mix(patchiness,.47,road*.69);
  groundColor*=habitat.w*mix(.72,1.21,value)*(1.+min(0.,tracks)*1.36)*(1.-.28*wet*(1.-apron)-.19*rain);
  // Perturb the lighting from the blended fine grain, without displacing
  // the walking surface or changing the survey height.
  // The RGB normal maps are linear, with +V pointing south. Rotate
  // the second sample back into the tangent basis of the first.
  mat2 rot=mat2(.51,.67,-.67,.51);
  vec2 lawnN=texture2D(turfNormal,st/2.6).rg;
  vec2 duffN=texture2D(duffNormal,st/3.15).rg;
  vec2 slopeA=mix(lawnN,duffN,woods)-.5;
  vec2 slopeB=mix(texture2D(turfNormal,rot*st/2.6+.37).rg,
                  texture2D(duffNormal,rot*st/3.15+.37).rg,woods)-.5;
  vec2 slopes=mix(slopeA,slopeB*rot,blend);
  vec2 stones=texture2D(washNormal,st/2.36).rg-.5;
  slopes=mix(slopes,stones,max(shore,crag));
  float wild=(1.-shore)*(1.-road)*(1.-beach)*(1.-path);
  slopes=mix(slopes,texture2D(duffNormal,st*.67).rg-.5,wild*sod*max(thin,max(woods,crag*pocket))*.94);
  slopes=mix(slopes,(texture2D(sandNormal,st*.62).rg-.5)*(1.12-.55*dampBeach),beach);
  slopes+=beach*(1.-dampBeach)*sod*(.21+.24*scuff)*stones;
  slopes=mix(slopes,stones,max(path,road*.82));
  slopes+=groundNear*(1.-max(max(beach,road),shore))*.54*(texture2D(turfNormal,st*1.3).rg-.5);
  slopes*=1.-.52*pressed*wild-.72*drag;
  float relief=dot(groundColor,vec3(.25,.6,.15))-.44*drag+wild*sod*(.32*straw+.41*bits.r*woods*(1.-pressed)
    -.31*thin-.33*root+scatter*(.53*clippings.g-.22*clippings.b));
  vec3 dx=dFdx(-vViewPosition), dz=dFdy(-vViewPosition);
  vec3 rx=cross(dz,normal), rz=cross(normal,dx);
  float det=dot(dx,rx);
  vec3 grad=rx*dFdx(relief)+rz*dFdy(relief);
  float amount=mix(.028,.066,crag+shore*.4)*(1.-smoothstep(6.,24.,length(vViewPosition)));
  normal=normalize(normal-sign(det)*grad*amount*(1.-.7*apron*road)/max(abs(det),1.e-7));
  vec3 grit=mat3(viewMatrix)*vec3(slopes.x,0.,slopes.y);
  float close=1.-smoothstep(7.,32.,length(vViewPosition));
  normal=normalize(normal+grit*(2.75+(2.66+1.35*crag)*wild)*close*smoothstep(-.1,.12,site.y));
  groundColor*=1.-.35*length(slopes)*close;
  float rim=1.-abs(dot(normal,normalize(vViewPosition)));
  float dampSoil=wild*close*(glaze*(.18+.4*rim+.19*pressed)+rain*(.21+.79*rim)*(.025+.075*max(thin,woods)+.16*root*strands)*tuft);
  if(cameraPosition.y<0. && site.y<0.){
    vec3 silt=mix(grains,gravel,.19+.29*patchiness)*vec3(.45,.61,.51);
    // Soft bed contact under the nearest find, including over sloping silt.
    vec2 p=site.xz-shadeAt.xy;
    vec2 box=vec2(dot(p,vec2(shadeAt.z,-shadeAt.w)),dot(p,shadeAt.wz))/shadeSize;
    float shade=1.-smoothstep(.54,1.38,length(box));
    shade+=1.-smoothstep(3.5,6.1,length(site.xz-grotto.xz));
    diffuseColor.rgb=silt*(.75+.38*broad+.14*ripples)*(1.-.71*shade);
  }
  float distant=road*smoothstep(-.91,-.35,street)*smoothstep(.0,.12,site.y);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.106,.094)*habitat.w,distant);
  diffuseColor.rgb=mix(diffuseColor.rgb,groundColor,(1.-farBank)*smoothstep(-.18-.62*road,.01,site.y));
  float outer=smoothstep(1450.,1500.,max(abs(st.x),abs(st.y)));
  if(outer>0.) {
    vec4 hill=hillSurface(st,sx,sz,1.,street,edgeWidth,length(vViewPosition),(directionalLights[0].direction*mat3(viewMatrix)).xz);
    diffuseColor.rgb=mix(diffuseColor.rgb,hill.rgb,outer);
    sheen=mix(sheen,hill.a,outer);
  }
`

export function paintGround(shader, maps, winter) {
  for (const key of [
    'turfNormal',
    'duffNormal',
    'washNormal',
    'sandNormal',
    'turf',
    'duff',
    'wash',
    'sand',
    'pavement',
    'lichen',
    'marks',
    'thatch',
  ])
    shader.uniforms[key] = { value: maps[key] }
  shader.uniforms.walk = { value: walkRuns().map((bounds) => new T.Vector4(...bounds)) }
  shader.uniforms.hillShade = { value: maps.hillShade }
  shader.uniforms.streets = { value: maps.streets.map }
  shader.uniforms.roadGrid = { value: maps.streets.frame }
  shader.uniforms.dormant = { value: winter ? 1 : 0 }
  shader.vertexShader =
    'attribute vec4 cover; varying vec4 habitat;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nhabitat=cover;',
    )
  shader.fragmentShader =
    layers + hillLayer + shader.fragmentShader
      .replace('#include <normal_fragment_maps>', shading)
      .replace('#include <opaque_fragment>', `
        outgoingLight+=vec3(.233,.211,.186)*glint*(.14+.86*day);
        outgoingLight+=vec3(.16,.123,.083)*dampSoil*(.14+.86*day);
        outgoingLight+=vec3(.19,.23,.28)*sheen*(.14+.86*day);
        #include <opaque_fragment>`)
}
