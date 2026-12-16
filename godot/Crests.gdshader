shader_type spatial;
uniform sampler2D coat : source_color, filter_linear_mipmap;
varying float height;

void vertex(){
    height=(MODEL_MATRIX*vec4(VERTEX,1.)).y;
}

// The reflected camera is below the surface. Never mirror the cut bases.
void fragment(){
    if(height<0.) discard;
    ALBEDO=COLOR.rgb*texture(coat,UV).rgb;
    ROUGHNESS=.32;
}
