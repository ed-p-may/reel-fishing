shader_type spatial;
render_mode ambient_light_disabled;

uniform sampler2D cheek : source_color, filter_linear_mipmap, repeat_disable;
uniform float coverage = 1.0;
uniform float cloud_cover;
varying float keratin;
varying float variation;

float line(float distance_to_edge, float width) {
    float aa = max(fwidth(distance_to_edge), .002);
    return 1.0 - smoothstep(width-aa*.5, width+aa*.5, abs(distance_to_edge));
}

vec3 shell(vec2 p) {
    float r = length(p);
    float x = abs(p.x);
    float angle = atan(x, p.y) * (12.0 / PI);
    float sector = abs(fract(angle)-.5);
    float rim = .838 + .039 * sector;
    float row = 2.94 * p.y;
    float spine = .29 + .17 * abs(fract(row+.5)-.5) - .30*p.y*p.y;
    float side = angle*.5 + .10*sin(5.0*r);
    float divide = x < spine ? abs(fract(row)-.5)*.34 : abs(fract(side)-.5)*r*.52;
    float seam = min(abs(r-rim), min(divide, abs(x-spine)));
    // Two broken growth arcs inside each broad side plate.
    float curl = pow(abs(fract(side+.5)-.5)*2.0, 3.0);
    float band = r + .14*curl + .008*sin(p.y*22.0);
    float rings = line(band-.776,.014) + .68*line(band-.714,.017);
    vec3 olive = vec3(.148,.112,.046);
    vec3 tint = olive * (.72 + .43*smoothstep(.01,.15,seam));
    tint += vec3(.082,.046,.012) * rings * smoothstep(spine,spine+.17,x) * (1.0-curl);
    tint += vec3(.054,.027,.006) * line(seam-.019,.006);
    if (r > rim) {
        seam = min(r-rim, (.5-sector)*.26);
        float scallop = r - .26*sector*sector - .026*sector;
        tint = mix(olive*.80, vec3(.35,.077,.021), smoothstep(.888,.908,scallop));
        tint = mix(tint, vec3(.66,.19,.039), smoothstep(.944,.952,scallop));
        tint = mix(tint, vec3(.90,.41,.078), smoothstep(.982,.988,r));
    }
    return tint * (1.0 - .66*line(seam,.0039));
}

void fragment() {
    if (coverage < 1.0 && fract(52.982 * fract(dot(FRAGCOORD.xy, vec2(.06711,.00584)))) >= coverage) discard;
    vec3 paint = COLOR.rgb;
    keratin = 0.0;
    if (UV.x < .5 && UV.y < .5) {
        paint = shell((UV-vec2(.25))*vec2(4.124,-4.117));
        keratin = 1.0;
    } else if (UV.x < .5) {
        vec2 limb = vec2(UV.x, 1.0-UV.y)*2.0;
        float y = limb.y*6.0+.14*sin(limb.x*25.13);
        float x = limb.x*13.0+.5*floor(y);
        float edge = .5 - max(abs(fract(x)-.5), abs(fract(y)-.5));
        float spot = smoothstep(.04,.17,edge) * smoothstep(.02,.23,limb.y);
        float stripe = abs(fract(limb.x*2.0+.15*sin(limb.y*5.0))-.5);
        paint = mix(paint, vec3(.30,.089,.022), 1.0-smoothstep(.062,.083,stripe));
        float bar = abs(fract(limb.x*2.0-.28+.12*sin(limb.y*5.0))-.5);
        paint = mix(paint,vec3(.56,.31,.058),.77*(1.0-smoothstep(.024,.043,bar)));
        paint *= .78 + .32*spot + .10*cos(floor(x)*7.6 + floor(y));
    } else if (UV.y > .5) {
        paint = texture(cheek, (UV-vec2(.5))*2.0).rgb;
    }
    variation = sin(73.0*UV.x+2.7*sin(45.0*UV.y))*sin(65.0*UV.y+1.7*sin(34.0*UV.x));
    paint *= 1.0+.23*keratin*variation;
    paint *= 1.0+.065*keratin*sign(variation-.17);
    ALBEDO = pow(paint, vec3(.66)) * vec3(.96,1.04,1.10);
}

void light() {
    float sun = dot(NORMAL,LIGHT)*ATTENUATION;
    float up = dot(NORMAL,VIEW_MATRIX[1].xyz);
    float soft = .095 + cloud_cover*.17;
    float value = .75*sun + .25*up;
    float band = smoothstep(.23-soft,.23+soft,value+.045*variation);
    vec3 shade = vec3(.42,.49,.53)*(1.0+cloud_cover*.4);
    vec3 warm = vec3(1.0,.98,.93)*(.71+.34*max(value,0.0));
    DIFFUSE_LIGHT += ALBEDO*(mix(shade,warm,band)*LIGHT_COLOR*.32 + vec3(.154,.17,.183)*(.89+.81*up));
    float gleam = max(0.0, dot(NORMAL, normalize(LIGHT+VIEW)));
    SPECULAR_LIGHT += LIGHT_COLOR*vec3(1.0,.67,.3)*ATTENUATION*(1.0-cloud_cover)*
        (.057*pow(gleam,10.0) + keratin*((.073+.031*variation)*pow(gleam,19.0)+.096*smoothstep(.947,.99,gleam+.016*variation)));
}
