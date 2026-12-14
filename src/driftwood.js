import * as T from 'three'
import { random } from './lake.js'

// Between the boulder and gravel ranges in the dive target's alpha channel.
export const woodSurface = 126 / 255

// Local X follows the fallen tree from the twig end to the broken butt.
// Each branch starts inside its parent. Longitudinal seams share a bark
// coordinate, with a separate ring of bare wood across the torn ends.
function limb() {
  const points = [], uv = [], colors = [], faces = [], heart = []
  const rand = random(4336)
  function branch(start, end, r0, r1, sides, rings, bow, main = false) {
    const a = new T.Vector3(...start), b = new T.Vector3(...end)
    const axis = b.clone().sub(a).normalize()
    const up = new T.Vector3(0, 1, 0)
    const side = new T.Vector3().crossVectors(axis, up).normalize()
    up.crossVectors(side, axis)
    const offset = rand(), span = a.distanceTo(b)
    const scars = Array.from({ length: sides }, (_, i) => ({
      ridge: .955 + rand() * .08 + .025 * Math.cos(i * 1.9),
      split: (rand() - .65) * 1.22 + .48 * Math.cos(i * .48),
      peeled: rand() ** 4,
    }))
    function ring(j, inside = false) {
      const t = j / rings
      const flare = main ? .35 * Math.exp(-((t - .21) ** 2) * 146) + .022 * t ** 8 - .16 * Math.exp(-((t - .39) ** 2) * 114)
        : .67 * (1 - t) ** 5
      const radius = (r0 + t * (r1 - r0)) * (1 + flare)
      const center = a.clone().lerp(b, t)
      center.y += bow * Math.sin(t * Math.PI)
      if (main) {
        center.y += .061 * Math.sin(9.42 * t - .29) + .072 * Math.exp(-((t - .22) ** 2) * 80)
        center.y += .13 * Math.exp(-((t - .47) ** 2) * 51)
        center.z -= .278 * Math.exp(-((t - .57) ** 2) * 29)
      }
      center.addScaledVector(side, .18 * radius * Math.sin(5 * t))
      const base = points.length / 3
      for (let i = 0; i <= sides; i++) {
        const u = i / sides, { ridge, split, peeled } = scars[i % sides]
        const angle = 2 * Math.PI * u + .117 * Math.sin(6 * t + offset)
        const r = radius * ridge * (inside ? .82 : 1) * (1 + .057 * Math.cos(15 * t + 3 * angle))
        const torn = j === rings || (main && !j)
        const lip = .29 * Math.sin(3 * angle) + .17 * Math.cos(7 * angle) + .38 * split
          + .71 * Math.max(0, Math.cos(angle - .27)) ** 8
        const tear = torn ? radius * (main && j ? lip - (inside ? .19 : .026) : split * .29) : 0
        const tip = center.clone().addScaledVector(up, r * Math.cos(angle))
          .addScaledVector(side, r * Math.sin(angle)).addScaledVector(axis, j ? tear : -tear)
        points.push(tip.x, tip.y, tip.z)
        uv.push(u, offset + t * span + tear)
        heart.push(0, 0, 0)
        const core = inside ? .78 : torn ? .18 + peeled * .22 : peeled * t * t
        colors.push(core, (ridge - .76) * 2.7, .5 + .5 * Math.cos(angle))
        if ((j || inside) && i) {
          const k = base + i, p = k - sides - 1
          faces.push(p - 1, p, k, p - 1, k, k - 1)
        }
      }
      return base
    }
    const foot = points.length / 3
    for (let j = 0; j <= rings; j++) ring(j)
    const inner = ring(rings, true), cut = points.length / 3
    for (let i = 0; i <= sides; i++) {
      const k = (inner + i) * 3, angle = i / sides * 2 * Math.PI
      points.push(points[k], points[k + 1], points[k + 2])
      uv.push(.5 + .46 * Math.cos(angle), .5 + .46 * Math.sin(angle))
      heart.push(Math.cos(angle), Math.sin(angle), 1)
      colors.push(1, .64, .5)
    }
    // Splits travel into the heartwood. Carry a stepped profile back
    // through the exposed fibres rather than closing on a flat disk.
    let last = cut
    if (main) for (const r of [.77, .56, .29]) {
      const base = points.length / 3
      for (let i = 0; i <= sides; i++) {
        const k = (inner + i) * 3, angle = i / sides * 2 * Math.PI
        const f = r * Math.sin(angle + .39)
        const ledge = f < -.51 ? .038 : f < -.33 ? -.024 : f < .21 ? -.017 : -.053
        const x = b.x + ledge + .137 * Math.max(0, r * Math.cos(angle)) ** 2 + .026 * Math.sin(16 * angle + 8 * r) + .019 * scars[i % sides].split
        points.push(x, b.y + .018 + (points[k + 1] - b.y - .018) * r, b.z - .038 + (points[k + 2] - b.z + .038) * r)
        uv.push(.5 + .46 * r * Math.cos(angle), .5 + .46 * r * Math.sin(angle))
        heart.push(r * Math.cos(angle), r * Math.sin(angle), 1)
        colors.push(1, .5, .5)
        if (i) faces.push(last + i - 1, last + i, base + i, last + i - 1, base + i, base + i - 1)
      }
      last = base
    }
    const middle = points.length / 3
    points.push(...b.clone().addScaledVector(axis, -r1 * .17).toArray())
    uv.push(.5, .5)
    heart.push(0, 0, 1)
    colors.push(.15, .1, .1)
    for (let i = 0; i < sides; i++) faces.push(last + i, last + i + 1, middle)
    const bottom = points.length / 3
    points.push(...a.clone().addScaledVector(axis, .36 * r0).toArray())
    uv.push(.5, offset)
    colors.push(.54, .3, .2)
    heart.push(0, 0, 0)
    for (let i = 0; i < sides; i++) faces.push(foot + i + 1, foot + i, bottom)
  }
  branch([-1.46, -.056, 0], [1.53, .015, 0], .087, .228, 40, 23, -.042, true)
  branch([-.87, .103, .015], [-1.52, .187, -.51], .104, .061, 13, 6, .025)
  branch([-1.07, .044, .026], [-1.32, -.116, .59], .086, .038, 12, 5, -.01)
  branch([-1.21, -.058, .306], [-1.58, -.106, .425], .038, .009, 8, 4, .013)
  branch([-.81, .107, .033], [-.24, .274, -.46], .079, .031, 10, 7, .027)
  branch([-.43, .239, -.301], [-.36, .33, -.395], .036, .011, 8, 4, -.012)
  // A few wedge-shaped strips continue out of the growth rings.
  function fibre(y, z, a, length, width) {
    const start = points.length / 3
    for (const [t, u, v] of [[0, -1, -1], [0, 1, -1], [0, 1, 1], [0, -1, 1], [1, .74, .33], [.92, -.83, -.16]]) {
      const h = width * u, w = width * .68 * v
      points.push(1.366 + length * t, y + t * .026 * Math.sin(31 * z) + h * Math.cos(a) - w * Math.sin(a),
        z + h * Math.sin(a) + w * Math.cos(a))
      colors.push(.86 - .26 * v, .57 + .22 * u, .37)
      heart.push(t, u, 2)
      uv.push(.5 + w, .21 + length * t)
    }
    for (const i of [0, 1, 4, 0, 4, 5, 1, 2, 4, 2, 3, 5, 2, 5, 4, 0, 5, 3]) faces.push(start + i)
  }
  for (let i = 0; i < 16; i++) {
    const angle = i * 2.4, r = .037 * Math.sqrt(i)
    const y = .027 + r * Math.cos(angle), z = -.024 + r * Math.sin(angle)
    fibre(y, z, angle * .23, .138 + .113 * rand() + .72 * Math.max(y, 0), .019 + .029 * rand())
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('section', new T.Float32BufferAttribute(heart, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

export function driftwood(maps, survey) {
  const material = new T.MeshPhongMaterial({
    side: T.DoubleSide, vertexColors: true, map: maps.bark ?? null,
    normalMap: maps.barkNormal ?? null, normalScale: new T.Vector2(.74, .48),
    specular: 0x030201, shininess: 25,
  })
  material.onBeforeCompile = shader => {
    if (!maps.bark) return
    shader.uniforms.film = { value: maps.lichen }
    shader.uniforms.day = survey.day
    shader.uniforms.rain = survey.rain
    shader.vertexShader = 'attribute vec3 section; varying vec3 local, cut;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nlocal=position;cut=section;')
    shader.fragmentShader = 'uniform sampler2D film; uniform float day,rain; varying vec3 local, cut;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
        vec2 p=vMapUv;
        float spot=texture2D(film,local.xz+local.y*vec2(.41,.79)).g;
        float dust=texture2D(film,local.xy*3.4+local.z).r;
        p.x+=.012*sin(8.*p.y+6.283*p.x)+.039*spot;
        float grain=texture2D(map,p*vec2(2.,.72)).r;
        float scale=texture2D(map,p*vec2(3.,1.13)).g;
        float scab=texture2D(film,p*vec2(2.,.84)).r;
        float ridge=sin(43.982*p.x+1.61*sin(p.y*4.+p.x*12.566)+3.1*scab);
        float rift=smoothstep(.45,1.,ridge)*smoothstep(.013,.113,grain+.41*spot);
        float flake=texture2D(film,p*vec2(1.,.52),2.).g;
        float plate=smoothstep(.061,.161,flake+.19*scale);
        float peel=smoothstep(.061,.13,flake)*smoothstep(.66,.87,vColor.b);
        float scar=abs(p.x-.174-.035*sin(p.y*6.));
        peel+=.86*(1.-smoothstep(.007,.046,scar))*smoothstep(.59,.97,local.x);
        float bare=smoothstep(.12,.245,spot+.4*scab+.24*grain);
        float exposed=smoothstep(.41,.89,.51*vColor.r+.57*scale+.29*bare+.25*dust+.31*peel);
        float rip=texture2D(map,p*vec2(4.,.43)).r;
        float seam=sin(p.x*131.947+6.2*scab+7.1*rip+sin(p.y*5.+17.*p.x));
        float groove=smoothstep(.37,.94,seam)*smoothstep(.052,.224,scale+.43*scab+.31*spot);
        float top=smoothstep(.59,.94,vColor.b)*smoothstep(.064,.244,spot+.18*scale);
        vec3 wood=mix(vec3(.205,.087,.037),vec3(.6,.28,.087),exposed);
        wood=mix(wood,vec3(.174,.141,.04),top*.64);
        wood*=clamp(.53+grain*2.3+scale*2.47+1.36*dust,.28,1.52);
        wood*=clamp(.26+vColor.g*.61,.29,1.31)*(.59+.82*plate)*(1.-.66*rift*plate);
        wood+=vec3(.075,.038,.012)*smoothstep(.102,.182,scab)*(1.-rift);
        if(cut.z>.5){
          float r=length(cut.xy)+.068*spot+.082*dust;
          float rings=sin(r*54.+.82*sin(r*16.)+3.3*scab);
          float ray=abs(cut.x+.52*cut.y+.38*spot+.083*sin(13.*cut.y));
          float facet=abs(normalize(cross(dFdx(local),dFdy(local))).x);
          facet*=.61+.39*fract(7.1*cut.y+2.4*cut.x);
          float split=smoothstep(.012,.091,ray)*(1.-.46*smoothstep(.82,1.,r));
          float sap=smoothstep(.33,.78,r);
          float fibres=.5+.5*sin(141.*cut.y+21.*cut.x+3.24*scab);
          wood=mix(vec3(.228,.115,.037),vec3(.323,.158,.052),sap);
          wood*=(.47+2.16*dust+.079*rings+.28*fibres)*(.48+.52*split)*(.71+.49*facet);
          if(cut.z>1.5){
            float line=sin(cut.y*7.+7.*spot+2.7*scab);
            float inside=smoothstep(-.79,.91,cut.y);
            wood=mix(vec3(.066,.024,.008),vec3(.29,.131,.038),inside);
            wood*=(.81+.28*line+1.11*dust)*(.69+.51*cut.x);
          }
          exposed=.86;
        }
        wood/=1.+wood*mix(2.1,.81,min(1.,cut.z));
        wood*=mix(1.11-.62*groove+.25*smoothstep(.071,.155,rip),1.,min(1.,cut.z));
        wood*=mix(.28+1.21*smoothstep(.48,.96,vColor.b),.46+.59*smoothstep(-.13,.063,local.y),min(1.,cut.z));
        // A raised lip follows each deep furrow, interrupted at
        // cross-checks as the bark lifts away in short plates.
        float across=10.*p.x+.23*sin(18.85*p.x+p.y*3.)+.43*rip;
        float along=2.64*p.y+.43*floor(across)+.61*scab+.55*spot;
        float fissure=fract(across+.052*sin(6.283*along));
        float edge=fract(along+.13*sin(6.283*across));
        float shadow=1.-smoothstep(.043,.161,abs(fissure-.29));
        float lip=1.-smoothstep(.017,.154,abs(fissure-.48));
        float check=1.-smoothstep(.024,.106,abs(edge-.51));
        float rough=(1.-cut.z)*smoothstep(.01,.092,spot+grain*.43);
        wood*=mix(1.,(1.03-.87*shadow+.92*lip)*(1.-.76*check*smoothstep(.033,.126,scab+.36*spot)),max(0.,rough));
        float silt=1.-smoothstep(-.146,-.032,local.y+.17*dust);
        diffuseColor.rgb=mix(wood,vec3(.077,.046,.014)*(.34+2.7*dust),silt*.81);
      `).replace('#include <color_fragment>', '').replace('#include <opaque_fragment>', `
        outgoingLight+=diffuseColor.rgb*(.66+.08*exposed+.09*cut.z)*(.09+.91*day);
        outgoingLight/=1.+outgoingLight*(.32+1.27*rain);
        #include <opaque_fragment>`).replace('#include <dithering_fragment>', `
        #include <dithering_fragment>
        gl_FragColor.a=${woodSurface};`)
  }
  return { geometry: limb(), material }
}
