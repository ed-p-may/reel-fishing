shader_type spatial;
render_mode cull_disabled;
// Each clump carries its own height, seed, age and marl crust in INSTANCE_CUSTOM.
// CUSTOM0 holds the point on the stem that carries a vertex. See PlantMesh.cs.
uniform vec3 snapper; // XZ centre and pressure in Y, zero outside a visit.
uniform vec4 swimmer; // Diver in lake coordinates. W is the strength of the wash.
uniform int pattern;  // 0 plain, 1 feather, 2 strap, 3 broad leaf, 4 lily, 5 crisped leaf
uniform vec3 young : source_color;
uniform vec3 mature : source_color;
uniform vec3 old : source_color;
uniform vec3 stem_tint : source_color;
uniform vec3 bloom_tint : source_color;
uniform float bloom;
uniform float whorls = 26.0;
uniform float teeth = 9.0;
uniform float sweep = 1.2;
uniform float sway = 1.0;
uniform float gloss = 0.25;
varying vec4 plant;
varying vec3 at;
varying float lift;
varying float clone;
varying float range_m;

float hash1(vec2 p){
    vec3 q=fract(p.xyx*vec3(0.1031,0.1030,0.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
}
float noise2(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.0-2.0*f);
    return mix(mix(hash1(i),hash1(i+vec2(1,0)),f.x),mix(hash1(i+vec2(0,1)),hash1(i+1.0),f.x),f.y);
}

void vertex(){
    vec3 root=MODEL_MATRIX[3].xyz;
    float girth=length(MODEL_MATRIX[1].xyz);
    vec3 stem=CUSTOM0.xyz;
    vec3 leaf=VERTEX-stem;
    plant=INSTANCE_CUSTOM;
    lift=clamp(stem.y,0.0,1.0);
    stem.y*=plant.x/girth;
    // Lake to plant coordinates for a horizontal push.
    mat2 turn=mat2(MODEL_MATRIX[0].xz,MODEL_MATRIX[2].xz)/girth;

    // Slow swell over the bed, felt most in the upper water.
    float tall=stem.y*girth;
    float phase=root.x*.65+root.z*.37;
    float shallow=mix(.55,1.0,smoothstep(-6.0,-.6,root.y));
    vec2 push=vec2(.105*sin(phase+TIME*1.18-tall*.55)+.07*cos(root.z*.43+TIME*.54-tall*.3),
                   .08*cos(TIME*.84+phase-tall*.5));
    push+=.022*vec2(sin(TIME*2.3+plant.y*40.0+tall*2.1),cos(TIME*1.9+plant.y*31.0+tall*1.7));
    push*=sway*shallow*tall*tall/(.34+tall);

    // Stems part around a swimmer and lean after the kick.
    if(swimmer.w>0.0){
        vec2 away=root.xz-swimmer.xz;
        float level=root.y+tall-swimmer.y;
        float near=(1.0-smoothstep(.25,1.35,length(away)))*(1.0-smoothstep(.5,1.5,abs(level)));
        push+=away/max(.12,length(away))*near*swimmer.w*min(tall,1.0)*.62;
    }

    // Clear a small space in front of the lens as well.
    vec2 lens=root.xz-CAMERA_POSITION_WORLD.xz;
    push+=lens/max(.1,length(lens))*(1.0-smoothstep(.1,.75,length(lens)))*min(tall,1.0)*.55;

    // A plant taller than the water trails its canopy along the underside of the surface.
    float ceiling=max(.02,-root.y-.03-.035*plant.y);
    float bend=.3*ceiling, over=max(0.0,tall-ceiling+bend);
    if(over>0.0){
        // Curve over instead of folding, and keep the length of the stem.
        float rise=bend*(1.0-exp(-over/bend));
        float a=phase*.23+plant.y*1.7+2.2*lift*plant.y;
        push+=vec2(cos(a),sin(a))*(over-rise);
        stem.y=(ceiling-bend+rise)/girth;
    }

    stem.xz+=(push*turn)/girth;

    float press=0.0;
    if (snapper.y > 0.0) {
        // Fold the stems under the passing shell without moving their roots.
        vec2 offset = root.xz - snapper.xz;
        press = snapper.y * (1.0 - smoothstep(.71, 1.15, length(offset)));
        vec2 away = offset / max(.1, length(offset));
        stem.xz += (away*turn)*stem.y*press*.52;
        stem.y *= 1.0-.98*press;
        leaf.y *= 1.0-.9*press;
    }

    // Leaf tips lag the stem. Old leaves hang.
    float reach=COLOR.a;
    if(COLOR.b<.7){
        leaf.y+=.13*length(leaf)*reach*sin(TIME*1.7+COLOR.r*21.0+tall*1.3)*sway;
        leaf.y-=.45*length(leaf)*reach*plant.z*(1.0-lift);
    }
    // Keep a fine leaf about a pixel wide as it recedes.
    range_m=length((VIEW_MATRIX*vec4(root,1.0)).xyz);
    if(COLOR.b<.7) leaf*=1.0+.028*max(0.0,range_m-5.0);
    VERTEX=stem+leaf;
    at=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;
    clone=noise2(at.xz*.21+7.0);
    if(COLOR.b>.7 && at.y>-.012) VERTEX.y-=(at.y+.012)/girth;
}

void fragment(){
    float part=COLOR.b, along=UV.y, across=abs(UV.x*2.0-1.0);
    bool stalk=part>.4 && part<.6, flower=part>.9, pad=part>.7 && !flower, plume=part>.2 && part<.3;
    if(flower && (bloom<=.02 || plant.y>bloom)) discard;

    // Cut fine leaflets out of a plain card. Past the pixel limit keep a narrower solid.
    if(plume){
        float v=along*whorls+across*.42;
        float blur=fwidth(v);
        float gap=smoothstep(.3,.62,abs(fract(v)-.5)*2.0*(.45+.75*across));
        if(blur<.55 ? gap>.52 && across>.12 : across>.7+.25*sin(v*2.0)) discard;
    } else if(pattern==1 && !stalk){
        float outline=sin(3.1416*clamp(.16+.78*along,0.0,1.0));
        if(teeth<20.0 && across>outline) discard;
        float v=along*teeth-across*sweep;
        float blur=fwidth(v);
        if(across>.1 && (blur<.85 ? abs(fract(v)-.5)>.27 : across>.7)) discard;
    }

    float age=clamp(plant.z+(1.0-lift)*.34-.12+(COLOR.r-.5)*.36,0.0,1.0);
    float fresh=clamp((lift-.7)*2.6+(COLOR.r-.5)*.5-plant.z,0.0,1.0);
    vec3 tint=mix(mature,young,fresh);
    tint=mix(tint,old,smoothstep(.28,.95,age));
    // Clones in one patch share a hue. Individual leaves drift around it.
    tint*=mix(vec3(.80,.92,1.10),vec3(1.30,1.04,.74),clone)*(.8+.4*COLOR.r);
    tint*=.88+.24*plant.y;

    float vein=0.0;
    if(pattern==2){
        // Tape grass has a clear centre band and long parallel veins.
        float close=1.0-smoothstep(.1,.45,fwidth(UV.x));
        tint*=1.0+close*(.2*(1.0-smoothstep(.12,.34,across))-.13*smoothstep(.55,.95,abs(sin(UV.x*22.0))));
        tint*=.93+.14*noise2(vec2(along*34.0,plant.y*50.0+COLOR.r*9.0));
    } else if(pattern==3 || pattern==5){
        float close=1.0-smoothstep(.06,.3,fwidth(UV.x));
        float bow=across/max(.12,sin(3.1416*clamp(along,.04,.97)));
        vein=(1.0-smoothstep(.0,.075,across));
        float side=1.0-smoothstep(.1,.42,abs(fract(bow*(pattern==3?6.0:3.0))-.5)*2.0);
        tint*=1.0-.16*close*side;
        tint=mix(tint,pattern==5?vec3(.3,.12,.055):tint*1.4,vein*.72*close);
    } else if(pattern==4 && pad){
        // Ribs run from the stalk to the rim. UV is the flat position on the pad.
        vec2 q=UV*2.0-1.0;
        float rim=length(q), a=atan(q.y,q.x)*2.706;
        vein=1.0-smoothstep(.015,.06+.05*(1.0-rim),abs(fract(a)-.5)*rim);
        vein*=1.0-smoothstep(.75,1.0,rim);
        tint*=1.0+vein*.35;
        tint*=.9+.2*noise2(at.xz*37.0);
    }
    bool below=pad && at.y<CAMERA_POSITION_WORLD.y+99.0 && CAMERA_POSITION_WORLD.y<at.y;
    // The underside of a white water lily pad is wine red with pale ribs.
    if(below && pattern==4) tint=mix(tint,stem_tint*(.42+.5*vein),.95);
    if(stalk) tint=mix(stem_tint,old,plant.z*.6)*(.8+.3*COLOR.r);

    // Marl crust and brown algae gather on older leaves, thickest low on the plant.
    float film=range_m>14.0?.5:noise2(at.xz*23.0+at.y*31.0)*.6+noise2(at.xz*71.0-at.y*53.0)*.4;
    float crust=smoothstep(.42,.86,film+plant.w*.62-.3*lift)*plant.w;
    tint=mix(tint,vec3(.37,.375,.27),crust*.42*(pad||flower?0.0:1.0));
    tint=mix(tint,vec3(.17,.125,.05),smoothstep(.5,.9,film)*(1.0-lift)*.42*(flower?0.0:1.0));
    if(flower) tint=mix(bloom_tint,bloom_tint*vec3(.9,.72,.5),(1.0-along)*.5);

    // Little light reaches the foot of a dense stand.
    float shade=mix(.44,1.0,smoothstep(.0,.55,lift+.12*COLOR.a));
    NORMAL=normalize(mix(FRONT_FACING?NORMAL:-NORMAL,(VIEW_MATRIX*vec4(0.0,1.0,0.0,0.0)).xyz,.34));
    ALBEDO=clamp(tint*shade,0.0,1.0);
    ROUGHNESS=mix(.86,.5,gloss);
    SPECULAR=.18+.3*gloss;
    BACKLIGHT=ALBEDO*(stalk?.15:pad&&pattern==4&&below?.12:.78)*(pad?vec3(1.0,.9,.75):vec3(1.05,1.1,.62));
}
