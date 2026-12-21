shader_type spatial;
render_mode cull_disabled, ambient_light_disabled;

uniform float cloud_cover;
instance uniform vec4 swim; // stroke phase, amplitude (m), steering bend (m), coverage
varying float flash;
varying float fin;
varying float silver;

void vertex() {
    // Head leads, with the stroke travelling down the flexible rear two thirds.
    float u = clamp((VERTEX.z + .022) / .077, 0., 1.);
    float phase = swim.x - 3.2 * u;
    float wave = swim.y * sin(phase) + swim.z;
    VERTEX.x += wave * u * u;
    // Rotate the normals with the local tangent so the glint moves with the tail.
    float slope = (2. * u * wave - 3.2 * u * u * swim.y * cos(phase)) / .077;
    NORMAL.xz = mat2(vec2(1., -slope), vec2(slope, 1.)) * NORMAL.xz * inversesqrt(1.+slope*slope);
}

void fragment() {
    if (swim.w < 1. && fract(52.982 * fract(dot(FRAGCOORD.xy, vec2(.06711, .00584)))) >= swim.w) discard;
    flash = 0.;
    fin = 0.;
    silver = 0.;
    vec3 pigment = COLOR.rgb;
    if (UV.x > 1.5) {
        fin = 1.;
        float rays = pow(.5 + .5*cos(UV.y*6.*TAU), 4.);
        rays = mix(rays, .25, smoothstep(.03, .12, fwidth(UV.y)));
        float edge = smoothstep(2.86, 3., UV.x);
        pigment = mix(vec3(.202,.217,.168), vec3(.66,.44,.155), .10 + .32*rays + .16*edge);
    } else if (UV.x > .05) {
        silver = 1.;
        float u = UV.x - .1;
        float h = UV.y;
        float band = h - .563 + .114*u;
        float line = (1. - smoothstep(.068,.12,abs(band))) * smoothstep(.03,.11,u);
        float arc = .05 * max(0.,1.-pow(abs((u-.49)*2.22),2.));
        flash = (1.-smoothstep(arc,arc+.032,abs(band-.107-arc*.98))) * smoothstep(.13,.22,u);
        vec3 belly = mix(vec3(.378,.41,.405), vec3(.31,.333,.282), smoothstep(.06,.56,h));
        pigment = mix(belly,vec3(.14,.21,.085),smoothstep(.52,.78,h));
        pigment = mix(pigment, vec3(.058,.126,.049), line);
        pigment = mix(pigment, vec3(.45,.406,.218), flash);
        pigment = mix(pigment, vec3(.32,.27,.109), .85*smoothstep(.915,1.,u));
        float gill = abs(u - .23 + .29*(h-.51)*(h-.51));
        float seam = (1.-smoothstep(.0007,.006,gill)) * (1.-smoothstep(.36,.48,abs(h-.51)));
        float mouth = (1.-smoothstep(.023,.067,abs(h-.46+1.98*u))) * (1.-smoothstep(.045,.085,u));
        pigment *= 1.-max(.56*seam,.84*mouth);
        // The upper edge of the flank is visible through the surface as
        // the school banks. Keep an olive strip along the spine.
        float above = smoothstep(.18,.68,(INV_VIEW_MATRIX * vec4(VIEW,0.)).y);
        float flank = smoothstep(.64,.86,h)*(1.-smoothstep(.94,1.,h));
        pigment += above * vec3(.27,.31,.34) * (.28 + flank);
        pigment += .065 * smoothstep(.85,1.,h) * vec3(.91,.89,.55);
    }
    ALBEDO = pigment;
}

void light() {
    float n = dot(NORMAL,LIGHT);
    float soft = .09 + .23*cloud_cover;
    float lit = smoothstep(-.11-soft,-.11+soft,n);
    vec3 shade = mix(vec3(.33,.49,.58),vec3(.7,.78,.8),cloud_cover);
    vec3 tone = mix(shade,vec3(.98,.99,.88),lit);
    vec3 sun = LIGHT_COLOR * mix(ATTENUATION,1.,.4*cloud_cover);
    DIFFUSE_LIGHT += ALBEDO * (tone * sun * (.32+.15*max(0.,n)) + vec3(.11,.16,.18));
    float spec = max(0., dot(NORMAL,normalize(LIGHT+VIEW)));
    float sheen = flash * (.012+.86*pow(spec,16.)) + .132*silver*pow(spec,18.);
    SPECULAR_LIGHT += sun*(1.-cloud_cover)*(vec3(1.,.93,.54)*sheen + fin*.017);
}
