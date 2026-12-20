shader_type spatial;
render_mode ambient_light_disabled;

uniform sampler2D coat : source_color, filter_linear_mipmap;
uniform float cloud_cover;
uniform float coverage = 1.0;
varying float glint;

void fragment() {
    if (coverage < 1.0 && fract(52.982 * fract(dot(FRAGCOORD.xy, vec2(.06711, .00584)))) >= coverage) discard;
    vec3 pigment = COLOR.rgb;
    glint = 0.0;
    // Tile 2 is a plan of the shell. Interleave five central scutes with the side plates.
    if (UV.y < .5 && UV.x < .5) {
        vec2 p = (.25 - UV) / .24;
        float x = abs(p.x);
        float r = length(p);
        float f = 2.8 * p.y;
        float mid = .29 + .18 * abs(fract(f + .5) - .5);
        float edge = abs(x - mid);
        float join = abs(fract(f + step(mid, x) * (.5 + .72 * (x - mid))) - .5);
        float margin = .83 + .034 * abs(fract(6.0 * atan(x, p.y) / PI) - .5);
        float seam = min(abs(r - margin), r < margin ? min(edge, join * .35) : 1.0);
        pigment *= vec3(.83, 1.03, .97) * mix(.77, 1.0, smoothstep(.0, .021, seam));
        float arc = .42 + .071 * sin(8.2 * p.y) - .29 * p.y * p.y;
        glint = (1.0 - smoothstep(.002, .097, abs(x - arc))) * (1.0 - smoothstep(.44, .71, abs(p.y)));
        glint *= .69 + .31 * cos(15.0 * p.y);
    } else if (UV.y < .5) {
        // Shallow overlapping scales wrap around the bent forearm and thigh.
        vec2 limb = (UV - vec2(.504, .004)) / .492;
        float a = limb.x * 2.0 * PI;
        float v = limb.y * 3.35 - .22 * cos(3.0 * a) + .13 * sin(a);
        float scales = .5 + .5 * cos(5.0 * a + 2.5 * floor(v));
        float plate = smoothstep(.27, .61, fract(v)) * (1.0 - smoothstep(.72, .99, fract(v)));
        pigment *= .89 + .29 * plate * scales * smoothstep(.08, .39, limb.y);
    }
    float grain = texture(coat, UV).r;
    ALBEDO = pigment * vec3(.838, .988, 1.14) * (.976 + .032 * grain);
}

void light() {
    float n = dot(NORMAL, LIGHT);
    float soft = .065 + .12 * cloud_cover;
    // The lake filters direct light. Keep the broad sky-facing planes readable in shade.
    float up = (INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).y;
    float facing = mix(n, up, .3);
    float band = smoothstep(.27-soft, .27+soft, facing);
    float sky = smoothstep(.32-soft, .32+soft, up);
    vec3 shade = mix(vec3(.32,.34,.37), vec3(.51,.55,.60), cloud_cover);
    vec3 sun = vec3(1.0,1.02,1.04) * (.72 + .28 * max(0.0, n));
    DIFFUSE_LIGHT += ALBEDO * mix(shade, sun, band) * LIGHT_COLOR * .39 * mix(.53,1.0,ATTENUATION);
    if (LIGHT_IS_DIRECTIONAL) {
        DIFFUSE_LIGHT += ALBEDO * vec3(.14,.154,.19) * (1.0 + cloud_cover + sky * 1.16);
        SPECULAR_LIGHT += vec3(1.0,.85,.17) * LIGHT_COLOR * .059 * glint
            * smoothstep(.15,.9,n) * ATTENUATION * (1.0-cloud_cover);
    }
}
