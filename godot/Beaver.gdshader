shader_type spatial;
render_mode ambient_light_disabled;

uniform sampler2D coat : source_color, filter_linear_mipmap;
// Linear masks, mirrored across the spine. Keep these out of the sRGB transform.
uniform sampler2D fur : filter_linear_mipmap, repeat_disable;
uniform float cloud_cover;
uniform float coverage = 1.0;
varying float height;
varying vec3 locks;
varying float skin;
varying float paddle;

void vertex() {
    height = (MODEL_MATRIX * vec4(VERTEX, 1.0)).y;
    // The V-flipped upper islands are reserved for the body and paddle.
    skin = float(UV.x < 0.5 && UV.y < 0.5);
    paddle = float(UV.x > 0.5 && UV.y < 0.5);
}

// Broad overlapping scales, staggered across the blade and softened at distance.
float scales(vec2 uv) {
    vec2 p = uv * vec2(14.0, 30.0);
    float width = max(fwidth(p.x), fwidth(p.y));
    p.y += 0.12 * sin(3.0 * p.x) + 0.85 * p.x;
    p.x += 0.45 * floor(p.y) + 0.12 * sin(8.0 * floor(p.y));
    vec2 d = abs(fract(p) - 0.5);
    float edge = max(d.x + 0.004, d.y + 0.66 * max(0.0, d.x - 0.33));
    return 1.0 - 0.27 * smoothstep(0.46, 0.51 + width, edge) * (1.0 - smoothstep(0.15, 0.5, width));
}

void fragment() {
    // Contour mode exposes the submerged entry and exit. Dither to keep opaque depth sorting.
    if (coverage < 1.0) {
        float threshold = fract(52.982 * fract(dot(FRAGCOORD.xy, vec2(0.06711, 0.00584))));
        if (threshold >= coverage) discard;
    }
    // Undo the generator's 0.8% gutter on each side of a half-size atlas tile.
    vec2 flow = vec2(UV.y - 0.004, 2.0 * abs(UV.x - 0.25)) / 0.492;
    locks = texture(fur, flow).rgb * skin;
    float scale_tint = scales(UV);
    float grain = texture(coat, UV + vec2(0.0, 0.5 * skin)).r;
    // The mirror looks up through the water. Hide the submerged half there.
    if (CAMERA_POSITION_WORLD.y < 0.0 && height < 0.0) discard;
    vec3 pigment = pow(COLOR.rgb, vec3(0.65));
    vec3 tint = pigment * vec3(0.585, 0.845, 1.15) * (0.97 + 0.05 * grain);
    tint *= mix(vec3(1.0), vec3(0.72, 0.96, 1.21), locks.r);
    if (paddle > 0.5) tint = pigment * vec3(1.03, 1.2, 1.28) * scale_tint;
    tint *= mix(0.38, 1.0, smoothstep(-0.04, 0.014, height));
    if (pigment.g > 0.9) tint = pigment;
    ALBEDO = tint;
}

void light() {
    float n = dot(NORMAL, LIGHT);
    float sun = mix(ATTENUATION, 1.0, 0.72 * cloud_cover);
    float soft = 0.025 + 0.12 * cloud_cover;
    // Turn the light band along the clumps. Keep round facial forms in softer light.
    float facing = mix(n, 0.39 * n + 0.40 - 0.76 * locks.r, skin);
    float band = smoothstep(0.25 - soft, 0.25 + soft, facing * mix(sun, 1.0, 0.38 * skin));
    float detail = 1.0 - skin - paddle;
    band = mix(band, 0.64 + 0.36 * n, detail * 0.78);
    vec3 shade = mix(vec3(0.24, 0.28, 0.39), vec3(0.62, 0.68, 0.75), cloud_cover);
    vec3 lit = vec3(1.0, 1.02, 1.05) * (0.665 + 0.305 * max(n, 0.0));
    lit *= 1.0 + 0.66 * locks.g;
    DIFFUSE_LIGHT += ALBEDO * mix(shade, lit, band) * LIGHT_COLOR * 0.52;
    if (LIGHT_IS_DIRECTIONAL) {
        DIFFUSE_LIGHT += ALBEDO * vec3(0.09, 0.12, 0.18) * (1.0 + cloud_cover);
    }
    float front = max(0.0, dot(NORMAL, VIEW));
    float rim = 1.0 - smoothstep(0.32, 0.41, front);
    float sheen = locks.b * smoothstep(0.28, 0.83, n) * smoothstep(0.075, 0.18, front);
    SPECULAR_LIGHT += LIGHT_COLOR * vec3(1.0, 0.60, 0.29) * (0.30 * sheen + rim * (0.13 * paddle + 0.029 * detail))
        * band * ATTENUATION * (1.0 - cloud_cover) * smoothstep(0.02, 0.09, height);
}
