import * as T from 'three'
import { docks, offset } from './lake.js'

// A half-metre texel covers everything from the north launch to the
// southern beach. Neutral is 128, lighter texels are trodden routes,
// darker ones are contact shadows. Also used to keep the trails clear.
export function groundMarks(entries, grade) {
  const steps = [],
    paths = []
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
  function worn(x, z) {
    const i = Math.round(pixel(x)),
      j = Math.round(pixel(z))
    return i >= 0 && j >= 0 && i < size && j < size && data[j * size + i] > 154
  }
  return { map, worn, stamp, steps, paths }
}

// World-scale materials keep their grain across both terrain resolutions.
// Use a second, rotated sample at a different scale to break tile landmarks.
const layers = `
uniform vec3 grotto;
uniform vec4 shadeAt;
uniform vec2 shadeSize;
uniform sampler2D turf, duff, wash, sand, pavement, lichen, marks;
uniform sampler2D turfNormal, duffNormal, washNormal, sandNormal;
uniform float dormant, rain;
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
  float border=sandCover+.92*fringe+.76*(patchiness-.5);
  float beach=smoothstep(.21,.65,mix(sandCover,border,4.*sandCover*(1.-sandCover)));
  float road=smoothstep(.22,.78,habitat.z+fringe*.29);
  vec3 dry=mix(vec3(.87,1.5,.71),vec3(1.17,1.07,.88),dormant);
  float mown=(1.-woods)*(1.-crag)*smoothstep(.35,.96,site.y);
  float swath=.5+.5*sin(st.x*1.97+st.y*1.16+1.83*broad);
  float meadow=smoothstep(.25,.78,broad+.46*(patchiness-.5)+.21*fringe);
  vec3 groundColor=lawn*dry*mix(vec3(.63,.74,.71),vec3(1.74,1.45,1.17),meadow);
  groundColor*=1.+mown*.116*(swath-.5);
  groundColor=mix(groundColor,gravel*.78,smoothstep(.66,.95,patchiness+.36*(broad-.5)+.25*fringe)*.59);
  vec3 fallen=mix(floorColor,gravel,.38)*mix(vec3(.53,.68,.51),vec3(.57,.56,.58),dormant);
  groundColor=mix(groundColor,fallen,woods);
  // Fine thatch and wind-blown duff below the taller grass.
  vec3 bits=texture2D(duff,st*.93).rgb;
  float groundNear=1.-smoothstep(3.,14.,length(vViewPosition));
  groundColor*=mix(vec3(1.),.57+2.5*texture2D(turf,st*1.3).rgb,groundNear*.65);
  float litter=groundNear*smoothstep(.49,.83,patchiness+.35*woods+fringe*.48);
  groundColor=mix(groundColor,bits*vec3(.72,.78,.64),litter*.66);
  vec3 weights=pow(abs(normal*mat3(viewMatrix)),vec3(4.));
  weights/=max(.001,weights.x+weights.y+weights.z);
  vec3 outcrop=texture2D(lichen,st*.22).rgb*weights.y+
    texture2D(lichen,site.xy*.22).rgb*weights.z+texture2D(lichen,site.zy*.22).rgb*weights.x;
  groundColor=mix(groundColor,mix(gravel*.69,outcrop*2.24,.68),crag);
  float shore=1.-smoothstep(.13,.92,site.y+.27*fringe+.27*(patchiness-.5));
  groundColor=mix(groundColor,gravel,shore);
  vec3 grains=texture2D(sand,st*.62).rgb*vec3(1.24,1.1,.94);
  grains*=.67+texture2D(sand,st*1.53).r*.74;
  grains=mix(grains,gravel,.13+.52*smoothstep(.43,.84,patchiness+.94*fringe));
  float ripples=sin(st.x*12.+st.y*19.+11.*uneven(st*.73)+4.*patchiness);
  ripples*=smoothstep(.17,.74,patchiness+.69*fringe)*(.34+.66*broad);
  grains*=1.+.055*ripples*(1.-smoothstep(.07,.52,site.y));
  float debris=1.-smoothstep(.02,.17,site.y+fringe*.06+patchiness*.065);
  groundColor=mix(groundColor,mix(grains,gravel,.69*debris),beach);
  groundColor*=1.-.23*beach*(1.-smoothstep(.14,.29,site.y+.032*ripples+.13*fringe));
  float path=smoothstep(.018,.30,tracks+.14*fringe+.11*(patchiness-.5));
  groundColor=mix(groundColor,mix(grains*.83,gravel,.64),path*.92);
  float fine=texture2D(wash,st*1.29).r;
  groundColor*=1.+groundNear*(.41*path+.11*mown)*(clamp(fine*5.,.4,2.)-1.);
  vec3 tar=texture2D(pavement,st/5.).rgb;
  groundColor=mix(groundColor,tar*.93+gravel*.22,road);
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
  groundColor*=habitat.w*mix(.72,1.21,patchiness)*(1.+min(0.,tracks)*1.36)*(1.-.28*wet-.19*rain);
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
  slopes=mix(slopes,texture2D(sandNormal,st*.62).rg-.5,beach);
  slopes=mix(slopes,stones,max(path,road*.24));
  slopes+=groundNear*(1.-max(max(beach,road),shore))*.54*(texture2D(turfNormal,st*1.3).rg-.5);
  float relief=dot(groundColor,vec3(.25,.6,.15));
  vec3 dx=dFdx(-vViewPosition), dz=dFdy(-vViewPosition);
  vec3 rx=cross(dz,normal), rz=cross(normal,dx);
  float det=dot(dx,rx);
  vec3 grad=rx*dFdx(relief)+rz*dFdy(relief);
  float amount=mix(.026,.056,crag+shore*.4)*(1.-smoothstep(4.,16.,length(vViewPosition)));
  normal=normalize(normal-sign(det)*grad*amount/max(abs(det),1.e-7));
  vec3 grit=mat3(viewMatrix)*vec3(slopes.x,0.,slopes.y);
  float close=1.-smoothstep(7.,32.,length(vViewPosition));
  normal=normalize(normal+grit*2.75*close*smoothstep(-.1,.12,site.y));
  groundColor*=1.-.35*length(slopes)*close;
  if(cameraPosition.y<0. && site.y<0.){
    vec3 silt=mix(grains,gravel,.19+.29*patchiness)*vec3(.45,.61,.51);
    // Soft bed contact under the nearest find, including over sloping silt.
    vec2 p=site.xz-shadeAt.xy;
    vec2 box=vec2(dot(p,vec2(shadeAt.z,-shadeAt.w)),dot(p,shadeAt.wz))/shadeSize;
    float shade=1.-smoothstep(.54,1.38,length(box));
    shade+=1.-smoothstep(3.5,6.1,length(site.xz-grotto.xz));
    diffuseColor.rgb=silt*(.75+.38*broad+.14*ripples)*(1.-.71*shade);
  }
  diffuseColor.rgb=mix(diffuseColor.rgb,groundColor,(1.-farBank)*smoothstep(-.18,.01,site.y));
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
  ])
    shader.uniforms[key] = { value: maps[key] }
  shader.uniforms.dormant = { value: winter ? 1 : 0 }
  shader.vertexShader =
    'attribute vec4 cover; varying vec4 habitat;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nhabitat=cover;',
    )
  shader.fragmentShader =
    layers + shader.fragmentShader.replace('#include <normal_fragment_maps>', shading)
}
