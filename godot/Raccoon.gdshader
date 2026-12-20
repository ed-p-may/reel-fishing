shader_type spatial;
render_mode ambient_light_disabled;
uniform sampler2D markings : source_color, filter_linear_mipmap, repeat_disable;
uniform float cloud_cover;
uniform float coverage = 1.0;

void fragment() {
    if (coverage < 1.0 && fract(52.982 * fract(dot(FRAGCOORD.xy, vec2(0.06711, 0.00584)))) >= coverage) discard;
    vec3 tint = COLOR.rgb;
    if (UV.x > 0.002) {
        // Two mirrored lofts. The muzzle runs along Y in Blender, the chest along Z.
        float right = step(0.5, UV.x);
        float limb = step(0.5, UV.y);
        vec2 uv = vec2((0.496 + 0.5 * limb - UV.y) / 0.492,
            0.5 * limb + 0.25 * right + abs(UV.x - 0.25 - right * 0.5) / 0.984);
        // Keep the mip filter inside this strip at the mirrored seams.
        vec2 dx = dFdx(uv), dy = dFdy(uv);
        float edge = 0.5 * limb + 0.25 * right;
        float inset = clamp(max(length(dx), length(dy)), 0.5 / float(textureSize(markings, 0).y), 0.125);
        uv.y = clamp(uv.y, edge + inset, edge + 0.25 - inset);
        tint = textureGrad(markings, uv, dx, dy).rgb;
    }
    ALBEDO = pow(tint, vec3(0.585)) * vec3(0.89, 0.97, 1.07);
}

void light() {
    float n = dot(NORMAL, LIGHT);
    float soft = 0.042 + 0.15 * cloud_cover;
    float sky = dot(NORMAL, VIEW_MATRIX[1].xyz);
    float band = smoothstep(0.21 - soft, 0.21 + soft, n * ATTENUATION + 0.28 * sky);
    vec3 shadow = vec3(0.407, 0.44, 0.51) * (1.0 + cloud_cover * 0.45);
    shadow *= 0.92 + 0.2 * sky;
    vec3 lit = vec3(1.0, 1.02, 1.06) * (0.63 + 0.37 * max(n, 0.0));
    DIFFUSE_LIGHT += ALBEDO * (mix(shadow, lit, band) * LIGHT_COLOR * 0.28 + vec3(0.158, 0.17, 0.21));
    float rim = 1.0 - smoothstep(0.18, 0.44, dot(NORMAL, VIEW));
    SPECULAR_LIGHT += LIGHT_COLOR * vec3(1.0, 0.53, 0.18) * 0.185 * rim * smoothstep(0.18, 0.78, n * ATTENUATION + sky * 0.78) * (1.0 - cloud_cover);
}
