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
uniform sampler2D floor_map : filter_linear, repeat_disable; // Muck, washed stone, plant cover and leaf litter.

uniform sampler2D noise_map : filter_linear_mipmap, repeat_enable; // Four tiles of value noise, 64 cells wide.

float bed_noise(vec2 p){ return texture(noise_map,p/64.).r; }

// Fine relief of the sediment in metres. Kinds are muck, stone and sand ripple weights.
float bed_relief(vec2 q, vec3 kind, vec2 bend){
    float silt=bed_noise(q*2.3)*.5+bed_noise(q*7.9+5.)*.3+bed_noise(q*27.)*.2;
    // Wave ripples fork and wander. They crest about 14 cm apart.
    float crest=sin(dot(q,vec2(17.,38.))+11.*bend.x+5.*bed_noise(q*1.9+bend.y*3.));
    float cobble=texture(wash_map,q*.62+.13*bend).r;
    // Snails and burrowing larvae leave small pits in soft bottom.
    vec2 cell=q*5.3, id=floor(cell);
    vec2 pit=fract(cell)-.5-.32*(vec2(lake_hash(id),lake_hash(id+37.))-.5);
    float hole=(1.-smoothstep(.04,.17,length(pit)))*step(.72,lake_hash(id+91.));
    return .032*silt*(1.+.9*kind.x)+.021*kind.z*pow(crest*.5+.5,1.6)*(.3+.7*bend.y)
        +(.03+.14*kind.y)*(1.-.8*kind.x)*cobble+.16*(texture(beach,q*.71).r-.42)*(1.-kind.x)-.014*hole*(1.-kind.y);
}

vec3 lakebed(vec3 p, float range_m, inout vec3 n, out float open_bed){
    vec2 q=p.xz;
    // Fray the 7.5 m survey cells so no boundary runs straight.
    vec2 fray=(texture(noise_map,q*.31/64.).ba-.5)*7.+(texture(noise_map,q*1.8/64.).ba-.5)*1.7;
    vec4 site=texture(floor_map,(q+fray+1500.)/3000.);
    float mottle=bed_noise(q*.83)*.6+bed_noise(q*3.1+9.)*.4;
    float muck=smoothstep(.22,.74,site.r+.36*(mottle-.5));
    float stone=smoothstep(.24,.66,site.g+.5*(mottle-.5))*(1.-.7*muck);
    float ripple=(1.-muck)*(1.-stone)*smoothstep(-4.2,-.9,p.y);
    float near=1.-smoothstep(9.,20.,range_m);
    vec3 kind=vec3(muck,stone,ripple);
    vec2 bend=texture(noise_map,q*.39/64.).rg;
    float relief=bed_relief(q,kind,bend);
    if(near>0.){
        float e=.012+.0022*range_m;
        vec2 grade=vec2(bed_relief(q+vec2(e,0.),kind,bend),bed_relief(q+vec2(0.,e),kind,bend))-relief;
        n=normalize(n-vec3(grade.x,0.,grade.y)/e*near*1.15);
    }
    float grain=bed_noise(q*61.)*.5+bed_noise(q*23.)*.5;
    vec2 stir=.13*bend;
    float grit=1.+7.*(texture(beach,q*.71).r-.42)+4.*(texture(beach,q.yx*2.3).r-.42);
    vec3 pebbles=texture(wash_map,q*.62+stir).rgb;
    float rock=pebbles.r;
    // Pale lime mud, tan sand, washed cobble and the dark organic ooze of the quiet coves.
    vec3 marl=mix(vec3(.585,.555,.44),vec3(.485,.43,.305),mottle)*(.8+.36*grain);
    marl=mix(marl,vec3(.56,.49,.35)*(.86+.14*grain),smoothstep(-4.2,-.8,p.y)*.78)*grit;
    // Scattered pebbles lie proud of the finer sediment.
    vec3 washed=pow(pebbles,vec3(.4545))*(.42+3.1*rock);
    marl=mix(marl,washed,smoothstep(.2,.31,rock)*smoothstep(.42,.66,bed_noise(q*.9+3.)*.6+bed_noise(q*4.1)*.4)*.8);
    vec3 gravel=washed*mix(vec3(1.06,1.04,.98),vec3(.86,.84,.72),mottle);
    vec3 ooze=mix(vec3(.205,.17,.10),vec3(.30,.262,.155),bed_noise(q*2.7))*(.62+.42*grain+1.1*rock)*mix(1.,grit,.5);
    vec3 tint=mix(mix(marl,gravel,stone),ooze,muck);
    // Diatoms and filamentous algae tint whatever the light reaches.
    float film=smoothstep(.34,.82,bed_noise(q*1.35+31.)*.45+bed_noise(q*6.7)*.3+bed_noise(q*19.)*.25);
    tint=mix(tint,tint*vec3(.72,.84,.48),film*.6*smoothstep(-8.5,-1.2,p.y));
    // Crumbs of plant matter gather in the troughs, darkest between ripples.
    float crumbs=smoothstep(.57,.77,bed_noise(q*17.)*.62+bed_noise(q*47.)*.38+.1*muck);
    tint=mix(tint,vec3(.13,.10,.055),crumbs*(.2+.3*site.b+.3*muck)*(1.-.6*stone));
    // Shell hash on firm bottom.
    vec2 chip=q*21.;
    float shard=step(.968,lake_hash(floor(chip)))*(1.-smoothstep(.1,.36,length(fract(chip)-.5)));
    tint=mix(tint,vec3(.72,.70,.61),shard*near*(1.-muck)*.75);
    float leaves=texture(forest_floor,q*.47).r;
    tint=mix(tint,vec3(.19,.128,.07)*(.45+2.*leaves),smoothstep(.28,.8,site.a+.6*(mottle-.5))*.72);
    // A closed stand shades its own floor and mats it with stems and moss.
    float mat=smoothstep(.12,.95,site.b+.45*(bed_noise(q*2.1)-.5));
    tint=mix(tint,vec3(.135,.155,.066)*(.62+.8*grain),mat*.52);
    tint*=1.-.16*mat;
    tint*=.74+.52*smoothstep(.006,.034+.03*stone,relief);
    open_bed=1.-.75*mat;
    return tint;
}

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
 bool under=submerged && CAMERA_POSITION_WORLD.y<0.0;
 bool ramp=distance(site.xz,vec2(-489.,-728.4))<10.;
 // The dry finish shows through only on the concrete ramp once the camera is underwater.
 vec3 land=under && !ramp ? vec3(0.) : finish_land(site,COLOR,UV,range_m);
 vec3 bedTint=mix(vec3(0.35,0.337,0.223),vec3(0.048,0.18,0.206),smoothstep(0.0,2.8,-h));
 vec3 bump=normalize(wn);
 float open_bed=1.;
 bool below=false;
 if(under){
  below=true;
  bedTint=lakebed(wp,range_m,bump,open_bed);
 }
 vec3 terrain=submerged?bedTint:land;
 if(submerged && h>-.85 && ramp)
    terrain=mix(terrain,land,smoothstep(-.85,.0,h));
 float lit=max(0.0,dot(bump,sun));
 // Refraction steepens the light below the surface, so relief shows even at low sun.
 if(below) terrain*=.52+.72*max(0.,dot(bump,normalize(vec3(sun.x,max(.75,sun.y)*1.15,sun.z))));
 else terrain*=0.8+0.49*lit;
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
   if(!ramp) terrain=mix(terrain,bed,band*fade*(below?.35*(1.-smoothstep(.1,.6,-h)):1.));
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
