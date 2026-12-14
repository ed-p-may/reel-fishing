import { sod } from './sod.js'
import { hillEdge, hillHeight, hillStep, joinHills, surveyEdge } from './hills.js'
import { walkRuns } from './pier-walk.js'
import { streetMap, distantRoads } from './streets.js'
import { shoreStones } from './stone.js'
import { forestMeshes } from './forest.js'
import { cottages } from './cottages.js'
import { understory } from './understory.js'
import { groundMarks, paintGround, rootMounds, thatchMap } from './ground.js'
import { sand, patches, surface, uphill, across, pavementCover, clearing, bathhouse } from './access.js'
import { buildSites } from './sites.js'
import { sectionGroups, sections, shrubClearance, shrubs } from './woodland.js'
import { beach } from './habitat.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random, brightness, height, gis, forest, start, offset, docks, clamp } from './lake.js'
const rng = random(709),
  pick = (a) => a[Math.floor(rng() * a.length)]
const tint = (hex, k = 1) => new T.Color(hex).multiplyScalar(k)
function mesh(scene, points, indices, colors, extra = {}) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  if (indices) g.setIndex(indices)
  g.computeVertexNormals()
  const m = new T.Mesh(
    g,
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, ...extra }),
  )
  m.receiveShadow = true
  scene.add(m)
  return m
}
// Match the two terrain resolutions, including the shared coarse boundary.
function grade(x, z, patch = patches.find(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d)) {
  const u = Math.floor(x / 4) * 4,
    v = Math.floor(z / 4) * 4,
    a = (x - u) / 4,
    b = (z - v) / 4
  const coarse =
    a + b < 1
      ? height(u, v) * (1 - a - b) + height(u + 4, v) * a + height(u, v + 4) * b
      : height(u + 4, v + 4) * (a + b - 1) + height(u + 4, v) * (1 - b) + height(u, v + 4) * (1 - a)
  if (!patch) return coarse
  const [left, top, right, bottom] = patch
  const rim = Math.min(x - left, right - x, z - top, bottom - z)
  return T.MathUtils.lerp(coarse, height(x, z), clamp(rim * 0.5))
}

