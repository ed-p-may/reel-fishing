shader_type spatial;
render_mode cull_disabled;
uniform sampler2D skin : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D webbing : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D relief : filter_linear_mipmap_anisotropic, repeat_enable;
uniform int species;
uniform vec4 head; // gill station, half-height, lip height and jaw length
uniform vec3 eye;
uniform bool cornea;
uniform bool fin;
uniform bool paired;
uniform bool swimming;
instance uniform float pattern;
instance uniform float effort;
instance uniform float gape;
varying float throat;
varying vec3 station;
varying vec3 along;
varying flat float morph;
varying float breath;

// The same curves drive the painted creases and the raised cover and lips.
float cover_distance(vec2 p) {
    if (species == 3) {
        float d = p.y * 369. - 11.;
        float edge = 143. - (d > 0. ? d*(1.2+.04*d) : -d*(.32+.00029*d*d));
        return p.x - (edge-30.)/369.;
    }
    float h = p.y / head.y;
    float d = p.x - head.x;
    if (species == 0) return d + .122*(h+.07)*(h+.07) + .047*min(0.,h)*min(0.,h);
    if (species == 1) return d + .079*abs(h) + .028*h*h;
    if (species == 2) return d + .075*(h-.22)*(h-.22);
    if (species == 4) return d + .109*abs(h+.072) + .073*h*h;
    return d + .193*(h-.075)*(h-.075);
}

float jaw_distance(vec2 p) {
    if (species == 3) return p.y - (.032 - .62*p.x);
    float t = p.x/head.w;
    if (species == 0) return p.y - (.022 - .056*t + .005*t*t);
    if (species == 1) return p.y - (-.035 - .034*t);
    if (species == 2) return p.y - (-.012 - .022*t);
    if (species == 4) return p.y - (.018 - .092*t);
    return p.y - (.003 - .063*t);
}

float bell(float x) {
    return exp(-x*x);
}

void vertex() {
    // The two meshes face opposite ways. Keep pigment attached to the
    // undeformed skin and use one nose-to-tail coordinate for both rigs.
    float dir = swimming ? -1. : 1.;
    float x = .5 + dir * VERTEX.x;
    station = cornea ? VERTEX : vec3(x, VERTEX.yz);
    morph = swimming ? INSTANCE_CUSTOM.y : pattern;
    float t = TIME + (swimming ? INSTANCE_CUSTOM.x : morph * .71);
    breath = sin(t * (species == 2 ? 3.4 : 4.7));
    // UV2 encodes influence of the lip and depth into the mouth.
    // The lower rim moves by Landing's thumb contact offset at full gape.
    throat = 0.;
    if (!cornea && !fin && x < .16) {
        throat = UV2.y;
        float upper = smoothstep(.23, .77, UV.y);
        float open = gape * UV2.x;
        VERTEX.x += open * mix(-.016,.003,upper);
        VERTEX.y += open * mix(-.053,.019,upper);
        VERTEX.z *= 1. + open * .38;
    }
    if (!cornea) {
        // Spine flex increases behind the rigid skull. The tangent of the
        // travelling bend rotates each section and its attached fins.
        float drive = swimming ? INSTANCE_CUSTOM.z : effort;
        float turn = swimming ? INSTANCE_CUSTOM.w : 0.;
        float pulse = pow(max(0., sin(t * 2.13 + sin(t * 1.4))), 9.);
        float rate = species == 2 ? 5.1 : (species >= 4 ? 10.8 : 8.5);
        float beat = t * rate + .4 * sin(t * 3.2);
        float a = max(0., x - head.x);
        float phase = beat - a * 5.6;
        float power = swimming ? .068 + .18 * drive : .026 + .16 * effort;
        power += pulse * (swimming ? .04 : .079);
        float swing = power * sin(phase) + .17 * turn;
        float slope = 2. * a * swing - 5.6 * a * a * power * cos(phase);
        float c = inversesqrt(1. + slope * slope);
        VERTEX.x -= dir * (VERTEX.z * slope * c + .23 * a * (1. - c));
        VERTEX.z = VERTEX.z * c + a * a * swing;
        VERTEX.y += a * a * (.015 + .13 * effort + pulse * .042) * sin(.73 * beat - 4. * a);
        NORMAL.xz = c * vec2(NORMAL.x - dir * slope * NORMAL.z, NORMAL.z + dir * slope * NORMAL.x);
        along = (MODELVIEW_MATRIX * vec4(dir, 0., slope, 0.)).xyz;

        if (!fin && (!swimming || UV.x < .9) && x < .32) {
            float cover = cover_distance(station.xy);
            float flare = (.087 + .054*breath) * bell((cover+.012)/.017) - .045*bell((cover-.003)/.006);
            float lip = species == 3 ? 0. : bell(jaw_distance(station.xy)/.005) * (1.-smoothstep(.7,1.,x/head.w));
            float extent = bell(station.y/(.58*head.y));
            if (species == 0) {
                extent *= 1. - smoothstep(.035,.066,station.y);
                float jaw = jaw_distance(station.xy);
                VERTEX.z *= 1. + .102*bell((jaw-.006)/.008)*bell((x-.079)/.033);
            }
            if (species == 3) {
                extent = smoothstep(-.107,-.078,station.y) * (1.-smoothstep(.053,.078,station.y));
                flare *= 1.25;
            }
            VERTEX.z *= 1. + flare * extent - .084 * lip * (1.-gape);
        }
        if (paired || (swimming && UV.x > .9 && (UV2.y == 4. || UV2.y == 5.))) {
            float reach = swimming ? smoothstep(.915, .968, UV.x) : 1. - UV.y;
            float fan = sin(beat * .55 - 1.2 * reach + 1.4 * sign(station.z));
            VERTEX.z += sign(station.z) * reach * (.012 + .023 * fan - .012 * drive);
            VERTEX.y += reach * .008 * cos(beat * .55 - reach);
        }
    } else {
        along = vec3(0.);
    }
}

