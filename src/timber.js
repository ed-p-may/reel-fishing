import * as T from 'three'
import { height } from './lake.js'

const V = (...args) => new T.Vector3(...args)

// Batch fitted timber separately so the wood shader stays off the trees.
// Project grain before rotation. Mirrored repeats let the shader distinguish
// ordinary and silvered lumber (U near -10 and -4) and their respective
// end cuts (-30 and -34) without another attribute or draw call.
export function timber(scene, maps, rain, point, rand) {
  const pts = [], colors = [], indices = [], uv = [], exposure = []
  function board(col, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, options = {}) {
    const { taper, profile, extraTint, silvered, cuts } = options
    const size = [w, h, d]
    const axis = size.indexOf(Math.max(...size))
    const u = (axis + 1) % 3, v = (axis + 2) % 3
    const a = size[u] / 2, b = size[v] / 2, half = size[axis] / 2
    const rot = new T.Euler(rx, ry, rz)
    const tint = extraTint ?? rand()
    const seat = w > 2 && h < 0.05
    const c = new T.Color(col).multiplyScalar(1 + (seat ? 0.12 : 0.4) * (tint - 0.5))
    // Eight-sided cross section with a narrow wearing edge on each corner.
    const r = Math.min((silvered ? 0.007 : 0.005) + tint * 0.003, a / 3, b / 3)
    const section = [
      [a, r - b], [a, b - r], [a - r, b], [r - a, b],
      [-a, b - r], [-a, r - b], [r - a, -b], [a - r, -b],
    ]
    // Walk around the section: projecting m+n collapses two bevels to
    // a line, which makes the grain flicker as the view moves.
    const run = [0]
    for (let j = 0; j < 8; j++) {
      const [x0, y0] = section[j], [x1, y1] = section[(j + 1) % 8]
      run.push(run[j] + Math.hypot(x1 - x0, y1 - y0))
    }
    function vertex(sign, index, shade, end = false, inset = 0) {
      const [m, n] = section[index % 8]
      // Keep end cuts flush and ease back from the cut plane.
      const length = sign * (half - inset)
      const p = V().setComponent(axis, length).setComponent(u, m).setComponent(v, n)
      if (!inset && w > 2) {
        p.setComponent(u, m * (1 - r * (seat ? 0.92 : 0.65) / a))
        p.setComponent(v, n * (1 - r * (seat ? 1.45 : 0.65) / b))
      }
      if (profile) profile(p)
      if (end) uv.push((silvered ? -34 : -30) - m, n + 0.065 + tint * 0.04)
      else uv.push((silvered ? -4 : -10) - length / 0.45 - tint, run[index] / 0.45 + 7 * tint)
      if (taper) p.z *= 1 - (taper / d) * (1 - 2 * p.y / h)
      p.applyEuler(rot).add(V(x, y, z))
      const above = p.y - (options.foot ?? 0)
      // Backing coordinates span 0–1. Negative codes mark posts and
      // the remaining timber, which keeps its existing finish.
      if (options.backing) exposure.push((p.x - x) / w + 0.5, (p.y - y) / h + 0.5 + (options.crest ? 2 : 0))
      else exposure.push(options.foot === undefined ? -3 : silvered ? -1 : -2, above)
      shade *= T.MathUtils.smoothstep(above, -0.31, 0.17)
      if (silvered) shade *= 0.45 + 0.55 * T.MathUtils.smoothstep(above, -0.018, 0.10)
      if (options.foot !== undefined) shade *= 0.35 + 0.65 * T.MathUtils.smoothstep(above, 0.02, 0.23)
      const wear = seat && !end && inset < 0.02 ? 0.21 : 0
      colors.push((c.r + 0.18 * wear) * shade, (c.g + 0.24 * wear) * shade, (c.b + 0.29 * wear) * shade)
      pts.push(...point(...p))
    }
    for (let j = 0; j < 8; j++) {
      const bevel = j === 1 || j === 7 ? 0.84 + tint * 0.1 : 0.64
      const shade = j % 2 ? bevel : w > 2 && j !== 0 ? (seat ? 0.54 : 0.34) : 1
      const i = pts.length / 3
      function strip(sign, inset, tone) {
        vertex(sign, j, tone, false, inset)
        vertex(sign, j + 1, tone, false, inset)
      }
      const lip = r + (seat ? 0.01 : 0)
      const edge = seat ? 0.48 : w > 2 ? 0.93 : 0.86
      strip(-1, 0, shade * edge)
      // Profile cuts are measured inward from the nearest end. Keep
      // the section order so the front faces wind outwards.
      if (cuts) {
        for (const cut of cuts) strip(Math.sign(cut), Math.abs(cut), shade)
      } else if (w > 2) {
        strip(-1, lip, shade * (seat ? 0.62 : 1))
        if (seat) {
          strip(-1, 0.12 + tint * 0.06, shade)
          strip(1, 0.18 - tint * 0.06, shade)
        }
        strip(1, lip, shade * (seat ? 0.62 : 1))
      }
      strip(1, 0, shade * edge)
      for (let k = i; k < pts.length / 3 - 2; k += 2) {
        indices.push(k, k + 1, k + 3, k, k + 3, k + 2)
      }
    }
    for (const sign of [-1, 1]) {
      const i = pts.length / 3
      for (let j = 0; j < 8; j++) vertex(sign, sign > 0 ? j : 7 - j, 0.71, true)
      for (let j = 1; j < 7; j++) indices.push(i, i + j, i + j + 1)
    }
  }
  // Soft contact at each leg is smaller than a ground texel.
  const contacts = [], opacity = []
  function contact(x, z, radius, strength = 0.44) {
    for (let j = 0; j < 10; j++) {
      for (const i of [null, j, j + 1]) {
        const a = i * Math.PI / 5
        const r = i === null ? 0 : radius
        const p = point(x + r * Math.cos(a), 0, z + r * Math.sin(a))
        contacts.push(p.x, height(p.x, p.z) + 0.001, p.z)
        opacity.push(0, 0, 0, r ? 0 : strength)
      }
    }
  }
  function finish() {
    if (contacts.length) {
      const shade = new T.BufferGeometry()
      shade.setAttribute('position', new T.Float32BufferAttribute(contacts, 3))
      shade.setAttribute('color', new T.Float32BufferAttribute(opacity, 4))
      const mat = new T.MeshBasicMaterial({
        vertexColors: true, transparent: true, depthWrite: false, side: T.BackSide,
      })
      scene.add(new T.Mesh(shade, mat))
    }
    if (!pts.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setAttribute('exposure', new T.Float32BufferAttribute(exposure, 2))
    g.setIndex(indices)
    g.computeVertexNormals()
    const mesh = new T.Mesh(
      g,
      new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    )
    mesh.castShadow = mesh.receiveShadow = true
    mesh.material.onBeforeCompile = (shader) => {
      shader.uniforms.trunk = { value: maps.bark }
      shader.uniforms.ash = { value: maps.ash }
      shader.uniforms.rain = rain
      shader.vertexShader =
        'attribute vec2 exposure; varying vec2 vExposure, vBoard;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvBoard=uv; vExposure=exposure;',
        )
      shader.fragmentShader =
        'uniform sampler2D trunk, ash; uniform float rain; varying vec2 vExposure, vBoard;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
 #include <color_fragment>

   vec2 knot=fract(vBoard*vec2(.41,1.2))-.5;
   float radius=length(knot*vec2(7.,4.4));
   vec2 uv=vBoard;
   uv.y+=.015*sin(8.*uv.x+uv.y)+.066*exp(-radius*radius);
   vec3 grain=texture2D(ash,uv).rgb;
   float fibre=dot(grain,vec3(.27,.61,.12));
   float pale=texture2D(ash,vBoard*vec2(.51,1.74)+.27).r;
   float patina=texture2D(trunk,vBoard.yx*vec2(.94,.34)).r;
   float tone=clamp(.92+(fibre-.38)*4.8+(pale-.59)*1.3+(patina-.12)*1.6,.35,1.55);
   tone*=.69+.31*smoothstep(.06,.53,radius);
   tone*=1.-.31*(1.-smoothstep(.006,.022,abs(knot.y+.01*sin(uv.x*20.))))*smoothstep(.28,.48,knot.x);
   float film=clamp(.44+(patina-.09)*3.+fibre*.5,.18,1.);
   if(vBoard.x < -20.) {
     vec2 cut=vec2(vBoard.x+(vBoard.x < -32. ? 34. : 30.),vBoard.y);
     float rings=length(cut*vec2(1.4,.78))*520.+sin(49.*cut.x)+patina*5.;
     float check=abs(cut.y-.083+.12*cut.x);
     tone=.78+.14*sin(rings)+.6*(patina-.1);
     tone*=.52+.48*smoothstep(.0007,.0028,check);
   }
   if(vBoard.x < -32.) { tone=mix(tone,.8,.85); film=0.; }
   if(vBoard.x > -7.) {
     tone=mix(tone,.93,.46);
     film*=.27+.19*sin(4.*vBoard.y);
   }
   float bleach=.5+.5*sin(4.*uv.x+uv.y*11.+3.*sin(uv.y*6.+.92*uv.x));
   float silver=smoothstep(.09,.23,patina+.12*bleach);
   if(vExposure.x>-.5) {
     vec2 st=vExposure-vec2(0.,vExposure.y>1.5 ? 2. : 0.);
     vec2 margin=min(st,1.-st);
     if(vExposure.y>1.5){
       float drip=1.-smoothstep(.017,.074,abs(st.x-.5)+.08*(patina-.16));
       tone*=1.-.48*drip*smoothstep(.37,.85,st.y+patina*.4);
     }
     float weather=smoothstep(.22,.47,texture2D(trunk,st*vec2(.82,.42)).r+.18*fibre);
     tone*=.61+.4*smoothstep(.0,.074,min(margin.x,margin.y));
     tone*=1.-weather*(.13+.24*smoothstep(.39,.94,st.y));
     tone+=1.52*(texture2D(ash,vBoard*vec2(.53,2.17)).g-.42);
   } else if(vExposure.x> -1.5) {
     float weather=texture2D(trunk,vec2(vBoard.y*.76,vBoard.x*.22)).r;
     float loss=smoothstep(.17,.29,weather+.077*bleach+.24*(fibre-.33)+.26*(patina-.11));
     float foot=1.-smoothstep(.018,.215,vExposure.y+1.19*(patina-.14)-.166*loss);
     tone=mix(1.19,tone,.25+.75*loss);
     diffuseColor.rgb*=mix(vec3(1.),vec3(.41,.35,.26),loss*.88);
     diffuseColor.rgb*=mix(vec3(1.),vec3(.43,.34,.14),foot)*(1.-.34*rain);
   }
   if(vExposure.x< -1.5 && vExposure.x> -2.5){
     float mud=1.-smoothstep(.016,.19,vExposure.y+.75*(patina-.15));
     tone*=.77+.33*patina-.61*mud;
   }
   diffuseColor.rgb=mix(diffuseColor.rgb,min(diffuseColor.rgb*1.5,vec3(.52,.49,.438)),silver*.56)*tone*(1.-.72*rain);
 `,
        ).replace(
          '#include <opaque_fragment>',
          `
 if(vBoard.x > -7.) {
   // Mute subpixel highlights on nearly edge-on slats.
   float facing=abs(dot(normal,normalize(vViewPosition)));
   outgoingLight*=.48+.52*smoothstep(.025,.15,facing);
 }
 if(rain>0.) {
   float up=dot(normal,viewMatrix[1].xyz);
   float glint=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
   vec3 sky=vec3(.44,.53,.62)*length(reflectedLight.indirectDiffuse);
   outgoingLight+=rain*sky*film*(.04+4.5*glint)*smoothstep(.55,.97,up);
 }
 #include <opaque_fragment>
 `,
        )
    }
    scene.add(mesh)
  }
  return { board, contact, finish }
}
