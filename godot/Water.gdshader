shader_type spatial;
render_mode unshaded, cull_disabled, fog_disabled;

#include "res://LakeLight.gdshaderinc"
varying vec3 wp;
varying vec2 shore_slope;
uniform vec3 swimmer;
uniform vec4 strokes[16];
instance uniform bool fine = false;
uniform vec2 halfLake;
uniform sampler2D bathy : filter_linear, repeat_disable;
uniform sampler2D depthMap : hint_depth_texture, filter_nearest, repeat_disable;
float bed_depth(vec2 p) {
 return dot(textureLod(bathy,(p*0.5+750.5)/1501.0,0.0).rg,vec2(256.0,1.0))*2.55;
}
void vertex(){
 if(!fine){
  vec2 q=VERTEX.xz/halfLake;
  vec2 center=clamp(round(CAMERA_POSITION_WORLD.xz/0.375)*0.375,36.0-halfLake,halfLake-36.0);
  VERTEX.xz=mix(center+round(q*96.0)*0.375,VERTEX.xz,step(vec2(0.999),abs(q)));
 }
 wp=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;
 // Leave the swimmer seam flat, and settle to datum before the eye crosses it.
 float strength=(1.0-smoothstep(21.0,34.0,distance(CAMERA_POSITION_WORLD.xz,wp.xz)))
     *smoothstep(0.08,0.34,CAMERA_POSITION_WORLD.y);
 if(swimmer.z>0.0){
  vec2 delta=abs(wp.xz-swimmer.xy);
  strength*=smoothstep(4.6,6.8,max(delta.x,delta.y));
 }
 shore_slope=vec2(0.);
 if(strength>0.0){
  strength*=1.0-smoothstep(0.32,1.35,bed_depth(wp.xz));
  float rise=shore_swell(wp.xz)*strength;
  vec2 tilt=cos(shore_phase(wp.xz))*vec2(1.,.54);
  shore_slope=-(vec2(1.63,.83)*tilt.x+vec2(-1.16,2.71)*tilt.y)*strength*(.024+.021*wind);
  VERTEX.y+=rise;
  wp.y+=rise;
 }
 if(fine){
  float lift=0.0;
  for(int i=0;i<16;i++){
   float t=time-strokes[i].z;
   if(t<0.0 || t>0.86) continue;
   float r=length(wp.xz-strokes[i].xy)-t*1.16;
   lift+=0.047*strokes[i].w*cos(19.0*r)*exp(-26.0*r*r-3.6*t);
  }
  VERTEX.y+=lift*(1.0-smoothstep(2.9,3.92,length(VERTEX.xz)));
  wp.y+=VERTEX.y;
 }
}

uniform sampler2D mirror : filter_linear, repeat_disable;
uniform sampler2D growth : filter_linear, repeat_disable;
uniform bool topo;
uniform vec4 launch;
uniform float runoff;
uniform vec3 mouthA;
uniform vec3 mouthB;
uniform vec2 hit;
uniform vec4 animal_wakes[3]; // xz position, spatial scale, strength
uniform vec2 animal_course;
uniform vec4 swell;
uniform vec4 passing_body;
uniform float passing_strength;
uniform vec3 otter_contact;
uniform vec3 wildlife_ring = vec3(0.,0.,-10.);
uniform vec2 heading;
uniform vec3 lineEntry;
uniform vec3 hull;
uniform vec2 dimensions;
uniform float prop_wash;
uniform vec3 wash_left;
uniform vec3 wash_right;
uniform vec2 course;
uniform float age;
uniform float impact;