vec3 iris(vec2 p) {
    float r = length(p);
    float rays = sin(atan(p.y, p.x) * 37. + 2. * sin(73. * p.y));
    vec3 bronze = (species == 0 || species == 4) ? vec3(.25,.215,.14) : vec3(.32,.19,.059);
    if (species == 3 || species == 4) bronze = vec3(.26,.089,.022);
    if (species == 0) bronze = vec3(.38,.213,.062);
    if (species == 5) bronze = vec3(.29,.12,.027);
    vec3 ring = bronze * (.83 + .24*rays - .48*p.y);
    return mix(vec3(.005,.008,.007), ring, smoothstep(.53,.63,r) * (1.-smoothstep(.8,.96,r)));
}

void fragment() {
    if (!FRONT_FACING) NORMAL = -NORMAL;
    vec2 p = station.xy;
    vec2 optic = cornea ? p : (p - eye.xy) / eye.z;
    // Skip subpixel relief in schools. Fade it before the cutoff.
    float detail = swimming ? 1.-smoothstep(.0025,.006,fwidth(p.x)) : 1.;
    float wet = .37;
    float gloss = .395;
    vec3 pigment;
    if (cornea || (swimming && dot(optic,optic) < 1.)) {
        pigment = iris(optic);
        // A soft reflection of the overhead hemisphere in the cornea.
        vec3 r = (INV_VIEW_MATRIX * vec4(reflect(-VIEW,NORMAL),0.)).xyz;
        pigment += vec3(.28,.33,.37)*smoothstep(.83,.995,r.y);
        gloss = .16;
        wet = .95;
    } else if (fin || (swimming && UV.x > .9)) {
        // The close mesh carries ray alpha. The school has ray and
        // membrane strips in a single opaque surface for the depth pass.
        vec4 ray = swimming ? vec4(1.) : texture(webbing, UV);
        float rib = swimming ? 1.-UV.y : ray.a;
        pigment = swimming ? COLOR.rgb * .76 : ray.rgb * .65;
        float reach = swimming ? clamp((UV.x-.92)*20.,0.,1.) : 1.-UV.y;
        vec2 grain = texture(relief,vec2(p.x*4.7,p.y*5.7)).rg-.5;
        float mottling = sin(79.*p.x + morph*3. + 3.*sin(68.*p.y)) * sin(184.*p.y+grain.x);
        int region = int(round(UV2.y));
        float across = UV2.x;
        if (species == 3) {
            vec3 gold = vec3(.285,.237,.057);
            pigment = mix(pigment, gold, .25) * vec3(1.14,1.19,.95);
            pigment *= swimming ? .68 : 1.;
            pigment *= 1. - .27*smoothstep(.96,1.,p.x);
            if (p.x > .79) pigment *= .8 + .32*smoothstep(.82,.92,p.x);
        } else {
            bool lower = region == 3 || region == 4;
            vec3 tint;
            if (species == 0) tint = lower || region == 5 ? vec3(.33,.26,.213) : vec3(.19,.178,.145);
            else if (species == 1) tint = lower ? vec3(.41,.21,.065) : region == 5 ? vec3(.36,.223,.061) : vec3(.215,.16,.055);
            else if (species == 2) tint = vec3(.265,.211,.079);
            else if (species == 4) tint = vec3(.159,.185,.124);
            else tint = region == 5 ? vec3(.17,.14,.051) : region == 2 ? vec3(.105,.133,.083) : vec3(.13,.111,.079);
            float rays = swimming ? .59 + .71*rib : .36 + dot(ray.rgb,vec3(1.12));
            pigment = tint * rays * (swimming ? .67 : .79);
            if (species == 0 && (region == 1 || region == 2 || region == 6)) {
                float freckles = sin(355.*p.x+1.7*sin(127.*p.y+morph)) * sin(337.*p.y+2.5*sin(120.*p.x));
                pigment *= 1.-.88*smoothstep(.47,.85,freckles+.35*mottling);
            }
            if (species == 4) {
                // Pale windows between the dark fin rays.
                float row = sin(93.*across+1.1*sin(11.*reach)+morph+1.2*mottling);
                float spot = sin(53.*reach+2.2*sin(37.*across)+sin(140.*p.x));
                pigment *= .22+1.85*smoothstep(-.12,.83,row*.53+spot*.45+.44*mottling);
            }
            if (species == 5) {
                float shaft = abs(sin(3.14159*across));
                pigment *= (.34 + .94*reach) * (.45 + .87*shaft);
                pigment += vec3(.09,.1,.093) * shaft * reach * (region == 5 ? .29 : 1.);
                if (region == 2) pigment *= 1. - .66*bell((p.x-.637)/.039)*bell((p.y-.116)/.033);
            }
        }
        pigment *= (.57 + rib*.44 + .24*reach + .13*mottling);
        NORMAL = normalize(NORMAL + vec3(grain*.37,0.));
        BACKLIGHT = pigment * .18;
        wet = .045;
        gloss = .59;
    } else {
        vec2 tile = vec2(mod(morph,2.),floor(morph*.5));
        vec2 uv = clamp(vec2(p.x,.5-2.*p.y),vec2(.006),vec2(.994));
        pigment = texture(skin,(uv+tile)*.5).rgb;
        if (species == 3 && p.x > .80) {
            float rays = sin(340.*p.y / (2.*p.x-.67));
            pigment = mix(pigment, vec3(.21,.175,.044)*(1.+.22*rays), smoothstep(.81,.86,p.x));
        }
        pigment *= 1.-.37*(1.-smoothstep(.9,1.36,length(optic)));
        if (detail > 0.) {
            float cover = cover_distance(p);
            float scales = smoothstep(-.003,.035,cover);
            if (species == 0) scales *= smoothstep(.19,.24,p.x);
            if (species == 3) scales *= smoothstep(.19,.306,p.x);
            float rows = species == 0 ? 112. : (species == 2 ? 105. : (species >= 4 ? 48. : 62.));
            float row = p.y*(species == 5 ? .77 : 1.17)+.005*sin(13.*p.x)+.36*p.y*p.y;
            vec3 texture_normal = texture(relief,vec2(p.x,row) * (rows / 8.)).rgb;
            vec3 tangent = along - dot(along,NORMAL)*NORMAL;
            tangent *= inversesqrt(max(.00000001,dot(tangent,tangent)));
            float face = sign(station.z) * (swimming ? -1. : 1.);
            vec3 bitangent = cross(NORMAL,tangent)*face;
            vec2 tilt = texture_normal.rg * 2. - 1.;
            float gleam = texture_normal.b - .28;
            if (species == 5) {
                scales *= smoothstep(.28,.33,p.x) * (1.-smoothstep(.80,.86,p.x));
                gleam *= .34;
                tilt *= .48;
            }
            tilt *= .12 + .24*scales;
            if (p.x < .32) {
                float fold = (.44*bell(cover/.005)-.21*bell((cover+.014)/.008))*bell(p.y/(head.y*.6));
                if (species == 0) fold *= 1. - smoothstep(.036,.069,p.y);
                tilt += fold * vec2(1., .12*p.y/(head.y*head.y));
                float lip = jaw_distance(p);
                tilt.y += .38*(bell((lip+.005)/.004)-bell((lip-.004)/.004)) * (1.-smoothstep(.7,1.,p.x/head.w));
                tilt += optic * .22 * bell((length(optic)-1.1)/.29);
            }
            NORMAL = normalize(NORMAL + detail * (tilt.x*tangent + tilt.y*bitangent));
            pigment *= 1. + scales * .41 * gleam * detail;
            gloss -= scales * .088 * gleam * detail;
            METALLIC = .14 * scales * detail;
            // A narrow, breathing gape with swept needle teeth on the pickerel.
            if (species == 2 && p.x < head.w) {
                float half_gap = (.0035+.0007*breath) * (1.-smoothstep(.042,head.w,p.x));
                float depth = half_gap - abs(jaw_distance(p));
                float row = p.x*171. + .22*sin(p.x*364.) + .47*sign(jaw_distance(p));
                float tooth = abs(fract(row - depth*51.)-.5);
                float enamel = detail*(1.-smoothstep(.12,.19,tooth+depth*64.))*(.56+.38*sin(floor(row)*2.4));
                pigment = mix(pigment,mix(vec3(.044,.018,.012),vec3(.53,.45,.3),enamel),smoothstep(0.,.001,depth));
            }
        }
        pigment = mix(pigment, vec3(.112,.033,.022), throat);
    }
    // Instance alpha carries lake attenuation separately from the original
    // vertex tints. The underwater camera handles its own depth treatment.
    ALBEDO = pigment * (swimming ? COLOR.a : 1.);
    ROUGHNESS = gloss;
    SPECULAR = wet < .1 ? .14 : .42;
    CLEARCOAT = wet;
    CLEARCOAT_ROUGHNESS = .36;
}
