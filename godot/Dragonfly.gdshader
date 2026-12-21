shader_type spatial;
render_mode ambient_light_disabled;
uniform float cloud_cover;
uniform float coverage = 1.;

void fragment() {
    if (coverage < 1. && fract(52.982 * fract(dot(FRAGCOORD.xy, vec2(.06711,.00584)))) >= coverage) discard;
    ALBEDO = pow(COLOR.rgb, vec3(.67)) * vec3(.88,1.,1.04) + vec3(.061,.058,.069);
}

void light() {
    float n = dot(NORMAL,LIGHT);
    float sky = dot(NORMAL, VIEW_MATRIX[1].xyz);
    float soft = .08 + .24 * cloud_cover;
    float band = smoothstep(.09-soft,.09+soft,n * ATTENUATION + .32*sky);
    vec3 shade = vec3(.54,.59,.64) + .26 * cloud_cover;
    vec3 sun = mix(shade,vec3(1.,.99,.95),band)*(.78+.22*max(0.,n));
    DIFFUSE_LIGHT += ALBEDO * (sun * LIGHT_COLOR * .39 + vec3(.16,.17,.2));
    float rim = 1. - smoothstep(.01,.29,dot(NORMAL,VIEW));
    float shine = max(0.,dot(NORMAL,normalize(LIGHT+VIEW)));
    vec3 edge = vec3(1.,.79,.56)*rim*smoothstep(.08,.81,n+.52*sky);
    SPECULAR_LIGHT += LIGHT_COLOR * (.33*edge + .027*pow(shine,18.) + .43*pow(shine,190.))
        * ATTENUATION * (1.-cloud_cover);
}
