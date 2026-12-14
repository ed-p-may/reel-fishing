import * as T from 'three'
import { hillFog } from './hills.js'

// A two-metre sample stores distance to the nearest road centreline.
// Interpolating distance keeps the six-metre drives continuous across
// bends, junctions and changes in the resolution of the terrain.
export function streetMap(paths) {
  const bounds = new T.Box2()
  const v = new T.Vector2()
  for (const path of paths)
    for (const [x, z] of path) bounds.expandByPoint(v.set(x, z))
  if (bounds.isEmpty()) bounds.expandByPoint(v.set(0, 0))
  bounds.expandByScalar(10)
  const { x: left, y: north } = bounds.min
  const span = bounds.getSize(v)
  const w = Math.ceil(span.x / 2), h = Math.ceil(span.y / 2)
  const pixels = new Uint8Array(w * h)
  for (const path of paths) {
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1], [X, Z] = path[i]
      const dx = X - x, dz = Z - z
      const length2 = dx * dx + dz * dz
      if (!length2) continue
      const start = Math.floor((Math.min(x, X) - left - 6) / 2)
      const end = Math.ceil((Math.max(x, X) - left + 6) / 2)
      const top = Math.floor((Math.min(z, Z) - north - 6) / 2)
      const bottom = Math.ceil((Math.max(z, Z) - north + 6) / 2)
      for (let j = top; j < bottom; j++) {
        for (let k = start; k < end; k++) {
          const a = left + 2 * k + 1 - x, b = north + 2 * j + 1 - z
          const t = T.MathUtils.clamp((a * dx + b * dz) / length2, 0, 1)
          const d = Math.hypot(a - dx * t, b - dz * t)
          const index = j * w + k
          pixels[index] = Math.max(pixels[index], Math.round(255 * (1 - d / 6)))
        }
      }
    }
  }
  const map = new T.DataTexture(pixels, w, h, T.RedFormat)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  // Match the GPU's bilinear sample at texel centres for the understory.
  function margin(x, z) {
    const u = (x - left) / 2 - 0.5, v = (z - north) / 2 - 0.5
    const a = Math.floor(u), b = Math.floor(v)
    if (a < 0 || a >= w - 1 || b < 0 || b >= h - 1) return -3
    const i = b * w + a
    const row = (k) => T.MathUtils.lerp(pixels[k], pixels[k + 1], u - a)
    return T.MathUtils.lerp(row(i), row(i + w), v - b) / 42.5 - 3
  }
  const paved = (x, z, shoulder = 0) => margin(x, z) >= -shoulder
  return { map, frame: new T.Vector4(left, north, 1 / (2 * w), 1 / (2 * h)), paved }
}

export const streetLayer = `
uniform sampler2D streets;
uniform vec4 roadGrid;
float roadMargin(vec2 location) {
  return texture2D(streets,(location-roadGrid.xy)*roadGrid.zw).r*6.-3.;
}
`