// Use the submerged terrain for perspective and occlusion. Sample the full
// two-metre depth grid between the terrain vertices for the linework.
function drawSurvey(material, survey, maps, winter) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, survey)
    shader.vertexShader =
      'varying vec3 site;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nsite=position;',
      )
    shader.fragmentShader =
      'uniform bool topo; uniform highp sampler2D bathy; varying vec3 site;\nfloat ftAt(ivec2 i){return dot(texelFetch(bathy,i,0).rg,vec2(256.,1.))*255./30.48;}\n' +
      shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `
#include <fog_fragment>
if(site.y>=0.) {
  float tide=.075+.046*(1.-smoothstep(15.,21.,length(site.xz-vec2(55.,939.))))+.039*sin(site.x*.95-site.z*1.43)+.022*sin(site.z*5.);
  gl_FragColor.rgb*=mix(.58+.42*smoothstep(tide,tide+.14,site.y),1.,max(apron,beach*.76));
}
if(topo && site.y<0.){
 // Decode before interpolation to avoid stepped edges at byte transitions.
 vec2 grid=site.xz*.5+750.;
 ivec2 i=ivec2(grid);
 vec2 t=fract(grid);
 float feet=mix(mix(ftAt(i),ftAt(i+ivec2(1,0)),t.x),mix(ftAt(i+ivec2(0,1)),ftAt(i+ivec2(1,1)),t.x),t.y);
 float grad=max(.001,fwidth(feet));
 float px=abs(mod(feet+2.5,5.)-2.5)/grad;
 float major=1.-step(2.5,abs(mod(feet+5.,10.)-5.));
 // Project onto the dominant horizontal axis along the contour.
 vec3 slope=normalize(cross(dFdx(site),dFdy(site)));
 float run=abs(slope.x)>abs(slope.z)?site.z:site.x;
 float phase=abs(fract(run*.56)-.5);
 float ink=mix(1.-smoothstep(.24,.34,phase),1.,major);
 ink*=1.-smoothstep(.48,1.25+major*.55,px);
 float dist=distance(cameraPosition,site);
 // Continuous relief under the survey ink, with a small tonal step between isobaths.
 vec3 wash=mix(vec3(.21,.57,.53),vec3(.017,.103,.197),smoothstep(.0,42.,feet));
 wash*=1.-.043*fract(feet*.2);
 vec2 d=1./vec2(1501.);
 vec2 uv=(grid+.5)*d;
 vec2 grade=vec2(dot(texture2D(bathy,uv+vec2(d.x,0.)).rg-texture2D(bathy,uv-vec2(d.x,0.)).rg,vec2(256.,1.)),
 dot(texture2D(bathy,uv+vec2(0.,d.y)).rg-texture2D(bathy,uv-vec2(0.,d.y)).rg,vec2(256.,1.)))*4.18;
 wash*=clamp(.96+dot(grade,vec2(-.064,.085)),.71,1.17);

 vec3 bed=mix(gl_FragColor.rgb,wash,.81);
 bed*=1.-.22*major*(1.-smoothstep(1.,3.4,px));
 bed=mix(bed,vec3(.91,1.,.99),ink*(.65+.24*major)*(1.-smoothstep(.5,2.,grad)));
 gl_FragColor.rgb=mix(gl_FragColor.rgb,bed,smoothstep(.1,2.7,feet)*(1.-smoothstep(88.,190.,dist)));
}
`,
      )
    paintGround(shader, maps, winter)
  }
}
function ground(scene, survey, winter, maps) {
  let ring
  for (const [extent, step, hole] of [
    [8000, hillStep, hillEdge],
    [surveyEdge, 4, 0],
  ]) {
    const pts = [],
      colors = [],
      idx = [],
      cover = [],
      len = (extent * 2) / step + 1
    const detailCells = [], verge = []
    for (let z = -extent; z <= extent; z += step)
      for (let x = -extent; x <= extent; x += step) {
        const h = hole ? hillHeight(x, z) : height(x, z)
        const i = pts.length / 3
        pts.push(x, h, z)
        if (hole) {
          // Retain tint samples from the previous canopy-height grid,
          // including the unused vertices inside its cutout.
          if (height(x, z) + 11 >= 0) rng()
          const light = brightness(x, z)
          colors.push(light, light, light)
        } else {
          const woods = forest(x, z)
          cover.push(woods, 0, -1, 1)
          if (h < 0) colors.push(...tint(0x827958).lerp(tint(0x0e3640), clamp(-h * 0.7)))
          else {
            const shade = woods > 0.34 ? (winter ? 0x64533f : 0x4e5834) : (winter ? 0xa4936c : 0x899658)
            const color = sand(x, z) ? 0xe7c999 : h < 1 ? 0xa28b68 : shade
            colors.push(...tint(color, (0.81 + rng() * 0.32) * brightness(x, z)))
          }
        }
        if (
          x === extent ||
          z === extent ||
          (hole && x >= -hole && x < hole && z >= -hole && z < hole)
        )
          continue
        const patch = !hole && patches.find(([a, b, c, d]) => x >= a && x < c && z >= b && z < d)
        if (patch) detailCells.push({ x, z, i, patch })
        else idx.push(i, i + len, i + 1, i + 1, i + len, i + len + 1)
      }
    // Resolve the two-metre survey samples at both access points. Preserve
    // the coarse mesh boundary and original indices used for tree shadows.
    for (const { x, z, i, patch } of detailCells) {
      const [left, top, right, bottom] = patch
      const base = pts.length / 3
      for (let v = 0; v <= 8; v++)
        for (let u = 0; u <= 8; u++) {
          const X = x + u * 0.5,
            Z = z + v * 0.5
          const rim = Math.min(X - left, right - X, Z - top, bottom - Z)
          const h = grade(X, Z, patch)
          pts.push(X, h, Z)
          const col = surface(X, Z, h, winter)
          const paving = pavementCover(X, Z, true)
          cover.push(clearing(X, Z) ? 0 : forest(X, Z), sand(X, Z) ? 1 : 0, paving, 1)
          const blend = col ? clamp(rim * 0.5) : 0
          const paint = tint(
            col || 0,
            0.985 +
              0.082 * Math.sin(X * 161 + Z * 82) * Math.cos(X * 65 - Z * 184) +
              0.088 * Math.sin(0.71 * X) * Math.sin(0.51 * Z) +
              0.07 * Math.cos(X * 0.25 + Z * 0.19),
          ).toArray()
          for (let ch = 0; ch < 3; ch++) {
            const row = (k) => T.MathUtils.lerp(colors[3 * k + ch], colors[3 * (k + 1) + ch], u / 8)
            const c = T.MathUtils.lerp(row(i), row(i + len), v / 8)
            colors.push(T.MathUtils.lerp(c, paint[ch], blend))
          }
          const k = base + v * 9 + u
          if (u && v) {
            idx.push(k - 10, k - 1, k - 9, k - 9, k - 1, k)
            if (h > 0.48 && paving > 0.26 && paving < 0.69) verge.push(k)
          }
        }
    }
    if (hole) joinHills(pts, colors, idx, extent)
    const ground = mesh(scene, pts, idx, colors, { side: T.FrontSide })
    if (hole) {
      ring = ground.geometry.attributes
      distantRoads(ground.material, maps, winter, survey)
    } else {
      // Share the survey slope as well as elevation across the join.
      for (let i = ring.position.count - 4 * (len - 1); i < ring.position.count; i++) {
        const u = (ring.position.getX(i) + extent) / step
        const v = (ring.position.getZ(i) + extent) / step
        ring.normal.copyAt(i, ground.geometry.attributes.normal, v * len + u)
      }
      drawSurvey(ground.material, survey, maps, winter)
      ground.geometry.setAttribute('cover', new T.Float32BufferAttribute(cover, 4))
      ground.geometry.userData.firstDetail = len * len
      // Keep shared buffers and normals across boundaries. Only submit
      // the index ranges of sectors inside the main/reflected frustum.
      scene.remove(ground)
      const cells = new Map()
      for (let j = 0; j < idx.length; j += 6) {
        const i = idx[j],
          x = Math.floor(pts[3 * i] / 300),
          z = Math.floor(pts[3 * i + 2] / 300)
        const key = x + 16 * z
        if (!cells.has(key)) cells.set(key, { x, z, indices: [] })
        cells
          .get(key)
          .indices.push(idx[j], idx[j + 1], idx[j + 2], idx[j + 3], idx[j + 4], idx[j + 5])
      }
      for (const { x, z, indices } of cells.values()) {
        const g = new T.BufferGeometry()
        for (const [name, attr] of Object.entries(ground.geometry.attributes))
          g.setAttribute(name, attr)
        g.setIndex(indices)
        let low = Infinity,
          high = -Infinity
        for (const i of indices) {
          low = Math.min(low, pts[3 * i + 1])
          high = Math.max(high, pts[3 * i + 1])
        }
        g.boundingSphere = new T.Sphere(
          new T.Vector3(x * 300 + 150, (low + high) / 2, z * 300 + 150),
          Math.hypot(154, 154, (high - low) / 2),
        )
        const tile = new T.Mesh(g, ground.material)
        tile.receiveShadow = true
        scene.add(tile)
      }
      roadGravel(scene, verge, ground.geometry.attributes.position, survey.rain, maps.streets.paved)
      return ground
    }
  }
}
// One chamfered section for risers, stakes, cheeks, posts and handrails.
// X is always along the fibre. Sample in metres after each instance scale.
function trailTimber(maps, rain) {
  const section = new T.Shape()
  section.moveTo(-0.5, -0.46)
  for (const [x, y] of [
    [-0.46, -0.5], [0.46, -0.5], [0.5, -0.46], [0.5, 0.46],
    [0.46, 0.5], [-0.46, 0.5], [-0.5, 0.46],
  ]) section.lineTo(x, y)
  const stock = (steps) => new T.ExtrudeGeometry(section, { depth: 1, steps, bevelEnabled: false })
    .translate(0, 0, -0.5).rotateY(Math.PI / 2)
  const sleepers = stock(6), railing = stock(1)
  const wood = new T.MeshLambertMaterial()
  wood.onBeforeCompile = (shader) => {
    shader.uniforms.grainMap = { value: maps.ash }
    shader.uniforms.patina = { value: maps.bark }
    shader.uniforms.rain = rain
    const vary = 'varying vec3 board; varying vec2 faceST; varying float endCut, offsetSeed, edge;\n'
    shader.vertexShader = vary + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      board=position*size;
      endCut=abs(normal.x);
      float key=fract(float(gl_InstanceID)*.1031);
      key*=key+33.33;
      offsetSeed=fract(key*(key+key));
      // A few millimetres of loss on the uphill face and top bevel.
      // Leave both bearing ends, the centre and every stake in place.
      if(size.z>.15 && position.y>.4 && abs(position.x)>.04 && abs(position.x)<.49) {
        float loss=smoothstep(.31,.98,fract(offsetSeed*19.3+position.x*8.8));
        transformed.y-=.011*loss/size.y;
        transformed.z-=.076*position.z*loss;
      }
      // Project across the chamfer as well as the flat sides.
      faceST=vec2(board.x,board.y+(normal.y*normal.z>0.?-board.z:board.z));
      edge=instanceMatrix[0].y>.85*size.x?position.x:position.y;
      `,
    )
    shader.fragmentShader = 'uniform sampler2D grainMap, patina; uniform float rain;\n' + vary +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        vec2 uv=faceST*vec2(1.7,2.15)+vec2(offsetSeed,offsetSeed*8.);
        vec2 knot=fract(uv*vec2(.69,1.45))-.5;
        float radius=length(knot*vec2(5.7,4.3))*(.94+.82*fract(offsetSeed*23.));
        uv.y+=.044*exp(-radius*radius)+.008*sin(uv.x*9.);
        float fibre=texture2D(grainMap,uv).g;
        float stain=texture2D(patina,uv.yx*vec2(.86,.43)).r;
        float tone=clamp(.81+4.3*(fibre-.38)+1.65*(stain-.11),.31,1.48);
        tone*=mix(1.,.37+.63*smoothstep(.046,.52,radius),smoothstep(.42,.86,offsetSeed));
        if(endCut>.5){
          float r=length(board.yz+vec2(.016,offsetSeed*.072));
          float fade=1.-smoothstep(.001,.008,fwidth(r));
          tone=.69+fade*.19*sin(530.*r+stain*6.)+.6*(stain-.12);
        }
        float cut=abs(knot.y+.036*sin(uv.x*8.+offsetSeed*21.)+.29*offsetSeed+(.26-offsetSeed*.45)*knot.x);
        tone*=1.-smoothstep(.53,.81,fract(offsetSeed*17.))*.77*(1.-smoothstep(.005,.021,cut))*(1.-smoothstep(.02,.13,fwidth(cut)))*smoothstep(.22,.47,knot.x);
        float wear=smoothstep(.39+clamp(stain-.11,-.075,.061),.495,edge);
        // Packed soil and the two stake bearings shade the riser ends.
        float bearing=abs(abs(board.x)-.685);
        tone*=1.-.58*(1.-smoothstep(.032,.105,bearing))*(1.-wear);
        float bleach=smoothstep(.082,.2,stain+.057*sin(uv.x*4.+uv.y*6.)+.08*(offsetSeed-.5));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.339,.29),bleach*.53);
        float foot=smoothstep(.18,.53,edge+stain*.31);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.34,.27),.29*wear);
        diffuseColor.rgb*=tone*(.35+.65*foot)*(1.-.48*rain);
        `,
      ).replace(
        '#include <opaque_fragment>',
        `
        float slope=dot(normal,viewMatrix[1].xyz);
        float sheen=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
        float film=smoothstep(.08,.174,stain+.91*(fibre-.37));
        vec3 sky=vec3(.094,.117,.139)*(.47+length(reflectedLight.indirectDiffuse));
        outgoingLight+=rain*sky*(.11+.94*sheen+.44*smoothstep(.55,.94,slope))*(.23+.68*film*film);
        #include <opaque_fragment>
        `,
      )
  }
  return (count, cap = false) => {
    const mesh = new T.InstancedMesh(cap ? railing : sleepers, wood, count)
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
}

