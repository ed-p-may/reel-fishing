import * as T from 'three'
import { across, pavementCover, ramp, uphill, west } from './access.js'
import { height, offset, random, start } from './lake.js'

// Bounds in the launch axes, in metres. Sample the deck after siteDocks
// has located the pier. Slabs, contact shadows and grass use this outline.
const left = 9.23, right = 10.77, toe = 5.63, lot = 19
const turn = 15.23, turnEnd = 16.77, bend = 18.03, end = 19.57

export function walkRuns() {
  return [
    [left, right, toe, end],
    [right, lot, turn, turnEnd],
    [uphill(start.x, start.z) + 3, left, bend, end],
  ]
}

// Signed clearance for soil and vegetation, capped at one metre.
export function pavingClearance(x, z, runs) {
  let margin = 1 - 2 * pavementCover(x, z, true)
  if (west(x, z)) {
    // The drive margin is measured across the road. The tightest
    // parking flare shifts 14 m over 10 m with a cubic smoothstep.
    margin /= Math.hypot(1, 1.5 * 14 / 10)
    const u = uphill(x, z), v = -across(x, z)
    for (const [a, b, c, d] of runs)
      margin = Math.min(margin, Math.max(a - u, u - b, c - v, v - d))
  }
  return Math.min(1, margin)
}

// Match the triangles of the half-metre launch patch, including the
// abrupt change of crossfall beside the paved drive.
function bank(x, z) {
  const a = Math.floor(x * 2) / 2, b = Math.floor(z * 2) / 2
  const i = (x - a) * 2, j = (z - b) * 2
  return i + j < 1
    ? height(a, b) * (1 - i - j) + height(a + 0.5, b) * i + height(a, b + 0.5) * j
    : height(a + 0.5, b + 0.5) * (i + j - 1) + height(a + 0.5, b) * (1 - j) + height(a, b + 0.5) * (1 - i)
}

// Seed just the exposed sides of the walk. Use the moving grass patch's
// clump mesh and eight-metre cells so the blades share its wind and fade.
export function walkTufts(winter) {
  const rng = random(13856)
  const cells = new Map()
  function edge(a, b, line, side, along = false) {
    for (let s = a + 0.09; s < b - 0.09; s += 0.046 + 0.14 * rng()) {
      if (Math.sin(4.7 * s + line) + rng() < 0.38) continue
      const t = line + side * (0.053 + 0.091 * rng())
      const { x, z } = offset(ramp, along ? -s : -t, along ? -t : -s)
      if (pavementCover(x, z) > 0.5) continue
      const key = Math.floor(x / 8) + 1024 * Math.floor(z / 8)
      if (!cells.has(key)) cells.set(key, [])
      cells.get(key).push({
        kind: 0, X: x, Z: z, h: bank(x, z), size: (along ? 0.124 : 0.092) + rng() * 0.097, spread: 0.49,
        angle: rng() * 6.28, tint: winter ? 0xb5955f : 0x768437, brightness: 0.68 + rng() * 0.52,
      })
    }
  }
  edge(5.88, bend, left, -1)
  edge(5.88, turn, right, 1)
  edge(turnEnd, end, right, 1)
  edge(turnEnd + 0.2, end, right + 0.025, 1)
  edge(left - 1.53, left + 1.54, end + 0.04, 1, true)
  edge(0.3, left, bend, -1, true)
  edge(0.3, right, end, 1, true)
  edge(right, 17, turn, -1, true)
  edge(right, 17, turnEnd, 1, true)
  return cells
}