float waves(vec2 p){
 float t=time*(0.6+wind*0.45);
 mat2 m=mat2(vec2(0.87,0.5),vec2(-0.5,0.87));
 float r=value_noise(p*vec2(1.4,3.2)+vec2(0.3,-0.73)*t);
 r+=0.48*value_noise(m*p*vec2(4.0,9.0)+vec2(0.8,1.0)*t);
 r+=0.23*value_noise(p*vec2(11.0,18.0)-t*1.5);
 r+=0.12*value_noise(m*p*vec2(22.0,35.0)+t*2.3);
 return r;
}
void fragment(){
 vec3 v=CAMERA_POSITION_WORLD-wp;
 float dist=length(v);v/=max(dist,0.00001);
 vec2 p=wp.xz;
 float s=0.54+wind*0.37;
 vec2 q=mat2(vec2(0.87,0.5),vec2(-0.5,0.87))*p*0.85;
 float b=waves(q);
 vec2 slope=vec2(waves(q+vec2(0.034,0.0)),waves(q+vec2(0.0,0.034)))-b;
 // Filter fine wavelets at grazing incidence. Keep long swells across the basin.
 float far=smoothstep(12.0,92.0,dist);
 slope*=s*vec2(0.31,0.38)*(1.0-0.88*far);
 slope+=0.022*s*vec2(sin(p.x*1.1+p.y*2.7+time*0.91),sin(p.y*2.1-time*0.73))*(1.0-far);
 float foam=0.0;
 if(swimmer.z>0.0){
  vec2 relative=abs(p-swimmer.xy);
  if(!fine && max(relative.x,relative.y)<4.0) discard;
  if(fine){
   vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));
   slope+=n.xz*sign(n.y);
   for(int i=0;i<16;i++){
    float t=time-strokes[i].z;
    if(t<0.0 || t>0.86) continue;
    float r=length(p-strokes[i].xy);
    foam+=strokes[i].w*exp(-6.0*t-10.0*abs(r-1.1*t))*(.36+.44*value_noise(p*32.0));
   }
  }
 }
 if(lineEntry.z>0.0){
  vec2 cut=p-lineEntry.xy;
  float tail=dot(heading,cut);
  float width=abs(dot(cut,vec2(heading.y,-heading.x)));
  float trail=1.0-smoothstep(0.0,1.9*lineEntry.z,tail);
  float size=0.055+0.105*smoothstep(6.0,36.0,dist);
  float split=width-0.35*tail+0.036*sin(13.0*tail+time*8.0);
  float crest=exp(-abs(split)/size)*trail*smoothstep(-0.12,0.05,tail);
  float boil=exp(-length(cut)/(size*2.0));
  slope+=cut/(0.16+length(cut))*(crest*0.35+boil*0.47)*lineEntry.z;
  foam+=(crest+boil)*lineEntry.z*(0.69+0.39*value_noise(p*7.0-time*3.0));
 }
 for(int i=0;i<2;i++){
  vec3 wash=i==0?wash_left:wash_right;
  if(wash.z>0.0){
   vec2 delta=p-wash.xy;
   float radius=length(delta);
   float pulse=(1.0-smoothstep(0.03,0.51,radius))*wash.z;
   slope+=delta/(0.06+radius)*pulse*0.52*sin(radius*32.0-time*12.0);
   foam+=pulse*0.55*value_noise(21.0*p+time);
  }
 }
 if(hull.z>0.0){
  vec2 aft=p-hull.xy;
  float along=-dot(aft,course);
  float beam=dimensions.y;
  float cross_track=dot(aft,vec2(course.y,-course.x));
  if(prop_wash>0.0){
   float trail=along-dimensions.x*0.45;
   float span=0.19+0.092*max(trail,0.0);
   float plume=exp(-cross_track*cross_track/(span*span))*smoothstep(-0.28,0.54,trail)
    *exp(-max(0.0,trail)/(0.8+5.0*prop_wash));
   foam+=plume*prop_wash*(0.37+1.17*value_noise(6.0*p+course*time*4.5));
   slope+=plume*prop_wash*0.13*vec2(sin(time*17.0+trail*9.0),cos(cross_track*22.0+time*13.0));
  }
  float edge=abs(cross_track)-beam-0.27*along;
  float wake=exp(-abs(edge)*8.0)*smoothstep(-beam,beam,along)*exp(-max(along,0.0)*(0.54-0.4*prop_wash));
  float bow=exp(-abs(length(aft)-beam-0.07*sin(time*6.0)-0.09*(value_noise(p*7.0)-0.5))*16.0);
  foam+=hull.z*(wake*0.68+bow*0.22)*(0.57+0.85*value_noise(p*4.0-time*2.0));
  float crest=length(aft-course*beam*0.62)-beam*0.87;
  foam+=hull.z*0.38*exp(-abs(crest)*17.0)*(1.0-smoothstep(-0.12,0.04,along));
 }
 if(dot(animal_course,animal_course)>.5){
  for(int i=0;i<3;i++){
   vec4 animal=animal_wakes[i];
   if(animal.z<=0. || animal.w<=0.) continue;
   vec2 delta=(animal.xy-p)/animal.z;
   float along=dot(delta,animal_course);
   if(along<0. || along>2.4) continue;
   vec2 side=vec2(-animal_course.y,animal_course.x);
   float span=dot(side,delta);
   float edge=abs(span)-.18-.32*along;
   if(abs(edge)>.35) continue;
   float crest=animal.w*exp(-abs(edge)*11.)*smoothstep(0.,.25,along)*(1.-smoothstep(.25,2.4,along));
   slope+=side*sign(span)*crest*.24*cos(edge*22.);
   foam+=crest*(.22+.38*value_noise(p*11.-time*2.));
  }
 }
 if(swell.w>0.){
  vec2 delta=p-swell.xy;
  float d=length(delta);
  float front=d-swell.z;
  float pulse=exp(-abs(front)*1.46)*swell.w;
  slope+=delta/(.1+d)*.32*sin(front*9.)*pulse;
  foam+=.27*pulse;
 }
 if(otter_contact.z>0.){
  vec2 delta=p-otter_contact.xy;
  float radius=length(delta);
  if(radius<.32){
   float edge=radius-.160-.008*sin(time*4.)-.012*(b-.5);
   float lift=exp(-abs(edge)*78.)+.36*exp(-abs(edge-.048)*72.);
   slope+=delta/(radius+.01)*lift*.28*otter_contact.z;
   foam+=lift*.55*otter_contact.z;
  }
 }
 float since=time-wildlife_ring.z;

 if(since>=0.0 && since<1.5){
  vec2 d=p-wildlife_ring.xy;
  float radius=length(d);
  float curl=radius-.09-.84*since;
  float ripple=(1.-smoothstep(.1,1.5,since))*exp(-abs(curl)*16.);
  slope+=d/(.04+radius)*cos(curl*41.)*.23*ripple;
  foam+=.26*ripple;
 }
 vec2 rel=p-hit;
 float r=max(0.0,length(rel)+0.139*(value_noise(p*4.8+time*0.31)-0.5)+0.053*sin(rel.y*11.0+rel.x*3.0));
 // Widen the ripples at casting distance to keep the crests above a pixel.
 float spread=1.0+2.7*smoothstep(6.0,40.0,dist);
 float ring=(exp(-abs(r-age*1.27)*16.0/spread)+0.56*exp(-abs(r-age*0.88)*21.0/spread))*exp(-age*0.86);
 foam+=impact*ring*0.22;
 slope+=rel/(0.04+length(rel))*cos(26.0*r-age*18.0)*0.23*ring*impact;
 foam+=impact*(ring*(0.33+0.41*far)+0.7*exp(-r*4.0/spread-age*3.0));
 if(rain>0.0){
 vec2 pp=p*1.85;
 float t=fract(lake_hash(floor(pp))+time*1.64);
 vec2 dr=fract(pp)-0.5;
 foam+=rain*0.26*(1.0-far)*exp(-abs(length(dr)-t*0.48)*53.0)*(1.0-t);
 slope+=rain*(1.0-far)*dr*cos((length(dr)-t*0.48)*56.0)*exp(-abs(length(dr)-t*0.48)*14.0)*(1.0-t);
 }
 slope+=shore_slope*.66;
 vec3 normal=normalize(vec3(slope.x,1.0,slope.y));
 vec3 refl=reflect(-v,normal);
 float fres=pow(1.0-clamp(dot(v,normal),0.0,1.0),3.0);
 // Mirroring with a downward up vector reverses the horizontal axis.
 vec2 uv=SCREEN_UV;
 uv.x=1.0-uv.x;
 uv+=vec2(dot(slope,v.zx*vec2(-1.0,1.0)),dot(slope,v.xz))*vec2(0.14,-0.32)*clamp(18.0/dist,0.09,1.0);
 // SubViewport has no mip chain. Sample a four-tap footprint.
 vec2 span=(0.54+1.42*smoothstep(4.0,42.0,dist))/vec2(textureSize(mirror,0));
 vec2 flip=span*vec2(-1.0,1.0);
 vec3 blurred=(texture(mirror,uv+span).rgb+texture(mirror,uv-span).rgb+texture(mirror,uv+flip).rgb+texture(mirror,uv-flip).rgb)*0.25;
 // The viewport stores display RGB. Apply the 0.59 lift in display space.
 vec3 reflected=pow(max(blurred,vec3(0.0)),vec3(0.59));
 vec3 deep=mix(vec3(0.013,0.115,0.176),vec3(0.035,0.337,0.316),0.18+0.52*value_noise(p*0.14));
 deep*=0.27+day*0.73;
 vec3 col=mix(deep,reflected*vec3(0.895,0.977,1.0),0.24+0.694*fres);
 float a=length(refl-(sunlight>0.0?sun:moon));
 float glitter=(pow(max(0.0,1.0-a*a*0.5),680.0)*2.7+exp(-a*13.0)*0.37)*(1.0-0.88*far)*(sunlight+moonlight);
 col+=mix(vec3(0.5,0.68,1.0),vec3(1.0,0.819,0.496),day)*glitter*(1.0-cloud*0.96);
 col+=0.016*(b-0.8)*(1.0-far);
 float bubbles=value_noise(mat2(vec2(0.86,0.5),vec2(-0.5,0.86))*p*16.0+time*1.3+3.0*slope)*0.6+0.4*value_noise(p*34.0-time);
 col=mix(col,vec3(0.78,0.94,0.96)*(0.52+0.48*day),clamp(foam*(0.21+1.09*smoothstep(0.33,0.74,bubbles)),0.0,0.85));
 float steam=smoothstep(26.0,250.0,dist)*exp(-dist*0.0013)*(0.4+value_noise(p*0.02+time*0.032))*(0.12+0.26*dusk);
 col=mix(col,mix(vec3(0.34,0.465,0.57),vec3(1.0,0.894,0.737),day),steam);
 float shallow=bed_depth(p);
 float green=texture(growth,(wp.xz+1500.0)/3000.0).r;
 float tendrils=smoothstep(0.32,0.74,value_noise(p*1.48+slope)*0.58+value_noise(p*0.34)*0.42);
 col=mix(col,vec3(0.12,0.255,0.115)*(0.25+day*0.75),green*(0.26+0.53*tendrils)*(1.0-smoothstep(14.0,118.0,dist)));
 float plume=0.0;
 if(runoff>0.0){
   vec2 a=(p-mouthA.xy)/(30.0+120.0*runoff);
   vec2 b=(p-mouthB.xy)/(30.0+120.0*runoff);
   plume=runoff*max(mouthA.z*exp(-dot(a,a)),mouthB.z*exp(-dot(b,b)));
   col=mix(col,vec3(0.32,0.248,0.128)*(0.26+0.74*day),plume*(0.68-0.45*fres));
 }
 float opacity=clamp(0.56+0.5*fres+0.26*smoothstep(2.0,13.0,dist)+glitter+foam*0.5,0.44,1.0);
 // Use the actual ray to the first solid surface. This also finds a rock
 // or pier post between survey samples, without painting a fixed contour.
 float bank=(1.0-smoothstep(15.0,38.0,dist))*(1.0-smoothstep(0.75,1.65,shallow));
 if(bank>0.0){
  float depth=textureLod(depthMap,SCREEN_UV,0.0).r;
  vec4 eye=INV_PROJECTION_MATRIX*vec4(SCREEN_UV*2.0-1.0,depth,1.0);
  float path=max(0.0,length(eye.xyz)/max(eye.w,0.000001)-dist);
  float thin=bank*(1.0-smoothstep(0.12,1.85,path));
  float thin_film=0.14+0.52*fres+0.25*smoothstep(0.0,1.05,path);
  opacity=mix(opacity,min(opacity,thin_film+foam*0.54+glitter),thin);
  float edge=1.0-smoothstep(0.008,0.078+0.065*bubbles,path);
  float lace=edge*thin*smoothstep(0.31,0.77,bubbles)*(0.28+0.54*smoothstep(-0.02,0.045,wp.y));
  col=mix(col,vec3(0.81,0.91,0.85)*(0.24+0.76*day),lace);
  opacity=mix(opacity,0.83,lace);
 }
 opacity=mix(opacity,1.0,0.7*plume);
 // Keep the first submerged ribs visible through the launch shallows.
 vec2 delta=p-launch.xy;
 float apron=abs(dot(delta,launch.wz));
 float toe=abs(dot(delta,vec2(-launch.z,launch.w)));
 float shallows=(1.0-smoothstep(4.9,5.8,apron))*(1.0-smoothstep(0.8,2.27,toe+0.22*b));
 // Depth pixels clamp dry samples to zero before filtering. At this
 // apron the first wet triangles interpolate to 20–24 cm on the chart.
 float contact=smoothstep(0.22,0.45,shallow+0.08*(bubbles-0.5)+0.061*(b-0.84));
 float film=0.22+0.28*fres+0.32*foam+0.18*bubbles;
 opacity=mix(opacity,film*(0.046+0.954*contact),shallows*(1.0-smoothstep(16.0,34.0,dist)));
 if(passing_strength>0. && !topo){
  vec2 delta=p-passing_body.xy+.34*slope;
  vec2 axis=passing_body.zw;
  vec2 local=vec2(dot(delta,axis),dot(delta,vec2(-axis.y,axis.x)));
  float shade=1.-smoothstep(.45,1.23,length(local/vec2(2.96,.97))+.22*(b-.8));
  col*=1.-.38*shade*passing_strength;
  opacity*=1.-.09*shade*passing_strength;
 }
 if(topo) opacity=mix(0.19+0.08*fres,opacity,smoothstep(75.0,180.0,dist));
 ALBEDO=pow(clamp(col,vec3(0.0),vec3(1.0)),vec3(2.2)); ALPHA=opacity;
}
