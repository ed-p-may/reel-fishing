shader_type spatial;
render_mode unshaded, cull_disabled, fog_disabled;
#include "res://LakeLight.gdshaderinc"

uniform int style;
uniform int season;
uniform bool foggy;
uniform bool mapped;
uniform bool waterline;
uniform sampler2D atlas : source_color, repeat_disable, filter_linear_mipmap;
uniform sampler2D stone : source_color, repeat_enable, filter_linear_mipmap;
uniform sampler2D slate : source_color, repeat_enable, filter_linear_mipmap;
uniform sampler2D bark : source_color, repeat_enable, filter_linear_mipmap;
varying vec3 site;
varying vec3 norm;
varying float blend;
varying float crown;
varying flat float seed;

void vertex(){
    vec3 origin = MODEL_MATRIX[3].xyz;
    float d = distance(CAMERA_POSITION_WORLD.xz, origin.xz);
    seed = lake_hash(floor(origin.xz));
    crown = VERTEX.y;
    blend = 1.0;
    if(style==1 || style==2){
        vec2 v = CAMERA_POSITION_WORLD.xz-origin.xz;
        vec2 side = vec2(v.y,-v.x)/max(.01,d);
        vec3 offset = vec3(side.x,0.,side.y)*VERTEX.x*length(MODEL_MATRIX[0].xyz);
        site = origin+offset+MODEL_MATRIX[1].xyz*VERTEX.y;
        norm = vec3(.0,1.,.0);
        if(style==1) blend = smoothstep(56.,62.,d);
    } else {
        if(style==3 || style==4) blend = 1.-smoothstep(56.,62.,d);
        if(style==6 || waterline) VERTEX *= 1.-smoothstep(19.,30.,d);
        if(style==14){
            if(UV.y<-.5){
                if(seed<.68 || length(MODEL_MATRIX[1].xyz)<.47) VERTEX=vec3(0.);
            }else{
                float blade=lake_hash(origin.xz+UV.xx);
                VERTEX.xz*=.73+.65*blade;
                VERTEX.y*=1.14-.41*blade;
            }
        }
        if(style==4 || style==5 || style==6){
            float pulse = sin(TIME*1.42+origin.x*.57+origin.z*.82);
            VERTEX.x += VERTEX.y*wind*pulse*(style==6?.085:.007);
        }
        site = (MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
        if(style==14){
            float sway=sin(time*1.85+dot(origin.xz,vec2(.91,1.12)));
            site.xz+=vec2(.82,.56)*max(VERTEX.y,0.)*(site.y-origin.y)
                *(.08*wind*(.65+sway)+shore_swell(origin.xz)*.55);
        }
        norm = normalize(MODEL_NORMAL_MATRIX*NORMAL);
    }
    POSITION = PROJECTION_MATRIX*VIEW_MATRIX*vec4(site,1.);
}
void fragment(){
    bool winter = season<4 || season>=11;
    if((CAMERA_VISIBLE_LAYERS & 2u)==0u && site.y<0.) discard;
    if(blend<.01 || (style==5 && winter) || (style==12 && winter && UV.x>=0.)) discard;
    vec3 paint = COLOR.rgb;
    vec3 n = normalize(norm);
    bool leaf = style==1 || style==2 || style==4 || style==5 || style==10;
    if(mapped && UV.x>=0.){
        vec4 tex = texture(atlas, vec2(UV.x,1.-UV.y));
        if(tex.a<mix(.91,style==2?.21:.29,smoothstep(.0,.68,blend))) discard;
        paint *= tex.rgb*(1.+.45*(1.-tex.a));
        if(leaf){
            if(season==10 && paint.g>paint.b*1.18 && (style==5 || seed>.45))
                paint *= mix(vec3(2.3,.65,.45),vec3(3.6,1.35,.52),seed);
            if(winter && (style==2 || style==10)) paint = mix(paint,vec3(dot(paint,vec3(.36,.52,.12)))*vec3(1.,.84,.66),.78);
        }
    }
    if(style==1 || style==2) paint *= mix(.53,1.42,smoothstep(.18,.97,crown));
    if((style==10 || style==12) && UV.x<0.) paint*=vec3(.15,.092,.051);
    if(style==3 || (style==13 && UV.y>=0.)) paint *= .38+texture(bark,UV).rgb*2.45;
    if(style==7){
        int face = int(round(COLOR.a*255.));
        if(face==1) paint *= .85+.15*smoothstep(0.,.16,fract(UV.y*6.));
        if(face==2 || face==11) paint *= .55+texture(stone,UV*.42).rgb*1.8;
        if(face==3 || face==5) paint *= .56+texture(slate,UV*.34).rgb*2.;
        if(face==4 || face==20) paint = mix(vec3(.018,.041,.055),vec3(.14,.21,.24),smoothstep(.2,1.,UV.y));
    }
    if(style==8){
        paint *= .54+texture(stone,site.xz*.53+site.y*vec2(.24,.47)).rgb*1.72;
        float wet=site.y-shore_swell(site.xz);
        paint *= .47+.27*smoothstep(.0,.045,wet)+.26*smoothstep(.05,.24,site.y);
        if(waterline) paint *= .54+.56*smoothstep(-.12,.66,crown);
    }
    if(style==9) paint *= .86+.19*value_noise(site.xz*39.);
    float d = length(CAMERA_POSITION_WORLD-site);
    float light = max(dot(n,sun),0.);
    if(leaf || style==6 || style==14) light = .45+.34*light;
    paint *= (.65+sunlight*light*(.91-.67*cloud))*(1.-rain*.24);
    paint *= mix(vec3(.028,.047,.097)+moonlight*.09,vec3(1.),day);
    if(style==7 && COLOR.a>.07) paint += vec3(.94,.53,.19)*(1.-day);
    vec3 haze = mix(vec3(.776,.855,.874),vec3(1.,.84,.686),dusk*.63);
    haze = mix(vec3(.145,.224,.361),haze,day);
    float mist = d*(.000327+.00015*cloud+.00067*rain+(foggy?.002:.0));
    ALBEDO = mix(clamp(paint,vec3(0.),vec3(1.)),pow(haze,vec3(2.2)),1.-exp(-mist*mist));
}
