shader_type spatial;
render_mode ambient_light_disabled;

uniform sampler2D coat : source_color, filter_linear_mipmap;
uniform sampler2D fur : filter_linear_mipmap, repeat_disable;
uniform float cloud_cover;
uniform bool kayak = false;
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
    // Mirror the painted locks down both sides of the spine. Tile 0 supplies fine grain.
    vec2 flow = vec2(UV.y - 0.004, 2.0 * abs(UV.x - 0.25)) / 0.492;
    vec2 limb = vec2(2.0 * abs(UV.x - 0.75), 0.496 - UV.y) / 0.492;
    vec2 inset = vec2(0.70, 0.64) + vec2(0.30, 0.36) * limb;
    locks = texture(fur, mix(flow, inset, leg)).rgb * (skin + leg);
    // The inset replaces an unmarked area on the underside of the tail.
    if (skin > 0.5 && flow.x > 0.7 && flow.y > 0.64) locks = vec3(0.0);
    if (kayak && skin > .5) {
        // A single sunlit sweep across the wet brow, following the nose-to-neck UVs.
        float arc = (flow.x - .256) / .154;
        float edge = abs(flow.y - .117 + .116 * arc * arc);
        float stripe = (1.0 - smoothstep(.006,.027,edge)) * (1.0 - smoothstep(.31,1.,abs(arc)));
        locks.gb = mix(locks.gb * smoothstep(.30,.38,flow.x), vec2(1.1,1.), stripe);
    }
    float grain = texture(coat, UV + vec2(-0.5 * leg, 0.5 * (skin + leg))).r;
    vec3 pigment = pow(COLOR.rgb, vec3(0.61));
    vec3 brown = pigment * vec3(0.79, 1.07, 1.30) * (0.98 + 0.04 * grain);
    vec3 silver = vec3(0.73, 0.65, 0.53);
    ALBEDO = mix(brown, silver, locks.r) * mix(1.0, 0.84, locks.r) * mix(0.45, 1.0, smoothstep(-0.06, 0.014, height));
    // The deep shade on the webbed toes still catches a little sky.
    ALBEDO += vec3(0.010, 0.009, 0.011) * (1.0 - skin);
    if (pigment.g > 0.87) ALBEDO = pigment;
}

void light() {
    float n = dot(NORMAL, LIGHT);
    float sun = mix(ATTENUATION, 1.0, 0.65 * cloud_cover);
    float soft = 0.045 + 0.12 * cloud_cover;
    float band = smoothstep(-0.06 - soft, -0.06 + soft, (n + 0.34 * locks.g) * sun);
    band = mix(band, 0.49 + 0.49 * n, 0.91 * (1.0 - skin) + 0.63 * skin * locks.r);
    vec3 shadow = mix(vec3(0.38, 0.43, 0.54), vec3(0.64, 0.68, 0.75), cloud_cover);
    vec3 lit = vec3(1.0, 1.02, 1.05) * (0.69 + 0.31 * max(n, 0.0)) * (1.0 + 1.52 * locks.g);
    lit *= 1.0 + 0.15 * leg * smoothstep(-0.14, 0.65, n);
    DIFFUSE_LIGHT += ALBEDO * mix(shadow, lit, band) * LIGHT_COLOR * 0.52;
    if (LIGHT_IS_DIRECTIONAL) {
        DIFFUSE_LIGHT += ALBEDO * vec3(0.14, 0.17, 0.23) * (1.0 + cloud_cover);
    }
    float rim = 1.0 - smoothstep(0.08, 0.26, dot(NORMAL, VIEW));
    float sheen = (kayak ? 1.65 : 1.0) * locks.b * smoothstep(0.16, 0.76, n);
    float wet = pow(max(0.0, dot(NORMAL, normalize(LIGHT + VIEW))), 18.0);
    if (kayak && skin < .5) {
        SPECULAR_LIGHT += LIGHT_COLOR * (.013 * wet + .006 * rim) * ATTENUATION * (1.0 - cloud_cover);
    }
    SPECULAR_LIGHT += LIGHT_COLOR * (1.0 - skin) * (0.008 * wet + 0.004 * rim) * ATTENUATION * (1.0 - cloud_cover);
    SPECULAR_LIGHT += LIGHT_COLOR * (vec3(1.0, 0.48, 0.21) * 0.22 * sheen + rim * (0.32 * skin + 0.014 * leg))
        * band * ATTENUATION * (1.0 - cloud_cover) * smoothstep(0.0, 0.08, height);
}
