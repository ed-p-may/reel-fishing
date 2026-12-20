shader_type spatial;
render_mode cull_disabled;
uniform vec3 snapper; // XZ centre and pressure in Y, zero outside a visit.
void vertex(){
    vec3 root=MODEL_MATRIX[3].xyz;
    if (snapper.y > 0.0) {
        // Fold the stems under the passing shell without moving their roots.
        vec2 offset = root.xz - snapper.xz;
        float press = snapper.y * (1.0 - smoothstep(.71, 1.15, length(offset)));
        vec2 away = offset / max(.1, length(offset));
        VERTEX.xz += (away * mat2(MODEL_MATRIX[0].xz, MODEL_MATRIX[2].xz)) * VERTEX.y * press * .52;
        VERTEX.y *= 1.0 - .98 * press;
    }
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
