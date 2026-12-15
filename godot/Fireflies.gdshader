shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, fog_disabled, cull_disabled;

uniform vec2 swarm;
varying float flash;

void vertex(){
 vec4 seed=INSTANCE_CUSTOM;
 float t=swarm.x;
 float a=seed.x*6.283+t*(.45+seed.y*.46);
 vec3 p=MODEL_MATRIX[3].xyz+vec3(.71*sin(a),.24*sin(1.38*a+seed.w),.53*cos(1.14*a));
 float dist=distance(p,CAMERA_POSITION_WORLD);
 float phase=fract(seed.z+t*(.18+.19*seed.w));
 flash=(1.-smoothstep(.013,.074,abs(phase-.5)))*smoothstep(seed.y*.82,seed.y*.82+.18,swarm.y);
 flash*=smoothstep(.9,2.7,dist)*(1.-smoothstep(28.,81.,dist));
 vec3 eye=(VIEW_MATRIX*vec4(p,1.)).xyz;
 eye.xy+=VERTEX.xy*(.12+.012*dist);
 POSITION=PROJECTION_MATRIX*vec4(eye,1.);
}
void fragment(){
 vec2 v=UV-.5;
 float r=dot(v,v);
 ALBEDO=vec3(1.,.86,.26)*exp(-r*154.)*2.6+vec3(.49,.73,.06)*exp(-r*19.)*.49;
 ALPHA=flash;
}
