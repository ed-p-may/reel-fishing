import * as T from 'three'
import { random } from './lake.js'
import { sectionGroups, shoreSection } from './woodland.js'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

// Cross-sections through a cleaved block. A thin recessed joint separates
// the two shoulders and runs out at the foot of the stone.
export function fieldstone() {
  const points = [], indices = [], recess = []
  const profiles = [
    // depth, left edge, top, split, right edge, lower shoulder
    [-0.88, -0.36, 0.18, -0.04, 0.21, -0.22],
    [-0.58, -0.78, 0.63, -0.27, 0.61, -0.51],
    [-0.23, -0.9, 0.79, -0.24, 0.89, -0.69],
    [0.18, -0.81, 0.77, -0.18, 0.98, -0.72],
    [0.46, -0.72, 0.74, -0.08, 0.86, -0.68],
    [0.76, -0.59, 0.71, 0.01, 0.72, -0.54],
    [0.96, -0.31, 0.3, 0.11, 0.56, -0.39],
  ]
  const sides = 12
  for (const [z, left, y, split, right, bottom] of profiles) {
    const start = points.length / 3
    const width = right - left
    const step = Math.min(width * 0.106, y * 0.31)
    const ring = [
      [left, bottom * 0.28], [left + width * 0.08, y * 0.71], [left + width * 0.19, y * 0.94],
      [split - 0.056, y - step * 0.48], [split, y - step * 1.67], [split + 0.036, y - step],
      [right - width * 0.13, y * (0.54 - z * 0.29 + 0.094 * Math.sin(z * 12))], [right, y * 0.056], [right * 0.63, bottom],
      [right * 0.29, bottom * 1.73], [left * 0.27, bottom * 1.54], [left * 0.68, bottom],
    ]
    ring.forEach(([x, h], i) => {
      // Carry the split across the nose. Let the two faces weather back
      // by different amounts instead of closing with one continuous plane.
      const cut = i === 4 ? 0.077 : i === 5 || i === 6 ? 0.047 : 0
      const v = z - cut * T.MathUtils.smoothstep(z, 0.18, 0.98) + Math.min(h, 0) * z * 0.44
      points.push(x * 0.8 + v * 0.6, h, v * 0.8 - x * 0.6)
      recess.push(i === 4 ? 1 : 0)
    })
    if (start) for (let i = 0; i < sides; i++) {
      const a = start + i, b = start + (i + 1) % sides
      indices.push(a - sides, a, b, a - sides, b, b - sides)
    }
  }
  const end = points.length / 3 - sides
  // Close the two shoulders independently. Keep the dark joint narrow
  // where it meets the end rather than spreading it over the whole face.
  const cap = [
    [0, 1, 2], [0, 2, 3], [0, 3, 10], [0, 10, 11],
    [3, 4, 10], [4, 9, 10], [4, 5, 9],
    [5, 6, 8], [6, 7, 8], [5, 8, 9],
  ]
  for (const [a, b, c] of cap) indices.push(a, b, c, end + a, end + c, end + b)
  const mesh = new T.BufferGeometry()
  mesh.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  mesh.setAttribute('recess', new T.Float32BufferAttribute(recess, 1))
  mesh.setIndex(indices)
  return toCreasedNormals(mesh, 0.375)
}

// One slope per instance. The sections share all mesh vertices and normals.
export function bankSlope(mesh, i, x, z, grade) {
  if (!i) {
    const geometry = new T.BufferGeometry()
    for (const [key, value] of Object.entries(mesh.geometry.attributes)) geometry.setAttribute(key, value)
    geometry.setAttribute('bank', new T.InstancedBufferAttribute(new Float32Array(mesh.count * 2), 2))
    mesh.geometry = geometry
  }
  mesh.geometry.attributes.bank.setXY(i,
    grade(x + 0.5, z) - grade(x - 0.5, z),
    grade(x, z + 0.5) - grade(x, z - 0.5),
  )
}

