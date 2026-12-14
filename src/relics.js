import * as T from 'three'
import { clamp, height } from './lake.js'
import { gneiss, icefall, prism, rootBark } from './geology.js'
import { shipFinishes } from './ship-finishes.js'
import { relicFinishes } from './relic-finishes.js'
import { diveTrail } from './underwater.js'
import { patina } from './benthos.js'

// The deepest 2 m survey sample. The open starboard rail faces east.
export const wreck = { x: -160, z: -82 }
export const grottos = [[-419, -729, 'Grotto'], [-87, 831, 'Rootwood'], [404, -383, 'Icefall']]
const sites = [
  ['Wreck', wreck.x, wreck.z, 0],
  ...grottos.map(([x, z, name]) => [name, x, z, 0]),
  ['Bronco', -433, -731, 1.22],
  ['Sled', -113, 882, 2.57],
  ['Sled', 506, -460, 0.39],
  ['Quad', -260, 812, 3.75],
  ['Quad', 22, -901, -2.4],
]

// Small, location-specific bubbles give a boat passing overhead a clue.
// The column continues down to the find, with a little gold in the wreck's.
function trail(h, gold, time) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(3 * 92), 3))
  const m = new T.ShaderMaterial({
    uniforms: { time, h: { value: h }, tint: { value: new T.Color(gold ? 0xffcb62 : 0x97fff4) } },
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `
      uniform float time,h;
      varying float fade;
      #ifdef DIVE
        uniform float silt,day,cloud;
        uniform vec3 tint;
        varying vec3 shape;
      #endif
      void main(){
        float i=float(gl_VertexID);
        float p=fract(i*.618 + time*(.035+.031*fract(i*.358)));
        float a=i*13.42+time*.3;
        vec2 xy=vec2(cos(a),sin(a))*(.19+.55*fract(i*.184))+.23*sin(vec2(3.,5.)*p+time*.39);
        // A short plume and a few large bubbles at the waterline.
        if(i<20.) p=1.-.38*(1.-p)/h;
        vec3 v=vec3(xy.x,p*(h+.18),xy.y);
        vec4 eye=modelViewMatrix*vec4(v,1.);
        float d=length(eye.xyz);
        fade=(1.-smoothstep(19.,43.,d))*(.57+.39*sin(i+time*2.))*smoothstep(.0,.08,p);
        #ifdef DIVE
          shape=vec3(fract(i*.73),sin(a+time*3.),cos(i+time*4.3));
          float path=exp(-(.068+.16*silt)*d)*(1.-smoothstep(7.,mix(19.,10.,silt),d));
          float surface=1.-smoothstep(.44,.98,p);
          bool gold=tint.r>.9;
          float scatter=gold ? .99 : .55+.45*fract(i*.72);
          fade=sqrt(fade)*scatter*path*surface*(.16+.67*day)*(1.-(gold ? .09 : .35)*cloud);
        #endif
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((i<20.?108.:37.+41.*fract(i*.72))/d,2.,22.);
      }`,
    fragmentShader: `
      uniform vec3 tint;
      varying float fade;
      void main(){
        float r=length(gl_PointCoord*2.-1.);
        float glint=length(gl_PointCoord-vec2(.34,.29));
        float rim=exp(-pow(abs(r-.7)*8.,2.));
        float a=.09*exp(-r*r*6.)+rim*(.13+.4*gl_PointCoord.y)+1.3*exp(-glint*12.);
        gl_FragColor=vec4(tint,fade*a);
      }`,
  })
  const points = new T.Points(g, m)
  points.frustumCulled = false
  return points
}

