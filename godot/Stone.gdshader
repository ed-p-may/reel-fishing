shader_type spatial;
render_mode cull_disabled;
// Rock and sunken wood. INSTANCE_CUSTOM holds the tone, muck at the site and size in metres.
uniform sampler2D grain : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform bool wood;
varying vec3 at;
varying vec3 up;
varying vec4 kind;
varying float height;

float hash1(vec2 p){
    vec3 q=fract(p.xyx*vec3(0.1031,0.1030,0.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
}
float noise2(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.0-2.0*f);
    return mix(mix(hash1(i),hash1(i+vec2(1,0)),f.x),mix(hash1(i+vec2(0,1)),hash1(i+1.0),f.x),f.y);
}

void vertex(){
    at=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;
    up=normalize(MODEL_NORMAL_MATRIX*NORMAL);
    kind=INSTANCE_CUSTOM;
    height=(at.y-MODEL_MATRIX[3].y)/max(kind.z,.01);
}

void fragment(){
    vec3 n=normalize(up);
    vec3 w=pow(abs(n),vec3(4.0));
    w/=w.x+w.y+w.z;
    float s=wood?1.6:1.15+.5*kind.x;
    vec3 sheet=wood ? texture(grain,vec2(UV.x*1.5,UV.y)).rgb :
        texture(grain,at.zy*s).rgb*w.x+texture(grain,at.xz*s).rgb*w.y+texture(grain,at.xy*s).rgb*w.z;
    float value=dot(sheet,vec3(.3,.5,.2));
    // Berkshire schist, quartzite and pale marble under a skin of algae.
    vec3 tint=kind.x<.4 ? vec3(.2,.17,.145) : kind.x<.78 ? vec3(.26,.195,.135) : vec3(.36,.31,.25);
    if(wood) tint=mix(vec3(.13,.092,.055),vec3(.19,.155,.11),kind.x);
    tint*=.42+1.95*value;
    float fuzz=noise2(at.xz*9.0+at.y*6.0)*.6+noise2(at.xz*31.0-at.y*22.0)*.4;
    float top=smoothstep(.05,.85,n.y);
    float sunlit=smoothstep(-7.0,-1.0,at.y);
    tint=mix(tint,vec3(.115,.125,.045),smoothstep(.36,.78,fuzz)*top*(.3+.42*sunlit));
    // Lime settles out of hard water and dusts every upward face.
    tint=mix(tint,mix(vec3(.36,.315,.215),vec3(.15,.125,.08),kind.y),top*smoothstep(.62,.3,fuzz)*(wood?.35:.5));
    // Buried edge and contact shade.
    tint*=mix(.34,1.0,smoothstep(-.35,.45,height));
    ALBEDO=tint;
    ROUGHNESS=.93;
    SPECULAR=.16;
}