// Project in metres so a patch of lichen stays the same size on a pebble
// and a ledge. Use the existing local rock texture for relief and colour.
export function stoneMaterial(map, rain) {
  const material = new T.MeshPhongMaterial({ map, shininess: 21, specular: 0x33312b })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rain = rain
    shader.vertexShader = 'attribute vec2 bank; attribute float recess; varying float clearance; varying vec3 rock; varying float crack; varying float fleck;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        rock=(instanceMatrix*vec4(position,1.)).xyz;
        crack=recess;
        fleck=fract(dot(instanceMatrix[3].xz,vec2(.613,.522)));
        vec3 offset=rock-instanceMatrix[3].xyz;
        clearance=offset.y-dot(offset.xz,bank);
        #ifdef STONE_LIFT
        clearance+=STONE_LIFT;
        #else
        clearance-=.31*length(instanceMatrix[1].xyz);
        #endif
        `,
      )
    shader.fragmentShader = 'uniform float rain; varying float clearance; varying vec3 rock; varying float crack; varying float fleck;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', '').replace(
        '#include <normal_fragment_maps>',
        `
        vec3 n=inverseTransformDirection(normal,viewMatrix);
        vec3 w=pow(abs(n),vec3(4.));
        w/=w.x+w.y+w.z;
        #ifdef STONE_LIFT
        vec3 p=rock*.34;
        #else
        vec3 p=rock*.79;
        #endif
        vec3 grain=texture2D(map,p.zy).rgb*w.x
                  +texture2D(map,p.xz).rgb*w.y
                  +texture2D(map,p.xy).rgb*w.z;
        float chips=texture2D(map,p.zy*4.72).g*w.x
                   +texture2D(map,p.xz*4.72).g*w.y
                   +texture2D(map,p.xy*4.72).g*w.z;
        float grit=texture2D(map,rock.yz*10.7).r*w.x
                  +texture2D(map,rock.zx*10.7).r*w.y
                  +texture2D(map,rock.yx*10.7).r*w.z;
        #ifdef STONE_LIFT
        // Fine, almost isotropic river gravel supplies the mineral grains here.
        grain*=.42;
        chips*=.51;
        grit*=.42;
        #endif
        float colony=texture2D(map,p.xz*.43).g*w.y
                    +texture2D(map,p.zy*.43).g*w.x
                    +texture2D(map,p.xy*.43).g*w.z;
        float mineral=mix(clamp(.21+grain.r*6.5+chips*3.85+grit*3.11,.32,1.86),.77,.28*rain);
        float band=1.-smoothstep(.078,.132,rock.y+.089*chips+.14*grain.r);
        float joint, crust, wet, contact;
        vec3 lichen=vec3(.63,.646,.47);
        vec3 base;
        #ifdef STONE_LIFT
        float split=crack+.47*grain.g-.025+.15*chips;
        joint=(1.-smoothstep(.001,.031,abs(split)))*smoothstep(.05,.14,grain.r+chips)
          *.61*(1.-smoothstep(.43,.93,n.y+grain.g));
        float nearStone=1.-smoothstep(5.,19.,length(vViewPosition));
        lichen=vec3(.511,.572,.44);
        float patches=sin(9.42*rock.x+5.32*rock.y)*cos(8.3*rock.z-3.7*rock.y);
        crust=smoothstep(.205,.276,colony+.23*chips+.25*grit+.064*patches)
          *smoothstep(.46,.89,n.y+.69*grain.g)*(.61+.16*fleck)*(.13+.87*nearStone)*(1.-.69*rain)
          *smoothstep(.038,.112,grain.g+.31*chips);
        mineral=mix(mineral,1.04,.43*rain);
        vec3 stone=mix(vec3(.148,.136,.12),vec3(.116,.122,.124),smoothstep(.31,.65,fleck));
        base=mix(stone,diffuseColor.rgb,.095)*clamp((mineral-1.03)*1.86+.76,.27,1.86)*(.86+.14*nearStone);
        contact=smoothstep(.012,.121,clearance+.19*chips+.29*grain.g);
        base*=mix(vec3(.67,.61,.56),vec3(1.18,1.16,1.14),smoothstep(.05,.73,clearance+1.07*grain.g));
        base*=mix(vec3(.54,.49,.43),vec3(1.),contact);
        base*=.95+.11*smoothstep(.106,.2,colony+.055*patches);
        base+=vec3(.21,.2,.17)*smoothstep(.113,.172,grain.r+.2*chips)*nearStone;
        wet=max(rain*.78,.62*(1.-smoothstep(.026,.078,clearance+.24*chips)));
        #else
        joint=smoothstep(.35,.88,crack+grain.g*.89);
        crust=smoothstep(.049,.109,colony+.12*grain.g+.059*chips)*smoothstep(.27,.81,n.y+.093)
          *smoothstep(.19,.51,rock.y)*(1.-.29*fleck);
        wet=max(rain*.82,band);
        contact=smoothstep(.0,.079,clearance+.098*chips+.22*grain.g);
        base=mix(vec3(.165,.119,.084),diffuseColor.rgb,.26)*mineral;
        #endif
        specularStrength=(.12+.88*wet)*smoothstep(.018,.11,grain.g+grit*.56);
        base=mix(base,lichen*(.68+grain.g+chips),crust*(.93-.64*rain));
        diffuseColor.rgb=mix(base*vec3(.49,.42,.35),base,contact)*mix(1.,.22,wet)*(1.-joint*.54);
        // Perturb the smooth parts without rounding over the fracture lines.
        vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
        vec3 a=cross(dy,normal), b=cross(normal,dx);
        float relief=.031*(grain.r+.81*chips+.38*grit)-.003*joint;
        #ifdef STONE_LIFT
        relief*=1.-.48*rain;
        #endif
        float det=dot(dx,a);
        normal=normalize(normal-sign(det)*(a*dFdx(relief)+b*dFdy(relief))/max(abs(det),1e-8));
        `,
      ).replace(
        '#include <opaque_fragment>',
        `
        vec3 view=normalize(vViewPosition);
        float rim=1.-clamp(dot(nonPerturbedNormal,view),0.,1.);
        #ifdef STONE_LIFT
        float sheen=smoothstep(-.61,1.,n.y*.49+rim*.24+grain.r);
        outgoingLight+=irradiance*rain*vec3(.032,.037,.043)*sheen*(.23+smoothstep(.079,.13,grit+chips*.74+grain.g*.19));
        #else
        outgoingLight+=irradiance*wet*vec3(.019,.023,.03)*pow(rim,2.4)*(.16+rain)
          +rain*irradiance*vec3(.051,.06,.069)*smoothstep(.1,.75,n.y+rim*.44)*(.04+smoothstep(.068,.154,grit+.46*chips));
        #endif
        #include <opaque_fragment>`,
      )
  }
  return material
}

