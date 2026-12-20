shader_type spatial;
render_mode ambient_light_disabled;

uniform float cloud_cover;
instance uniform vec4 flight_pose; // shoulder, wrist, sweep, body heave
varying vec3 rest;
varying float glint;

mat2 turn(float a) {
    float c = cos(a), s = sin(a);
    return mat2(vec2(c,s),vec2(-s,c));
}

void vertex() {
    rest = VERTEX;
    if (UV.x > 2.5 && UV.x < 4.5) {
        float side = sign(rest.x);
        float bend = smoothstep(.4,.74,abs(rest.x));
        vec3 wrist = vec3(side*.57,.174,-.115);
        vec3 shoulder = vec3(side*.08,.06,-.04);
        vec3 p = VERTEX - wrist;
        mat2 sweep = turn(side*flight_pose.z*bend);
        mat2 flex = turn(side*flight_pose.y*bend);
        p.xz = sweep * p.xz;
        p.xy = flex * p.xy;
        NORMAL.xz = sweep * NORMAL.xz;
        NORMAL.xy = flex * NORMAL.xy;
        p += wrist - shoulder;
        mat2 stroke = turn(side*flight_pose.x*smoothstep(.025,.16,abs(rest.x)));
        p.xy = stroke * p.xy;
        NORMAL.xy = stroke * NORMAL.xy;
        VERTEX = p + shoulder;
    } else {
        // Let the head ride level as the breast rises on each downstroke.
        VERTEX.y -= flight_pose.w * smoothstep(.31,.78,-rest.z);
        if (UV.x > 4.5) VERTEX.y += .022 * flight_pose.x * smoothstep(.32,.57,rest.z);
    }
    float head = smoothstep(.37,.70,-rest.z);
    VERTEX.y -= head * .14 * (rest.y - .15);
    VERTEX.z += head * .046;
}

float band(float along, float across, float taper) {
    float w = max(0.0,1.0-along*along)*taper;
    return 1.0-smoothstep(w,w+.006,abs(across)+.006);
}

void fragment() {
    vec3 pigment = COLOR.rgb;
    float x = abs(rest.x), y = rest.y, z = rest.z;
    glint = 0.0;
    if (UV.x > .5 && UV.x < 1.5) {
        // Buff breast, dark saddle, white undertail and a few swept scapulars.
        float border = -.085+.18*smoothstep(.03,.29,-z)+.1*smoothstep(.03,.34,z);
        float saddle = smoothstep(border-.005,border+.005,y);
        pigment = mix(pigment,vec3(.495,.37,.27),saddle);
        float plume = band((z-.04)*5.1,y-.044+.39*z+.47*z*z,.027)
            + band((z+.086)*8.3,y+.013+.61*z+.58*z*z,.021)
            + band((z+.139)*11.,y+.046+.87*z,.018);
        pigment += vec3(.14,.105,.063)*min(1.0,plume)*saddle;
        pigment = mix(pigment,vec3(1.,.96,.89),smoothstep(.231,.246,z-y*.86));
        glint = .53*band((z+.005)*4.5,x-.083+.25*z,.012)*smoothstep(.05,.14,y);
    } else if (UV.x > 1.5 && UV.x < 2.5) {
        float cheek = (z+.762-.08*(y-.156))/.057;
        float top = .216-.034*cheek*cheek;
        float white = smoothstep(-.003,.003,top-y)*smoothstep(.715,.724,-z-.15*(y-.16));
        pigment = mix(pigment,vec3(1.,.96,.88),white);
    } else if (UV.x > 2.5 && UV.x < 3.5) {
        float chord = UV.y;
        pigment *= 1.0-.24*smoothstep(.48,.94,chord);
        glint = band((x-.49)*3.2,chord-.103-.22*(x-.5)+.10*sin((x-.4)*4.),.065)
            + band((x-.53)*4.7,chord-.315+.37*(x-.49),.044);
    }
    float up = (INV_VIEW_MATRIX * vec4(NORMAL,0.0)).y;
    float under = 1.0-smoothstep(-.52,-.22,up);
    vec3 base = pow(pigment,vec3(1.52))*1.07;
    vec3 dark = pow(pigment,vec3(1.18))*vec3(.96,1.01,1.07);
    base = mix(dark,base,smoothstep(.27,.54,pigment.r));
    base *= mix(vec3(1.),vec3(.51,.64,.82),under*smoothstep(.4,.8,pigment.g));
    ALBEDO = base;
}

void light() {
    float n = dot(NORMAL,LIGHT);
    float edge = .045+.105*cloud_cover;
    float sun = smoothstep(.16-edge,.16+edge,n*mix(ATTENUATION,1.,.7*cloud_cover));
    vec3 cool = mix(vec3(.35,.41,.52),vec3(.56,.64,.75),cloud_cover);
    vec3 warm = vec3(1.,1.01,1.04)*(.69+.31*max(n,0.));
    cool *= .95 + .25*n;
    DIFFUSE_LIGHT += ALBEDO*mix(cool,warm,sun)*LIGHT_COLOR*.5;
    if (LIGHT_IS_DIRECTIONAL) {
        DIFFUSE_LIGHT += ALBEDO*vec3(.12,.15,.20)*(1.+cloud_cover);
        SPECULAR_LIGHT += vec3(1.,.44,.14)*LIGHT_COLOR*.34*glint
            *smoothstep(-.8,.55,n)*mix(.36,1.,ATTENUATION)*(1.-cloud_cover);
    }
}
