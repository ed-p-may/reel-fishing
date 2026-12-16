shader_type spatial;
render_mode cull_disabled;
uniform sampler2D ash : source_color, filter_linear_mipmap, repeat_enable;
uniform bool paper;
varying vec3 p;
void vertex(){
 p=VERTEX;
 if(paper){
  float curl=pow(max(0.,UV.y-.72)/.28,3.);
  VERTEX.z+=curl*(.028+.105*pow(UV.x,6.))+.003*sin(UV.x*22.);
  VERTEX.y+=.043*curl*pow(UV.x,5.);
 }
}
void fragment(){
 vec2 uv=vec2(p.x+p.z,p.y);
 float grain=texture(ash,uv*vec2(.43,1.1)).g;
 vec3 color=COLOR.rgb*clamp(.93+1.65*(grain-.24),.55,1.36);
 if(paper){
  float edge=min(min(UV.x,1.-UV.x),min(UV.y,1.-UV.y));
  float stains=texture(ash,UV*2.).g;
  color=mix(vec3(.39,.23,.10),vec3(.86,.733,.495),smoothstep(.0,.078,edge+.06*(stains-.29)));
  color*=.85+.5*stains;
 }
 ALBEDO=color;
 ROUGHNESS=.84;
 EMISSION=color*.13;
}