// Test the actual faces in tread coordinates. A ledge can overhang the
// gravel even when its centre lies well outside the worn path.
function clearTreads(matrix, positions, steps) {
  const { elements: e } = matrix
  const reach = 2 * matrix.getMaxScaleOnAxis()
  for (const [x, , z, angle, , top] of steps) {
    const dx = e[12] - x, dz = e[14] - z, dy = e[13] - top + 0.015
    if (Math.abs(dx) > reach + 1 || Math.abs(dz) > reach + 1 || dy < -reach) continue
    const local = new T.Matrix4().makeRotationY(-angle).multiply(matrix)
    const c = Math.cos(angle), s = Math.sin(angle)
    local.setPosition(dx * c - dz * s, dy, dx * s + dz * c)
    const box = new T.Box3(new T.Vector3(-0.755, 0, -0.08), new T.Vector3(0.755, dy + reach, 0.52))
    const face = new T.Triangle()
    let drop = 0
    for (let i = 0; i < positions.count; i += 3) {
      face.a.fromBufferAttribute(positions, i).applyMatrix4(local)
      face.b.fromBufferAttribute(positions, i + 1).applyMatrix4(local)
      face.c.fromBufferAttribute(positions, i + 2).applyMatrix4(local)
      box.min.y = drop
      if (!box.intersectsTriangle(face)) continue
      // Find the highest part inside the tread to within a centimetre.
      let lo = drop, hi = Math.max(face.a.y, face.b.y, face.c.y)
      while (hi - lo > 0.01) {
        box.min.y = (lo + hi) / 2
        if (box.intersectsTriangle(face)) lo = box.min.y
        else hi = box.min.y
      }
      drop = hi
    }
    if (drop > 0) e[13] -= drop + 0.01
  }
}