function looseStone(rain) {
  const shape = new T.IcosahedronGeometry(1)
  // Retain small facets while softening the hard triangular silhouette
  // of the highlights. Darken the buried half against the fill.
  const { normal, position } = shape.attributes
  const direction = new T.Vector3(), point = new T.Vector3()
  const shade = []
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i)
    direction.fromBufferAttribute(normal, i).lerp(point, 0.6).normalize()
    normal.setXYZ(i, direction.x, direction.y, direction.z)
    const k = 0.49 + 0.51 * T.MathUtils.smoothstep(point.y, -0.14, 0.72)
    shade.push(k, k, k)
  }
  shape.setAttribute('color', new T.Float32BufferAttribute(shade, 3))
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rain = rain
    shader.fragmentShader = 'uniform float rain;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=1.-.37*rain;',
    )
  }
  return { shape, material }
}

// Scatter small chips over the two triangles of an access patch cell.
// Use the actual slopes so even a very thin flake meets the road surface.
function roadGravel(scene, verge, position, rain, paved) {
  const scatter = random(5627)
  const walk = walkRuns()
  const chips = []
  for (const k of verge) {
    if (scatter() < 0.31) continue
    const count = 2 + Math.floor(11 * scatter() ** 2)
    const x = 0.26 + 0.48 * scatter(), z = 0.26 + 0.48 * scatter()
    for (let i = 0; i < count; i++) {
      const a = x + 0.52 * (scatter() - 0.5), b = z + 0.52 * (scatter() - 0.5)
      const corner = a + b < 1 ? k : k - 10
      const u = corner === k ? a : 1 - b, v = corner === k ? b : 1 - a
      const h = (1 - u - v) * position.getY(corner) + u * position.getY(k - 1) + v * position.getY(k - 9)
      chips.push([position.getX(k) - a * 0.5, h, position.getZ(k) - b * 0.5, i === 0])
    }
  }
  const { shape, material } = looseStone(rain)
  const o = new T.Object3D()
  sections(scene, chips, shape, material, (m, i, [x, y, z, large]) => {
    // Traffic grinds down the gravel near the road at the top of each drive.
    const worn = clamp(Math.max((x - 130) / 22, (uphill(x, z) - 105) / 34))
    const r = (large ? 0.042 + 0.042 * scatter() : 0.012 + 0.035 * scatter()) * (1 - 0.56 * worn)
    o.position.set(x, y - r * 0.11, z)
    o.rotation.set(scatter() * 0.4, scatter() * 6.28, scatter() * 0.3)
    o.scale.set(r, r * 0.47, r * (0.47 + scatter() * 0.55))
    o.updateMatrix()
    // Consume the same seeded samples on both sides of a junction.
    const color = tint(i % 3 ? 0x776957 : 0x494645, 0.61 + scatter() * 0.81)
    if (!i) m.count = 0
    if (paved(x, z, 2.4)) return
    const u = uphill(x, z), v = -across(x, z)
    if (walk.some(([a, b, c, d]) => u >= a - r && u <= b + r && v >= c - r && v <= d + r)) return
    m.setMatrixAt(m.count, o.matrix)
    m.setColorAt(m.count++, color)
  })
}

// Trap small pieces of gravel against the next riser and along the
// cheeks. The path mask and level surface underneath remain continuous.
function trailGravel(scene, steps, rain) {
  const scatter = random(6319)
  const { shape, material } = looseStone(rain)
  const o = new T.Object3D()
  for (const group of sectionGroups(steps)) {
    const chips = new T.InstancedMesh(shape, material, group.length * 54)
    let i = 0
    for (const [x, lower, z, a, , top] of group) {
      for (let j = 0; j < 54; j++) {
        const spill = j < 16
        const shoulder = j >= 38
        const side = j % 2 ? 1 : -1
        const t = shoulder ? side * (0.603 + scatter() * 0.233)
          : j < 21 ? side * (0.49 + scatter() * 0.174) : scatter() * 1.23 - 0.615
        const d = spill ? -0.085 - scatter() * 0.068 : shoulder ? -0.196 + scatter() * 0.32 : 0.097 + scatter() * 0.29
        const size = 0.014 + scatter() ** 2 * (shoulder ? 0.052 : 0.038)
        const X = x + Math.cos(a) * t + Math.sin(a) * d
        const Z = z - Math.sin(a) * t + Math.cos(a) * d
        const bed = shoulder ? grade(X, Z) : spill ? lower + 0.038 + (d + 0.17) * 0.44 : top - 0.013
        o.position.set(X, bed - size * (0.08 + 0.23 * scatter()), Z)
        o.rotation.set(scatter() * 0.5, scatter() * 6, scatter() * 0.5)
        o.scale.set(size, size * (0.34 + scatter() * 0.39), size * (0.41 + scatter() * 0.76))
        o.updateMatrix()
        chips.setMatrixAt(i, o.matrix)
        chips.setColorAt(i++, tint(j % 3 ? 0x948574 : 0x766e63, 0.53 + scatter() * 0.83))
      }
    }
    chips.receiveShadow = true
    chips.computeBoundingSphere()
    chips.userData.shoreSection = true
    scene.add(chips)
  }
}

