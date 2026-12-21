shader_type spatial;
render_mode cull_disabled, ambient_light_disabled;
uniform float cloud_cover;
uniform float flight;
uniform float coverage = 1.;

float line_at(float d, float width, float aa) {
    return 1. - smoothstep(width-aa,width+aa,abs(d));
}

void fragment() {
    // glTF flips Blender V. UV.y runs from leading to trailing edge.
    // Keep the dark spot on the rear edge as in the approved Pond Blue frame.
    float x = UV.x;
    float y = UV.y;
    float aa = clamp(fwidth(y)*.67,.003,.25);
    float lead = line_at(1.-y,.058,aa);
    float edge = max(lead,line_at(y,.052,aa));
    float rib = line_at(y-.65+.21*sin(3.2*x),.016,aa);
    float fork = line_at(y-.12-.53*x,.013,aa)*(1.-smoothstep(.50,.71,x));
    float branch = line_at(y-.27-.48*x*x,.012,aa)*smoothstep(.22,.37,x);
    float vein = max(max(rib,fork),branch);
    float streak = line_at(y-.81+.18*sin(x*3.14),.018,aa)*smoothstep(.14,.48,x);
    streak = max(streak,line_at(y-.44+1.4*(x-.47),.015,aa)*smoothstep(.43,.48,x));
    float spot = smoothstep(.76,.79,x)*(1.-smoothstep(.896,.91,x))*smoothstep(.84,.94,y);
    float root = 1.-smoothstep(.02,.23,x);
    float flash = smoothstep(.19,.86,x)*(1.-cloud_cover);
    vec3 film = vec3(.36,.65,.78);
    vec3 ink = vec3(.032,.052,.095);
    vec3 glint = mix(vec3(.51,.67,.82),vec3(1.,.88,.68),flash);
    vec3 color = mix(film,ink,max(root,vein));
    edge = max(edge,streak*.67);
    color = mix(color,glint,edge);
    ALBEDO = mix(color,ink,spot) * (.72 + .28 * smoothstep(.06,.45,x));
    ALPHA = clamp(.215 + .36*root + .61*vein + .59*edge + .78*spot,.0,.98)
        * (1.-.68*flight) * coverage;
}

void light() {
    float sun = abs(dot(NORMAL,LIGHT)) * ATTENUATION;
    float silver = smoothstep(.18,.63,sun)*(1.-cloud_cover);
    DIFFUSE_LIGHT += ALBEDO * (vec3(.35,.41,.48) + LIGHT_COLOR * (.20+.10*silver));
}
