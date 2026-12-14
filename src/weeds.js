import * as T from 'three'

// The transverse coordinate follows each blade through its twist. The
// second coordinate runs from the buried foot to its weathered tip.
export function ribbons(detail = false) {
  const across = detail ? [-1, 0, 1] : [-1, 1]
  const points = [], colors = [], uv = [], faces = []
  for (let j = 0; j < 11; j++) {
    const a = j * 2.4, h = 1 - j * .053
    const steps = detail ? 36 : 7
    const roll = Math.sin(3.1 * a + .6)
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, r = (.04 + t ** 3 * .58) * (1.5 - h) + .114 * t ** 3 * roll
      const w = .038 * (1 - t ** (3.2 - 1.31 * roll)) * (.98 + .16 * roll) * (1 + .064 * Math.sin(t * 19 + a))
      const angle = a + .48 + t * (1.49 + .91 * roll) + 1.16 * roll * t ** 5
      const n = points.length / 3
      for (const s of across) {
        const x = r * Math.cos(a) + .08 * Math.sin(5 * t + a)
        const y = h * t * (1.2 - (.327 + .078 * roll) * t ** 4) - .055
        const z = r * Math.sin(a) + .034 * Math.sin(a * 3 + t * 4) - .071 * t ** 4
        const fold = s === 0 ? w * (.29 + .16 * Math.sin(a - 5 * t)) : 0
        const notch = detail && k > 9 && Math.sin(k * 218.72 + 16 * j + s * 9) > .957 ? .67 : 1
        const reach = s * w * notch
        points.push(x + reach * Math.sin(angle) + fold * Math.cos(angle), y + reach * t ** 3 * roll,
          z + reach * Math.cos(angle) - fold * Math.sin(angle))
        uv.push(s, t)
        colors.push(.5 + .5 * roll, .5 + .5 * Math.sin(7 * a), .5 + .5 * Math.cos(5 * a))
      }
      if (k) for (let i = 0; i < across.length - 1; i++) {
        const b = n + i, a = b - across.length
        faces.push(a, a + 1, b, b, a + 1, b + 1)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

export function ribbonMaterial(maps, survey, sway) {
  const mat = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
  mat.onBeforeCompile = shader => {
    sway(shader)
    shader.uniforms.skin = { value: maps.lichen }
    shader.uniforms.day = survey.day
    shader.uniforms.bedLight = survey.bedLight
    shader.vertexShader = 'varying vec2 blade; varying vec3 tint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nblade=uv;tint=instanceColor;vColor=color;')
    shader.fragmentShader = 'uniform sampler2D skin; uniform float day; uniform vec3 bedLight; varying vec2 blade; varying vec3 tint;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
        float t=blade.y, u=blade.x;
        float edge=abs(u);
        vec2 p=vec2(.121*u+vColor.g*11.,t*.84+vColor.r*8.);
        vec3 patina=texture2D(skin,p).rgb;
        float spots=texture2D(skin,p*vec2(2.3,4.)).r;
        float close=1.-smoothstep(.04,.2,fwidth(u));
        float cuticle=texture2D(skin,p*vec2(5.7,5.1)).g;
        float speck=texture2D(skin,p*vec2(2.46,1.78)).r;
        float midrib=1.-smoothstep(.009,.052,abs(u+.016*sin(t*9.)));
        float side=abs(u+.015*patina.g+.024*sin(t*8.+vColor.g*23.));
        float veins=sin(61.*side+1.5*sin(36.*side)+1.2*vColor.r)*.11;
        veins+=sin(157.*side+1.8*sin(53.*side)+3.*patina.g)*.091*(1.-smoothstep(.009,.02,fwidth(u)));
        float rim=smoothstep(.832,1.,edge)*close*smoothstep(.037,.24,patina.g+.43*spots);
        float film=texture2D(skin,vec2(.11*u,t*.38)+vColor.gb*8.,2.).g;
        float thin=smoothstep(.079,.226,film+.26*patina.g);
        float dry=smoothstep(.67,1.29,.58*t+vColor.r*.51+patina.r*.42+.21*tint.r);
        vec2 cell=vec2(2.9*u,46.*t)+vColor.gb*18.;
        vec3 seed=fract(sin(dot(floor(cell),vec2(13.47,35.12))+vec3(5.,37.,83.))*457.9);
        float radius=length((fract(cell)-.24-.52*seed.xy)*vec2(1.2,.92));
        float bruise=1.-smoothstep(.027,.197,radius+.21*cuticle-.073*seed.y);
        float old=smoothstep(.16,.83,.62*vColor.r+.46*vColor.g);
        float age=smoothstep(.36,.97,.36*old+.42*t+.28*edge+.71*film);
        float stain=smoothstep(.132,.212,film+speck*.2+cuticle*.14);
        float rust=bruise*smoothstep(.42,.69,seed.z)*close*age*(.34+.58*stain);
        float window=smoothstep(.116,.206,speck+.37*film);
        float veinLight=.5+.5*sin(side*23.+vColor.g*26.);
        vec3 pigment=mix(vec3(.052,.068,.013),vec3(.223,.241,.046),smoothstep(.02,1.,t));
        pigment=mix(pigment,vec3(.374,.128,.014),max(dry*.82,old*age*.92)*smoothstep(.5,1.,edge*.54+t*.69+.19*film));
        pigment=mix(pigment,vec3(.158,.063,.012),window*dry*.43);
        pigment=mix(pigment,vec3(.073,.167,.083),.6*smoothstep(.093,.121,tint.b));
        pigment=mix(pigment,vec3(.035,.26,.23),smoothstep(.24,.4,tint.b));
        pigment=mix(pigment,vec3(.098,.237,.042),(1.-old)*.44);
        pigment*=.79+.12*smoothstep(.036,.211,patina.g)+.09*spots+.22*thin;
        pigment*=.91+close*(.58*veins+.16*veinLight)*(.62+.73*vColor.g)+.17*cuticle-.19*smoothstep(.17,.31,spots)*thin;
        pigment*=.5+.69*vColor.b;
        pigment+=vec3(.118,.114,.039)*(rim*.61+midrib*(.16+.31*close));
        pigment*=.41+.76*smoothstep(.04,.58,t);
        pigment=mix(pigment,vec3(.19,.087,.018)*(.77+patina.g),stain*age*.61);
        pigment=mix(pigment,vec3(.152,.051,.008)*(.44+seed.x),rust);
        float soil=1.-smoothstep(.042,.174,t+.12*spots-.083*patina.g);
        diffuseColor.rgb=mix(pigment,vec3(.118,.074,.022)*(.28+patina.g*1.62),soil*.87);
      `).replace('#include <opaque_fragment>', `
        vec3 facing=normal*mat3(viewMatrix);
        float lit=dot(facing,bedLight);
        float glow=.16+.52*smoothstep(.11,.86,t)+.16*vColor.b;
        float transmission=(.47+.67*abs(lit)+.53*max(0.,lit))*(.26+.55*glow);
        outgoingLight=outgoingLight*(.21+.36*transmission)+diffuseColor.rgb*(.044+.61*day)*(transmission+.27*rim);
        outgoingLight+=vec3(.048,.065,.017)*day*window*(1.-rust)*(.24+.81*max(0.,-lit))*glow;
        float back=smoothstep(.87,2.6,length(vViewPosition));
        float clear=smoothstep(.06,.19,film+.31*speck)*smoothstep(.37,.76,t);
        outgoingLight*=.62+.38*smoothstep(.07,.61,t);
        outgoingLight+=vec3(.051,.071,.013)*clear*day*(1.-age)*(.35+.65*abs(lit));
        outgoingLight+=day*(diffuseColor.rgb+vec3(.021,.036,.017))*(.059+.44*back);
        outgoingLight/=1.+outgoingLight*.87;
        #include <opaque_fragment>`)
  }
  return mat
}

// Opposite leaf pairs emerge at the same node on the stem. The centre
// vertices form a shallow keel which turns toward the light at the tip.
export function pondweed(detail = false) {
  const p = [], colors = [], uv = [], faces = []
  const rows = detail ? 7 : 2, sides = detail ? 6 : 3
  const across = detail ? [-1, 0, 1] : [-1, 1]
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, x = .09 * Math.sin(t * 6), y = t - .061, z = .02 * Math.sin(t * 11)
    const base = p.length / 3, radius = .019 - .009 * t
    for (let j = 0; j < sides; j++) {
      const a = 2 * Math.PI * j / sides
      p.push(x + radius * Math.cos(a), y, z + radius * Math.sin(a))
      colors.push(t, 0, 0)
      uv.push(0, 0)
      if (i) {
        const prev = base - sides
        const k = (j + 1) % sides
        faces.push(prev + j, base + j, base + k, prev + j, base + k, prev + k)
      }
    }
  }
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, x = .09 * Math.sin(t * 6), y = t - .061, z = .02 * Math.sin(t * 11)
    for (const s of [-1, 1]) {
      const a = i * 1.66 + s * .035
      const u = s * Math.cos(a), v = s * Math.sin(a)
      const seed = .5 + .5 * Math.sin(3.76 * i + 1.65 * s)
      const span = (.237 - .17 * t ** 4) * (.94 + .12 * seed)
      const rise = (.109 + .05 * t) * (.94 + .19 * seed) * (1 - .49 * t ** 10)
      for (let k = 0; k <= rows; k++) {
        const f = k / rows, arch = Math.sin(Math.PI * f)
        const w = .039 * arch ** 1.03 * (1.21 - .52 * f) * (1 - .45 * t ** 3) * (.67 + .54 * seed)
        const n = p.length / 3
        for (const side of across) {
          const reach = span * (1.26 - .26 * f) * f
          const h = rise * f + .021 * arch * (2 * seed - 1) + w * (.36 * side ** 2 + side * (.13 - .7 * seed + f * .46))
          const roll = w * side + .077 * arch * (seed - .5)
          p.push(x + reach * u - roll * v, y + h, z + reach * v + roll * u)
          colors.push(t, seed, 1)
          uv.push(side, f)
        }
        if (k) for (let j = n; j < n + across.length - 1; j++) {
          const a = j - across.length
          faces.push(a, j, j + 1, a, j + 1, a + 1)
        }
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

export function pondweedMaterial(maps, survey, sway) {
  const mat = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
  mat.onBeforeCompile = shader => {
    sway(shader)
    shader.uniforms.skin = { value: maps.lichen }
    shader.uniforms.day = survey.day
    shader.uniforms.rain = survey.rain
    shader.uniforms.bedLight = survey.bedLight
    shader.vertexShader = 'varying vec2 leaf; varying vec3 tint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nleaf=uv;tint=instanceColor;vColor=color;')
    shader.fragmentShader = 'uniform sampler2D skin; uniform float day, rain; uniform vec3 bedLight; varying vec2 leaf; varying vec3 tint;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
        float node=vColor.r, seed=vColor.g, edge=abs(leaf.x), f=leaf.y;
        float spine=1.-smoothstep(.024,.121,edge);
        vec2 p=leaf*vec2(.12,.56)+vColor.gr*7.;
        float stain=texture2D(skin,p).g;
        float vein=smoothstep(.65,.97,sin(35.*f-4.*edge+stain))*(1.-edge);
        float newLeaf=smoothstep(.36,1.07,node+.14*seed);
        vec3 green=mix(vec3(.036,.069,.019),vec3(.201,.242,.027),newLeaf);
        green=mix(green,vec3(.48,.248,.019),smoothstep(.71,.98,node+.09*seed)*.91);
        green=mix(green,vec3(.043,.112,.068),.36*(1.-node)*smoothstep(.093,.121,tint.b));
        green=mix(green,vec3(.035,.22,.19),smoothstep(.25,.41,tint.b));
        green*=.31+.67*seed+1.27*stain+.56*vein;
        green*=.49+.72*smoothstep(.0,.87,f);
        green+=vec3(.157,.15,.034)*(.49+node)*(.56*(1.-.73*rain)*spine+.55*smoothstep(.79,1.,edge));
        diffuseColor.rgb=mix(vec3(.031,.036,.007)*(.49+node),green,vColor.b);
      `).replace('#include <opaque_fragment>', `
        float sun=abs(dot(normal*mat3(viewMatrix),bedLight));
        outgoingLight=.62*outgoingLight+diffuseColor.rgb*(.04+.58*day)*(.32+.89*sun);
        // Cloudlight penetrates the thinner margins while the node stays dark.
        float through=day*vColor.b*(.49+.46*node+.17*seed)*(.43+.57*f);
        outgoingLight+=through*(.09+.77*rain)*(diffuseColor.rgb+vec3(.142,.116,.016)*edge);
        outgoingLight+=vec3(.106,.065,.004)*rain*through*(.31+.98*f);
        float core=(1.-smoothstep(.49,.77,node))*(1.-.71*smoothstep(.63,.95,edge)*vColor.b);
        outgoingLight*=mix(vec3(1.),vec3(.39,.24,.23),core*rain);
        outgoingLight/=1.+outgoingLight*.82;
        #include <opaque_fragment>`)
  }
  return mat
}

// Three fluted cups share one root, a single instance transform and the
// same bending field as the supporting plant. Colours encode petal light,
// the unfurling crest and a green sepal at the foot of each cup.
export function blossoms(sway) {
  const centres = []
  const points = [], colors = [], faces = []
  for (let j = 0; j < 3; j++) {
    const height = .934 - j * .123, radius = .077 - j * .012
    const dx = j === 0 ? -.093 : .168 * j, dz = .067 * j
    const x = t => dx * t ** 2 + .087 * Math.sin((4.2 + j) * t) * t
    const z = t => dz * t + .113 * Math.sin(t * 4.9 + j) * t
    centres.push([x(1), height, z(1)])
    function band(k, sides, vertex) {
      const n = points.length / 3
      for (let i = 0; i < sides; i++) {
        vertex(2 * Math.PI * i / sides)
        if (k) {
          const a = n + i, b = n + (i + 1) % sides
          faces.push(a - sides, a, b, a - sides, b, b - sides)
        }
      }
    }
    for (let k = 0; k <= 9; k++) band(k, 6, a => {
      const t = k / 9, r = .013 - .003 * t
      points.push(x(t) + r * Math.cos(a), -.055 + (height + .055) * t, z(t) + r * Math.sin(a))
      colors.push(0, .31 + .51 * t, .22 + .19 * Math.cos(a))
    })
    const profile = [[-.91, .08], [-.62, .5], [-.27, .88], [.21, 1], [.61, .88],
      [.75, .91], [.69, .79], [.28, .53], [.61, .31], [.76, 0]]
    profile.forEach(([h, w], k) => band(k, 30, a => {
      const flute = .5 + .5 * Math.cos(5 * a + j + .44 * h)
      const lip = Math.max(0, 1 - Math.abs(k - 5.5) * .52)
      const r = radius * w * (.86 + .18 * flute + lip * .15 * flute)
      const y = h + lip * (.23 * flute + .08 * Math.sin(3 * a))
      points.push(x(1) + r * Math.cos(a), height + radius * y, z(1) + r * Math.sin(a))
      colors.push(k < 2 ? .04 : k > 6 ? .94 : .38 + .5 * flute, Math.max(.03, .61 + .42 * h), lip)
    }))
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * .4 + .46 * j, n = points.length / 3
      for (const [r, h, angle] of [[.03, -1.34, a], [.83, -.51, a - .41], [1.06, .07, a], [.83, -.51, a + .41], [.89, -.55, a]]) {
        points.push(x(1) + r * radius * Math.cos(angle), height + h * radius, z(1) + r * radius * Math.sin(angle))
        colors.push(.012, .55 + h * .32, .49 + h * .31)
      }
      for (let k = 0; k < 4; k++) faces.push(n + k, n + 4, n + (k + 1) % 4)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  const mat = new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true })
  mat.onBeforeCompile = shader => {
    sway(shader)
    shader.vertexShader = 'varying vec3 petal;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npetal=color;vColor=instanceColor;')
    shader.fragmentShader = 'varying vec3 petal;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      vec3 stem=vec3(.024,.16,.126)*petal.g*(.58+petal.b)+vColor*.14*petal.g*petal.g;
      float core=pow(petal.r,3.)*petal.g;
      vec3 cup=vColor*(.54+1.63*core+.38*petal.b)*petal.g;
      cup+=vec3(.89,1.,1.)*core*.96;
      diffuseColor.rgb=mix(stem,cup,smoothstep(.03,.31,petal.r));`)
  }
  // Depth-tested soft scattering around each flower. Keep the underlying
  // material ID in the dive target's alpha channel.
  const halo = new T.BufferGeometry(), vertices = [], uv = [], indices = []
  for (const [x, y, z] of centres) {
    const i = vertices.length / 3
    for (const u of [-1, 1]) for (const v of [-1, 1]) {
      vertices.push(x, y, z)
      uv.push(u, v)
    }
    indices.push(i, i + 2, i + 1, i + 1, i + 2, i + 3)
  }
  halo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  halo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  halo.setIndex(indices)
  const scatter = new T.MeshBasicMaterial({
    transparent: true, depthWrite: false, blending: T.CustomBlending,
    blendSrc: T.SrcAlphaFactor, blendDst: T.OneFactor,
    blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
  })
  scatter.onBeforeCompile = shader => {
    sway(shader)
    shader.vertexShader = 'varying vec2 disc;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      float radius=.215*instanceMatrix[1].y;
      disc=uv;
      mvPosition.xy+=disc*radius;
      mvPosition.z+=radius*.36;
      gl_Position=projectionMatrix*mvPosition;`)
    shader.fragmentShader = 'varying vec2 disc;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      diffuseColor.a=.19*exp(-6.*dot(disc,disc));
      #include <opaque_fragment>`)
  }
  return { geometry: g, material: mat, halo, scatter }
}