// One pour at the launch, laid out in uphill metres and distance left of
// the launch axis. Split the two landings on the same grid as the slabs.
export function pierWalk(maps, rain = { value: 0 }) {
  const positions = [], joints = [], falls = [], indices = []
  const pierEnd = walkRuns()[2][0]
  // Both arms meet the same inclined plane through the two landings.
  const sample = (u, v) => {
    const { x, z } = offset(ramp, -u, -v)
    return bank(x, z)
  }
  const datum = sample(left, turn)
  const uphillSlope = (sample(right, turn) - datum) / (right - left)
  const crossSlope = (sample(left, end) - datum) / (end - turn)
  const shades = random(6231)
  const divisions = (span) => {
    const n = Math.ceil(span / 0.16)
    const row = [0, 0.011]
    for (let i = 1; i < n; i++) row.push(span * i / n)
    return [...row, span - 0.011, span]
  }
  function slab(x0, x1, bottom, top, along) {
    const w = x1 - x0, h = top - bottom
    const us = divisions(w), vs = divisions(h)
    const tone = 2 * shades() - 1
    // Fit one straight crossfall at each station. Lift the whole line
    // over any high spot instead of bending the joint around it.
    const lines = new Map()
    const at = (s, t) => offset(ramp, -x0 - (along ? s : t), -bottom - (along ? t : s))
    function section(s) {
      const samples = along ? vs : us
      const span = along ? h : w
      const ground = samples.map((t) => {
        const { x, z } = at(s, t)
        return bank(x, z)
      })
      const slope = (ground.at(-1) - ground[0]) / span
      const base = Math.max(...samples.map((t, i) => ground[i] - t * slope))
      const rise = 0.024 + 0.010 * Math.cos(2.53 * (s + (along ? x0 : bottom)))
      const level = Math.max(base + rise, 0.519 - Math.min(0, span * slope))
      const station = along ? x0 + s : bottom + s
      const beyond = along ? Math.max(station - right, left - station) : turn - station
      const blend = T.MathUtils.smoothstep(beyond, 0, 0.76)
      return (t) => {
        const u = along ? station : x0 + t, v = along ? bottom + t : station
        const landing = datum + 0.028 + uphillSlope * (u - left) + crossSlope * (v - turn)
        return T.MathUtils.lerp(landing, level + t * slope, blend)
      }
    }
    function vertex(a, b, skirtDepth, edge, length) {
      const s = along ? a : b, t = along ? b : a
      if (!lines.has(s)) lines.set(s, section(s))
      const { x, z } = at(s, t)
      const y = lines.get(s)(t)
      const m = Math.min(a, w - a), n = Math.min(b, h - b)
      const bevel = Math.min(m, n) < 0.007
      const depth = bevel ? 0.004 : 0
      positions.push(x, y - (skirtDepth ?? depth), z)
      if (skirtDepth !== undefined) {
        // Each vertical face uses distance along its edge and depth below
        // the pour. Height above the bank controls the soil line.
        joints.push(edge, Math.min(edge, length - edge), -skirtDepth, tone)
        falls.push(y - skirtDepth - bank(x, z))
      } else {
        joints.push(along ? a : b, along ? m : n, along ? n : m, tone)
        falls.push(lines.get(s)((along ? h : w) / 2) - y)
      }
    }
    const stride = us.length
    for (const b of vs) {
      for (const a of us) {
        const i = positions.length / 3
        vertex(a, b)
        if (a !== us[0] && b !== vs[0]) indices.push(i - stride - 1, i - 1, i, i - stride - 1, i, i - stride)
      }
    }
    // Separate vertical returns give the slabs thickness without rounding
    // the whole edge into the lawn. Adjacent bevels meet at the recess.
    function skirt(row, point) {
      for (const value of row) {
        const j = positions.length / 3
        const [a, b] = point(value)
        vertex(a, b, 0.004, value, row.at(-1))
        vertex(a, b, 0.18, value, row.at(-1))
        if (value !== row[0]) indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
      }
    }
    skirt(us, (a) => [a, vs[0]])
    skirt(us, (a) => [a, vs.at(-1)])
    skirt(vs, (b) => [us[0], b])
    skirt(vs, (b) => [us.at(-1), b])
  }
  function run(a, b, count, panel) {
    const step = (b - a) / count
    for (let i = 0; i < count; i++) panel(a + i * step, a + (i + 1) * step)
  }
  const trunk = (a, b) => slab(left, right, a, b, false)
  run(toe, turn, 7, trunk)
  trunk(turn, turnEnd)
  trunk(turnEnd, bend)
  trunk(bend, end)
  run(right, lot, 6, (a, b) => slab(a, b, turn, turnEnd, true))
  run(pierEnd, left, 7, (a, b) => slab(a, b, bend, end, true))
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('joints', new T.Float32BufferAttribute(joints, 4))
  geometry.setAttribute('fall', new T.Float32BufferAttribute(falls, 1))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide, color: 0xc0b7a7 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rain = rain
    shader.uniforms.stone = { value: maps.wash }
    const varying = 'varying vec4 panel; varying vec2 plan; varying float lowSide;\n'
    shader.vertexShader = varying + 'attribute vec4 joints; attribute float fall;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npanel=joints; plan=joints.z<0. ? joints.xz : position.xz; lowSide=fall;',
    )
    shader.fragmentShader = varying + 'uniform sampler2D stone; uniform float rain;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      // Interpolate each distance separately to keep the tool lines square.
      float joint=min(panel.y,panel.z);
      float side=1.-step(0.,panel.z);
      float pixel=max(.0004,fwidth(panel.x));
      float margin=1.-smoothstep(.036,.046,panel.z);
      float groove=1.-smoothstep(.001,.003+.38*pixel,abs(panel.z-.043));
      float drag=texture2D(stone,vec2(panel.x*2.41,dot(plan,vec2(.027,.063)))).g;
      float wash=texture2D(stone,plan*.23).r;
      float fine=texture2D(stone,plan*1.71+wash*.038+panel.w).g;
      vec3 n=fract(floor(plan.xyx*207.)*.1031);
      n+=dot(n,n.yzx+33.33);
      float pores=fract((n.x+n.y)*n.z)-.5;
      float local=1.-smoothstep(4.,13.,length(vViewPosition));
      float footprint=length(fwidth(plan));
      float detail=1./(1.+5400.*footprint*footprint);
      float rim=1.-smoothstep(.0,.116,panel.z+.18*(wash-.16)+.092*(fine-.2));
      float pit=smoothstep(.385,.49,pores+.43*(fine-.19))*detail;
      float stain=smoothstep(.18,.32,wash+.52*fine+.016*panel.w);
      float scuff=smoothstep(.16,.35,texture2D(stone,plan*.73+wash*.051+panel.w).r+.29*fine);
      float grain=.97+.233*panel.w+.62*(fine-.19)+.43*(wash-.19)+.11*pores*detail;
      grain*=1.-.28*pit*(.24+.42*stain+.62*scuff)-.108*stain-.115*scuff;
      float bristle=panel.x*462.+.62*wash+.28*fine;
      float sweep=sin(bristle)+.78*cos(bristle*1.74)+.45*sin(bristle*.52+wash);
      grain+=((.43+.39*stain)*(drag-.19)+(.026+.042*stain)*sweep*(1.-smoothstep(.002,.007,pixel)))*(1.-margin);
      grain=mix(grain,.92+.136*panel.w+.32*(fine-.19)-.16*scuff,.68*margin);
      grain*=1.-.59*groove*(1.-.71*scuff)*.014/(.014+pixel);
      float dirt=1.-smoothstep(.002,.019,joint+.066*(fine-.21));
      // Filter the narrow recess over its projected screen width.
      float nick=smoothstep(.21,.35,fine+.2*wash);
      float recess=1.-smoothstep(.001,.004+.013*nick+.73*pixel,panel.y);
      grain*=1.-recess*(.82-.34*nick)*.03/(.03+.8*pixel);
      grain*=1.-.39*rim*stain-.27*dirt-.22*scuff*(1.-smoothstep(.0,.23,joint));
      float earth=1.-smoothstep(.006,.043,lowSide+.13*(fine-.19));
      float face=(.68+.87*(fine-.2)+.43*(wash-.15)-.22*pit)*(1.-.74*recess);
      grain=mix(grain,face*(1.-.58*earth),side);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.79,.62,.41),side*earth);
      float drainage=smoothstep(.0,.048,lowSide);
      // Broad shallow depressions collect rain along the low side.
      float sag=sin(3.1*panel.x+.65*panel.w+.52*wash)+cos(dot(plan,vec2(1.7,3.4)));
      float hollow=.225+.072*sag+.068*drainage+.035*panel.w+.214*(wash-.16);
      float pool=smoothstep(.232,.326,hollow+.037*(1.-smoothstep(.015,.26,joint)));
      diffuseColor.rgb*=grain*(1.-rain*(.75+.084*rim+.081*pool));`,
    ).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
      vec3 rx=cross(dy,normal), ry=cross(normal,dx);
      float det=dot(dx,rx);
      vec3 grad=rx*dFdx(grain)+ry*dFdy(grain);
      normal=normalize(normal-sign(det)*grad*.0029*local/max(abs(det),1.e-7));`,
    ).replace('#include <opaque_fragment>', `
      float view=1.-abs(dot(normal,normalize(vViewPosition)));
      float sky=clamp(14.*dot(outgoingLight,vec3(.3,.6,.1)),.06,1.);
      float film=(.28+.72*pool+.13*scuff)*(.71+1.17*view*view)*(1.-.32*dirt)*(1.-.23*rim);
      outgoingLight+=vec3(.16,.19,.23)*rain*film*sky*(1.-side);
      #include <opaque_fragment>`,
    )
  }
  const mesh = new T.Mesh(geometry, material)
  // The terrain supplies contact shade. Casting onto the walk itself
  // produces diagonal shadow-map bands on the low crossfall.
  mesh.receiveShadow = true
  return mesh
}
