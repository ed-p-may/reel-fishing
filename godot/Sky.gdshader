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
 ALBEDO=pow(clamp(base+(lake_hash(FRAGCOORD.xy)-0.5)*0.006,vec3(0.0),vec3(1.0)),vec3(2.2));
}
