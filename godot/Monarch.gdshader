shader_type spatial;
render_mode cull_disabled, ambient_light_disabled;
uniform sampler2D cells : source_color, filter_linear_mipmap, repeat_disable;
uniform float cloud_cover;
uniform float flex;
uniform float coverage = 1.;
varying float membrane;

void vertex() {
    // Wing pivots lead the stroke. Bend the outboard membrane behind them.
    float span = abs(VERTEX.x) / .057;
    float lag = UV.x > .005 ? flex : 0.;
    VERTEX.y -= lag * span * abs(VERTEX.x);
    NORMAL.x += 2. * lag * span * sign(VERTEX.x) * NORMAL.y;
    NORMAL = normalize(NORMAL);
}

void fragment() {
    if (coverage < 1. && fract(52.982 * fract(dot(FRAGCOORD.xy, vec2(.06711,.00584)))) >= coverage) discard;
    membrane = 0.;
    vec3 paint = COLOR.rgb;
    if (UV.x > .005) {
        paint = texture(cells, UV).rgb;
        // Feather the stripe edges at close range without aliasing in flight.
        vec3 soft = textureLod(cells, UV, max(3.6, textureQueryLod(cells, UV).x)).rgb;
        paint *= .68 + .32 * soft.r;
        membrane = smoothstep(.15, .7, paint.r);
        // Warm centres and cooler shade where the two wings overlap.
        paint *= .68 + .32 * smoothstep(.04, .46, UV.x);
        if (UV.y > .52) paint *= .76 + .24 * smoothstep(.58,.72,UV.y);
    }
    float ink = 1. - smoothstep(.07,.31,paint.r);
    ALBEDO = pow(paint, vec3(.67)) * vec3(.83,1.03,1.13) + ink * vec3(.052,.042,.041);
}

void light() {
    float n = dot(NORMAL, LIGHT);
    float sky = dot(NORMAL, VIEW_MATRIX[1].xyz);
    float soft = .10 + .18 * cloud_cover;
    float band = smoothstep(.05-soft,.05+soft,n * ATTENUATION + .29*sky);
    vec3 shade = vec3(.54,.53,.62) + .24 * cloud_cover;
    vec3 sun = mix(shade,vec3(1.,.98,.95),band)*(.79+.21*max(0.,n));
    sun += vec3(.41,.28,.12) * membrane * max(-n,0.) * ATTENUATION * (1.-cloud_cover);
    DIFFUSE_LIGHT += ALBEDO * (sun * LIGHT_COLOR * .32 + vec3(.15,.16,.19));
    float edge = 1. - smoothstep(.06,.44,dot(NORMAL,VIEW));
    SPECULAR_LIGHT += vec3(1.,.57,.24) * edge * smoothstep(.04,.92,n+.53*sky) * LIGHT_COLOR * .012 * (1.-cloud_cover);
    float glint = pow(max(dot(NORMAL, normalize(LIGHT + VIEW)), 0.), 20.);
    SPECULAR_LIGHT += LIGHT_COLOR * vec3(1.,.76,.5) * glint * .019 *
        (1. - membrane) * ATTENUATION * (1.-cloud_cover);
}
