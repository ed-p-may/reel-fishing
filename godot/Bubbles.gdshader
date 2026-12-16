shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, fog_disabled;
uniform float height;
uniform bool gold;
uniform bool regulator;
uniform bool motes;
uniform float murk;
varying float fade;
void vertex() {
    float id=float(INSTANCE_ID);
    float seed=fract(id*.618034);
    vec3 center=MODEL_MATRIX[3].xyz;
    float progress=fract(seed+TIME*(.44+.23*fract(id*.757))/max(height,.1));
    if(motes){
        vec3 drift=vec3(sin(id+TIME*.25),-TIME*.17,cos(id*.6+TIME*.21));
        center=CAMERA_POSITION_WORLD+mod(center+drift-CAMERA_POSITION_WORLD+7.0,14.0)-7.0;
    }else{
        float radius=(.05+.3*seed)*min(height,1.0);
        if(regulator) radius*=.26;
        center+=vec3(radius*sin(id+TIME*1.2),progress*height,radius*cos(id+TIME*.72));
    }
    vec4 eye=VIEW_MATRIX*vec4(center,1.0);
    float d=length(eye.xyz);
    float size=motes?.004+.012*seed:.024+.056*fract(id*.733);
    if(regulator) size*=.45;
    eye.xy+=VERTEX.xy*size;
    POSITION=PROJECTION_MATRIX*eye;
    fade=(1.0-smoothstep(-.14,.0,center.y))*smoothstep(.12,.5,d);
    if(regulator) fade*=1.0-smoothstep(.7,1.0,progress);
    if(motes) fade*=(.13+.27*murk)*(1.0-smoothstep(2.0,7.0,d));
    else fade*=smoothstep(.0,.06,progress)*exp(-(.058+murk*.107)*d);
}
void fragment(){
    vec2 q=UV*2.0-1.0;
    float r=length(q);
    float rim=exp(-pow(abs(r-.72)*8.0,2.0));
    float glint=exp(-length(q+vec2(.31,.41))*6.0);
    ALBEDO=gold?vec3(1.0,.76,.28):vec3(.72,.94,.98);
    ALPHA=fade*(motes?exp(-5.0*r*r):(.08*exp(-r*r*6.0)+rim*(.11+.42*UV.y)+1.4*glint));
}