// Embed timber risers in the bank. Walking still follows surveyed grade.
export function trailSteps(scene, { steps, paths }, maps, rain = { value: 0 }) {
  const gravel = [],
    indices = [],
    colors = [],
    uv = [],
    tread = []
  for (const path of paths) {
    let last
    for (const [j, { a, b, c, u, y, v, angle, step }] of path.entries()) {
      const landing = step && !path[j + 1]?.step
      const start = gravel.length / 3
      for (const [x, z, elevation, yaw] of [
        [a, c, b, last ?? angle],
        [u, v, y, angle],
      ]) {
        const lip = step ? 0.877 : 0.76
        for (const t of [-1, -lip, 0, lip, 1]) {
          const side = t * 0.78,
            X = x + side * Math.cos(yaw),
            Z = z - side * Math.sin(yaw)
          const edge = Math.abs(t) === 1
          const level = step ? y + 0.038 : grade(X, Z) + 0.019
          const base = edge ? Math.min(grade(X, Z) - 0.09, level - 0.14) : level
          gravel.push(X, base, Z)
          uv.push(X * 0.79, Z * 0.79)
          // Positive stations run across a tread. Offset the last one
          // by two for a softened junction with the descending path.
          const station = elevation === y ? 1 : 0
          tread.push(t, step ? station + (landing ? 2 : 0) : -1)
          const k =
            (edge ? 0.26 : Math.abs(t) > 0.7 ? 0.83 : 1.37) * (step && elevation === y ? 0.77 : 1)
          colors.push(0.96 * k, 1.09 * k, 1.31 * k)
        }
      }
      for (let i = start; i < start + 4; i++) indices.push(i, i + 5, i + 1, i + 1, i + 5, i + 6)
      last = angle
    }
  }
  // Continue the shoulder along the grade between risers. Bury the
  // outer edge beyond the stake, including where the bank rises across it.
  for (const path of paths) {
    for (const [j, { a, c, u, v, angle, step }] of path.entries()) {
      if (!step) continue
      const toe = path[j - 1]?.step ? 0.06 : 0.46
      for (const side of [-1, 1]) {
        const start = gravel.length / 3
        for (const [x, z] of [[a - toe * Math.sin(angle), c - toe * Math.cos(angle)], [u, v]]) {
          const width = 1.02 + 0.22 * Math.sin(x * 13 + z * 21)
          for (const t of [0.005, 0.16, 0.635, width]) {
            const X = x + side * t * Math.cos(angle)
            const Z = z - side * t * Math.sin(angle)
            const end = x === u && z === v && !path[j + 1]?.step
            const elevation = grade(X, Z) + (t < 0.05 || t === width || end ? -0.008 : 0.021)
            gravel.push(X, elevation, Z)
            uv.push(X * 0.79, Z * 0.79)
            tread.push(t, -0.5)
            colors.push(1.08, 1.11, 1.17)
          }
        }
        for (let i = start; i < start + 3; i++) indices.push(i, i + 4, i + 1, i + 1, i + 4, i + 5)
      }
    }
  }
  // Gravel collects against the downhill face and spills around both
  // stakes. Fade the outside and the toe of each fan into the bank.
  const fan = [-0.76, -0.65, -0.51, -0.25, 0, 0.25, 0.51, 0.65, 0.76]
  for (const [x, lower, z, a, , top] of steps) {
    const start = gravel.length / 3
    for (const d of [-0.31, -0.17, -0.065]) {
      for (const across of fan) {
        const X = x + across * Math.cos(a) + d * Math.sin(a)
        const Z = z - across * Math.sin(a) + d * Math.cos(a)
        const soil = grade(X, Z)
        const t = Math.abs(across)
        const mound = (0.036 + 0.048 * t) * (0.88 + 0.13 * Math.cos(X * 33 + Z * 7))
        const lip = d < -0.25 || t > 0.7 ? -0.06 : d < -0.1 ? 0.005 : mound
        // Let rising soil cover the spill. Lifting it to grade leaves
        // pointed ridges on the high side of a cross-slope.
        const base = Math.min(lower + 0.038, top - 0.12)
        gravel.push(X, t > 0.7 ? Math.min(base, soil) + lip : base + lip, Z)
        uv.push(X * 0.79, Z * 0.79)
        tread.push(across * 0.81, d < -0.1 ? 0.5 : 1)
        const shade = t > 0.59 && d > -0.25 ? 0.82 : 1.21
        colors.push(shade, shade * 1.03, shade * 1.07)
      }
    }
    const n = fan.length
    for (let j = 0; j < 2; j++) {
      for (let i = start + j * n; i < start + (j + 1) * n - 1; i++)
        indices.push(i, i + n, i + 1, i + 1, i + n, i + n + 1)
    }
  }
  if (indices.length) {
    const bed = mesh(scene, gravel, indices, colors, { map: maps.wash, normalMap: maps.washNormal ?? null })
    bed.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    bed.geometry.setAttribute('tread', new T.Float32BufferAttribute(tread, 2))
    bed.material.normalScale.setScalar(1.43)
    bed.material.onBeforeCompile = (shader) => {
      shader.uniforms.rain = rain
      shader.vertexShader = 'attribute vec2 tread; varying vec2 fill;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nfill=tread;',
      )
      shader.fragmentShader = 'uniform float rain; varying vec2 fill;\n' + shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        #include <map_fragment>
        vec3 grit=texture2D(map,vMapUv*1.93).rgb;
        // The worn-soil mask continues underneath the loose path.
        float margin=texture2D(map,vMapUv*.39).r;
        bool bank=fill.y<0. && fill.y>-.75;
        float edge=bank?.62+.22*(margin-.09):.16+.61*smoothstep(.069,.195,margin);
        if(fill.y<0. && abs(fill.x)>edge+.43*grit.g) discard;
        bool landing=fill.y>1.5;
        float station=landing?fill.y-2.:fill.y;
        if(landing && station>.58+1.53*grit.g+margin-.13*abs(fill.x)) discard;
        float joint=fill.y<0.?0.:smoothstep(.22,.38,abs(station-.5));
        if(landing) joint*=1.-smoothstep(.22,.55,station);
        float side=fill.y<0.?0.:smoothstep(.61,.9,abs(fill.x));
        float track=1.-smoothstep(.1,.59,abs(fill.x));
        float damp=bank?mix(.63,.24,smoothstep(.27,.71,fill.x)):.72;
        diffuseColor.rgb*=(.38+4.63*grit)*(1.-damp*rain)*(.99-.43*max(joint,side)-.12*track);
        `,
      )
    }
  }
  if (!steps.length) return
  // Carry one cap between posts, with a splice at each bearing. Break
  // at a landing, retaining the short open flights on steep banks.
  const rails = []
  for (const path of paths) {
    let run = []
    for (const segment of [...path, null]) {
      if (segment?.step) {
        const { a, c, y, angle } = segment
        run.push(new T.Vector3(a + 0.8 * Math.cos(angle), y + 0.92, c - 0.8 * Math.sin(angle)))
        continue
      }
      if (run.length >= 5) {
        const spans = Math.round((run.length - 1) / 3)
        let previous
        for (let j = 0; j <= spans; j++) {
          const p = run[Math.round(j * (run.length - 1) / spans)]
          const next = j === spans ? p : run[Math.round((j + 1) * (run.length - 1) / spans)]
          const tangent = next.clone().sub(previous ?? p)
          rails.push([p, null, Math.atan2(-tangent.z, tangent.x)])
          if (previous) rails.push([previous, p])
          previous = p
        }
      }
      run = []
    }
  }
  const timber = trailTimber(maps, rain)
  const o = new T.Object3D()
  function put(mesh, i, color) {
    o.updateMatrix()
    mesh.setMatrixAt(i, o.matrix)
    mesh.setColorAt(i, tint(color, 0.92 + 0.245 * Math.sin(i * 7.81)))
  }
  // Keep the continuous rail silhouette in the distance, and cull
  // sleepers with the local gravel instead of drawing the whole lake.
  for (const group of sectionGroups(steps)) {
    const ties = timber(group.length * 5)
    let i = 0
    for (const [x, , z, a, h, top] of group) {
      for (const side of [0, -1, 1, -2, 2]) {
        const cheek = Math.abs(side) === 2
        const across = cheek ? Math.sign(side) * 0.698 : side * 0.685
        const back = cheek ? -0.249 : side ? 0.117 : 0
        o.position.set(
          x + across * Math.cos(a) - back * Math.sin(a),
          top - h * 0.5 - (cheek ? 0.193 : side ? 0 : 0.13),
          z - across * Math.sin(a) - back * Math.cos(a),
        )
        if (cheek) {
          o.rotation.set(0, a + Math.PI / 2, 0)
          o.scale.set(0.31, h + 0.19, 0.113)
        } else if (side) {
          o.rotation.set(0, a, Math.PI / 2)
          o.scale.set(h + 0.034 + 0.017 * Math.sin(i * 2.3), 0.084, 0.079)
        } else {
          o.rotation.set(0, a, 0)
          o.scale.set(1.51, h + 0.26, 0.159)
        }
        put(ties, i++, cheek ? 0x88715a : side ? 0xa79074 : 0xa38c71)
      }
    }
    ties.computeBoundingSphere()
    ties.userData.shoreSection = true
    scene.add(ties)
  }
  trailGravel(scene, steps, rain)
  if (!rails.length) return
  const railing = timber(rails.length, true)
  // Paired galvanized straps and two through-bolts at each bearing.
  const count = rails.filter(([, b]) => !b).length
  const straps = new T.InstancedMesh(
    mergeGeometries([
      ...[-1, 1].map((s) => new T.BoxGeometry(0.053, 0.15, 0.007).translate(0, -0.068, s * 0.048)),
      ...[0, -0.116].map((y) => new T.CylinderGeometry(0.012, 0.012, 0.117, 6)
        .rotateX(Math.PI / 2).translate(0, y, 0)),
    ]),
    new T.MeshLambertMaterial({ color: 0x393a36 }),
    count,
  )
  let bearing = 0, member = 0
  for (const [a, b, yaw] of rails) {
    if (b) {
      const delta = b.clone().sub(a)
      o.position.lerpVectors(a, b, 0.5)
      o.rotation.set(0, Math.atan2(-delta.z, delta.x), Math.asin(delta.y / delta.length()))
      o.scale.set(delta.length() + 0.026, 0.09, 0.104)
    } else {
      o.position.copy(a)
      o.rotation.set(0, yaw, 0)
      o.scale.setScalar(1)
      o.updateMatrix()
      straps.setMatrixAt(bearing++, o.matrix)
      o.position.y -= 0.686
      o.rotation.set(0, yaw, Math.PI / 2)
      o.scale.set(1.326, 0.091, 0.091)
    }
    put(railing, member++, b ? 0xb6a48b : 0x958069)
  }
  scene.add(railing, straps)
}

function shoreline(scene, dormant, maps, marks, rain) {
  const pts = [],
    colors = [],
    idx = [],
    rocks = []
  // Sample each section in proportion to its length. Refine candidate
  // locations against the same triangulated slope the renderer walks.
  const hedges = []
  const edge = random(715),
    gravel = random(399)
  for (const [feet, line] of gis.lines) {
    if (feet !== 0) continue
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i - 1],
        [X, Z] = line[i]
      const length = Math.hypot(X - x, Z - z)
      for (let d = edge() * 3; d < length; d += 1.6 + edge() * 3.2) {
        let a = x + ((X - x) * d) / length,
          b = z + ((Z - z) * d) / length
        const k = grade(a, b)
        const gx = (grade(a + 1, b) - grade(a - 1, b)) * 0.5,
          gz = (grade(a, b + 1) - grade(a, b - 1)) * 0.5
        const slope = Math.hypot(gx, gz)
        if (slope < 0.026) continue
        const dx = gx / slope,
          dz = gz / slope
        a -= dx * clamp(k / slope, -3, 3)
        b -= dz * clamp(k / slope, -3, 3)
        // Follow the local zero contour between survey vertices. Wet
        // pebbles continue under the surface, including the launch shallows.
        if (!sand(a, b) && !clearing(a, b) && Math.sin(a * 1.4 + b * 0.36) > 0.02) {
          for (let j = 0; j < 11; j++) {
            const r = (gravel() - 0.5) * 0.63,
              t = (gravel() - 0.5) * 2.9
            const X = a + r * dx + t * dz,
              Z = b + r * dz - t * dx
            const y = grade(X, Z)
            if (y > -0.21 && y < 0.33) rocks.push([X, y, Z, 0.082 + gravel() ** 2 * 0.32])
          }
        }
        if (
          sand(a, b) ||
          clearing(a, b) ||
          docks.some((d) => (a - d.x) ** 2 + (b - d.z) ** 2 < 4 ** 2)
        )
          continue
        const shelf =
          0.5 + 0.3 * Math.sin(a * 0.19 + b * 0.13) + 0.2 * Math.cos(a * 0.43 - b * 0.29)
        if (edge() < shelf + 0.25) {
          for (let j = 0; j < 5; j++) {
            const r = edge() ** 2 * 2.4 - 0.36,
              t = (edge() - 0.5) * 3.5
            const u = a + r * dx + t * dz,
              v = b + r * dz - t * dx,
              y = grade(u, v)
            if (y > -0.16 && y < 1.65) rocks.push([u, y, v, 0.32 + edge() ** 2 * 1.16])
          }
        }
        if (edge() < 0.32) {
          const center = 1.3 + edge() ** 2 * 8
          for (let j = 0; j < 8; j++) {
            const r = center + edge() * 2.5 - 1,
              t = (edge() - 0.5) * 6
            const u = a + r * dx + t * dz,
              v = b + r * dz - t * dx,
              y = grade(u, v)
            if (y > 0.15 && y < 5 && !marks.worn(u, v) && !clearing(u, v) && !sand(u, v))
              hedges.push([u, y, v, 0.36 + edge() ** 2 * 1.37, true])
          }
        }
      }
    }
  }
  const line = gis.lines[gis.lines.length - 1][1]
  for (let j = 0; j < 4100; j++) {
    const i = Math.floor(rng() * (line.length - 1)),
      f = rng()
    let x = line[i][0] * (1 - f) + line[i + 1][0] * f + rng() * 3 - 1.5,
      z = line[i][1] * (1 - f) + line[i + 1][1] * f + rng() * 3 - 1.5
    if (j < 830) {
      const p = offset(start, -6 + rng() * 11, (rng() < 0.5 ? -1 : 1) * (3.4 + rng() * 19))
      x = p.x
      z = p.z
    }
    const h = grade(x, z)
    if (
      sand(x, z) ||
      clearing(x, z) ||
      h > 2 ||
      h < -0.65 ||
      docks.some((d) => (x - d.x) ** 2 + (z - d.z) ** 2 < 2.8 ** 2)
    )
      continue
    if (rng() < 0.3) {
      rocks.push([x, h, z, 1])
      continue
    }
    const length = 0.6 + rng() * 0.95
    for (let k = 0; k < 14; k++) {
      const X = x + rng() - 0.5,
        Z = z + rng() - 0.5,
        s = length * (0.27 + rng() * 0.76),
        w = 0.013 + rng() * 0.018
      const a = rng() * 6.28,
        b = Math.cos(a),
        c = Math.sin(a),
        f = pts.length / 3
      const baseY = grade(X, Z)
      const lean = (1.2 - s / length) * 0.42,
        mid = lean * 0.32
      pts.push(
        X - w * c,
        baseY - 0.18,
        Z + w * b,
        X + w * c,
        baseY - 0.18,
        Z - w * b,
        X + mid * b - w * c * 0.57,
        baseY + s * 0.66,
        Z + mid * c + w * b * 0.57,
        X + mid * b + w * c * 0.57,
        baseY + s * 0.66,
        Z + mid * c - w * b * 0.57,
        X + lean * b,
        baseY + s,
        Z + lean * c,
      )
      idx.push(f, f + 2, f + 1, f + 1, f + 2, f + 3, f + 2, f + 4, f + 3)
      const col = tint(
        pick(dormant ? [0xba8d53, 0xd4b675, 0x997348] : [0x979445, 0xaab04a, 0xb0a864, 0x728441]),
        0.65 + rng() * 0.5,
      )
      colors.push(...tint(0x4d4429), ...tint(0x594e30), ...col, ...col, ...col.multiplyScalar(1.36))
      if (k === 0 && j % 3 === 0) {
        const top = baseY + length * 0.985
        for (const [base, end, width, color] of [
          [h - 0.1, top, 0.009, 0x916d36],
          [top - 0.19, top, 0.032, 0x53341f],
        ]) {
          const t = pts.length / 3
          pts.push(X - width, base, Z, X + width, base, Z, X - width, end, Z, X + width, end, Z)
          idx.push(t, t + 2, t + 1, t + 1, t + 2, t + 3)
          for (let v = 0; v < 4; v++) colors.push(...tint(color))
        }
      }
    }
  }
  // Fan the blades from shared roots in drifts, including the foot of
  // downhill foundations where the slope would otherwise read as bare.
  function tuft(x, z) {
    const h = grade(x, z)
    const length = 0.025 + rng() ** 3 * 0.365,
      col = tint(pick(dormant ? [0xcda368, 0xab8c61, 0x92724a] : [0x939c45, 0xbdaf76, 0x709146]))
    for (let i = 0; i < 7; i++) {
      const f = pts.length / 3,
        a = rng() * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a),
        rise = length * (0.4 + 0.6 * rng()),
        reach = 0.08 + rng() * 0.18
      pts.push(
        x - 0.011 * s,
        h - 0.065,
        z + 0.011 * c,
        x + 0.011 * s,
        h - 0.065,
        z - 0.011 * c,
        x + reach * c,
        h + rise,
        z + reach * s,
      )
      idx.push(f, f + 1, f + 2)
      colors.push(...tint(0x393a21), ...tint(0x49482a), ...col)
    }
  }
  for (let j = 0; j < 6500; j++) {
    const p = offset(start, -rng() * 65, (rng() - 0.5) * 113)
    if (clearing(p.x, p.z) || Math.hypot(p.x - start.x, p.z - start.z) < 4) continue
    for (let k = 0; k < 3; k++) {
      const x = p.x + rng() * 0.72,
        z = p.z + rng() * 0.72,
        h = height(x, z)
      if (h > 0.27) tuft(x, z)
    }
  }
  for (const [x, z, w, l, a] of gis.houses) {
    if (bathhouse(x, z) || height(x, z) > 20) continue
    for (let j = 0; j < 48; j++) {
      const edge = (j % 2 ? 1 : -1) * (0.15 + rng() * 1.45),
        t = rng() - 0.5,
        u = j < 24 ? t * w : (Math.sign(edge) * w) / 2 + edge,
        v = j < 24 ? (Math.sign(edge) * l) / 2 + edge : t * l
      const X = x + Math.cos(a) * u - Math.sin(a) * v,
        Z = z + Math.sin(a) * u + Math.cos(a) * v
      tuft(X, Z)
    }
  }
  // Broken ledges on steep residential banks. Set clustered stone into
  // grade and leave the trails open, including the toe of porch stairs.
  function besideRock(x, z, size) {
    const base = grade(x, z)
    if (base > 0.26 && !clearing(x, z)) hedges.push([x, base, z, size])
  }
  const ledge = random(2753)
  for (const [x, z, w, l, a] of gis.houses) {
    if (height(x, z) > 23) continue
    for (let j = 0; j < 17; j++) {
      const u = (j % 2 ? 1 : -1) * (w / 2 + 1 + ledge() * 4),
        v = (ledge() - 0.5) * (l + 12)
      const X = x + Math.cos(a) * u - Math.sin(a) * v,
        Z = z + Math.sin(a) * u + Math.cos(a) * v
      const y = grade(X, Z)
      if (y < 0.32 || clearing(X, Z) || marks.worn(X, Z)) continue
      const slope = Math.hypot(grade(X + 1, Z) - grade(X - 1, Z), grade(X, Z + 1) - grade(X, Z - 1))
      if (slope < 0.8) continue
      const span = 0.54 + ledge() ** 2 * 2.63
      rocks.push([X, y, Z, span])
      const shift = span + 0.25
      besideRock(X + shift, Z, 0.6 + ledge() * 1.45)
      if (ledge() < 0.58) besideRock(X - shift, Z, 1.29 + ledge() * 1.83)
    }
  }
  // Fractured fieldstone and low planting where the downhill facade
  // meets a steep bank. Keep open sunlit patches and steps passable.
  const toe = random(1656)
  for (const [x, z, w, l, a] of gis.houses) {
    if (bathhouse(x, z) || height(x, z) > 22) continue
    for (let j = 0; j < 18; j++) {
      const u = (toe() - 0.5) * (w + 13),
        v = (j % 2 ? 1 : -1) * (l / 2 + 4 + toe() * 9)
      const X = x + Math.cos(a) * u - Math.sin(a) * v,
        Z = z + Math.sin(a) * u + Math.cos(a) * v
      const y = grade(X, Z)
      if (
        y < 0.26 ||
        y > 14 ||
        clearing(X, Z) ||
        marks.worn(X, Z) ||
        Math.hypot(grade(X + 1, Z) - y, grade(X, Z + 1) - y) < 0.34
      )
        continue
      const span = 0.6 + toe() * 1.81
      rocks.push([X, y, Z, span])
      if (toe() < 0.61) {
        const size = 0.92 + toe() * 1.24
        const shift = (u < 0 ? -1 : 1) * (span + 0.25)
        besideRock(X + shift * Math.cos(a), Z + shift * Math.sin(a), size)
      }
    }
  }
  const scatter = random(149)
  for (const [x, z, w, l, a] of gis.houses) {
    if (bathhouse(x, z) || height(x, z) > 28) continue
    for (const side of [-1, 1])
      for (let j = 0; j < 14; j++) {
        const u = (scatter() - 0.5) * w * 1.22,
          v = side * (l / 2 + scatter() * 2.7 + 0.62)
        if (Math.abs(u) < 2.15) continue
        const X = x + Math.cos(a) * u - Math.sin(a) * v,
          Z = z + Math.sin(a) * u + Math.cos(a) * v
        const y = grade(X, Z)
        if (y > 0.28) hedges.push([X, y, Z, 0.58 + scatter() ** 2 * 1.71])
      }
  }
  for (let i = 0; i < 560; i++) {
    const p = offset(start, -7 - scatter() * 51, (scatter() - 0.5) * 96)
    const y = grade(p.x, p.z)
    if (y > 0.42 && !clearing(p.x, p.z)) hedges.push([p.x, y, p.z, 0.3 + scatter() ** 2 * 1.53])
  }
  const clear = shrubClearance(rocks)
  const borders = hedges.filter(([x, , z, r]) => {
    const w = 0.45 + r * 0.52
    return (
      clear(x, z) &&
      !marks.worn(x, z) &&
      !marks.worn(x + w, z) &&
      !marks.worn(x - w, z) &&
      !marks.worn(x, z + w) &&
      !marks.worn(x, z - w)
    )
  })
  for (const [x, , z, r] of borders) marks.stamp(x, z, 0.64 + r * 0.85, -91)
  shrubs(scene, borders, dormant, rain)
  for (let i = 0; i < 990; i++) {
    const x = 47 + scatter() * 26,
      z = 942 - (x - 60) * 0.616 + (scatter() - 0.5) * 2.6
    const y = grade(x, z)
    if (y > -0.06 && y < 0.19 && (0.55 + Math.sin(x * 2.42 + z * 1.16) > 0.3 || gravel() < 0.23))
      rocks.push([x, y, z, 0])
  }
  // A broken band of small wave-washed stones on the wet sand.
  for (let i = 0; i < 660; i++) {
    const x = beach.x + scatter() * 42 - 21,
      z = beach.z + scatter() * 42 - 21
    if (sand(x, z) && Math.abs(grade(x, z)) < 0.21) rocks.push([x, 0, z, 0])
  }
  // Swash pockets and fine gravel among the reeds at the launch.
  for (let j = 0; j < 320; j++) {
    const p = offset(start, -8 + gravel() * 13, (gravel() - 0.5) * 48)
    if (clearing(p.x, p.z) || Math.abs(grade(p.x, p.z)) > 0.38) continue
    for (let n = 0; n < 34; n++) {
      const X = p.x + gravel() * 1.76 - 0.88,
        Z = p.z + gravel() * 1.76 - 0.88
      if (Math.abs(grade(X, Z)) < 0.24) rocks.push([X, 0, Z, 0])
    }
  }
  for (let j = 0; j < 360; j++) {
    const p = offset(start, -scatter() * 46, (scatter() - 0.5) * 65)
    if (clearing(p.x, p.z) || sand(p.x, p.z)) continue
    for (let n = 0; n < 32; n++) {
      const x = p.x + (scatter() - 0.5) * 4,
        z = p.z + (scatter() - 0.5) * 3
      const a = scatter() * 6.28,
        r = 0.019 + scatter() ** 1.55 * 0.079
      const c = r * Math.cos(a),
        s = r * Math.sin(a)
      if (grade(x, z) < 0.4) continue
      const i = pts.length / 3
      for (const [u, v] of [
        [x - c, z - s],
        [x - s * 0.39, z + c * 0.39],
        [x + c, z + s],
        [x + s * 0.47, z - c * 0.47],
      ]) {
        pts.push(u, grade(u, v) + 0.005 + scatter() * 0.018, v)
      }
      idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
      const col = tint(dormant ? 0xae7041 : 0x979044, 0.36 + scatter() * 0.84)
      colors.push(...col, ...col, ...col.multiplyScalar(0.72), ...col)
    }
  }
  mesh(scene, pts, idx, colors).receiveShadow = true
  shoreStones(scene, rocks, rng, grade, marks, maps.lichen, rain)
  // Fern crowns fit closer to a ledge than woody canes.
  return (x, z) => clear(x, z, 0.53)
}
// Sixteen different boards share one atlas, including the recessed fixings.
function deckTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d'),
    r = random(837)
  ctx.fillStyle = '#dfdad2'
  ctx.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 16; i++) {
    const y = 64 * i,
      x = 120 + r() * 770,
      knot = y + 14 + r() * 36
    for (let j = 0; j < 330; j++) {
      const v = y + r() * 64,
        u = r() * 1100 - 120
      ctx.strokeStyle = r() < 0.58 ? '#52463746' : '#fffbe988'
      ctx.lineWidth = 0.4 + r() * 1.6
      ctx.beginPath()
      for (let k = 0; k < 17; k++) {
        const p = u + k * 10
        ctx.lineTo(
          p,
          v +
            Math.sin(p * 0.015 + j) * 1.2 +
            Math.sign(v - knot) * 6 * Math.exp(-((p - x) ** 2 / 1800 + (v - knot) ** 2 / 100)),
        )
      }
      ctx.stroke()
    }
    ctx.fillStyle = '#524632ad'
    ctx.beginPath()
    ctx.ellipse(x, knot, 6 + r() * 13, 2.7, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#53423399'
    ctx.fillRect(0, y, 1024, 2)
    ctx.fillStyle = '#ffffef'
    ctx.fillRect(0, y + 61, 1024, 2)
    for (const a of [79, 945])
      for (const b of [15, 49]) {
        ctx.fillStyle = '#665d55'
        ctx.beginPath()
        ctx.arc(a, y + b, 3.7, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#a6a39b'
        ctx.fillRect(a - 2, y + b - 2, 4, 2)
      }
  }
  const tex = new T.CanvasTexture(canvas)
  tex.anisotropy = 8
  return tex
}
function piers(scene, map, rain) {
  const wood = []
  function box(x, y, z, w, h, l, color, board = false) {
    const g = new T.BoxGeometry(w, h, l).translate(x, y, z)
    const uv = g.attributes.uv,
      row = Math.floor(rng() * 16)
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i)
      uv.setXY(i, board ? u : v * 0.64 + 0.16, (row + (board ? v : u)) / 16)
    }
    const a = []
    for (let i = 0; i < g.attributes.position.count; i++) a.push(...color)
    g.setAttribute('color', new T.Float32BufferAttribute(a, 3))
    wood.push(g)
  }
  for (let i = 0; i < 70; i++) {
    let z = i * 0.2 - 10.9
    box(0, 0.44, z, 2.7, 0.15, 0.193, tint(0xb99d7b, 0.78 + 0.34 * rng()), true)
  }
  for (let x of [-1.27, 1.27]) {
    for (const z of [-4.85, -9.6]) {
      const metal = tint(0x605a53)
      for (const end of [-1, 1]) box(x, 0.565, z + 0.059 * end, 0.047, 0.099, 0.039, metal)
      box(x, 0.607, z, 0.051, 0.045, 0.295, metal)
      box(x, 0.53, z, 0.104, 0.024, 0.213, metal)
    }
    box(x, 0.26, -4, 0.14, 0.25, 14, tint(0x61452d))
    for (let z of [1, -2.8, -6.7, -10.7]) {
      box(x, -0.35, z, 0.21, 2.85, 0.21, tint(0x72523b))
      box(x, 1.08, z, 0.22, 0.04, 0.22, tint(0xc7a779))
      for (let a = 0; a < 4; a++) box(x, 0.84 + a * 0.035, z, 0.23, 0.028, 0.23, tint(0xd3c4a1))
    }
  }
  const m = new T.InstancedMesh(
    mergeGeometries(wood),
    new T.MeshStandardMaterial({ map, vertexColors: true }),
    docks.length,
  )
  m.castShadow = m.receiveShadow = true
  m.material.onBeforeCompile = (shader) => {
    shader.uniforms.rain = rain
    shader.fragmentShader =
      'uniform float rain;\n' +
      shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.435,rain);diffuseColor.rgb*=1.-.52*rain;',
      )
  }
  const transform = new T.Matrix4()
  docks.forEach((d, i) => {
    transform.makeRotationY(-d.yaw).setPosition(d.x, 0, d.z)
    m.setMatrixAt(i, transform)
  })
  scene.add(m)
}
export function landscape(scene, month, survey, maps) {
  maps.streets = streetMap(gis.roads)
  const { geometry: terrain, material } = ground(scene, survey, month >= 11 || month < 4, maps)
  const shade = new Float32Array(terrain.userData.firstDetail)
  const { occupied, sets } = forestMeshes(scene, month, shade, maps, grade, rng, survey.rain)
  const entries = cottages(scene, shade, survey.day, maps, grade, rng, month, survey.rain)
  const marks = groundMarks(entries, grade)
  maps.marks = marks.map
  Object.assign(maps, thatchMap())
  marks.shadeSand = maps.shadeSand
  for (const group of sets)
    for (const [x, , z, size] of group) {
      marks.stamp(x, z, size * 0.19, -69)
      marks.stamp(x, z, 0.78 + size * 0.043, -114)
    }
  trailSteps(scene, marks, maps, survey.rain)
  // Interpolate the same baked woodland and building shadows over the
  // additional vertices, even where the ground colour is overridden.
  const { position, color, cover } = terrain.attributes
  for (let i = 0; i < position.count; i++) {
    let k = shade[i]
    if (i >= shade.length) {
      const u = (position.getX(i) + 1500) / 4,
        v = (position.getZ(i) + 1500) / 4
      const j = Math.floor(u) + Math.floor(v) * 751
      const row = (n) => T.MathUtils.lerp(shade[n], shade[n + 1], u % 1)
      k = T.MathUtils.lerp(row(j), row(j + 751), v % 1)
    }
    cover.setW(i, k)
    cover.setX(i, Math.max(cover.getX(i) * 0.87, (1 - k) * 1.52 * (cover.getZ(i) < 0.5 ? 1 : 0)))
    if (k < 1) color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k)
  }
  const offRock = shoreline(scene, month >= 10 || month < 5, maps, marks, survey.rain)
  buildSites(scene, month, terrain, maps, survey.rain, marks.root, marks.stamp)
  const mounds = new T.Mesh(rootMounds(marks.roots, grade), material)
  mounds.layers.set(1)
  mounds.receiveShadow = true
  scene.add(mounds)
  const map = deckTexture()
  piers(scene, map, survey.rain)
  const lawn = sod(scene, month >= 11 || month < 4, grade, marks, survey.rain)
  const patch = understory(scene, month, grade, occupied, survey,
    (x, z) => marks.worn(x, z) || maps.streets.paved(x, z), offRock)
  const nearby = scene.children.filter((mesh) => mesh.userData.shoreSection)
  return (position) => {
    patch(position)
    lawn(position)
    for (const mesh of nearby) {
      const { center, radius } = mesh.boundingSphere
      const d2 = center.distanceToSquared(position)
      mesh.visible = d2 < (radius + 235) ** 2
      const canes = mesh.userData.bramble
      if (canes) mesh.geometry = d2 < (radius + 54) ** 2 ? canes.near : canes.far
    }
  }
}