// Use the same finish on the last few rows of the survey and the first
// distant triangles. Explicit gradients keep the transition mip-safe.
export const hillLayer = `
uniform sampler2D hillShade;
vec4 hillSurface(vec2 p,vec2 sx,vec2 sz,float light,float margin,float aa,float eye,vec2 skyDir){
  float range=max(abs(p.x),abs(p.y));
  float distant=smoothstep(1600.,2240.,range);
  float field=sin(p.x/49.+p.y/63.)*cos(p.y/47.)+.56*sin(p.y/18.-p.x/31.);
  vec3 coarse=textureGrad(turf,p/108.,sx/108.,sz/108.).rgb;
  vec3 sward=textureGrad(turf,p*.32,sx*.32,sz*.32).rgb;
  vec3 earth=textureGrad(wash,p*.041,sx*.041,sz*.041).rgb;
  float grain=clamp(.72+1.7*(earth.r-.12)+2.*(coarse.g-.18),.41,1.26);
  float shade=smoothstep(.24,1.27,field+.38*(1.-light)+1.72*(coarse.g-.19)+.6*distant);
  vec3 green=mix(vec3(.92,1.25,.69),vec3(1.03,1.03,1.01),dormant);
  vec3 meadow=mix(sward*green,coarse*green,.36)*grain;
  vec3 woods=mix(vec3(.051,.081,.038),vec3(.082,.063,.049),dormant);
  float swath=sin(p.x*.71+p.y*.36+16.*coarse.r+8.*earth.r);
  meadow*=.86+1.5*(earth.g-.16)+.34*sin(p.y*.074+3.14*coarse.r)*cos(p.x*.049+3.*earth.g)+.067*swath*(1.-smoothstep(75.,240.,eye));
  float knots=textureGrad(wash,p*.005,sx*.005,sz*.005).g;
  float crown=clamp(.61+2.48*(coarse.g-.14)+1.91*(knots-.15),.43,1.57);
  float edge=smoothstep(-.21,.16,sin(p.x*.017+p.y*.028+coarse.r*.69)+2.5*(earth.g-.18));
  float straw=smoothstep(.2,.35,earth.r+.41*(coarse.g-.16)+.15*field);
  meadow*=mix(vec3(1.,.98,.81),vec3(.66,.84,.68),edge)*mix(vec3(1.),vec3(1.52,1.16,.98),straw);
  vec3 color=mix(meadow,woods*grain,.76*shade*smoothstep(1510.,1660.,range));
  color=mix(color,woods*crown,dormant*smoothstep(1570.,1760.,range)*.78);
  color=mix(color,woods*vec3(.93,1.08,1.12)*crown,distant);
  float road=smoothstep(-aa,aa,margin);
  vec3 tar=textureGrad(pavement,p*.2+earth.rg*.49,sx*.2,sz*.2).rgb;
  float wheel=1.-smoothstep(.09,.49,abs(margin-.81+.45*(coarse.g-.18)));
  float split=1.-smoothstep(.01,.05+.66*aa,abs(margin-1.05+.66*(earth.g-.17)));
  vec3 lane=mix(tar*.51+earth*.34,vec3(.115,.106,.094),smoothstep(94.,218.,eye));
  lane*=1.-.28*wheel-.45*split*.045/(.045+aa);
  color=mix(color,earth*.76,smoothstep(-.92,.03,margin+.47*(earth.r-.18))*.86);
  float cool=textureGrad(hillShade,p/6400.+.5,sx/6400.,sz/6400.).r;
  float shadow=textureGrad(hillShade,(p+skyDir*11.)/6400.+.5,sx/6400.,sz/6400.).r;
  float shelter=1.-(.64*cool+.19*shadow*(1.-rain))*(1.-.87*smoothstep(1575.,1880.,range));
  float gloss=road*(1.-smoothstep(96.,264.,eye))*(.014+.34*rain)*(.3+.32*wheel+1.04*earth.g+.53*knots);
  return vec4(mix(color*clamp(light,.75,1.22),lane,road)*(1.-rain*.38)*shelter,gloss*shelter);
}
`

// Continue the roads on the outer hills beyond the survey grid.
export function distantRoads(material, maps, winter, survey) {
  const { streets } = maps
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rain = survey.rain
    shader.uniforms.day = survey.day
    shader.uniforms.hillShade = { value: maps.hillShade }
    shader.uniforms.dormant = { value: winter ? 1 : 0 }
    for (const key of ['turf', 'wash', 'pavement']) shader.uniforms[key] = { value: maps[key] }
    shader.uniforms.streets = { value: streets.map }
    shader.uniforms.roadGrid = { value: streets.frame }
    shader.vertexShader = 'varying vec2 location;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nlocation=position.xz;',
    ).replace('#include <fog_vertex>', 'float outerRange=max(abs(position.x),abs(position.z));\n' + hillFog)
    shader.fragmentShader = streetLayer + 'uniform float rain, dormant, day; uniform sampler2D turf, wash, pavement; varying vec2 location;\n' +
      hillLayer + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      float edge=roadMargin(location);
      float aa=clamp(.5*fwidth(edge),.021,.43);
      vec4 hill=hillSurface(location,dFdx(location),dFdy(location),diffuseColor.r,edge,aa,length(vViewPosition),(directionalLights[0].direction*mat3(viewMatrix)).xz);
      diffuseColor.rgb=hill.rgb;`,
    ).replace(
      '#include <opaque_fragment>', `
      outgoingLight+=vec3(.19,.23,.28)*hill.a*(.14+.86*day);
      vec3 sun=directionalLights[0].direction;
      float low=1.-smoothstep(.12,.36,dot(sun,viewMatrix[1].xyz));
      float glow=pow(max(0.,dot(-normalize(vViewPosition),sun)),14.)*low;
      outgoingLight+=vec3(.028,.017,.008)*directionalLights[0].color*glow*
        smoothstep(1560.,1990.,max(abs(location.x),abs(location.y)))*(1.-rain);
      #include <opaque_fragment>`,
    )
  }
}
