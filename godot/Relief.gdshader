shader_type spatial;
render_mode ambient_light_disabled, specular_disabled, cull_disabled, fog_disabled;
varying vec3 wn;

#include "res://LakeLight.gdshaderinc"
uniform vec2 halfLake;
uniform bool foggy;
uniform bool topo;
uniform vec4 footprint;
uniform vec4 snapper;
uniform sampler2D bathy : filter_linear, repeat_disable;
varying vec3 wp;
void vertex(){wp=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;wn=NORMAL;}

float ftAt(ivec2 i){return dot(texelFetch(bathy,i,0).rg,vec2(256.0,1.0))*255.0/30.48;}
uniform sampler2D roads : filter_linear, repeat_disable;
uniform sampler2D marks : filter_linear, repeat_disable;
uniform sampler2D lawn : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D pavement : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D forest_floor : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D beach : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D wash_map : source_color, filter_linear_mipmap, repeat_enable;
uniform vec4 road_grid;
uniform int season;

vec3 finish_land(vec3 p, vec4 paint, vec2 cover, float range_m){
    vec2 q=p.xz;
    vec2 lane = q-vec2(-489.,-728.4);
    vec2 axis = vec2(sin(1.855),-cos(1.855));
    float u=-dot(lane,axis), r=dot(lane,vec2(-axis.y,axis.x));
    float apron=(1.-smoothstep(3.9,4.3,u))*(1.-smoothstep(5.55,5.65,abs(r)))*smoothstep(-9.,-5.,u);
    float margin=texture(roads,(q-road_grid.xy)*road_grid.zw).r*6.-3.;
    float asphalt=max(smoothstep(-.34,.34,margin), smoothstep(.40,.60,cover.y));
    float mark=texture(marks, q/2048.+.5).r;
    float woods=smoothstep(.12,.55,cover.x);
    float sand=smoothstep(.25,.77,-cover.x);
    // Bend the tile grid over several metres, then crossfade two grain
    // directions. Keep paths, the apron and the wet edge in lake coordinates.
    vec2 drift=vec2(value_noise(q*.23),value_noise(q*.19+41.));
    vec2 turf=q+1.37*drift;
    vec2 across=mat2(vec2(.37,.23),vec2(-.23,.37))*turf;
    float grass=mix(texture(lawn,turf*.34).g,texture(lawn,across).g,.32+.36*drift.x);
    float leaves=mix(texture(forest_floor,across).r,texture(forest_floor,turf*.57).r,.42+.22*drift.y);
    float grit=texture(beach,q*.56).r;
    float rock=texture(wash_map,q*.46).r;
    float tar=texture(pavement,q*.17).g;
    vec3 color=pow(max(paint.rgb,vec3(.001)),vec3(.4545));
    float grain=mix(.58+grass*2.05,.72+leaves*1.48,woods);
    float far_bank=smoothstep(12.,68.,range_m);
    grain=mix(grain,1.,far_bank*.56);
    bool winter=season<4 || season>=11;
    if(winter) color=mix(color,vec3(.59,.54,.385)*(.8+.2*grain),.69);
    color*=clamp(grain,.52,1.37)*mix(.92,1.05,value_noise(q*.68));
    color*=mix(1.,.93+.14*value_noise(across*7.3),far_bank);
    color*=vec3(.98,.91,.94);
    color=mix(color,vec3(.67,.59,.467)*(.68+.87*rock),smoothstep(.57,.83,mark));
    color=mix(color,vec3(.815,.733,.595)*(.77+.66*grit),sand);
    vec3 road=vec3(.41,.405,.398)*clamp(.61+tar*2.55,.63,1.43);
    float left=-5.6-14.*smoothstep(12.,22.,u)+9.*smoothstep(33.,51.,u)+3.*smoothstep(97.,115.,u);
    float right=5.6+6.*smoothstep(15.,32.,u)-11.*smoothstep(94.,113.,u);
    float edge_line=min(r-left,right-r);
    float border=(1.-smoothstep(.04,.115,abs(edge_line-.14)))*smoothstep(1.5,4.,u)
        *(1.-smoothstep(165.,166.,u));
    if(r< -6. && u>117. && u<137.) border=0.;
    float stripe=(1.-smoothstep(.047,.094,abs(r)))*smoothstep(2.,5.,u)*(1.-smoothstep(14.,16.,u));
    float parking=(1.-smoothstep(.033,.078,abs(mod(u,3.15)-1.575)))*smoothstep(6.2,6.3,abs(r))
        *(1.-smoothstep(11.,11.1,abs(r)))*smoothstep(29.,30.,u)*(1.-smoothstep(84.,85.,u));
    if(q.x< -464.) road=mix(road,vec3(.88,.86,.76),max(max(stripe,parking),border)*(.58+tar));
    color=mix(color,road,asphalt);
    color=mix(color,vec3(.62,.595,.55)*(.86+.27*grit+.056*sin(83.*u)),apron);
    float edge=smoothstep(.0,.5,mark);
    return color*(.53+.47*edge)*paint.a*(1.-rain*.21);
}

