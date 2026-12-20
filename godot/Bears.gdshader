shader_type spatial;
render_mode ambient_light_disabled;

uniform sampler2D coat : source_color, filter_linear_mipmap;
uniform sampler2D fur : filter_linear_mipmap, repeat_disable;
uniform float cloud_cover;
uniform float coverage = 1.0;
varying float height;
varying float skin;
varying float leg;
varying vec3 locks;

void vertex() {
    height = (MODEL_MATRIX * vec4(VERTEX, 1.0)).y;
    skin = float(UV.y < 0.5 && UV.x < 0.5);
    leg = float(UV.y < 0.5 && UV.x > 0.5);
}

void fragment() {
    if (coverage < 1.0 && fract(52.982 * fract(dot(FRAGCOORD.xy, vec2(0.06711, 0.00584)))) >= coverage) discard;
    if ((CAMERA_VISIBLE_LAYERS & 2u) == 0u && height < 0.0) discard;
    vec2 flow = vec2(UV.y - 0.004, 2.0 * abs(UV.x - 0.25)) / 0.492;
    locks = texture(fur, flow).rgb * skin;
    float grain = texture(coat, UV + vec2(-0.5 * leg, 0.5 * (skin + leg))).r;
    vec3 charcoal = pow(COLOR.rgb, vec3(0.574)) * vec3(0.96, 1.02, 1.04) * (0.91 + 0.122 * grain);
    ALBEDO = mix(charcoal, vec3(0.54, 0.366, 0.23), locks.r);
    ALBEDO *= mix(0.62, 1.0, smoothstep(-0.08, 0.014, height));
}

void light() {
    float n = dot(NORMAL, LIGHT);
    float sun = mix(ATTENUATION, 1.0, 0.65 * cloud_cover);
    float soft = 0.055 + 0.13 * cloud_cover;
    float band = smoothstep(0.34 - soft, 0.34 + soft, (0.24 * n + locks.g) * mix(sun, 1.0, 0.32));
    float smooth_light = (0.5 + 0.5 * n) * mix(0.48, 1.0, sun);
    band = mix(band, smooth_light, 1.0 - skin + 0.84 * locks.r - 0.56 * leg);
    vec3 shadow = mix(vec3(0.395, 0.401, 0.435), vec3(0.6, 0.64, 0.7), cloud_cover);
    vec3 lit = vec3(1.0, 1.06, 1.12) * (0.63 + 0.37 * max(n, 0.0)) * (1.0 + 0.48 * locks.g);
    DIFFUSE_LIGHT += ALBEDO * mix(shadow, lit, band) * LIGHT_COLOR * 0.53;
    if (LIGHT_IS_DIRECTIONAL) {
        DIFFUSE_LIGHT += ALBEDO * vec3(0.137, 0.155, 0.19) * (1.0 + cloud_cover);
    }
    float sheen = locks.b * smoothstep(0.12, 0.8, n);
    float wet = pow(max(0.0, dot(NORMAL, normalize(LIGHT + VIEW))), 34.0);
    SPECULAR_LIGHT += LIGHT_COLOR * (0.04 * sheen + 0.007 * wet * (1.0 - skin - leg))
        * ATTENUATION * (1.0 - cloud_cover);
}
