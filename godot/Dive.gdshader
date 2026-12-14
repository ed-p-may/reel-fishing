shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_test_disabled, depth_draw_never;
#include "res://LakeLight.gdshaderinc"

uniform sampler2D sceneColor : hint_screen_texture, filter_nearest, repeat_disable;
uniform sampler2D depthMap : hint_depth_texture, filter_nearest, repeat_disable;
uniform float runoff;
uniform float silt;

void vertex() {
    POSITION = vec4(VERTEX.xy, 1.0, 1.0);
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

vec3 rainChop(vec3 col,vec2 p,vec2 swell,float crest,float cap,float glint,float d,vec3 tint,float strengthMix){
  vec2 grid=p*3.7+swell*0.34+0.11*vec2(glint,crest);
  float drop=lake_hash(floor(grid));
  float age=fract(time*1.4+drop);
  vec2 local=fract(grid)-0.5-0.21*vec2(sin(drop*35.0),cos(drop*91.0));
  float chop=value_noise(p*vec2(14.0,23.0)+swell*3.0+time*0.64);
  float wake=value_noise(p*vec2(22.0,9.0)+cap*0.64-time*0.86);
  float r=length(local)+0.081*(chop-0.5)+0.062*(wake-0.5);
  float arc=0.5+0.5*dot(local/max(0.02,length(local)),vec2(sin(drop*60.0),cos(drop*60.0)));
  float broken=smoothstep(0.41,0.73,0.53*chop+0.21*wake+0.38*arc);
  col=mix(col,tint*(0.42+0.68*chop+0.53*wake),strengthMix);
  float ring=r-0.35*age;
  float strength=(0.41+0.67*drop)*(0.56+0.49*crest)*broken*(1.0-smoothstep(2.0,5.4,d));
  float flash=exp(-abs(ring)*37.0)*(1.0-age)*strength;
  col+=vec3(0.42,0.53,0.39)*flash*rain;
  col+=vec3(0.039,0.066,0.048)*cos(ring*61.0)*exp(-abs(ring)*12.0)*strength;
  return col;
}

// From below, the bright window of sky breaks into patches as
// the local surface slope crosses the angle of total reflection.
vec3 surfaceLight(vec2 p,vec2 swell,vec3 ray,float glint,float ambient,float d){
  // Intersect two families of travelling waves. The one coming toward
  // the viewer contributes most to the apparent slope of the surface.
  vec2 q=p+0.26*swell+0.053*vec2(value_noise(p*4.7+time*0.46),value_noise(p*3.2-time*0.61));
  vec2 phase=q*vec2(6.73,5.13)+1.6*swell+q.yx*vec2(0.67,-0.54)+time*vec2(-6.4,5.4);
  vec2 wave=sin(phase+1.19*sin(q.yx*2.7+time*0.94));
  vec2 crest=sin(q*vec2(14.0,19.0)+wave*1.13+q.yx*2.6+time*vec2(9.0,-11.7));
  vec2 detail=sin(q*vec2(39.0,34.0)+wave*2.6+crest*1.26+q.yx*6.0+time*vec2(-18.0,16.0));
  vec2 slope=wave*0.098+crest*0.047+detail*0.031;
  float face=dot(slope,ray.xz);
  float facet=value_noise(q*vec2(8.0,13.0)+crest*0.34+swell*0.38+time*0.66);
  float window=smoothstep(0.611,0.697,ray.y+face+0.084*(glint-0.5)+(0.043+0.057*rain)*(facet-0.5));
  float back=dot(wave,ray.xz)*(1.0-smoothstep(5.0,11.0,d));
  float cap=value_noise(q*vec2(13.0,19.0)+wave+time*0.9);
  float spark=smoothstep(0.041,0.121,face+0.045*(cap-0.5));
  float curl=value_noise(q*vec2(3.3,7.6)+crest*0.13+wave*0.17+time*0.41);
  float lip=smoothstep(0.46,0.89,0.62*curl+0.41*cap+0.18*back);
  vec3 reflected=vec3(0.007,0.064,0.089)*(0.71+0.37*back+0.21*spark+0.29*glint+0.57*curl);
  reflected+=vec3(0.16,0.217,0.195)*lip*(0.17+0.68*cap);
  float glimmer=smoothstep(0.16,0.79,0.62*facet+0.41*cap+0.12*back);
  vec3 sky=vec3(0.68,0.92,1.0)*(0.14+0.21*glint+0.23*back+0.72*glimmer+0.28*lip);
  if(rain>0.0){
    float chop=value_noise(p*vec2(12.4,15.1)+swell+0.126*crest-time*0.93);
    float broken=dot(detail,ray.xz)*0.087+0.22*(chop-0.5)+0.096*(cap-0.5);
    float cloudWindow=smoothstep(0.534,0.773,ray.y+face*0.71+broken);
    window=mix(window,cloudWindow,rain);
    sky*=0.42+0.83*chop+0.39*facet;
  }
  vec3 col=mix(reflected,sky,window);
  if(rain>0.0) col=rainChop(col,p,swell,0.5+0.5*wave.x,cap,glint,d,vec3(0.047,0.157,0.196),0.34);
  float distanceFade=smoothstep(7.0,15.0,d);
  return mix(col,vec3(0.014,0.092,0.109)*(0.61+0.59*curl+0.27*cap),distanceFade)*ambient*(1.0-0.64*cloud);
}


void fragment() {
    // Forward+ reverse Z. Reconstruct the first opaque hit in metres.
    vec2 screen = SCREEN_UV;
    vec4 eye = INV_PROJECTION_MATRIX * vec4(screen * 2.0 - 1.0, texture(depthMap, screen).r, 1.0);
    vec3 view = eye.xyz / max(eye.w, 0.000001);
    vec3 normal = normalize(cross(dFdy(view), dFdx(view)));
    if (dot(normal,view)>0.0) normal = -normal;
  vec3 delta=mat3(INV_VIEW_MATRIX)*view;
  vec3 ray=normalize(delta);
  float ceiling=ray.y>0.0 ? -CAMERA_POSITION_WORLD.y/ray.y : 100000.0;
  float d=min(36.0,min(length(delta),ceiling));
  vec3 hit=CAMERA_POSITION_WORLD+ray*d;

  // Refraction bends even a low sun toward the vertical.
  vec3 source=sunlight>0.0?sun:moon;
  vec2 slope=source.xz/sqrt(1.78-dot(source.xz,source.xz));
  vec3 lightDir=normalize(vec3(slope.x,1.0,slope.y));
  float facing=max(0.0,dot(ray,lightDir));
  float direct=(sunlight+0.16*moonlight)*(1.0-0.94*cloud);
  float ambient=0.095+0.905*day;
  float depth=-CAMERA_POSITION_WORLD.y;
  float light=exp(-depth*0.098);
  float upward=smoothstep(-0.65,1.0,ray.y);
  vec3 haze=mix(vec3(0.001,0.012,0.036),vec3(0.025,0.36,0.40),pow(upward,1.65)*light);
  haze*=ambient*(1.0-0.33*cloud);
  haze=mix(haze,vec3(0.108,0.205,0.079)*ambient*(0.41+0.76*upward),silt);
  // In the shallow arms, resolve close stems before the distant
  // green veil takes over. Advect soft clouds in lake coordinates.
  float cove=smoothstep(0.24,0.83,silt);
  vec3 mid=CAMERA_POSITION_WORLD+ray*min(0.52*d,4.2);
  vec2 eddy=mid.xz+mid.y*vec2(0.53,0.81)+time*vec2(0.026,-0.013);
  float plume=0.71*value_noise(eddy*0.54)+0.29*value_noise(eddy*1.41-time*0.029);
  float path=d*mix(1.0,(0.38+0.62*smoothstep(1.0,8.0,d))*(0.76+0.48*plume),cove);
  vec3 transmission=exp(-vec3(0.277,0.119,0.135)*path*(1.0+0.28*runoff+silt*1.5));
  float suspended=ambient*(1.0-0.32*cloud)*cove;
  float backlight=smoothstep(-0.35,0.5,ray.y)*(0.43+0.85*plume);
  haze=mix(haze,vec3(0.081,0.137,0.058)*ambient*(0.38+upward)*(0.6+0.45*plume),cove);
  haze+=suspended*(vec3(0.075,0.067,0.027)*max(0.0,-ray.y)+
    vec3(0.079,0.095,0.067)*backlight*exp(-0.36*depth));
  transmission*=1.0-smoothstep(19.0,35.0,d);
  vec4 sampleColor=texture(sceneColor,screen);
  vec3 col=sampleColor.rgb;

  float screenLight=1.0;
  if(ceiling<=min(36.0,length(delta))){
    vec2 p=hit.xz;
    vec2 swell=vec2(value_noise(p*2.0+time*0.47),value_noise(p*3.0-time*0.53))-0.5;
    float ripple=value_noise(p*vec2(5.0,12.0)+swell*3.0+time*0.66);
    float glint=ripple+0.37*swell.x;
    vec3 top=surfaceLight(p,swell,ray,glint,ambient,d);
    if(cove>0.0){
      vec2 wave=p*vec2(1.8,2.9)+0.47*swell-time*vec2(0.17,0.34);
      float crest=value_noise(wave+0.45*glint);
      float cap=value_noise(wave*vec2(2.1,4.6)+crest*1.6+time*0.48);
      float rippleLight=smoothstep(0.42,0.94,0.6*cap+0.4*crest);
      vec3 ceilingLight=vec3(0.088,0.147,0.088)*(0.51+0.55*glint+0.93*rippleLight);
      if(rain>0.0){
        ceilingLight=rainChop(ceilingLight,p,swell,crest,cap,glint,d,vec3(0.129,0.195,0.141),0.75);
      }
      ceilingLight+=vec3(0.26,0.263,0.137)*direct*pow(rippleLight,4.0);
      float fade=1.0-smoothstep(3.9,10.4,d);
      top=mix(top,ceilingLight*ambient*(1.0-0.36*cloud),cove*0.96);
      top=mix(haze,top,1.0-cove*(1.0-fade));
    }
    // The upper water column transmits more of the sky than
    // oblique rays crossing the bed at the same distance.
    transmission=mix(transmission,sqrt(transmission),(0.88-0.34*cloud)*(1.0-cove)*smoothstep(0.12,0.6,ray.y));
    col=top+vec3(1.0,0.94,0.68)*direct*(1.0+glint*2.0)*
      (pow(facing,36.0)*0.43+pow(facing,350.0)*2.0);
  }else{
    float grain=caustic(hit.xz-hit.y*slope,max(0.0,-hit.y));
    col*=vec3(1.18,1.63,1.65)*(0.43+0.64*ambient);
    col*=mix(vec3(1.0),vec3(0.59,0.8,0.92),smoothstep(5.0,15.0,-hit.y));
    float up=max(0.0,(mat3(INV_VIEW_MATRIX)*normal).y);
    float mottling=0.37+0.69*value_noise(hit.xz*0.61+time*0.08);
    float focus=direct*exp(hit.y*0.19)*grain*mottling*(0.14+0.86*up);
    col+=focus*(col+0.084)*2.68*(1.0-0.63*silt);
    // Catch the incoming light on shallow upward faces. Use the
    // same moving entry pattern that illuminates the column.
    float high=smoothstep(-4.32,-1.87,hit.y)*(1.0-cove)*direct;
    screenLight=mix(1.0,0.18,(1.0-cove)*(1.0-smoothstep(7.0,13.0,d)));
    float shelf=(0.094+0.91*smoothstep(0.16,0.79,up))*high*(1.0-smoothstep(12.0,23.0,d));
    vec2 pool=hit.xz-hit.y*slope;
    float patchLight=value_noise(pool*0.78+0.07*time);
    float lace=value_noise(pool*vec2(8.0,16.0)+0.43*grain+time*0.39);
    float ripple=sin(pool.x*11.0+pool.y*27.0+lace*5.1+time*2.1);
    ripple=smoothstep(0.78,1.0,ripple)*smoothstep(0.26,0.66,lace);
    vec3 spill=vec3(0.64,0.56,0.43)*(0.29+0.46*patchLight+0.18*grain*(0.36+lace)+0.81*ripple);
    spill*=0.34+1.25*lace;
    col*=1.0+high*0.81*(1.0-up);
    col+=spill*shelf*clamp(0.51+col.g*2.7,0.24,1.29);
    col*=mix(vec3(1.0),vec3(1.22,1.07,0.91),cove);
    col+=vec3(0.056,0.056,0.018)*suspended*up*direct*(0.39+grain);
  }

  col=mix(haze,col,transmission);
  // Roll off bright highlights.
  vec3 bright=max(vec3(0.0),col-0.59);
  col-=bright*bright/(0.44+bright);

  direct*=screenLight;
  // Integrate light through the moving surface pattern. Adjacent pixels
  // sample the same sunward columns, with small dithering to hide steps.
  float clearWater=1.0-cove;
  float shaft=0.0;
  float span=mix(min(16.0,d),10.0*(1.0-exp(-0.115*d)),cove);
  float jitter=0.49+0.02*lake_hash(FRAGCOORD.xy);
  for(int i=0;i<12;i++){
    float dist=(float(i)+jitter)*span/12.0;
    vec3 p=CAMERA_POSITION_WORLD+ray*dist;
    vec2 uv=p.xz-p.y*slope;
    float band=value_noise(uv*0.74+time*0.1)+0.26*value_noise(uv*2.4-time*0.19);
    shaft+=smoothstep(0.68,1.15,band)*exp(p.y*0.15-dist*0.2);
  }
  col+=vec3(0.56,0.61,0.294)*direct*cove*shaft*span/12.0*
    (0.048+0.165*upward)*smoothstep(0.33,3.1,d);
  col+=vec3(0.54,1.0,0.73)*direct*shaft*span/12.0*(0.046+0.22*pow(facing,4.0))*(1.0-0.54*clearWater)
    *smoothstep(0.0,5.0,d);
  col+=vec3(0.12,0.36,0.31)*direct*light*pow(facing,12.0)*(1.0-exp(-d*0.44));
  // Long streaks of light through gaps between wave crests. Project
  // at three distances along the ray using the refracted sun direction.
  vec2 drift=ray.xz-ray.y*slope;
  vec2 top=CAMERA_POSITION_WORLD.xz-CAMERA_POSITION_WORLD.y*slope;
  float fans=0.0;
  for(int i=0;i<3;i++){
    float layer=4.0+float(i)*3.0;
    vec2 uv=top+drift*layer;
    float gap=value_noise(uv*0.78+0.07*time);
    float streak=value_noise(uv*4.8-0.14*time);
    fans+=smoothstep(0.59,0.95,gap)*(0.21+0.79*streak)*smoothstep(layer-2.0,layer+1.0,d);
  }
  // Continue the same wave bands right to the underside when looking up.
  float overhead=smoothstep(0.03,0.69,ray.y);
  float through=mix(light,1.0,overhead);
  col+=vec3(0.4,0.93,0.69)*fans*direct*through*(0.035+0.26*upward*upward)*(1.0-0.61*clearWater);
  vec2 entry=top+drift*min(ceiling,13.0);
  float caul=value_noise(entry*0.78+0.07*time)*0.7+value_noise(entry*3.1-0.19*time)*0.3;
  col+=vec3(0.35,0.86,0.63)*direct*overhead*(1.0-0.73*clearWater)*smoothstep(0.41,0.89,caul)*
    smoothstep(0.62,1.0,d/min(ceiling,13.0))*0.23;
  // A sunward cone through the bright transmission window.
  vec2 fan=normalize(drift+0.0001);
  float lines=value_noise(fan*13.0+time*0.17)*0.65+value_noise(fan*37.0-time*0.21)*0.35;
  // Silty shallows expose long slanting bands of scattered light.
  // Trace each ray toward the refracted sun. Crests and shafts share
  // the same direction, with colour absorbed on the way down.
  float trace=value_noise(fan*7.1-time*0.071)*0.58+value_noise(fan*28.0+time*0.17)*0.42;
  float beamlets=smoothstep(0.41,0.88,trace)*(0.35+0.94*lines);
  float sourceGlow=smoothstep(-0.7,0.5,dot(ray,source));
  col+=vec3(0.327,0.347,0.174)*cove*direct*sourceGlow*beamlets*
    smoothstep(0.35,4.6,d)*smoothstep(-0.51,0.51,ray.y)*exp(-depth*0.31);
  col+=vec3(0.26,0.64,0.57)*direct*clearWater*beamlets*smoothstep(0.0,6.0,d)*
    (0.23+0.58*sourceGlow)*smoothstep(-0.04,0.78,ray.y)*exp(-0.15*depth)
    *smoothstep(0.08,0.78,value_noise(top*0.78+drift*4.7+0.07*time))*(0.53+0.44*plume);
  float beam=pow(facing,6.0)*smoothstep(0.24,0.94,lines);
  col+=vec3(0.85,1.0,0.68)*direct*light*beam*0.42*smoothstep(0.0,4.0,d);
  col*=1.0-0.53*dot(screen-0.5,screen-0.5);
  ALBEDO = max(col, vec3(0.0));
}