void fragment(){
 vec3 site=wp;
 // The reflection camera excludes layer 2, even when the eye is at datum.
 if((CAMERA_VISIBLE_LAYERS & 2u)==0u && site.y<0.0) discard;
 bool submerged=site.y<0.0 && all(lessThanEqual(abs(site.xz),halfLake));
 float h=wp.y;
 float range_m=distance(CAMERA_POSITION_WORLD.xz,site.xz);
 vec3 land=finish_land(site,COLOR,UV,range_m);
 vec3 bedTint=mix(vec3(0.35,0.337,0.223),vec3(0.048,0.18,0.206),smoothstep(0.0,2.8,-h));
 if(submerged && CAMERA_POSITION_WORLD.y<0.0){
  float mud=smoothstep(240.0,810.0,wp.z);
  float grain=value_noise(wp.xz*37.0)*.27+value_noise(wp.xz*5.7)*.41+value_noise(wp.xz*.72)*.32;
  float sandbar=sin(19.0*wp.z+wp.x*4.7+3.0*value_noise(wp.xz*1.62));
  bedTint=mix(vec3(.377,.342,.244),vec3(.211,.19,.107),mud);
  bedTint*=.44+grain*.85+(.062-.05*mud)*sandbar;
 }
 vec3 terrain=submerged?bedTint:land;
 bool ramp=distance(site.xz,vec2(-489.,-728.4))<10.;
 if(submerged && h>-.85 && ramp)
    terrain=mix(terrain,land,smoothstep(-.85,.0,h));
 float lit=max(0.0,dot(normalize(wn),sun));
 terrain*=0.8+0.49*lit;
 float fade=1.-smoothstep(18.,34.,range_m);
 float damp=.74+.26*smoothstep(.05,.24,abs(h));
 if(!topo && h> -1.4 && h<.28 && fade>0. && all(lessThanEqual(abs(site.xz),halfLake))){
   float wash=shore_swell(wp.xz);
   float grit=texture(beach,wp.xz*.61).r;
   float stone=texture(wash_map,wp.xz*.76).r;
   float sand=smoothstep(.25,.77,-UV.x);
   float patches=value_noise(wp.xz*1.14);
   float gravel=mix(.60+1.38*stone,.72+.69*grit,max(sand,.73*smoothstep(.38,.8,patches)));
   float band=smoothstep(-1.4,-.47,h)*(1.-smoothstep(.04,.13+.1*patches,h));
   vec3 bed=mix(vec3(.52,.446,.328),vec3(.82,.72,.56),sand)*gravel;
   if(h<0. && CAMERA_POSITION_WORLD.y>0.){
     vec2 slope=sun.xz/sqrt(1.78-dot(sun.xz,sun.xz));
     bed*=mix(vec3(1.),vec3(.55,.84,.96),smoothstep(.01,.65,-h));
     bed*=1.+.29*caustic(wp.xz-h*slope,-h)*sunlight*(1.-cloud)*smoothstep(.02,.21,-h);
   }
   if(!ramp) terrain=mix(terrain,bed,band*fade);
   float stain=.68+.14*smoothstep(.0,.035,h-wash)+.18*smoothstep(.055,.14+.1*patches,h);
   damp=mix(damp,stain,fade*smoothstep(-.7,-.18,h));
 }
 terrain*=damp;
 float mist=length(CAMERA_POSITION_WORLD-wp)*(0.000327+0.00015*cloud+0.00067*rain+(foggy?0.002:0.0));
 vec3 haze=mix(vec3(0.776,0.855,0.874),vec3(1.0,0.84,0.686),dusk*0.63);
 haze=mix(vec3(0.145,0.224,0.361),haze,day);
 terrain*=mix(vec3(0.18,0.26,0.39)+moonlight*0.19,vec3(1.0),day);
 vec3 painted=mix(terrain,haze,1.0-exp(-mist*mist));
 if(topo && submerged){
 // Decode before interpolation to avoid stepped edges at byte transitions.
 vec2 grid=site.xz*0.5+750.0;
 ivec2 i=ivec2(grid);
 vec2 t=fract(grid);
 float feet=mix(mix(ftAt(i),ftAt(i+ivec2(1,0)),t.x),mix(ftAt(i+ivec2(0,1)),ftAt(i+ivec2(1,1)),t.x),t.y);
 float grad=max(0.001,fwidth(feet));
 float px=abs(mod(feet+2.5,5.0)-2.5)/grad;
 float major=1.0-step(2.5,abs(mod(feet+5.0,10.0)-5.0));
 // Project onto the dominant horizontal axis along the contour.
 vec3 slope=normalize(cross(dFdx(site),dFdy(site)));
 float run=abs(slope.x)>abs(slope.z)?site.z:site.x;
 float phase=abs(fract(run*0.56)-0.5);
 float ink=mix(1.0-smoothstep(0.24,0.34,phase),1.0,major);
 ink*=1.0-smoothstep(0.48,1.25+major*0.55,px);
 float dist=distance(CAMERA_POSITION_WORLD,site);
 // Continuous relief under the survey ink, with a small tonal step between isobaths.
 vec3 wash=mix(vec3(0.21,0.57,0.53),vec3(0.017,0.103,0.197),smoothstep(0.0,42.0,feet));
 wash*=1.0-0.043*fract(feet*0.2);
 vec2 d=1.0/vec2(1501.0);
 vec2 uv=(grid+0.5)*d;
 vec2 grade=vec2(dot(texture(bathy,uv+vec2(d.x,0.0)).rg-texture(bathy,uv-vec2(d.x,0.0)).rg,vec2(256.0,1.0)),
 dot(texture(bathy,uv+vec2(0.0,d.y)).rg-texture(bathy,uv-vec2(0.0,d.y)).rg,vec2(256.0,1.0)))*4.18;
 wash*=clamp(0.96+dot(grade,vec2(-0.064,0.085)),0.71,1.17);

 vec3 bed=mix(painted,wash,0.81);
 bed*=1.0-0.22*major*(1.0-smoothstep(1.0,3.4,px));
 bed=mix(bed,vec3(0.91,1.0,0.99),ink*(0.65+0.24*major)*(1.0-smoothstep(0.5,2.0,grad)));
 painted=mix(painted,bed,smoothstep(0.1,2.7,feet)*(1.0-smoothstep(88.0,190.0,dist)));
 }
 // The shell blocks diffuse light immediately above the floor, even on cloudy days.
 if(dot(snapper.zw,snapper.zw)>.0001 && !topo){
  vec2 offset=wp.xz-snapper.xy;
  if(dot(offset,offset)<1.44){
   float weight=length(snapper.zw);
   vec2 f=snapper.zw/weight;
   vec2 local=vec2(dot(offset,f)-.16,dot(offset,vec2(-f.y,f.x)));
   float shade=1.-smoothstep(.59,1.,length(local/vec2(.99,.68)));
   painted*=1.-.34*shade*weight;
  }
 }
 if(dot(footprint.zw,footprint.zw)>.5){
  vec2 delta=wp.xz-footprint.xy;
  vec2 f=footprint.zw;
  vec2 foot=vec2(dot(delta,vec2(-f.y,f.x)),dot(delta,f));
  if(length(foot)<.4){
   float depth=min(length((foot-vec2(.014,-.128))/vec2(.087,.127)),
                   length((foot-vec2(-.009,.061))/vec2(.124,.137)));
   for(int i=0;i<5;i++){
    float toe=float(i);
    vec2 centre=vec2(-.098+.055*toe,.233-.004*toe*toe);
    depth=min(depth,length((foot-centre)/vec2(.032-.0027*toe,.043-.004*toe)));
   }
   painted*=.51+.57*smoothstep(.77,1.04,depth)-.08*smoothstep(1.04,1.27,depth);
  }
 }
 ALBEDO=pow(clamp(painted,vec3(0.0),vec3(1.0)),vec3(2.2));
 EMISSION=ALBEDO*(1.-.57*day*(1.-.78*cloud));
}

// The terrain already carries the lake light and distance haze. Only
// remove the direct share under nearby shadows, including Lincoln's.
void light(){
 if(LIGHT_IS_DIRECTIONAL) DIFFUSE_LIGHT += vec3(ATTENUATION)*.57*day*(1.-.78*cloud);
}
