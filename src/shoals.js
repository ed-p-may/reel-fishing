import * as T from 'three'
import { anatomy, skin } from './fish.js'
import { species } from './ecology.js'

// Reuse the landing model's body sections at swimming distance. Small fins,
// caudal fork and flank colour share one indexed surface per species.
function silhouette(form) {
  const vertices = [], faces = [], colors = [], uv = []
  const vertex = (x, y, z, up) => {
    vertices.push(0.5 - x, y, z)
    // Cool occlusion under the belly, with a brighter band at the shoulder.
    const gleam = Math.exp(-20 * (up - .33) ** 2)
    const fill = .53 + .27 * up + .35 * gleam
    colors.push(fill * (1.06 + .29 * Math.max(-up, 0)), fill, fill * 1.08)
    uv.push(x, .5 + 2 * y)
  }
  // Include the lip and narrow tail stock between the regular samples.
  const rings = [0, .009, .028, ...Array.from({ length: 17 }, (_, i) => .048 * (i + 1)), .858, .88]
  const sides = 12
  rings.forEach((x, i) => {
    const [cy, height, w] = form.section(x)
    const taper = form.id === 2 ? .54 : form.id === 3 ? .35 : 0
    const h = height * (1 - taper * (1 - T.MathUtils.smoothstep(x, 0, .16)))
    const breadth = form.id === 2 ? w * (.52 + .48 * T.MathUtils.smoothstep(x, 0, .079)) : w
    for (let k = 0; k < sides; k++) {
      const a = Math.PI * 2 * k / sides
      vertex(x, cy + h * Math.sin(a), breadth * Math.cos(a), Math.sin(a))
      if (!i) continue
      const n = sides * i + k, next = sides * i + (k + 1) % sides
      faces.push(n - sides, next, n, n - sides, next - sides, next)
    }
  })

  // The white atlas margin encodes distance along each ray and between
  // adjacent rays. The membrane fades towards the scalloped trailing edge.
  const deep = form.id >= 4
  function fan(count, lower, outline) {
    const tint = new T.Color(lower && form.id === 1 ? 0xbf631c : '#' + form.fin)
    for (let i = 0; i <= count * 2; i++) {
      const n = vertices.length / 3
      const [base, edge] = outline(i / (count * 2), i % 2)
      for (const p of [base, edge]) {
        const tip = .73 + .14 * Math.sin(1.7 * i) + .21 * Math.cos(.72 * i)
        const k = (p === edge ? tip : .45) * (i % 2 ? .81 : 1.03)
        vertices.push(.5 - p[0], p[1], p[2] ?? 0)
        colors.push(tint.r * k, tint.g * k, tint.b * k)
        uv.push(p === edge ? .97 : .92, i % 2 ? .97 : .19 + .18 * Math.sin(i * 9.8))
      }
      if (i) faces.push(n - 2, n - 1, n, n, n - 1, n + 1)
    }
  }
  fan(16, false, (t, notch) => {
    const y = t * 2 - 1, span = Math.abs(y)
    const tip = 1 - form.fork * (1 - span ** 1.65) - .005 * notch
    return [[.824, .005 + y * .03], [tip, .005 + y * (.074 + form.h * .37), .012 * (1 - y * y)]]
  })
  function median(a, b, height, spines, sign) {
    fan(spines || 12, sign < 0, (t, notch) => {
      const x = a + (b - a) * t
      const [y, h] = form.section(x)
      const arch = spines ? (.97 - .68 * t + .22 * Math.sin(Math.PI * t)) * (1 - t ** 7)
        : Math.sin(Math.PI * (.15 + .85 * t)) ** .57
      const reach = height * arch * (1 - (spines ? .105 : .047) * notch)
      return [[x, y + sign * (h - .013)], [x + height * (.46 + .21 * t) * (1 - t ** 6),
        y + sign * (h - .009 + reach), .012 * Math.sin(Math.PI * t)]]
    })
  }
  for (const args of form.dorsal) median(...args, 1)
  median(form.anal, deep ? .701 : .763, deep ? .125 : .067, 0, -1)
  for (const side of [-1, 1]) for (const pelvic of [true, false]) {
    const x = pelvic ? form.pelvic : form.gill + .012
    const [cy, h, w] = form.section(x)
    const y = cy - h * (pelvic ? .81 : .14)
    const z = w * (pelvic ? .28 : .89)
    fan(9, true, (t, notch) => {
      const span = Math.sqrt(Math.sin(Math.PI * t))
      const reach = (pelvic ? .091 : form.id === 5 ? .221 : .152) * (.68 + .32 * span - .03 * notch)
      return [[x + t * .022, y + (t - .5) * .025, side * z],
        [x + reach, y + (t - .5) * .078 - (pelvic ? .063 : .034), side * (z + .012 + .036 * span)]]
    })
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

export function shoals(scene) {
  const wave = { value: 0 }
  const bend = shader => {
    shader.uniforms.swimTime = wave
    shader.vertexShader = 'uniform float swimTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float tail = .055 + smoothstep(-.18, .55, -position.x);
       float phase=instanceMatrix[3].z*2.7 + instanceMatrix[3].x;
       transformed.z += .122*tail*sin(swimTime*8. + phase + 7.*position.x);
       transformed.z += .29*position.x*sin(phase+swimTime*1.73);`,
    )
  }
  const shadow = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
  shadow.onBeforeCompile = bend
  const animate = shader => {
    bend(shader)
    shader.vertexShader = 'varying float station;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nstation=.5-position.x;')
    shader.fragmentShader = 'varying float station; uniform float swimTime;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 view=normalize(vViewPosition);
      float face=abs(dot(normal,view));
      float depth=dot(vViewPosition,viewMatrix[1].xyz)-cameraPosition.y;
      float cold=smoothstep(1.8,7.8,depth);
      if(vMapUv.x>.89){
        float edge=smoothstep(.92,.97,vMapUv.x);
        float spine=1.-smoothstep(.015,.39,vMapUv.y);
        // The dive pass reconstructs a single distance from the depth buffer.
        // Blending raw sky behind a near fin would turn the membrane white.
        vec3 transmitted=diffuseColor.rgb*vec3(.25,.39,.34);
        outgoingLight=outgoingLight*(.59+.24*spine)+transmitted*(.39+.6*edge);
        vec3 film=mix(vec3(.042,.076,.055),vec3(.009,.031,.04),cold);
        float veil=smoothstep(.945,.97,vMapUv.x);
        outgoingLight=mix(outgoingLight,film,veil*(.91-.18*spine));
      }else{
        // Broken skylight on the shoulder, with a staggered glint per scale.
        vec2 st=vMapUv*vec2(86.,54.);
        float footprint=length(fwidth(st));
        st.x+=.5*mod(floor(st.y),2.);
        vec2 cell=fract(st)-.5;
        float fleck=smoothstep(.22,.46,cell.x)*(1.-smoothstep(.04,.39,abs(cell.y)));
        float broken=sin(dot(floor(st),vec2(7.35,17.4))+swimTime*1.8);
        float sparkle=fleck*(.66+.6*broken)*(1.-smoothstep(.3,1.,footprint));
        float up=dot(normal,viewMatrix[1].xyz);
        float sheen=exp(-14.*pow(abs(up-.39),2.))*smoothstep(.29,.81,face);
        float silver=smoothstep(.016,.12,diffuseColor.g)*smoothstep(.085,.31,vMapUv.x);
        outgoingLight+=vec3(.091,.129,.145)*silver*(.57*sheen+sparkle*(.42+2.3*sheen));
        outgoingLight*=.52+.48*smoothstep(.0,.49,face);
      }
      if(cameraPosition.y<0.){
        float range=smoothstep(2.,6.,length(vViewPosition));
        vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
        float band=sin(21.*p.x+16.*p.z+sin(p.y*19.+p.x*8.+swimTime)+swimTime*.77);
        outgoingLight*=1.+(.27*smoothstep(.44,1.,band)-.09)*(1.-cold);
        outgoingLight*=mix(vec3(1.),vec3(.32,.56,.69),cold);
        // Preserve a dark back and the warmer light between vertical
        // bars when mipmapping averages the markings of a distant school.
        float flank=1.-smoothstep(.54,.71,vMapUv.y);
        float lift=vMapUv.x>.89 ? .54 : flank*smoothstep(.012,.092,diffuseColor.g);
        vec3 gain=mix(vec3(.74,.62,.42),vec3(2.63,1.57,1.21),lift);
        outgoingLight*=mix(vec3(1.),gain,range);
        float tail=smoothstep(.73,.87,station);
        float back=vMapUv.x>.89 ? .55 : smoothstep(.53,.66,vMapUv.y);
        float shade=max(tail,back);
        outgoingLight*=1.-.64*range*shade;
        outgoingLight+=mix(vec3(.085,.069,.026),vec3(.008,.009,.004),shade)*range*range;
      }
      #include <opaque_fragment>`)
  }
  const meshes = species.map((_, id) => {
    const form = anatomy(id, species[id].max)
    const material = new T.MeshPhongMaterial({
      side: T.DoubleSide, vertexColors: true, map: skin(form, 512),
      specular: 0x273334, shininess: 29,
    })
    material.onBeforeCompile = animate
    const mesh = new T.InstancedMesh(silhouette(form), material, 768)
    mesh.customDepthMaterial = shadow
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
    return mesh
  })
  const transform = new T.Object3D(), tint = new T.Color()
  return (population, pos, survey, dive = 0) => {
    wave.value = population.time
    for (const mesh of meshes) {
      mesh.count = 0
      mesh.castShadow = dive > 0
    }
    for (const f of population.near) {
      const mesh = meshes[f.id]
      if (mesh.count >= mesh.instanceMatrix.count) continue
      const dist = Math.hypot(f.x - pos.x, f.z - pos.z)
      // The submerged pass already handles visibility along the full view ray.
      if (dist > (survey ? 82 : dive ? 43 : 26)) continue
      if (!dive && !survey && f.feet * (1 + 3 * f.env.silt) > 12) continue
      transform.position.set(f.x, -0.3048 * f.feet, f.z)
      transform.rotation.y = -f.bearing
      transform.scale.setScalar(f.length * 0.0254)
      transform.updateMatrix()
      mesh.setMatrixAt(mesh.count, transform.matrix)
      const dim = dive ? 0.92 + f.env.light * 0.23 + T.MathUtils.smoothstep(dist, 1, 5) * 0.62 : survey ? 1 : 0.27 + f.env.light * 0.73
      mesh.setColorAt(mesh.count++, tint.setRGB(dim * (dive ? 1.35 : 0.85), dim, dim))
    }
    for (const mesh of meshes) if (mesh.count) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor.needsUpdate = true
    }
  }
}
