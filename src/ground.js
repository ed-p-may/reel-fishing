import * as T from 'three'
import { walkRuns } from './pier-walk.js'
import { hillLayer, streetLayer } from './streets.js'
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
const layers = streetLayer + `
uniform vec3 grotto;
uniform vec4 shadeAt, launch, walk[3];
uniform vec2 shadeSize;
uniform sampler2D turf, duff, wash, sand, pavement, lichen, marks;
uniform sampler2D turfNormal, duffNormal, washNormal, sandNormal;
uniform float dormant, rain, day;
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
  float street=roadMargin(st);
  // Round the turns without extending the drive's paint onto the street.
  float drive=2.*habitat.z-1.;
  float flare=max(0.,1.-abs(drive-street)/3.)*smoothstep(-3.,-2.,min(drive,street));
  float edge=clamp(max(drive,street)+.46*flare*flare,-1.,1.);
  float streetPixel=max(fwidth(street),.001);
  float edgePixel=max(fwidth(edge),.001);
  float edgeWidth=clamp(.5*edgePixel,.021,.43);
  float verge=edge+.55*fringe+.35*(patchiness-.5);
  float road=smoothstep(-edgeWidth,edgeWidth,verge);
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
  // Store the expansion joints, striping and apron in the wearing surface.
  // Project along the launch axis, so they meet even on a crossfall.
  vec2 p=st-launch.xy;
  vec2 lane=vec2(dot(p,vec2(-launch.z,launch.w)),dot(p,launch.wz));
  float u=lane.x, r=lane.y;
  vec2 pixel=max(fwidth(lane),vec2(.001));
  vec2 sx=dFdx(st), sz=dFdy(st);
  float apron=0., sheen=0.;
  if(edge>-.91 && farBank<1.) {
    // Explicit gradients keep the mip level stable at the edge of this branch.
    vec2 distort=vec2(broad-.5,patchiness-.5);
    mat2 turn=mat2(.13,-.17,.17,.13);
    vec3 tar=textureGrad(pavement,st/5.+.029*distort,sx/5.,sz/5.).rgb;
    vec3 repairs=textureGrad(pavement,st*turn+.02*distort,sx*turn,sz*turn).rgb;
    // Carry the asphalt past the two turns. Blend across deep seams in
    // either sample so the same transverse break cannot repeat every 5 m.
    float throat=max(smoothstep(86.,121.,u),smoothstep(91.,111.,st.x));
    float connection=max(smoothstep(-2.9,-.34,street),throat*smoothstep(-1.,-.55,drive));
    vec3 aggregate=max(tar,repairs);
    tar=mix(tar,repairs,smoothstep(.43,.56,broad+.34*(patchiness-.5)+.24*fringe));
    tar=mix(tar,aggregate*.74+.055*gravel,connection);
    float chips=textureGrad(wash,st*3.4,sx*3.4,sz*3.4).r;
    float wear=clamp(.55+1.84*(fine-.2)+2.65*(chips-.2)+.26*(patchiness-.5),0.,1.);
    float shoulder=1.-smoothstep(.01,.21,edge+.35*fringe+.53*(chips-.17));
    float track=1.-smoothstep(.21,.63,abs(abs(abs(r)-2.76)-.84)+.33*(patchiness-.5));
    track*=1.-smoothstep(24.,62.,u);
    float line=0., rib=0.;
    float pit=smoothstep(.06,.29,chips*.69+fine*.31);
    float crust=smoothstep(.35,.67,patchiness+fringe*.83);
    float crack=1.-smoothstep(.022,.046,tar.r+.014*fringe);
    vec3 asphalt=tar*vec3(1.04,.99,.91)+gravel*(.15-.12*crack);
    asphalt*=1.+crack*(.23-.61*crack);
    asphalt+=gravel*.31*pit*crack*(1.-crack);
    if(u>-3. && u<176. && abs(r)<24. && habitat.z>0.) {
      asphalt*=1.-.14*track;
      float seam=u-3.12+.069*(pit-.5)+.118*(patchiness-.5);
      apron=road*(1.-smoothstep(-.42*pixel.x,.42*pixel.x,seam));
      normal=normalize(mix(normal,mat3(viewMatrix)*vec3(launch.z*.12,1.,-launch.w*.12),apron*.85));
      float groove=(fract((u+.012*fringe+.006*(pit-.42))/.169+.5)-.5)*.169;
      float joint=abs(fract((r+.03)/2.8+.5)-.5)*2.8;
      float cut=(1.-smoothstep(.008,.036+.42*pixel.y,joint))*.044/(.044+.42*pixel.y);
      float ridge=smoothstep(.019,.066,joint);
      // Filter each bevel at its own scale. Retain the fundamental
      // frequency of the grooves until a pitch spans only two pixels.
      float crisp=1.-smoothstep(.009,.046,pixel.x);
      float flank=1.-smoothstep(.006,.026,pixel.x);
      float worn=smoothstep(.27,.63,pit-.36*crust+.37*fringe+.21*(wear-.5));
      rib=(1.-smoothstep(.002,.032+.16*pixel.x,abs(groove)))*crisp*(1.-.43*worn*flank);
      rib*=ridge;
      float wave=(1.-crisp)*(1.-smoothstep(.052,.095,pixel.x))*ridge;
      float phase=6.2831853*groove/.169;
      float polish=mix(.63,1.,smoothstep(-.18,.19,site.y+.06*fringe));
      float bevel=(sin(121.*groove)*flank*rib*2.41+.17*wave*sin(phase))*polish;
      normal=normalize(normal+mat3(viewMatrix)*vec3(launch.z,0.,-launch.w)*bevel*apron*1.22);
      // Preserve the coverage of narrow cuts and paint when the
      // sampling footprint widens at a shallow viewing angle.
      vec3 slab=vec3(.174,.167,.149)*(.58+.85*wear)+.66*gravel;
      float silt=smoothstep(.14,.28,.31-site.y+.27*fringe+.23*(pit-.39)+.19*(broad-.5));
      slab=mix(slab,gravel*vec3(.89,.81,.65),.32*silt+.24*(1.-pit));
      slab*=1.-max((.29-.085*wear*pit-.1*rain)*rib+.062*(1.-crisp),.68*cut);
      // Pale top arris on the uphill lip. Lose it where traffic
      // has rounded the ridge or the bevel is smaller than a pixel.
      float rim=1.-smoothstep(.001,.014,abs(groove-.025));
      slab*=1.+.57*rim*flank*(1.-worn)*ridge;
      slab*=1.-.55*rain;
      slab*=1.-(.119-.049*rain)*wave*cos(phase)*polish;
      rib+=wave*(.19+.18*cos(phase));
      slab*=mix(vec3(.38,.44,.31),vec3(.93,.94,.89),1.-silt);
      slab*=.62+.38*smoothstep(.025,.22,site.y+.12*fringe+.085*(pit-.5));
      asphalt=mix(asphalt,slab,apron);
      float centre=1.-smoothstep(.044,.072+pixel.y*.46,abs(r)+.022*(chips-.2)+.026*smoothstep(.55,.8,pit+fringe));
      float stripe=1.-smoothstep(.055,.105+edgePixel*.38,abs(edge-.12)+.02*fringe);
      centre*=.116/(.116+.46*pixel.y);
      stripe*=.16/(.16+.38*edgePixel);
      line=max(centre*(1.-smoothstep(21.9,22.,u)),stripe*smoothstep(.45,.77,crust*wear)*(1.-smoothstep(165.,166.,u)));
      line*=(1.-apron)*mix(1.,.16*crust,shoulder);
      line*=mix(.24,.96,smoothstep(.18,.48,wear+.4*(pit-.63)));
      line*=mix(.43,1.,smoothstep(.13,.19,chips));
      float peel=smoothstep(.46,.69,fringe+.51*wear-.13*pit+.17*crust);
      line*=1.-smoothstep(.011,.051,abs(r))*peel;
      line*=1.-.39*smoothstep(9.,21.,u);
      line*=1.-.71*smoothstep(20.9,22.,u+.61*fringe);
      line*=smoothstep(-.09,.23,seam+.24*fringe+.48*(pit-.6));
      line*=1.-.84*smoothstep(.48,.73,fringe+.64*(1.-pit))*smoothstep(.013,.04,abs(r));
      asphalt=mix(asphalt,gravel*vec3(1.12,.97,.78),.61*pit*(1.-smoothstep(.05,.19,abs(seam)+.13*fringe)));
      float lip=1.-smoothstep(.009,.031+.42*pixel.x,abs(seam+.009*fringe));
      asphalt=mix(asphalt,vec3(.051,.04,.027),lip*(.94-.39*pit)*.04/(.04+.42*pixel.x));
    }
    asphalt=mix(asphalt,vec3(.71,.66,.55),line*.87);
    asphalt=mix(asphalt,gravel*vec3(.78,.69,.56),shoulder*crust*pit);
    float grazing=1.-abs(dot(normal,normalize(vViewPosition)));
    float film=smoothstep(.09,.86,.39*wear+.52*patchiness+.33*track);
    asphalt*=1.-.39*rain;
    float damp=max(rain,apron*smoothstep(.08,.31,.36-site.y+.23*fringe));
    float pool=smoothstep(.31,.87,film*.51+.29*wear+.41*fringe+.09*track);
    sheen=road*(1.-farBank)*(.16+.84*pool)*(.114+.49*damp)*(.18+grazing*grazing);
    sheen+=road*(1.-farBank)*(.061*track*crust+.14*(1.-smoothstep(.02,.11,tar.r)))*grazing*grazing;
    // A narrow damp rim catches the sky above the apron. The submerged
    // end loses contrast gradually where the sand covers the channels.
    float splash=1.-smoothstep(.051,.127,site.y+.047*fringe+.035*(wear-.5));
    float gloss=(.063+.17*wear)*damp+.133*splash+.064*rain*crust;
    asphalt*=mix(vec3(1.),vec3(.53,.43,.32),apron*splash);
    asphalt*=1.+apron*splash*(chips-.23)*1.04;
    asphalt=mix(asphalt,gravel*vec3(.41,.43,.35),apron*(1.-smoothstep(-.55,-.21,site.y+.18*fringe)));
    sheen=mix(sheen,.62*sheen+gloss*(1.-farBank)*(.37+grazing*grazing),apron);
    sheen*=smoothstep(-.22,.052,site.y+.051*fringe)*(1.-.71*rib*apron)*(.45+.94*pit);
    // Scatter the same broken stone across both sides of the paving cut.
    vec3 loose=textureGrad(wash,st*.45,sx*.45,sz*.45).rgb;
    float lip=abs(verge);
    float scatter=1.-smoothstep(.072,.124,abs(verge+.088)+.12*(.6-crust)+.71*(loose.g-.18));
    vec3 mixin=loose*vec3(.89,.78,.68)*(.32+1.87*wear);
    asphalt*=1.-.65*(1.-smoothstep(.029,.094,lip));
    float weathering=textureGrad(wash,st*.056,sx*.056,sz*.056).g;
    asphalt*=1.+(1.-apron)*.53*clamp(weathering-.19,-.18,.37);
    if(connection>0.){
      // Frost splits the asphalt along the wheel paths. Filter thin
      // cracks as they recede and break them up across repaired patches.
      float wander=uneven(st*8.4+4.*patchiness)-.5;
      float gap=street-1.03+.62*(broad-.5)+.24*(patchiness-.5)+.096*wander+.134*fringe+.065*(chips-.2);
      float split=min(abs(gap),abs(gap+.27*(patchiness-.43)+.035*wander)+.017);
      float fissure=1.-smoothstep(.005,.031+.42*streetPixel,split);
      float erosion=.64*patchiness+.36*uneven(st*2.81)+.41*fringe+.14*wear;
      fissure*=.045/(.045+.42*streetPixel)*smoothstep(.18,.57,erosion);
      fissure*=1.-smoothstep(-.44,.5,drive);
      // Tyres sweep wider than the verge on a turn.
      float arc=max(street,drive)+1.25*flare*flare;
      float offset=mix(1.27,1.61,smoothstep(-1.,1.,drive-street));
      float wheel=1.-smoothstep(.09,.49,abs(abs(arc-offset)-.54)+.16*fringe+.12*(broad-.5));
      float polish=1.+(.28*wear-.37)*wheel+.36*crack-.07*smoothstep(1.79,2.12,arc);
      polish*=1.-.29*flare*erosion;
      asphalt*=mix(1.,polish*(1.-.9*fissure),connection);
      // Finer aggregate is pressed into the tyre sweep at the corners.
      vec3 stone=textureGrad(wash,st*.88,sx*.88,sz*.88).rgb;
      float corner=smoothstep(-2.8,-.35,min(drive,street));
      float cut=verge+.09*(wear-.53)+.034*corner;
      float grit=smoothstep(-.55,-.34,cut+.18*corner+.16*wander+.21*fringe);
      float seam=1.-smoothstep(.009,.052+.45*edgePixel,abs(cut-.075));
      asphalt*=1.-.58*seam*connection;
      scatter=mix(scatter,grit*(1.-smoothstep(.02,.125+.4*edgePixel,cut))*smoothstep(-.87,-.47,edge),connection);
      // Broad flecks, broken faces and darker recesses in the coarse stone.
      vec2 cell=st*vec2(6.8,8.6)+fringe*.22;
      vec2 seed=fract(floor(cell)*mat2(.27,.73,.59,.21));
      vec2 pith=fract(cell)-.5+.48*(seed-.5);
      float face=1.-smoothstep(.094,.22,length(pith)+.1*(chips-.16));
      face*=1.-smoothstep(.02,.1,max(length(sx),length(sz)));
      vec3 shoulderStone=stone*vec3(.91,.9,.92)*(.25+1.25*pit+.37*loose.r);
      shoulderStone=mix(shoulderStone,vec3(.13,.12,.105)*max(.1,.4+seed.x+seed.y-3.*pith.y),face);
      mixin=mix(mixin,shoulderStone*(1.-.43*rain),connection);
      float rim=1.-smoothstep(.03,.37,lip);
      float rolled=1.-smoothstep(.04,.43,abs(arc-offset+.43*(broad-.5)+.19*fringe));
      float pooled=smoothstep(.17,.6,.55*weathering+.43*(loose.g-.14)+.15*rolled+.31*broad+.08*rim);
      float coat=(.013+.38*rain)*(.19+.56*rolled*erosion+.76*pooled+.17*pit);
      coat*=(.18+1.28*wear+.66*stone.g)*(.61+.49*erosion+.21*wheel);
      sheen=mix(sheen,road*(1.-.84*scatter)*(1.-farBank)*coat*(.23+.64*grazing)*(1.-fissure),connection);
    }
    groundColor=mix(mix(groundColor,asphalt,road),mixin,scatter*(.68+.32*pit));
  }
  // Soil and contact shadow beside the three runs of the pier walk.
  if(u>-1.3 && u<19.4 && r< -5.32 && r> -19.87){
    float foot=1.;
    for(int i=0;i<3;i++){
      vec4 b=walk[i];
      foot=min(foot,max(max(b.x-u,u-b.y),max(b.z+r,-r-b.w)));
    }
    float soil=1.-smoothstep(.0,.14,foot+.56*fringe+.36*(fine-.19)+.15*(patchiness-.5));
    soil*=smoothstep(.11,.58,patchiness+.46*fringe+.47*(broad-.5));
    soil=max(soil,smoothstep(.06,.63,patchiness+fringe)*(1.-smoothstep(.027,.122+.151*smoothstep(13.,16.,-r),foot+.31*fringe)));
    groundColor=mix(groundColor,gravel*vec3(.48,.44,.34),soil*(1.-road));
    groundColor*=.66+.34*smoothstep(.0,.072,foot);
  }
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
  float value=mix(patchiness,.47,road*.69);
  groundColor*=habitat.w*mix(.72,1.21,value)*(1.+min(0.,tracks)*1.36)*(1.-.28*wet*(1.-apron)-.19*rain);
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
  slopes=mix(slopes,stones,max(path,road*.82));
  slopes+=groundNear*(1.-max(max(beach,road),shore))*.54*(texture2D(turfNormal,st*1.3).rg-.5);
  float relief=dot(groundColor,vec3(.25,.6,.15));
  vec3 dx=dFdx(-vViewPosition), dz=dFdy(-vViewPosition);
  vec3 rx=cross(dz,normal), rz=cross(normal,dx);
  float det=dot(dx,rx);
  vec3 grad=rx*dFdx(relief)+rz*dFdy(relief);
  float amount=mix(.026,.056,crag+shore*.4)*(1.-smoothstep(4.,16.,length(vViewPosition)));
  normal=normalize(normal-sign(det)*grad*amount*(1.-.7*apron*road)/max(abs(det),1.e-7));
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
  float distant=road*smoothstep(-.91,-.35,street)*smoothstep(.0,.12,site.y);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.106,.094)*habitat.w,distant);
  diffuseColor.rgb=mix(diffuseColor.rgb,groundColor,(1.-farBank)*smoothstep(-.18-.62*road,.01,site.y));
  float outer=smoothstep(1450.,1500.,max(abs(st.x),abs(st.y)));
  if(outer>0.) {
    vec4 hill=hillSurface(st,sx,sz,1.,street,edgeWidth,length(vViewPosition),(directionalLights[0].direction*mat3(viewMatrix)).xz);
    diffuseColor.rgb=mix(diffuseColor.rgb,hill.rgb,outer);
    sheen=mix(sheen,hill.a,outer);
  }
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
  shader.uniforms.walk = { value: walkRuns().map((bounds) => new T.Vector4(...bounds)) }
  shader.uniforms.hillShade = { value: maps.hillShade }
  shader.uniforms.streets = { value: maps.streets.map }
  shader.uniforms.roadGrid = { value: maps.streets.frame }
  shader.uniforms.dormant = { value: winter ? 1 : 0 }
  shader.vertexShader =
    'attribute vec4 cover; varying vec4 habitat;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nhabitat=cover;',
    )
  shader.fragmentShader =
    layers + hillLayer + shader.fragmentShader
      .replace('#include <normal_fragment_maps>', shading)
      .replace('#include <opaque_fragment>', `
        outgoingLight+=vec3(.19,.23,.28)*sheen*(.14+.86*day);
        #include <opaque_fragment>`)
}
