shader_type spatial;
render_mode unshaded, cull_front, fog_disabled, depth_draw_never;

#include "res://LakeLight.gdshaderinc"
varying vec3 wp;
void vertex(){wp=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;}

uniform vec3 moonSun;
uniform float sunRadius;
uniform float moonRadius;
uniform float fraction;
uniform mat3 starsRotation;
uniform float bow;
uniform float veil;
uniform vec4 meteor;
uniform vec4 formation;
uniform vec4 trail;

// Angle around the antisolar point. The secondary spectrum runs inward.
vec3 spectrum(float x){
 vec3 band=(vec3(.74,.48,.2)-x)*vec3(4.45,4.9,4.65);
 return exp(-band*band);
}
vec3 rainbow(vec3 ray,vec3 color){
 float theta=acos(clamp(dot(ray,-sun),-1.,1.));
 float scale=bow*smoothstep(.015,.16,ray.y);
 float primary=(theta-.695)/.044;
 float secondary=(.938-theta)/.068;
 float gap=smoothstep(.73,.76,theta)*(1.-smoothstep(.86,.90,theta));
 color*=1.-.10*gap*scale;
 return color+scale*(spectrum(primary)*.204+spectrum(secondary)*.094)*(1.25-.6*color);
}
vec3 aurora(vec3 ray){
 // Folded curtains low over true north, with a narrow green lower edge.
 float x=ray.x;
 float phase=.017*time;
 float width=smoothstep(.28,.85,-ray.z);
 float fold=.027*sin(9.*x+phase)+.018*sin(18.*x-phase*1.3);
 float y=ray.y-.106-fold;
 float u=x*9.+1.7*sin(5.*x+phase)+y*.74;
 float rays=.40+.38*value_noise(vec2(u*5.,phase))+.22*value_noise(vec2(u*18.,phase));
 float band=smoothstep(-.042,.013,y)*exp(-9.*max(y,0.));
 vec3 light=vec3(.15,.36,.135)*band+vec3(.115,.021,.082)*exp(-84.*(y-.128)*(y-.128));
 return light*width*rays*(.6+.4*sin(u*.97-phase))*smoothstep(.0,.08,ray.y);
}

