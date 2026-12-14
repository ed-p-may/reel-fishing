shader_type spatial;
render_mode cull_disabled;
void vertex(){
    vec3 root=MODEL_MATRIX[3].xyz;
    float phase=root.x*.65+root.z*.37;
    VERTEX.x+=VERTEX.y*VERTEX.y*(.11*sin(phase+TIME*1.18)+.07*cos(root.z*.43+TIME*.54));
    VERTEX.z+=VERTEX.y*VERTEX.y*.08*cos(TIME*.84+phase);
}
void fragment(){
    NORMAL=FRONT_FACING?NORMAL:-NORMAL;
    ALBEDO=COLOR.rgb;
    ROUGHNESS=.86;
    BACKLIGHT=COLOR.rgb*.36;
}
