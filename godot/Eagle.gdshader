shader_type spatial;
render_mode ambient_light_disabled;

uniform sampler2D coat : source_color, filter_linear_mipmap;
uniform float cloud_cover;
varying float height;
varying float stroke;

void vertex() {
    height = (MODEL_MATRIX * vec4(VERTEX, 1.0)).y;
}

void fragment() {
    if ((CAMERA_VISIBLE_LAYERS & 2u) == 0u && height < 0.0) discard;
    // The feather tile on each mantle runs along the span. Follow the
    // leading edge with a narrow, tapered region that can catch sunlight.
    float mantle = float(UV.y < .5 && UV.x < .5);
    float span = (.496 - UV.y) / .492;
    float arc = (UV.x - .004) / .492;
    float width = .024 * max(0.0, 1.0 - abs(span - .59) * 3.45);
    stroke = mantle * (1.0 - smoothstep(width, width + .009, abs(abs(arc - .25) - .107 + .029 * sin(6.0 * span))));
    float grain = texture(coat, UV).r;
    vec3 pigment = COLOR.rgb;
    vec3 dark = pow(pigment, vec3(.51)) * vec3(.83,.95,1.05);
    vec3 base = mix(dark, pow(pigment,vec3(.72)) * .64, smoothstep(.12,.45,pigment.r));
    base *= mix(vec3(1.0), vec3(1.18,1.12,1.04), mantle);
    // Cool the underside of the white hood and tail with reflected lake light.
    float up = (INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).y;
    float bounce = smoothstep(.52,.76,pigment.g) * (1.0 - smoothstep(-.5,-.36,up));
    base *= mix(vec3(1.0), vec3(.44,.64,.87), bounce);
    ALBEDO = base * (.98 + .027 * grain);
}

void light() {
    float n = dot(NORMAL,LIGHT);
    float soft = .042 + .11 * cloud_cover;
    float band = smoothstep(.18-soft,.18+soft,n * mix(ATTENUATION,1.0,.7*cloud_cover));
    vec3 shade = mix(vec3(.31,.39,.51),vec3(.60,.67,.74),cloud_cover);
    vec3 sun = vec3(1.0,1.02,1.05) * (.72 + .28 * max(0.0,n));
    DIFFUSE_LIGHT += ALBEDO * mix(shade,sun,band) * LIGHT_COLOR * .51;
    if (LIGHT_IS_DIRECTIONAL) {
        DIFFUSE_LIGHT += ALBEDO * vec3(.12,.15,.20) * (1.0+cloud_cover);
        SPECULAR_LIGHT += vec3(1,.40,.14) * LIGHT_COLOR * .19 * stroke
            * smoothstep(-.96,.42,n) * mix(.54,1.0,ATTENUATION) * (1.0-cloud_cover);
    }
}
