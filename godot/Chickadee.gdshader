shader_type spatial;
render_mode ambient_light_disabled;
uniform sampler2D markings : source_color, filter_linear_mipmap, repeat_disable;
uniform float cloud_cover;
uniform float coverage = 1.0;

void fragment() {
    if (coverage < 1.0 && fract(52.982 * fract(dot(FRAGCOORD.xy, vec2(0.06711, 0.00584)))) >= coverage) discard;
    vec3 tint = UV.x > 0.002 ? texture(markings, UV).rgb : COLOR.rgb;
    ALBEDO = pow(tint, vec3(0.575)) * vec3(0.90, 0.97, 1.11);
}

void light() {
    float n = dot(NORMAL, LIGHT);
    float sky = dot(NORMAL, VIEW_MATRIX[1].xyz);
    float soft = 0.054 + 0.16 * cloud_cover;
    float band = smoothstep(0.12 - soft, 0.12 + soft, n * ATTENUATION + 0.34 * sky);
    vec3 shade = vec3(0.43, 0.47, 0.55) * (1.0 + cloud_cover * 0.4) * (0.91 + 0.23 * sky);
    vec3 lit = vec3(1.0, 1.02, 1.05) * (0.72 + 0.28 * max(n, 0.0));
    DIFFUSE_LIGHT += ALBEDO * (mix(shade, lit, band) * LIGHT_COLOR * 0.29 + vec3(0.15, 0.16, 0.19));
    float edge = 1.0 - smoothstep(0.12, 0.55, dot(NORMAL, VIEW));
    SPECULAR_LIGHT += LIGHT_COLOR * vec3(1.0, 0.52, 0.18) * 0.29 * edge *
        smoothstep(0.20, 0.85, n * ATTENUATION + sky * 0.82) * (1.0 - cloud_cover);
}
