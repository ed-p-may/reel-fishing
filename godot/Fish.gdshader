shader_type spatial;
render_mode cull_disabled;
uniform sampler2D skin : source_color, filter_linear_mipmap_anisotropic;
uniform float gill;
uniform bool paired;
uniform bool swimming;
instance uniform float effort;
void vertex() {
    float t = TIME;
    float x = 0.5 + (swimming ? -VERTEX.x : VERTEX.x);
    if (swimming) t += INSTANCE_CUSTOM.x;
    float burst = effort + 0.42 * pow(max(0.0, sin(t * 2.4)), 14.0);
    float beat = t * 3.6 + sin(t * 8.5) * burst;
    float a = max(0.0, x - 0.24);
    a *= 0.186 * a;
    VERTEX.y += a * (0.49 + burst * 2.23) * sin(beat * 0.71 - 5.0 * x);
    VERTEX.z += a * (0.7 + 1.38 * burst) * sin(beat - 7.0 * x);
    VERTEX.z += VERTEX.z * 0.055 * exp(-380.0 * (x - gill) * (x - gill)) * sin(t * 3.7);
    if (paired) VERTEX.z += sign(VERTEX.z) * (1.0 - UV.y) * 0.022 * sin(t * 3.2 + 3.0 * x);
}
void fragment() {
    vec4 sample_color = texture(skin, UV);
    if (sample_color.a < 0.23) discard;
    ALBEDO = sample_color.rgb * (swimming ? COLOR.rgb : vec3(1.0));
    ROUGHNESS = 0.34 + 0.1 * sin(UV.x * 320.0) * sin(UV.y * 360.0);
    SPECULAR = 0.56;
    if (!FRONT_FACING) NORMAL = -NORMAL;
}
