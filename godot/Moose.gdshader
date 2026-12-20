shader_type spatial;
render_mode ambient_light_disabled;

uniform sampler2D coat : source_color, filter_linear_mipmap;
uniform sampler2D fur : filter_linear_mipmap, repeat_disable;
uniform float cloud_cover;
uniform float coverage = 1.0;
varying float height;
varying float skin;
varying float horn;
varying vec3 locks;

void vertex() {
    height = (MODEL_MATRIX * vec4(VERTEX, 1.0)).y;
    skin = float(UV.x < 0.5 && UV.y < 0.5);
    horn = float(UV.x > 0.5 && UV.y < 0.5);
}

void fragment() {
    // Stay in the opaque pass when entering or leaving the water.
    if (coverage < 1.0 && fract(52.982 * fract(dot(FRAGCOORD.xy, vec2(0.06711, 0.00584)))) >= coverage) discard;
    // Only the mirror excludes layer 2. A diver can see below the surface.
    if ((CAMERA_VISIBLE_LAYERS & 2u) == 0u && height < 0.0) discard;
    vec2 flow = vec2(0.496 - UV.y, 2.0 * abs(UV.x - 0.25)) / 0.492;
    locks = texture(fur, flow).rgb * skin;
    float grain = texture(coat, UV + vec2(0.0, 0.5 * (skin + horn))).r;
    vec3 pigment = pow(COLOR.rgb, vec3(0.72));
    vec3 walnut = pigment * vec3(0.73, 1.11, 1.57) * (0.97 + 0.045 * grain);
    walnut *= mix(vec3(1.0), vec3(0.81, 0.99, 1.12), locks.r);
    if (horn > 0.5) {
        // Follow the curved top lip of each palm around every tine.
        float edge = abs(UV.x - 0.75);
        float bevel = 1.0 - smoothstep(0.031, 0.045, edge);
        float base = smoothstep(0.168, 0.22, edge);
        walnut = pigment * vec3(0.78, 0.965, 1.235) * (1.0 + 0.32*bevel - 0.12*base);
    }
    if (pigment.g > 0.9) walnut = pigment;
    ALBEDO = walnut * mix(0.43, 1.0, smoothstep(-0.055, 0.005, height));
}

void light() {
    float n = dot(NORMAL, LIGHT);
    float sun = mix(ATTENUATION, 1.0, 0.68 * cloud_cover);
    float soft = 0.035 + 0.1 * cloud_cover;
    float facing = mix(n, 0.39*n + 0.42 - 0.75*locks.r, skin);
    float band = smoothstep(0.25-soft, 0.25+soft, facing * mix(sun, 1.0, 0.64*skin));
    band = mix(band, 0.63 + 0.36*n, 0.74*(1.0-skin-horn) + 0.52*horn);
    vec3 shade = mix(vec3(0.36,0.39,0.51), vec3(0.62,0.68,0.75), cloud_cover);
    vec3 lit = vec3(1.0,1.02,1.05) * (0.68 + 0.31*max(n,0.0));
    lit *= 1.0 + 1.28 * locks.g;
    DIFFUSE_LIGHT += ALBEDO * mix(shade,lit,band) * LIGHT_COLOR * 0.52;
    if (LIGHT_IS_DIRECTIONAL) {
        DIFFUSE_LIGHT += ALBEDO * vec3(0.13,0.16,0.22) * (1.0+cloud_cover);
    }
    float rim = 1.0 - smoothstep(0.17,0.43,dot(NORMAL,VIEW));
    float sheen = locks.b * smoothstep(0.06,0.69,n);
    SPECULAR_LIGHT += LIGHT_COLOR * vec3(1.0,0.46,0.19) * (0.21*sheen + 0.22*rim*horn + 0.03*rim*(1.0-skin-horn))
        * band * ATTENUATION * (1.0-cloud_cover) * smoothstep(0.02,0.12,height);
}
