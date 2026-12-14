import { underwater, turbidity } from './underwater.js'
import { mouths } from './water.js'
import { plants } from './habitat.js'
import * as T from 'three'
import { ramp } from './access.js'
import { clamp, depthPixels } from './lake.js'

const noise = `
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
 float r=0., a=.52;
 for(int i=0;i<5;i++){
 r+=a*noise(p);p=mat2(1.65,1.24,-1.24,1.65)*p+3.1;a*=.5;
 }
 return r;
}
uniform float time,day,cloud,wind,rain,dusk;
uniform vec3 sun,moon;
uniform float sunlight,moonlight;
varying vec3 wp;
`
const vertexShader = `
varying vec3 wp;
void main(){
 wp=(modelMatrix*vec4(position,1)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1);
}`
const skyShader =
  noise +
  `
uniform vec3 moonSun;
uniform float sunRadius,moonRadius,fraction;
uniform mat4 starsRotation;
float starlight(vec3 ray){
 // Sample a thin spherical shell in 3D so stars don't converge at a texture pole.
 vec3 p=ray*94.;
 vec3 cell=floor(p);
 vec2 id=cell.xy+cell.z*vec2(17.13,43.71);
 vec3 jitter=vec3(hash(id+1.),hash(id+2.),hash(id+3.))-.5;
 vec3 r=fract(p)-.5-.52*jitter;
 return pow(hash(id),6.)*exp(-61.*dot(r,r));
}
void main(){
 vec3 d=normalize(wp-cameraPosition);
 float h=max(0.,d.y);
 float a=length(sun-d),clear=1.-cloud*.9;
 vec3 gold=vec3(1.,.686,.412);
 vec3 base=mix(vec3(.487,.735,.849),vec3(.083,.343,.59),smoothstep(0.,.72,h));
 vec3 rim=mix(vec3(1.,.932,.782),vec3(1.,.63,.41),dusk*.88);
 base=mix(base,rim,exp(-h*(5.8-2.7*dusk)));
 base=mix(base,vec3(.85,.86,.847)-h*.255,cloud*.86);
 base=mix(vec3(.042,.096,.191)+vec3(.16,.19,.2)*exp(-h*6.),base,day);
 float m=length(d-moon);
 float aa=.55*length(fwidth(d));
 float disk=1.-smoothstep(moonRadius-aa,moonRadius+aa,m);
 float night=1.-smoothstep(-.23,-.055,sun.y);
 if(night>0.) base+=starlight(mat3(starsRotation)*d)*(1.-disk)*night*(1.-cloud)*smoothstep(0.,.4,h);
 vec2 p=d.xz/(h+.075)*1.85+time*.004*wind;
 float n=fbm(p*vec2(.65,1.42)+fbm(p*1.3)*.72);
 float edge=fbm((p+.057*sun.xz)*vec2(.65,1.42)+fbm(p*1.3)*.72)-n;
 float puff=smoothstep(.65-cloud*.42,.83-cloud*.44,n)*smoothstep(.0,.14,h);
 vec3 shade=mix(vec3(1.,.98,.94),vec3(.36,.462,.56),clamp((n-.5)*1.1+cloud*.4,0.,1.));
 shade=mix(shade,gold,dusk*.28)+clamp(-edge*1.3,-.12,.21)*clear;
 float halo=(.28*exp(-a*2.5)+.2*exp(-a*8.)+.32*exp(-a*36.))*clear*day;
 base=mix(base,mix(vec3(1.,.84,.59),vec3(1.,.965,.92),smoothstep(.0,.5,h)),halo);
 float above=smoothstep(-aa,aa,d.y);
 base+=vec3(1.,.91,.71)*(1.-smoothstep(sunRadius-aa,sunRadius+aa,a))*clear*above;
 vec3 silver=mix(vec3(1.,.73,.49),vec3(.87,.93,1.),smoothstep(.0,.18,h));
 base+=silver*moonlight*(.14*exp(-m*9.)+.18*exp(-m*82.))*(1.-cloud);
 if(disk>0.){
   // Project the ray onto the lunar disk and recover the near-side surface normal.
   vec3 tangent=(d-moon*dot(d,moon))/moonRadius;
   vec3 normal=tangent-moon*sqrt(max(0.,1.-dot(tangent,tangent)));
   float incidence=dot(normal,moonSun);
   float lit=smoothstep(-.08,.08,incidence)*(.74+.26*max(0.,incidence));
   float contrast=(1.-.54*day)*smoothstep(.001,.03,fraction);
   base+=silver*lit*disk*contrast*above*(1.-cloud*cloud);
 }
 base=mix(base,shade*mix(vec3(.15,.23,.36),vec3(1.),day),puff*.94);
 gl_FragColor=vec4(base+(hash(gl_FragCoord.xy)-.5)*.006,1.);
}`
// Keep the regular lake plane for fishing. While swimming, concentrate the
// vertices around the swimmer and extend the outermost cells across the lake.
const strokeWaves = `
uniform bool swimming;
uniform vec4 eddies[6];
uniform vec2 impulse[6];
uniform vec3 swimmerHead;
uniform float strokePower;
vec3 waveAt(vec2 p, int i){
  vec4 e=eddies[i];
  vec2 delta=p-e.xy-impulse[i]*e.z*.26;
  float r=length(delta);
  float push=dot(delta/(r+.04),impulse[i]);
  float wave=r-.81*e.z+.021*sin(12.*delta.x+7.*delta.y);
  float force=e.w*(.73+.55*push)*exp(-1.18*e.z);
  float crest=exp(-abs(wave)*12.)+.55*exp(-abs(wave+.2)*16.);
  return vec3(wave,force,crest);
}`
const swimVertex = strokeWaves + `
varying vec3 wp;
void main(){
  wp=(modelMatrix*vec4(position,1.)).xyz;
  if(swimming){
    for(int i=0;i<6;i++){
      vec3 w=waveAt(wp.xz,i);
      wp.y+=.052*w.y*w.z*cos(w.x*30.);
    }
    float r=distance(wp.xz,swimmerHead.xy);
    wp.y+=.044*swimmerHead.z*exp(-abs(r-.18)*13.);
  }
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`
const waterShader =
  noise + strokeWaves +
  `
uniform sampler2D mirror, growth, bathy;
uniform bool topo;
uniform vec4 launch;
uniform float runoff;
uniform vec3 mouthA,mouthB;
uniform vec2 size,hit,hull,heading;
uniform float moving,propWash,hullLength;
uniform float age,impact,beam;
uniform vec3 lineEntry, wash[2], heels[2];
float waves(vec2 p){
 float t=time*(.6+wind*.45);
 mat2 m=mat2(.87,.5,-.5,.87);
 float r=noise(p*vec2(1.4,3.2)+vec2(.3,-.73)*t);
 r+=.48*noise(m*p*vec2(4.,9.)+vec2(.8,1.)*t);
 r+=.23*noise(p*vec2(11.,18.)-t*1.5);
 r+=.12*noise(m*p*vec2(22.,35.)+t*2.3);
 return r;
}
void main(){
 vec3 v=cameraPosition-wp;
 float dist=length(v);v/=dist;
 vec2 p=wp.xz;
 float s=.54+wind*.37;
 vec2 q=mat2(.87,.5,-.5,.87)*p*.85;
 float b=waves(q);
 vec2 slope=vec2(waves(q+vec2(.034,0.)),waves(q+vec2(0.,.034)))-b;
 // Filter fine wavelets at grazing incidence. Keep long swells across the basin.
 float far=smoothstep(12.,92.,dist);
 slope*=s*vec2(.31,.38)*(1.-.88*far);
 slope+=.022*s*vec2(sin(p.x*1.1+p.y*2.7+time*.91),sin(p.y*2.1-time*.73))*(1.-far);
 float foam=0.;
 if(lineEntry.z>0.){
  // A moving line parts a narrow chevron, unlike the expanding rings left
  // where a lure or fish actually breaks the surface.
  vec2 cut=p-lineEntry.xy;
  float tail=dot(heading,cut);
  float width=abs(dot(cut,vec2(heading.y,-heading.x)));
  float trail=1.-smoothstep(0.,1.9*lineEntry.z,tail);
  float scale=.055+.105*smoothstep(6.,36.,dist);
  float split=width-.35*tail+.036*sin(13.*tail+time*8.);
  float crest=exp(-abs(split)/scale)*trail*smoothstep(-.12,.05,tail);
  float boil=exp(-length(cut)/(scale*2.));
  slope+=cut/(.16+length(cut))*(crest*.35+boil*.47)*lineEntry.z;
  foam+=(crest+boil)*lineEntry.z*(.69+.39*noise(p*7.-time*3.));
 }
 for(int i=0;i<2;i++){
   if(wash[i].z>0.){
     vec2 delta=p-wash[i].xy;
     float r=length(delta);
     float pulse=(1.-smoothstep(.03,.51,r))*wash[i].z;
     slope+=delta/(.06+r)*pulse*.52*sin(r*32.-time*12.);
     foam+=pulse*.55*noise(21.*p+time);
   }
 }
 vec2 rel=p-hit;
 float r=max(0.,length(rel)+.139*(noise(p*4.8+time*.31)-.5)+.053*sin(rel.y*11.+rel.x*3.));
 // Widen the ripples at casting distance to keep the crests above a pixel.
 float spread=1.+2.7*smoothstep(6.,40.,dist);
 float ring=(exp(-abs(r-age*1.27)*16./spread)+.56*exp(-abs(r-age*.88)*21./spread))*exp(-age*.86);
 foam+=impact*ring*.22;
 slope+=rel/(.04+length(rel))*cos(26.*r-age*18.)*.23*ring*impact;
 foam+=impact*(ring*(.33+.41*far)+.7*exp(-r*4./spread-age*3.));
 if(swimming && distance(p,hull)<6.){
   // Unlike the continuous displacement of a hull, each pair of hands
   // and boots leaves its own short-lived rings behind in world space.
   for(int i=0;i<6;i++){
     vec4 e=eddies[i];
     vec2 delta=p-e.xy;
     float age=e.z;
     float r=length(delta);
     vec3 w=waveAt(p,i);
     float ridge=w.y*w.z;
     slope+=delta/(r+.03)*(.74*ridge*sin(30.*w.x)+.19*w.y*exp(-r*5.));
     float kick=smoothstep(.69,.83,e.w);
     foam+=(.52*ridge+.95*w.y*exp(-5.*r-1.7*age))*(1.-.47*kick);
   }
   // A broad rolling bulge above each heel during recovery. Light breaks up
   // across the raised water before the feet sweep outward.
   for(int i=0;i<2;i++){
     vec2 delta=p-heels[i].xy;
     float r=length(delta);
     float pressure=heels[i].z*exp(-r*r*10.);
     slope+=delta/(r+.035)*pressure*.22*sin(21.*r-time*5.);
     foam+=pressure*.24*smoothstep(.22,.76,noise(p*10.+time*.43));
   }
   vec2 rel=p-swimmerHead.xy;
   float along=-dot(rel,heading);
   float width=abs(dot(rel,vec2(heading.y,-heading.x)));
   float r=length(rel);
   float collar=exp(-18.*abs(r-.19-.036*sin(time*4.+r*4.)))*swimmerHead.z;
   float trail=exp(-abs(width-.21-.17*along)*10.)*smoothstep(-.15,.35,along)*exp(-max(0.,along)*1.04);
   float swash=noise(p*9.+heading*time*.65);
   slope+=rel/(.03+r)*(.34*collar+.21*trail*strokePower);
   foam+=(.84*collar+.63*trail*strokePower)*(.36+.83*swash);
 }
 if(moving>0. && !swimming){
  vec2 aft=p-hull;
  aft+=vec2(heading.y,-heading.x)*.115*sin(time*5.8)*(1.-smoothstep(.3,.6,beam));
  float along=-dot(aft,heading);
  float crossTrack=dot(aft,vec2(heading.y,-heading.x));
  if(propWash>0.){
   // White water trails the transom. Keep the paddle boats' blade rings distinct.
   float trail=along-hullLength*.45;
   float span=.19+.092*max(trail,0.);
   float plume=exp(-crossTrack*crossTrack/(span*span))*smoothstep(-.28,.54,trail)
     *exp(-max(0.,trail)/(.8+5.*propWash));
   float froth=noise(6.*p+heading*time*4.5);
   foam+=plume*propWash*(.37+1.17*froth);
   slope+=plume*propWash*.13*vec2(sin(time*17.+trail*9.),cos(crossTrack*22.+time*13.));
  }
  float edge=abs(crossTrack)-beam-.27*along;
  float wake=exp(-abs(edge)*8.)*smoothstep(-beam,beam,along)*exp(-max(along,0.)*(.54-.4*propWash));
  float bow=exp(-abs(length(aft)-beam-.07*sin(time*6.)-.09*(noise(p*7.)-.5))*16.);
  foam+=moving*(wake*.68+bow*.22)*(.57+.85*noise(p*4.-time*2.));
  float crest=length(aft-heading*beam*.62)-beam*.87;
  foam+=moving*.38*exp(-abs(crest)*17.)*(1.-smoothstep(-.12,.04,along));
  slope+=moving*aft/(.05+length(aft))*.15*bow;
  slope+=sin(14.*edge-time*5.)*.14*exp(-abs(edge)*2.7)*smoothstep(-.5,1.,along)*exp(-max(along,0.)*.16)*moving;
 }
 if(rain>0.){
 vec2 pp=p*1.85;
 float t=fract(hash(floor(pp))+time*1.64);
 vec2 dr=fract(pp)-.5;
 foam+=rain*.26*(1.-far)*exp(-abs(length(dr)-t*.48)*53.)*(1.-t);
 slope+=rain*(1.-far)*dr*cos((length(dr)-t*.48)*56.)*exp(-abs(length(dr)-t*.48)*14.)*(1.-t);
 }
 vec3 normal=normalize(vec3(slope.x,1.,slope.y));
 vec3 refl=reflect(-v,normal);
 float fres=pow(1.-clamp(dot(v,normal),0.,1.),3.);
 vec2 uv=gl_FragCoord.xy/size;
 uv.x=1.-uv.x;
 uv+=vec2(dot(slope,v.zx*vec2(-1.,1.)),dot(slope,v.xz))*vec2(.14,.32)*clamp(18./dist,.09,1.);
 vec3 reflected=pow(textureLod(mirror,clamp(uv,.002,.998),.63+smoothstep(4.,42.,dist)*1.72).rgb,vec3(.59));
 vec3 deep=mix(vec3(.013,.115,.176),vec3(.035,.337,.316),.18+.52*noise(p*.14));
 deep*=.27+day*.73;
 vec3 col=mix(deep,reflected*vec3(.895,.977,1.),.24+.694*fres);
 float a=length(refl-(sunlight>0.?sun:moon));
 float glitter=(pow(max(0.,1.-a*a*.5),680.)*2.7+exp(-a*13.)*.37)*(1.-.88*far)*(sunlight+moonlight);
 col+=mix(vec3(.5,.68,1.),vec3(1.,.819,.496),day)*glitter*(1.-cloud*.96);
 col+=.016*(b-.8)*(1.-far);
 float bubbles=noise(mat2(.86,.5,-.5,.86)*p*16.+time*1.3+3.*slope)*.6+.4*noise(p*34.-time);
 col=mix(col,vec3(.78,.94,.96)*(.52+.48*day),clamp(foam*(.21+1.09*smoothstep(.33,.74,bubbles)),0.,.85));
 float steam=smoothstep(26.,250.,dist)*exp(-dist*.0013)*(.4+noise(p*.02+time*.032))*(.12+.26*dusk);
 col=mix(col,mix(vec3(.34,.465,.57),vec3(1.,.894,.737),day),steam);
 float shallow=dot(texture2D(bathy,(wp.xz*.5+750.5)/1501.).rg,vec2(256.,1.))*2.55;
 float lap=1.-smoothstep(.0,.12,abs(shallow-.076-.038*sin(time*1.4+1.5*wp.x+.84*wp.z)));
 col=mix(col,vec3(.86,.93,.89)*(.3+.61*day),.35*lap*smoothstep(.23,.66,bubbles)*(1.-far));
 float green=texture2D(growth,(wp.xz+1500.)/3000.).r;
 float tendrils=smoothstep(.32,.74,noise(p*1.48+slope)*.58+noise(p*.34)*.42);
 col=mix(col,vec3(.12,.255,.115)*(.25+day*.75),green*(.26+.53*tendrils)*(1.-smoothstep(14.,118.,dist)));
 float plume=0.;
 if(runoff>0.){
   vec2 a=(p-mouthA.xy)/(30.+120.*runoff);
   vec2 b=(p-mouthB.xy)/(30.+120.*runoff);
   plume=runoff*max(mouthA.z*exp(-dot(a,a)),mouthB.z*exp(-dot(b,b)));
   col=mix(col,vec3(.32,.248,.128)*(.26+.74*day),plume*(.68-.45*fres));
 }
 float opacity=clamp(.56+.5*fres+.26*smoothstep(2.,13.,dist)+glitter+foam*.5,.44,1.);
 opacity=mix(opacity,1.,.7*plume);
 if(swimming){
   float visibility=1.-smoothstep(2.,8.,dist);
   opacity=mix(opacity,.41+.19*fres+.27*foam+.055*sin(19.*p.y+6.*p.x+time*3.+3.*b),
      visibility*swimmerHead.z);
   float close=1.-smoothstep(.19,.65,distance(p,swimmerHead.xy));
   col=mix(col,deep,.34*close*swimmerHead.z*(1.-min(foam,1.)));
 }
 // Keep the first submerged ribs visible through the launch shallows.
 vec2 delta=p-launch.xy;
 float apron=abs(dot(delta,launch.wz));
 float toe=abs(dot(delta,vec2(-launch.z,launch.w)));
 float shallows=(1.-smoothstep(4.9,5.8,apron))*(1.-smoothstep(.8,2.27,toe+.22*b));
 // Depth pixels clamp dry samples to zero before filtering. At this
 // apron the first wet triangles interpolate to 20–24 cm on the chart.
 float contact=smoothstep(.22,.45,shallow+.08*(bubbles-.5)+.061*(b-.84));
 float film=.22+.28*fres+.32*foam+.18*bubbles;
 opacity=mix(opacity,film*(.046+.954*contact),shallows*(1.-smoothstep(16.,34.,dist)));
 if(topo) opacity=mix(.19+.08*fres,opacity,smoothstep(75.,180.,dist));
 gl_FragColor=vec4(col,opacity);
}`
export function lighting(scene, renderer, camera) {
  const sun = new T.Vector3(),
    moon = new T.Vector3(),
    size = new T.Vector2()
  const u = {}
  for (const [k, value] of Object.entries({
    time: 0,
    wind: 1,
    rain: 0,
    cloud: 0,
    day: 1,
    sun,
    moon,
    sunlight: 0,
    moonlight: 0,
    sunRadius: 0,
    moonRadius: 0,
    moonSun: null,
    fraction: 0,
    starsRotation: null,
    size,
    age: 99,
    impact: 1,
    runoff: 0,
    silt: 0,
    grotto: new T.Vector3(0, 0, 1e4),
    treasure: new T.Vector4(),
    launch: new T.Vector4(ramp.x, ramp.z, Math.sin(ramp.yaw), Math.cos(ramp.yaw)),
    mouthA: new T.Vector3(...mouths[0]),
    mouthB: new T.Vector3(...mouths[1]),
    beam: 0.62,
    dusk: 0,
    hit: new T.Vector2(),
    lineEntry: new T.Vector3(),
    wash: [new T.Vector3(), new T.Vector3()],
    heels: [new T.Vector3(), new T.Vector3()],
    hull: new T.Vector2(),
    heading: new T.Vector2(),
    moving: 0,
    hullLength: 0,
    propWash: 0,
    swimming: false,
    eddies: Array.from({ length: 6 }, () => new T.Vector4(0, 0, 99, 0)),
    impulse: Array.from({ length: 6 }, () => new T.Vector2()),
    swimmerHead: new T.Vector3(),
    strokePower: 0,
  }))
    u[k] = { value }
  const growth = new T.DataTexture(new Uint8Array(600 * 600), 600, 600, T.RedFormat)
  growth.minFilter = growth.magFilter = T.LinearFilter
  u.growth = { value: growth }
  let season
  const chart = new T.DataTexture(depthPixels(), 1501, 1501, T.RGFormat)
  chart.minFilter = chart.magFilter = T.LinearFilter
  chart.needsUpdate = true
  u.bathy = { value: chart }
  u.topo = { value: false }
  const target = new T.WebGLRenderTarget(900, 600, {
    type: T.UnsignedByteType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  target.texture.colorSpace = T.SRGBColorSpace
  u.mirror = { value: target.texture }
  const sky = new T.Mesh(
    new T.SphereGeometry(13000, 32, 16),
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader: skyShader,
      side: T.BackSide,
      uniforms: u,
      depthWrite: false,
    }),
  )
  sky.renderOrder = -2
  const flat = new T.PlaneGeometry(2100, 2850)
  const near = new T.PlaneGeometry(7, 7, 160, 160)
  const grid = near.attributes.position
  for (let i = 0; i < grid.count; i++) {
    if (Math.abs(grid.getX(i)) === 3.5) grid.setX(i, Math.sign(grid.getX(i)) * 3000)
    if (Math.abs(grid.getY(i)) === 3.5) grid.setY(i, Math.sign(grid.getY(i)) * 3000)
  }
  const water = new T.Mesh(
    flat,
    new T.ShaderMaterial({
      vertexShader: swimVertex,
      fragmentShader: waterShader,
      transparent: true,
      uniforms: u,
    }),
  )
  water.rotation.x = -Math.PI / 2
  const light = new T.DirectionalLight(),
    hemi = new T.HemisphereLight(0xfff7e8, 0xb9a68b, 1.4)
  const rim = new T.DirectionalLight(0xaedcff, 1)
  scene.add(light, light.target, hemi, sky, water, rim, rim.target)
  scene.fog = new T.FogExp2(0xcedcd7, 0.00053)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  light.castShadow = true
  Object.assign(light.shadow.camera, {
    left: -42,
    right: 42,
    top: 42,
    bottom: -42,
    near: 0.1,
    far: 156,
  })
  light.shadow.camera.updateProjectionMatrix()
  light.shadow.mapSize.set(2048, 2048)
  light.shadow.normalBias = 0.021
  light.shadow.bias = -0.00017
  const clip = [new T.Plane(new T.Vector3(0, 1, 0), 0)]
  // Only the close hold needs depth of field. Keep the near fish and hand
  // sharp, and sample softer mip levels beyond the angler.
  const frame = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1),
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    samples: 2,
  })
  frame.texture.colorSpace = T.SRGBColorSpace
  const focus = { value: 0 }
  const lens = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: {
        colorMap: { value: frame.texture },
        depthMap: { value: frame.depthTexture },
        focus,
        near: { value: camera.near },
      },
      vertexShader: `varying vec2 screen;
    void main(){screen=uv; gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `varying vec2 screen;
    uniform highp sampler2D colorMap,depthMap;
    uniform float focus,near;
    void main(){
      float distanceToEye=near/max(.000001,1.-texture2D(depthMap,screen).r);
      float blur=focus*smoothstep(2.35,7.,distanceToEye);
      gl_FragColor=textureLod(colorMap,screen,blur*2.65);
      #include <colorspace_fragment>
    }`,
    }),
  )
  lens.frustumCulled = false
  // Reconstructing a ray from a single depth requires its matching colour.
  // Multisample resolves would mix bright sky into backlit rock edges.
  const diveFrame = new T.WebGLRenderTarget(1, 1, { depthTexture: new T.DepthTexture(1, 1) })
  diveFrame.texture.colorSpace = T.SRGBColorSpace
  const { pass: submerged, bubbles } = underwater(camera, diveFrame, u, noise)
  // A feathered shoe shadow keeps the stance leg anchored under diffuse skies.
  const footShade = new T.Mesh(
    new T.PlaneGeometry(0.79, 0.445),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 st; void main(){ st=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 st; void main(){vec2 p=st-.5;gl_FragColor=vec4(.045,.04,.025,.72*exp(-dot(p,p)*15.)*(1.-smoothstep(.22,.5,length(p))));}`,
    }),
  )
  footShade.rotation.x = -Math.PI / 2
  const shadows = [footShade, footShade.clone()]
  scene.add(...shadows)
  camera.layers.enable(1)
  const reflected = new T.PerspectiveCamera()
  const look = new T.Vector3()
  // Streaks and flakes use the same drifting volume, relative to the camera.
  const drops = new Float32Array(6 * 2460)
  for (let i = 0; i < drops.length; i += 6) {
    for (let j = 0; j < 3; j++) drops[i + j] = Math.random() * 26 - 13
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(drops, 3))
  const shower = new T.LineSegments(
    geo,
    new T.LineBasicMaterial({
      color: 0xd3e6f5,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    }),
  )
  shower.frustumCulled = false
  shower.renderOrder = 3
  scene.add(shower)
  // Ballistic beads clear the water briefly, leaving expanding capillary rings.
  const particles = new T.InstancedMesh(
    new T.SphereGeometry(1, 6, 5),
    new T.MeshPhongMaterial({
      color: 0xc4f1f7,
      transparent: true,
      opacity: 0.72,
      shininess: 90,
      depthWrite: false,
    }),
    62 + 6 * 24,
  )
  const bead = new T.Object3D(),
    up = new T.Vector3(0, 1, 0),
    velocity = new T.Vector3()
  particles.renderOrder = 3
  particles.frustumCulled = false
  scene.add(particles)
  let nextEddy = 0
  const contact = new T.Vector3()
  function spray(dt) {
    particles.count = 0
    burst(u.hit.value, u.age.value, u.impact.value, 62)
    for (const e of u.eddies.value) {
      e.z += dt
      if (e.w > 0.4) burst(e, e.z, e.w > 0.7 ? 0.5 : 0.71, e.w > 0.7 ? 12 : 24)
    }
    particles.visible = particles.count > 0
    particles.instanceMatrix.needsUpdate = true
  }
  function burst(point, t, k, count) {
    if (t >= 0.8) return
    const visibility =
      1 +
      clamp(
        (Math.hypot(camera.position.x - point.x, camera.position.z - point.y) - 6) / 32,
      ) *
        4.2
    for (let i = 0; i < count; i++) {
      const angle = i * 2.39996,
        speed = (0.27 + (0.94 * (i % 13)) / 13) * k
      const y = t * (k * (1.2 + (2 * (i % 17)) / 17) - 4.905 * t)
      if (y <= 0) continue
      const r = (t + 0.04) * speed
      bead.position.set(point.x + r * Math.cos(angle), y, point.y + r * Math.sin(angle))
      const radius = (0.002 + (0.0065 * (i % 7)) / 7) * k * visibility
      bead.scale.set(radius, radius * (1 + 0.31 * Math.abs(2 - 9 * t)), radius)
      bead.quaternion.setFromUnitVectors(
        up,
        velocity
          .set(
            speed * Math.cos(angle),
            k * (1.2 + (2 * (i % 17)) / 17) - 9.81 * t,
            speed * Math.sin(angle),
          )
          .normalize(),
      )
      bead.updateMatrix()
      particles.setMatrixAt(particles.count++, bead.matrix)
    }
  }
  function update(w, t, dt) {
    if (season !== w.month) {
      season = w.month
      for (let i = 0; i < 600 * 600; i++) {
        const x = (i % 600) * 5 - 1497.5,
          z = Math.floor(i / 600) * 5 - 1497.5
        growth.image.data[i] = Math.round(255 * plants(x, z, season))
      }
      growth.needsUpdate = true
    }
    const h = w.altitude
    sun.copy(w.sun.direction)
    moon.copy(w.moon.direction)
    u.sunRadius.value = w.sun.radius
    u.moonRadius.value = w.moon.radius
    u.moonSun.value = w.moon.light
    u.fraction.value = w.moon.fraction
    u.starsRotation.value = w.stars
    const sunlight = T.MathUtils.smoothstep(h, 0, 0.065)
    const moonlight = w.moon.strength * T.MathUtils.smoothstep(-h, 0, 0.12)
    u.sunlight.value = sunlight
    u.moonlight.value = moonlight
    const day = clamp((h + 0.145) / 0.24),
      dusk = clamp(1 - Math.abs(h) * 2.65)
    const cloud = w.cloud
    if (camera.position.y < 0) u.silt.value = turbidity(camera.position.x, camera.position.z, w.month)
    u.time.value = t
    u.day.value = day
    u.cloud.value = cloud
    u.wind.value = clamp(0.18 + w.wind / 9, 0.18, 2.2)
    u.dusk.value = dusk
    u.age.value += dt
    spray(dt)
    u.rain.value = w.rain ? 1 : 0
    // Resolve individual leaf shadows within the shorter underwater view.
    const zoom = camera.position.y < 0 ? 2.15 : 1
    if (light.shadow.camera.zoom !== zoom) {
      light.shadow.camera.zoom = zoom
      light.shadow.camera.updateProjectionMatrix()
    }
    light.position.copy(camera.position).addScaledVector(h < 0 ? moon : sun, 72)
    light.target.position.copy(camera.position)
    light.intensity = ((0.5 + day * 2.15) * sunlight + 0.5 * moonlight) * (1 - 0.89 * cloud)
    light.color.set(h < 0 ? 0xabbefb : 0xfff2d9).lerp(new T.Color(0xffb16b), dusk * day)
    hemi.intensity = 1.03 + day * 0.96
    hemi.groundColor.set(0x598da7).lerp(new T.Color(0xc0a282), day)
    rim.position.copy(camera.position).addScaledVector(camera.getWorldDirection(look), 9)
    rim.position.y += 4
    rim.target.position.copy(camera.position)
    rim.intensity = 2.17 - 1.69 * day
    rim.color.set(0x98ceff).lerp(new T.Color(0xffe4c4), day)
    hemi.color.set(0x849cff).lerp(new T.Color(0xfffaf3), day)
    scene.fog.color
      .set(0x25395c)
      .lerp(new T.Color(0xc6dadf), day)
      .lerp(new T.Color(0xffd6af), day * dusk * 0.63)
    scene.fog.density = 0.000327 + 0.00015 * cloud + (w.rain ? 0.00067 : 0) + (w.fog ? 0.002 : 0)
    shower.visible = !!(w.rain || w.snow)
    if (shower.visible) {
      shower.position.copy(camera.position)
      shower.material.opacity = w.snow ? 0.85 : 0.53
      for (let i = 0; i < drops.length; i += 6) {
        drops[i + 1] -= dt * (w.snow ? 1.2 : 15)
        if (drops[i + 1] < -13) drops[i + 1] += 26
        drops[i] += dt * (w.snow ? 0.28 * Math.sin(i + t) : 1.7)
        if (drops[i] > 13) drops[i] -= 26
        drops[i + 3] = drops[i] - (w.snow ? 0.016 : (0.035 + 0.0017 * (i % 43)) * u.wind.value)
        drops[i + 4] = drops[i + 1] + (w.snow ? 0.026 : 0.13 + 0.007 * (i % 49))
        drops[i + 5] = drops[i + 2]
      }
      geo.attributes.position.needsUpdate = true
    }
  }
  return {
    update,
    submerged,
    grotto: u.grotto.value,
    treasure: u.treasure.value,
    survey: {
      launch: u.launch, time: u.time, wind: u.wind, topo: u.topo, bathy: u.bathy, day: u.day, rain: u.rain,
      bedLight: u.sun, grotto: u.grotto, shadeAt: { value: new T.Vector4(0, 1e4, 1, 0) },
      shadeSize: { value: new T.Vector3(1, 1, 0) },
    },
    feet(shoes, y, dry, yaw, floorAt) {
      shadows.forEach((shade, i) => {
        shade.visible = dry
        if (!dry) return
        const p = shade.position
        p.set(0, -0.094, -0.044)
        shoes[i].localToWorld(p)
        const scale = 1 + Math.max(0, p.y - y) * 2
        shade.scale.setScalar(scale)
        p.y = (floorAt?.(p.x, p.z) ?? y) + 0.014
        shade.rotation.set(-Math.PI / 2, -yaw + Math.PI / 2, 0, 'YXZ')
      })
    },
    topo(enabled, plume = 0) {
      u.runoff.value = plume
      u.topo.value = enabled
    },
    wake(pos, yaw, speed, boat, swimming) {
      water.geometry = swimming ? near : flat
      water.position.set(swimming ? pos.x : 0, 0, swimming ? pos.z : 0)
      u.swimming.value = swimming
      u.beam.value = boat ? boat.beam * 0.42 : 0.259
      u.hull.value.set(pos.x, pos.z)
      u.heading.value.set(Math.sin(yaw), -Math.cos(yaw))
      u.moving.value = Math.min(1, speed)
      u.hullLength.value = boat?.length || 0
      u.propWash.value = boat ? clamp((speed - 1) / 2.7) : 0
    },
    stroke(player, swimmer, dt) {
      bubbles(player, swimmer, dt)
      if (!swimmer.swimming) return
      player.head.getWorldPosition(contact)
      const surface = 1 - T.MathUtils.smoothstep(swimmer.depth, 0.04, 0.57)
      u.swimmerHead.value.set(contact.x, contact.z, surface)
      u.strokePower.value = surface * swimmer.effort * (0.48 + 0.52 * Math.sin(swimmer.phase * Math.PI))
      for (const [i, shoe] of player.shoes.entries()) {
        shoe.getWorldPosition(contact)
        const lift = 1 - T.MathUtils.smoothstep(Math.abs(contact.y), 0.18, 0.46)
        u.heels.value[i].set(contact.x, contact.z, lift * surface * swimmer.effort)
      }
      if (!surface) return
      for (const [i, hand] of player.hands.entries()) {
        hand.getWorldPosition(contact)
        const pressure = (1 - T.MathUtils.smoothstep(Math.abs(contact.y), 0.08, 0.48))
        u.wash.value[i].set(contact.x, contact.z, pressure * surface * (0.3 + 0.58 * swimmer.effort))
      }
      if (!swimmer.beat) return
      const pull = swimmer.beat === 'pull'
      if (!pull && swimmer.effort < 0.3) return
      for (const [i, joint] of (pull ? player.hands : player.shoes).entries()) {
        joint.getWorldPosition(contact)
        const power = surface * (0.28 + (pull ? 0.41 : 0.6) * swimmer.effort)
        const { x, y } = u.heading.value
        const side = (i ? 1 : -1) * (pull ? 0.88 : 0.47)
        const aft = pull ? 0.47 : 0.88
        u.impulse.value[nextEddy].set(-y * side - x * aft, x * side - y * aft)
        u.eddies.value[nextEddy].set(contact.x, contact.z, 0, power)
        nextEddy = (nextEddy + 1) % u.eddies.value.length
      }
    },
    clearWash() {
      for (const v of u.wash.value) v.z = 0
    },
    bladeWash(i, powerPoint, amount) {
      u.wash.value[i].set(powerPoint.x, powerPoint.z, amount)
    },
    lineWake(x = 0, z = 0, strength = 0) {
      u.lineEntry.value.set(x, z, strength)
    },
    splash(x, z, strength = 1) {
      u.impact.value = strength
      u.hit.value.set(x, z)
      u.age.value = 0
    },
    render(close = 0) {
      renderer.getDrawingBufferSize(size)
      if (camera.position.y < 0) {
        const wet = shower.visible
        shower.visible = water.visible = false
        diveFrame.setSize(size.x, size.y)
        renderer.setRenderTarget(diveFrame)
        renderer.render(scene, camera)
        renderer.setRenderTarget(null)
        renderer.render(submerged, camera)
        water.visible = true
        shower.visible = wet
        return
      }
      const k = Math.min(0.72, 1100 / size.x)
      target.setSize(Math.floor(size.x * k), Math.floor(size.y * k))
      reflected.copy(camera)
      reflected.layers.disable(1)
      camera.getWorldDirection(look)
      reflected.position.y *= -1
      look.y *= -1
      reflected.up.set(0, -1, 0)
      reflected.lookAt(look.add(reflected.position))
      const wet = shower.visible
      water.visible = shower.visible = false
      renderer.clippingPlanes = clip
      renderer.setRenderTarget(target)
      renderer.shadowMap.autoUpdate = false
      renderer.render(scene, reflected)
      renderer.clippingPlanes = []
      renderer.shadowMap.autoUpdate = true
      if (close > 0) {
        frame.setSize(size.x, size.y)
        renderer.setRenderTarget(frame)
      } else renderer.setRenderTarget(null)
      water.visible = true
      shower.visible = wet
      renderer.render(scene, camera)
      if (close > 0) {
        focus.value = close
        renderer.setRenderTarget(null)
        renderer.render(lens, camera)
      }
    },
  }
}