export function relics(scene, library, maps, sky) {
  const crust = patina(maps.lichen, 0.49)
  const quartz = patina(maps.lichen, 1)
  const glow = new T.MeshPhongMaterial({
    vertexColors: true, side: T.DoubleSide, shininess: 22, specular: 0x88ccdd,
  })
  glow.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight=diffuseColor.rgb*.19+outgoingLight*.55;
      float rim=1.-abs(dot(normal,normalize(vViewPosition)));
      outgoingLight+=vec3(.26,.37,.5)*pow(max(0.,rim),3.);
      #include <opaque_fragment>`)
  }
  const finishes = {
    ...relicFinishes(maps), ...shipFinishes(maps), Glimmer: glow,
    RootBark: rootBark(maps), Fungus: new T.MeshBasicMaterial({ vertexColors: true }),
    GneissRock: gneiss(maps.lichen), Prism: prism(maps.lichen),
  }
  const grottoRock = gneiss(maps.lichen, true)
  const ice = icefall(maps.lichen)
  const chest = library.getObjectByName('Treasure'), lid = library.getObjectByName('Lid')
  library.getObjectByName('Wreck').add(chest)
  chest.position.set(1.5, 2.5, -0.8)
  chest.rotation.y = Math.PI / 2
  chest.add(lid)
  lid.position.set(0, 0.59, -0.42)
  const boxes = []
  const finds = sites.map(([name, x, z, angle]) => {
    const ship = name === 'Wreck', cave = grottos.some(g => g[2] === name)
    const model = library.getObjectByName(name)
    const item = ship ? model : model.clone()
    const burial = { Wreck: 0.71, Sled: 0.071, Bronco: 0.28, Quad: 0.17 }
    const y = height(x, z) - (burial[name] ?? 0)
    item.position.set(x, y, z)
    item.rotation.y = angle
    if (ship) item.rotation.set(0.051, 0, -0.195)
    if (!ship && !cave) {
      const dx = height(x + 1, z) - height(x - 1, z)
      const dz = height(x, z + 1) - height(x, z - 1)
      item.rotateOnWorldAxis(new T.Vector3(1, 0, 0), -dz / 2)
      item.rotateOnWorldAxis(new T.Vector3(0, 0, 1), dx / 2)
    }
    item.traverse(m => {
      if (!m.isMesh) return
      const finish = m.material.name
      if (name === 'Grotto' && finish === 'GneissRock') m.material = grottoRock
      else if (name === 'Icefall' && finish === 'Prism') m.material = ice
      else m.material = finishes[finish] ?? (cave ? quartz : crust)
      m.receiveShadow = m.castShadow = !m.material.transparent
    })
    const bubbles = trail(-y - 1, ship, sky.survey.time)
    bubbles.position.set(x + (ship ? 3.85 : 0), y + 1, z + (cave ? 4.7 : 0))
    const plume = diveTrail(sky.submerged, bubbles)
    scene.add(item, bubbles)
    // Coarse collision volumes keep Lincoln off solid decks, roofs and rock.
    // The chart, sounding, lure and residents still use the original bed.
    const solid = (u, v, w, d, top, bottom = -2) => boxes.push(new T.Box3(
      new T.Vector3(x + u - w, y + bottom, z + v - d),
      new T.Vector3(x + u + w, y + top, z + v + d)))
    if (cave) {
      for (const s of [-1, 1]) solid(s * 4.1, 0, 2.55, 4.26, 4.86)
      solid(0, 0, 4.6, 3.04, 5.55, 3.66)
    } else if (ship) {
      solid(0.43, 0, 2.59, 6.49, 2.86)
      solid(0.48, 5, 2.13, 1.56, 4.93)
      solid(2.04, -1, 0.5, 0.71, 3.62)
    } else boxes.push(new T.Box3().setFromObject(item))
    // Half-extents and sediment pattern ID for the ground shader.
    const footprint = { Sled: [0.66, 1.62, 1], Quad: [0.77, 1.19, 2],
      Bronco: [1.22, 2.38, 3], Wreck: [2.81, 7.47, 4] }[name]
    return { item, bubbles, plume, x, z, angle, footprint, cave }
  })
  // Check the footprint at placement, without rerolling the rest of
  // a seeded patch or changing the habitat used by the fishing simulation.
  const vehicles = finds.filter(({ item, cave }) => !cave && item.name !== 'Wreck')
  const target = chest.localToWorld(new T.Vector3(0, 0.64, 0.28))
  sky.treasure.set(target.x, target.y, target.z, 0)
  let opened = false, progress = 0
  const ray = new T.Ray(), point = new T.Vector3()
  return {
    occupied(x, z, radius = 0) {
      for (const v of vehicles) {
        const dx = x - v.x, dz = z - v.z
        if (Math.abs(dx) > 4 + radius || Math.abs(dz) > 4 + radius) continue
        const c = Math.cos(v.angle), s = Math.sin(v.angle)
        if (Math.abs(dx * c - dz * s) < v.footprint[0] + 0.27 + radius &&
            Math.abs(dx * s + dz * c) < v.footprint[1] + 0.21 + radius) return true
      }
      return false
    },
    near(pos, swimmer) {
      return !opened && swimmer.depth > 0 && !swimmer.rising && pos.x > target.x &&
        Math.hypot(pos.x - target.x, pos.z - target.z, swimmer.depth + target.y) < 2.85
    },
    open(pos, swimmer) {
      if (!this.near(pos, swimmer)) return false
      opened = true
      return true
    },
    update(eye, dt) {
      if (opened && progress < 1) {
        progress = clamp(progress + dt / 0.84)
        lid.rotation.x = -1.95 * T.MathUtils.smoothstep(progress, 0, 1)
      }
      sky.treasure.w = progress
      let nearest = 50 ** 2
      for (const { item, bubbles, plume, x, z, angle, footprint, cave } of finds) {
        const distance = (eye.x - x) ** 2 + (eye.z - z) ** 2
        const nearby = distance < 50 ** 2
        if (!cave && distance < nearest) {
          nearest = distance
          sky.survey.shadeAt.value.set(x, z, Math.cos(angle), Math.sin(angle))
          sky.survey.shadeSize.value.set(...footprint)
        }
        if (nearby && cave) sky.grotto.copy(item.position)
        bubbles.visible = nearby && eye.y >= 0
        plume.visible = nearby && eye.y < 0
        item.visible = nearby && eye.y < 0
      }
    },
    blocked(p, depth) {
      return boxes.some(({ min, max }) => -depth < max.y + 0.85 && -depth > min.y - 0.65 &&
        p.x > min.x - 0.39 && p.x < max.x + 0.39 && p.z > min.z - 0.39 && p.z < max.z + 0.39)
    },
    constrain(pos, swimmer, oldDepth, dt) {
      // An empty breath under a lintel carries the swimmer to the nearest
      // open end before ascent. Normal travel can pass through either way.
      for (const { min, max } of boxes) {
        if (pos.x <= min.x - 0.39 || pos.x >= max.x + 0.39 ||
            pos.z <= min.z - 0.39 || pos.z >= max.z + 0.39) continue
        if (-oldDepth <= min.y - 0.65 + 1e-6) {
          swimmer.depth = Math.max(swimmer.depth, 0.65 - min.y)
          if (swimmer.rising) pos.z += (pos.z >= (min.z + max.z) / 2 ? 1 : -1) * dt * 3.6
        } else swimmer.depth = Math.min(swimmer.depth, -max.y - 0.85)
      }
    },
    obscured(pos, y, eye) {
      ray.origin.set(pos.x, y, pos.z)
      ray.direction.subVectors(eye, ray.origin).normalize()
      return boxes.some(box => ray.intersectBox(box, point) &&
        ray.origin.distanceToSquared(point) < ray.origin.distanceToSquared(eye))
    },
  }
}
