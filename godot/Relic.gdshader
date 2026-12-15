shader_type spatial;
render_mode cull_disabled;
uniform sampler2D lichen : source_color, repeat_enable, filter_linear_mipmap;
uniform sampler2D ash : source_color, repeat_disable, filter_linear_mipmap;
uniform bool wood;
uniform bool ice;
uniform bool sediment;
uniform bool glaze;
uniform float patina;
uniform float shine;
uniform float glow;
uniform float rough;
varying vec3 local;
void vertex(){ local=VERTEX; }
void fragment(){
    vec3 n=FRONT_FACING?NORMAL:-NORMAL;
    vec2 uv=local.xz*.48+local.y*vec2(.23,.52);
    vec3 crust=texture(lichen,uv).rgb;
    vec3 base=COLOR.rgb;
    if(wood){
        float grain=texture(ash,1.0-abs(mod(UV,2.0)-1.0)).g;
        base*=vec3(.82,.61,.42)*clamp(1.0+2.6*(grain-.27),.4,1.6);
    }
    vec3 color=mix(base,base*(.54+1.85*crust)+crust*vec3(.066,.102,.05),patina);
    if(glaze){
        // The broken glaze exposes pale clay. Darker algae collect at the foot.
        float fleck=texture(lichen,uv*3.8).g;
        float chip=smoothstep(.155,.205,fleck+.23*crust.g);
        float growth=(1.0-smoothstep(.01,.19,local.y))*.66+smoothstep(.1,.21,crust.g)*.45;
        color=mix(color,vec3(.56,.43,.23),chip*.86);
        color=mix(color,vec3(.064,.076,.014),min(.88,growth*(.75+2.0*fleck)));
    }
    float rim=pow(1.0-abs(dot(n,VIEW)),3.0);
    if(sediment) color*=vec3(.044,.052,.028)*clamp(.3+crust.g*5.0,.25,2.1);
    if(ice){
        // In Icefall the red and green channels encode crystal variation
        // and attachment to the ceiling, rather than an albedo.
        float facet=.5+.5*dot(n,normalize(vec3(.51,.77,.68)));
        float frost=texture(lichen,UV*vec2(.73,2.97)+COLOR.r).g;
        float collar=smoothstep(3.46,4.04,local.y)*COLOR.g;
        float edge=1.0-smoothstep(.0,.029,min(UV.x,1.0-UV.x));
        float vein=pow(abs(sin(28.0*UV.y+UV.x*4.0+frost*3.7)),28.0);
        color=mix(vec3(.021,.046,.092),vec3(.19,.285,.397),smoothstep(.05,1.0,UV.y));
        color*=.31+.65*facet+.41*frost+.16*COLOR.r;
        color+=vec3(.72,.91,1.0)*(.15*edge+.22*rim+.083*vein+.18*frost);
        color*=1.0-.9*collar;
    }
    NORMAL=n;
    ALBEDO=color;
    ROUGHNESS=rough;
    METALLIC=shine;
    EMISSION=color*(ice?.36:glow)+rim*(glow+.09*shine)*vec3(.34,.56,.73);
}
