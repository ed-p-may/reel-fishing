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

// Two crossing wave trains. Share the phase with the wet edges on land and rock.
vec2 shore_phase(vec2 p) {
 float t = time * (0.85 + 0.22 * wind);
 return vec2(dot(p, vec2(1.63, 0.83)),dot(p, vec2(-1.16, 2.71))) - vec2(3.06,4.27)*t;
}
float shore_swell(vec2 p) {
 return dot(sin(shore_phase(p)),vec2(1.,.54)) * (0.024 + 0.021*wind);
}

float caustic(vec2 p,float depth){
  vec2 uv=p*1.64+0.22*sin(p.yx*3.2+time*0.6)+0.16*sin(p*4.6-time*0.87);
  vec2 nearest=vec2(8.0);
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){
    vec2 cell=vec2(float(x),float(y));
    float phase=6.28*lake_hash(floor(uv)+cell);
    vec2 delta=fract(uv)-cell-0.5-0.35*sin(vec2(phase,phase*3.0)+time*0.86);
    float r=dot(delta,delta);
    nearest.y=min(nearest.y,max(nearest.x,r));
    nearest.x=min(nearest.x,r);
  }
  float width=0.047+0.012*depth;
  float gap=sqrt(nearest.y)-sqrt(nearest.x);
  return exp(-gap/width)*(0.52+0.48*value_noise(uv+time*0.25));
}
