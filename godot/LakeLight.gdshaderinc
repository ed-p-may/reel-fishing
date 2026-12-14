float lake_hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(0.1031,0.1030,0.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float value_noise(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.0-2.0*f);
 return mix(mix(lake_hash(i),lake_hash(i+vec2(1,0)),f.x),mix(lake_hash(i+vec2(0,1)),lake_hash(i+1.0),f.x),f.y);
}
float fbm(vec2 p){
 float r=0.0, a=0.52;
 for(int i=0;i<5;i++){
 r+=a*value_noise(p);p=mat2(vec2(1.65,1.24),vec2(-1.24,1.65))*p+3.1;a*=0.5;
 }
 return r;
}
uniform float time;
uniform float day;
uniform float cloud;
uniform float wind;
uniform float rain;
uniform float dusk;
uniform vec3 sun;
uniform vec3 moon;
uniform float sunlight;
uniform float moonlight;
