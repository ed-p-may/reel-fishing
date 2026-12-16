shader_type spatial;
render_mode unshaded, fog_disabled, depth_draw_never;
varying vec3 local;
uniform float beat;

void vertex(){
    local=VERTEX;
    // Flatten the skinned shape into a penumbra just beneath the moving surface.
    VERTEX.y*=.26;
    VERTEX.x+=.05*sin(8.*VERTEX.z+beat)+.037*cos(17.*VERTEX.z-beat);
}

void fragment(){
    float ripple=.5+.25*sin(local.z*18.+beat)+.25*cos(local.x*27.-beat);
    float fade=smoothstep(-3.4,-.8,local.z);
    float edge=smoothstep(.03,.56,abs(NORMAL.z));
    ALBEDO=COLOR.rgb*.35;
    ALPHA=fade*(.33+.24*ripple)*(.52+.48*edge);
}