float starlight(vec3 ray){
 // Sample a thin spherical shell in 3D so stars don't converge at a texture pole.
 vec3 p=ray*94.0;
 vec3 cell=floor(p);
 vec2 id=cell.xy+cell.z*vec2(17.13,43.71);
 vec3 jitter=vec3(lake_hash(id+1.0),lake_hash(id+2.0),lake_hash(id+3.0))-0.5;
 vec3 r=fract(p)-0.5-0.52*jitter;
 return pow(lake_hash(id),6.0)*exp(-61.0*dot(r,r));
}
void fragment(){
 vec3 d=normalize(wp-CAMERA_POSITION_WORLD);
 float h=max(0.0,d.y);
 float a=length(sun-d),clear=1.0-cloud*0.9;
 vec3 gold=vec3(1.0,0.686,0.412);
 vec3 base=mix(vec3(0.487,0.735,0.849),vec3(0.083,0.343,0.59),smoothstep(0.0,0.72,h));
 vec3 rim=mix(vec3(1.0,0.932,0.782),vec3(1.0,0.63,0.41),dusk*0.88);
 base=mix(base,rim,exp(-h*(5.8-2.7*dusk)));
 base=mix(base,vec3(0.85,0.86,0.847)-h*0.255,cloud*0.86);
 base=mix(vec3(0.042,0.096,0.191)+vec3(0.16,0.19,0.2)*exp(-h*6.0),base,day);
 float m=length(d-moon);
 float aa=0.55*length(fwidth(d));
 float disk=1.0-smoothstep(moonRadius-aa,moonRadius+aa,m);
 float night=1.0-smoothstep(-0.23,-0.055,sun.y);
 if(night>0.0) base+=starlight(starsRotation*d)*(1.0-disk)*night*(1.0-cloud)*smoothstep(0.0,0.4,h);
 if(veil>0. && d.z<-.28) base+=veil*aurora(d)*night*(1.-disk);
 if(formation.w>0. && dot(d,formation.xyz)>.995){
  vec3 side=normalize(cross(formation.xyz,vec3(0.,1.,0.)));
  vec3 up=cross(side,formation.xyz);
  vec2 q=vec2(dot(d,side),dot(d,up));
  float r=min(length(q-vec2(0.,.016)),length(vec2(abs(q.x)-.017,q.y+.012)));
  float core=r/max(.00155,aa);
  base+=formation.w*vec3(1.,.86,.66)*(1.35*exp(-.5*core*core)+.38*exp(-r*147.));
 }
 if(meteor.w>0. && dot(meteor.xyz,d)>.97){
  float along=-dot(d,trail.xyz);
  float progress=clamp(along/max(.0001,trail.w),0.,1.);
  float dist=length(d-normalize(meteor.xyz-trail.xyz*clamp(along,0.,trail.w)));
  float r=dist/max(aa*.76,.00056);
  float line=(exp(-r*r)+.13*exp(-.07*r*r))*(1.-progress);
  float core=length(d-meteor.xyz)/max(aa,.0008);
  base+=vec3(.84,.91,1.)*meteor.w*(.82*line+.8*exp(-.5*core*core));
 }
 vec2 p=d.xz/(h+0.075)*1.85+time*0.004*wind;
 float n=fbm(p*vec2(0.65,1.42)+fbm(p*1.3)*0.72);
 float edge=fbm((p+0.057*sun.xz)*vec2(0.65,1.42)+fbm(p*1.3)*0.72)-n;
 float puff=smoothstep(0.65-cloud*0.42,0.83-cloud*0.44,n)*smoothstep(0.0,0.14,h);
 vec3 shade=mix(vec3(1.0,0.98,0.94),vec3(0.36,0.462,0.56),clamp((n-0.5)*1.1+cloud*0.4,0.0,1.0));
 shade=mix(shade,gold,dusk*0.28)+clamp(-edge*1.3,-0.12,0.21)*clear;
 float halo=(0.28*exp(-a*2.5)+0.2*exp(-a*8.0)+0.32*exp(-a*36.0))*clear*day;
 base=mix(base,mix(vec3(1.0,0.84,0.59),vec3(1.0,0.965,0.92),smoothstep(0.0,0.5,h)),halo);
 float above=smoothstep(-aa,aa,d.y);
 base+=vec3(1.0,0.91,0.71)*(1.0-smoothstep(sunRadius-aa,sunRadius+aa,a))*clear*above;
 vec3 silver=mix(vec3(1.0,0.73,0.49),vec3(0.87,0.93,1.0),smoothstep(0.0,0.18,h));
 base+=silver*moonlight*(0.14*exp(-m*9.0)+0.18*exp(-m*82.0))*(1.0-cloud);
 if(disk>0.0){
   // Project the ray onto the lunar disk and recover the near-side surface normal.
   vec3 tangent=(d-moon*dot(d,moon))/moonRadius;
   vec3 normal=tangent-moon*sqrt(max(0.0,1.0-dot(tangent,tangent)));
   float incidence=dot(normal,moonSun);
   float lit=smoothstep(-0.08,0.08,incidence)*(0.74+0.26*max(0.0,incidence));
   float contrast=(1.0-0.54*day)*smoothstep(0.001,0.03,fraction);
   base+=silver*lit*disk*contrast*above*(1.0-cloud*cloud);
 }
 base=mix(base,shade*mix(vec3(0.15,0.23,0.36),vec3(1.0),day),puff*0.94);
 if(bow>0.) base=rainbow(d,base);
 ALBEDO=pow(clamp(base+(lake_hash(FRAGCOORD.xy)-0.5)*0.006,vec3(0.0),vec3(1.0)),vec3(2.2));
}