// Draw placements in the original cell order before splitting by size.
// Keep the secondary debris on its own seed so it cannot move a shoreline.
export function shoreStones(scene, rocks, rng, grade, marks, lichen, rain) {
  const obj = new T.Object3D()
  const split = random(920)
  const stone = fieldstone(), pebble = new T.IcosahedronGeometry(0.89, 0)
  pebble.setAttribute('recess', new T.Float32BufferAttribute(new Float32Array(pebble.attributes.position.count), 1))
  const material = stoneMaterial(lichen, rain)
  const palette = [0xaca79e, 0x8a8177, 0x777a74]
  let nearby
  function place(m, i, [matrix, color]) {
    if (nearby.length) clearTreads(matrix, m.geometry.attributes.position, nearby)
    const { elements } = matrix
    bankSlope(m, i, elements[12], elements[14], grade)
    m.castShadow = true
    m.setMatrixAt(i, matrix)
    m.setColorAt(i, color)
  }
  for (const group of sectionGroups(rocks)) {
    const large = [], small = [], flakes = []
    const [x0, , z0] = group[0]
    nearby = (marks.steps ?? []).filter(([x, , z]) => Math.abs(x - x0) < 104 && Math.abs(z - z0) < 104)
    for (const [x, , z, scale] of group) {
      obj.rotation.set(rng() * 0.38, rng() * 6.28, rng() * 0.3)
      obj.scale.set(0.29 + rng() * 0.68, 0.16 + rng() * 0.48, 0.21 + rng() * 0.68)
      obj.scale.multiplyScalar(!scale ? 0.075 + rng() ** 3 * 0.21 : scale)
      obj.position.set(x, grade(x, z) - obj.scale.y * 0.31, z)
      if (!scale) marks.shadeSand?.(x, z, Math.max(obj.scale.x, obj.scale.z))
      if (scale > 0.29) marks.stamp(x, z, 0.69 + 1.18 * Math.max(obj.scale.x, obj.scale.z), -126)
      obj.updateMatrix()
      // Small angular fragments where an exposed ledge meets the bank.
      // Sample the sloping ground independently at each fragment.
      if (scale > 1.15 && obj.position.y > -0.22) {
        const downhill = new T.Vector3(
          grade(x - 0.5, z) - grade(x + 0.5, z), 0, grade(x, z - 0.5) - grade(x, z + 0.5),
        )
          .applyQuaternion(obj.quaternion.clone().invert())
        const phase = Math.atan2(downhill.x, downhill.z)
        for (let j = 0; j < 16; j++) {
          const a = phase + (split() - 0.5) * 1.94
          const d = 0.84 + split() * 0.23
          const p = new T.Vector3(d * Math.sin(a), 0.21, d * Math.cos(a)).applyMatrix4(obj.matrix)
          const y = grade(p.x, p.z)
          if (y > 0.02 && y < p.y + 0.12 && !marks.worn(p.x, p.z))
            flakes.push([p.x, y, p.z, 0.059 + split() ** 1.3 * 0.143])
        }
      }
      const color = new T.Color(palette[Math.floor(rng() * palette.length)]).multiplyScalar(0.66 + rng() * 0.82)
      const batch = Math.max(obj.scale.x, obj.scale.y, obj.scale.z) > 0.43 ? large : small
      batch.push([obj.matrix.clone(), color])
    }
    for (const [x, y, z, r] of flakes) {
      obj.position.set(x, y - 0.32 * r, z)
      obj.scale.set(r, 0.61 * r, 0.83 * r)
      obj.rotation.set(0.35 * split(), 6.28 * split(), split())
      obj.updateMatrix()
      small.push([obj.matrix.clone(), new T.Color(0x524536).multiplyScalar(0.61 + split() * 0.27)])
    }
    shoreSection(scene, large, stone, material, place)
    shoreSection(scene, small, pebble, material, place)
  }
}

// Placed parking barriers have broad glacial faces, with chips along
// the arrises. Keep the same transform and obstruction for each one.
export function glacialStone() {
  const shape = new T.IcosahedronGeometry(1, 7)
  const p = shape.attributes.position
  const creases = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const face = Math.max(
      0.87, 1.12 * y + 0.34 * x - 0.16 * z, -1.08 * x + 0.43 * y + 0.22 * z,
      0.81 * x + 0.81 * z + 0.44 * y, -1.12 * z - 0.42 * x + 0.23 * y,
      1.03 * z - 0.55 * x - 0.19 * y, 1.12 * x + 0.38 * z + 0.13 * y,
      0.86 * x - 0.37 * y - 0.89 * z, 0.93 * x + 0.52 * y - 0.66 * z,
      -0.92 * x - 0.63 * z - 0.62 * y, -0.75 * x + 0.71 * z + 0.67 * y,
      -1.09 * y + 0.41 * z, 0.88 * x + 0.89 * y - 0.18 * z,
      -1.16 * z + 0.04 * y, -1.13 * x - 0.16 * z, 1.15 * z + 0.27 * y,
      -0.35 * x - 0.55 * y - 1.12 * z, 0.83 * x - 0.61 * y + 0.73 * z,
    )
    const joint = -0.25 * x + 0.5 * y - 0.8 * z - 0.47
      - 0.17 * Math.max(0, -x) + 0.043 * Math.sin(y * 19) - 0.077 * Math.sin(x * 8)
    const nick = Math.max(0, 1 - Math.abs(joint) * 5)
    const r = (1 + 0.036 * Math.sin(9 * x + z) * Math.cos(13 * z - y) - 0.031 * nick) / face
    p.setXYZ(i, r * x, r * y - 0.063 * T.MathUtils.smoothstep(joint, -0.11, 0.11), r * z)
    creases.push(joint)
  }
  shape.setAttribute('recess', new T.Float32BufferAttribute(creases, 1))
  return toCreasedNormals(shape, 0.84)
}
