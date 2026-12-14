import * as T from 'three'
import { patches } from './access.js'
import { docks, offset, height, clamp } from './lake.js'

// Match the two terrain resolutions, including the shared coarse boundary.
export function grade(x, z, patch = patches.find(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d)) {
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
uniform vec3 grotto, bedLight;
uniform vec4 shadeAt;
uniform vec3 shadeSize;
uniform vec2 shadeOrigin;
uniform sampler2D bedShade;
uniform sampler2D turf, duff, wash, sand, pavement, lichen, marks;
uniform sampler2D turfNormal, duffNormal, washNormal, sandNormal;
uniform float dormant, rain;
varying vec4 habitat;
vec3 drifts(sampler2D albedo, vec2 st, float k) {
  return mix(texture2D(albedo,st).rgb,texture2D(albedo,mat2(.51,.67,-.67,.51)*st+.37).rgb,k);
}
// Sub-centimetre grains and chips of shale in the wash at stone feet.
// Keep the footprints within their cells and fade below pixel size.
vec3 chips(vec3 bed,vec2 p,float cover,bool shale){
  vec3 r=fract(vec3(floor(p).xyx)*vec3(.1031,.11369,.13787));
  r+=dot(r,r.yzx+19.19);
  r=fract((r.xxy+r.yzz)*r.zyx);
  vec2 q=fract(p)-.5-(r.xy-.5)*.32;
  float c=cos(r.y*6.28),s=sin(r.y*6.28);
  q=mat2(c,s,-s,c)*q;
  q.y*=1.14+r.x*1.19;
  float radius=.074+.24*r.z;
  float d=max(length(q),abs(.94*q.x-.65*q.y));
  if(shale){
    q.y*=.56+.74*r.z;
    vec2 corner=vec2(q.x-.29*q.y,q.y+.17*q.x);
    d=max(max(abs(corner.x),abs(corner.y)),abs(.68*q.x-.91*q.y));
    d=max(d,(2.4*r.x-.91)*corner.x+1.44*corner.y);
    d=max(d,-1.15*corner.x-r.z*1.32*corner.y);
    if(r.x>.53)d=max(d,.231-abs(q.x-.09)-1.84*corner.y);
    radius=min(.319,.071+.36*r.z*r.z+.087*r.x);
  }
  float aa=clamp(length(fwidth(p))*.45,.018,.32);
  float visible=cover*(1.-smoothstep(.12,.32,aa));
  float mark=1.-smoothstep(radius-aa,radius+aa,d);
  float pocket=1.-smoothstep(radius,radius+.13,d);
  vec3 piece=mix(vec3(.049,.039,.022),vec3(.298,.254,.191),r.x);
  if(shale){
    float north=(q.x*s+q.y*c)/radius;
    float lip=smoothstep(radius-.09,radius,d);
    piece*=vec3(1.13,.74,.48)*clamp(.76-.93*north,.17,1.8);
    piece+=vec3(.32,.172,.065)*lip*clamp(-north,.0,1.);
    pocket=1.-smoothstep(radius-.034,radius+.091,d);
  }else piece*=clamp(.81+(q.y*.59-q.x*.24)/radius,.28,1.31);
  return mix(bed*(1.-visible*.71*pocket),piece,visible*mark);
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
  float border=habitat.y+.92*fringe+.76*(patchiness-.5);
  float beach=smoothstep(.21,.65,mix(habitat.y,border,4.*habitat.y*(1.-habitat.y)));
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
    float sandBank=1.-smoothstep(295.,780.,site.z);
    float shoreGrain=texture2D(lichen,st*3.89).r;
    float pits=texture2D(lichen,st*1.91+.31).g;
    float eddy=texture2D(lichen,st*.093+vec2(.018,-.041)*patchiness,1.9).g;
    float fineSilt=texture2D(lichen,rot*st*.32,1.4).g;
    float driftPatch=.39*uneven(st*1.39+1.63*broad)+1.28*eddy+.61*fineSilt;
    vec3 chaff=texture2D(duff,st*.74).rgb;
    vec3 cobbles=texture2D(wash,st*1.29).rgb;
    vec3 silt=vec3(0.);
    if(sandBank<1.){
      float settling=.96*driftPatch+.43*fringe+1.31*pits+.25*fine;
      float organic=smoothstep(.36,.66,settling);
      vec3 clay=vec3(.296,.167,.071)*clamp(.52+3.2*shoreGrain+1.75*pits,.38,1.51);
      vec3 leafMould=chaff*vec3(.42,.27,.13)*clamp(.33+5.22*shoreGrain,.33,1.64);
      float scarp=texture2D(lichen,st*.19+.034*patchiness,3.).g;
      float shelf=smoothstep(.044,.161,scarp+.016*patchiness+.19*fineSilt);
      float edge=smoothstep(.075,.149,scarp+.21*fineSilt);
      clay*=.74+.42*shelf-.21*edge;
      silt=mix(clay,leafMould,organic*(.81-.25*rain));
      silt=mix(silt,cobbles*vec3(.94,.76,.39),smoothstep(.46,.72,patchiness+.77*fringe-.18*broad));
      // Crumbs accumulate in shallow, winding runnels between patches.
      float troughs=st.x*1.47+st.y*4.53+2.52*uneven(st*1.76)+.57*uneven(st*6.5)+1.64*(broad-.5)*uneven(st*.79);
      float channel=abs(sin(troughs))-.17+.56*pits+.71*(patchiness-.5)+.39*(shelf-.36);
      float runnel=smoothstep(.55,.84,channel);
      silt=mix(silt,clay, .43*(1.-runnel));
      silt=mix(silt,leafMould,.49*runnel);
      silt=chips(silt,st*8.9,.012+.92*runnel,true);
      silt=chips(silt,rot*st*21.4,.022+.061*organic+.82*runnel,true);
      float crumbs=texture2D(lichen,st*2.41).g;
      float pocks=smoothstep(.038,.109,crumbs)*smoothstep(.061,.162,pits);
      silt*=.69+.63*clamp(4.1*crumbs,.0,1.)+.34*pocks;
      vec3 clods=rx*dFdx(pocks)+rz*dFdy(pocks);
      normal=normalize(normal-sign(det)*clods*.009*close*(1.-sandBank)/max(abs(det),1.e-7));
      silt*=.55+.77*broad+.095*sin(st.x*7.+st.y*14.+8.*patchiness+3.*uneven(st*2.31));
      vec2 mound=(texture2D(duffNormal,st*.84).rg-.5)*.45+.77*stones;
      vec3 bankGrad=rx*dFdx(shelf)+rz*dFdy(shelf);
      normal=normalize(normal-sign(det)*bankGrad*.038*mix(.43,1.,organic)*close*(1.-sandBank)/max(abs(det),1.e-7));
      mound*=close*(1.-sandBank);
      normal=normalize(normal+mat3(viewMatrix)*vec3(mound.x,0.,mound.y));
    }
    // Soft bed contact under the nearest find, including over sloping silt.
    vec2 p=site.xz-shadeAt.xy;
    vec2 box=vec2(dot(p,vec2(shadeAt.z,-shadeAt.w)),dot(p,shadeAt.wz))/shadeSize.xy;
    float shade=1.-smoothstep(.54,1.38,length(box));
    // A sled rests on two thin runners and a central track.
    if(shadeSize.z==1.){
      float ski=length(vec2((abs(box.x)-.74)*6.,(box.y+.45)*2.));
      float track=length(vec2(box.x*2.4,(box.y-.36)*1.84));
      float edge=min(ski,track)+.39*(fine-.11);
      silt=mix(silt,gravel*vec3(.68,.47,.24),.79*(1.-smoothstep(.76,1.6,edge)));
      shade=.47*shade+1.03*(1.-smoothstep(.64,1.35,edge));
    }
    if(shadeSize.z==2. || shadeSize.z==3.){
      bool quad=shadeSize.z==2.;
      vec2 wheel=abs(box*shadeSize.xy)-(quad ? vec2(.467,.621) : vec2(.79,1.15));
      float edge=length(wheel/(quad ? vec2(.347,.454) : vec2(.39,.62)))+1.24*(fine-.14);
      if(quad){
        // Light tread impressions merge across the narrow wheelbase.
        float packed=1.-smoothstep(.51,1.65,edge);
        silt=mix(silt,gravel*vec3(.39,.51,.42),.55*packed);
        shade=max(.9*shade,1.14*packed+.22*shade);
      }else{
        float scour=1.-smoothstep(.69,1.55,edge);
        silt=mix(silt,gravel*vec3(.89,.66,.36)*clamp(8.*fine,.3,2.3),scour);
        float lip=smoothstep(.76,1.03,edge)*(1.-smoothstep(1.04,1.39,edge));
        shade=max(shade,1.33*(1.-smoothstep(.66,1.21,edge))+.16*scour)-.38*lip;
      }
    }
    if(shadeSize.z==4.){
      // The hull lists to starboard. Sand washes around the tapered bow.
      float beam=1.-.66*pow(max(0.,-box.y),2.);
      float edge=max(abs(box.x-.056)/beam,abs(box.y))+.34*(fine-.13);
      float berm=1.-smoothstep(.54,1.21,edge);
      silt=mix(silt,gravel*vec3(.46,.49,.28)*clamp(fine*6.,.42,1.65),berm);
      shade=max(shade,1.33*(1.-smoothstep(.56,1.04,edge)));
    }
    vec2 passage=abs(site.xz-grotto.xz);
    shade+=1.-smoothstep(3.5,6.1,length(passage));
    if(grotto.x < 0. && passage.x<7.){
      float foot=smoothstep(.14,1.95,passage.x+1.23*fine)*(1.-smoothstep(5.,7.,length(passage)));
      silt=mix(silt,gravel*vec3(.39,.42,.31)*clamp(7.7*fine,.35,2.16),.92*foot);
      shade=max(shade,foot*1.21);
    }
    vec2 offset=site.xz-shadeOrigin;
    vec2 uv=offset/32.+.5;
    float stone=texture2D(bedShade,uv).r;
    float castShade=texture2D(bedShade,uv+bedLight.xz*(.067/32.)).r;
    float fade=1.-smoothstep(8.,11.9,distance(site.xz,cameraPosition.xz));
    shade=max(shade,fade*max(1.22*stone,1.18*castShade*castShade*smoothstep(.04,.46,bedLight.y)));
    // Give the same silt a low broken shoulder where stems and litter
    // disturb it. The relief follows the contact texture on the bed.
    float collar=fade*stone;
    float lip=fade*smoothstep(.08,.82,stone+.67*pits)*(.67+3.41*shoreGrain);
    vec3 rise=rx*dFdx(lip)+rz*dFdy(lip);
    normal=normalize(normal-sign(det)*rise*.005*(1.-sandBank)/max(abs(det),1.e-7));
    silt*=1.+lip*.59;
    silt=mix(silt,cobbles*vec3(.46,.29,.17)*clamp(fine*7.,.22,1.66),
      smoothstep(.055,.78,collar)*.36);
    vec3 sandbar=vec3(0.);
    if(sandBank>0.){
      float curl=1.74*uneven(st*.87)+.32*sin(st.x*3.66+st.y*2.84);
      float waves=st.x*9.8+st.y*17.31+curl*4.9+4.91*patchiness+.85*sin(st.x*2.14+st.y*4.18);
      float furrow=sin(waves)+.27*sin(2.*waves+.9);
      float ridge=(.14+.81*smoothstep(.24,.61,driftPatch+.12*fringe))*(.66+.46*broad);
      vec2 bank=vec2(.0035,.0035);
      float rim=texture2D(bedShade,uv+bank).r+texture2D(bedShade,uv-bank).r+
        texture2D(bedShade,uv+vec2(-bank.x,bank.y)).r+texture2D(bedShade,uv+vec2(bank.x,-bank.y)).r;
      float drift=smoothstep(.43,.85,driftPatch+.15*fringe+.27*rim*fade+.047*sin(waves)+.43*pits);
      vec3 coarse=mix(cobbles,chaff,.32*smoothstep(.39,.71,fringe+broad*.54));
      vec2 driftUV=st*.82+vec2(.113,.082)*vec2(driftPatch,curl);
      vec3 clean=texture2D(sand,driftUV).rgb;
      sandbar=clean*vec3(.92,.66,.46)*clamp(.51+4.21*shoreGrain+.89*pits,.38,1.58);
      sandbar=mix(sandbar,coarse*vec3(.88,.82,.58)*clamp(.14+6.4*pits,.24,1.62),drift*.93);
      sandbar*=.72+.43*broad+.39*ridge*furrow;
      float apron=smoothstep(.19,.78,drift+.34*rim*fade+.34*stone);
      sandbar=chips(sandbar,st*12.7,apron,false);
      sandbar=chips(sandbar,rot*st*36.,.25+.75*apron,false);
      vec2 rippleSlope=vec2(.36,.68)*ridge*cos(waves)*.64;
      vec2 fineSlope=mix(texture2D(sandNormal,driftUV).rg-.5,stones,drift);
      vec2 tilt=(rippleSlope+.55*fineSlope)*close*sandBank;
      normal=normalize(normal+mat3(viewMatrix)*vec3(tilt.x,0.,tilt.y));
    }
    diffuseColor.rgb=mix(silt,sandbar,sandBank)*(1.-.71*min(shade,1.38));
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
      .replace('#include <dithering_fragment>', `
        #include <dithering_fragment>
        if(cameraPosition.y<0. && site.y<0.){
          // Pass the actual direct contribution to the underwater caustics.
          float lit=reflectedLight.directDiffuse.g/max(.0001,diffuseColor.g);
          gl_FragColor.a=.82+.14*smoothstep(.16,.65,lit);
        }`)
}
