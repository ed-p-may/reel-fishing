import * as T from 'three'

// Part coordinates follow the ship's list and the chest hinge. Keep the
// weathering fixed to the surface as the lid swings.
function finish(grain, specular, shine, color, map = null) {
  const m = new T.MeshPhongMaterial({
    vertexColors: true, side: T.DoubleSide, specular, shininess: shine, map,
  })
  m.customProgramCacheKey = () => color
  m.onBeforeCompile = shader => {
    shader.uniforms.grain = { value: grain }
    shader.vertexShader = 'varying vec3 part;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npart=position;')
    shader.fragmentShader = 'varying vec3 part; uniform sampler2D grain;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 st=part.xz+part.y*vec2(.34,.76);
        float pit=texture2D(grain,st*2.81).r;
        float mottle=texture2D(grain,st*.57).g;
        float up=max(0.,(normalize(vNormal)*mat3(viewMatrix)).y);
        ${color}`)
  }
  return m
}

export function shipFinishes({ ash, lichen, wash }) {
  return {
    Shadow: new T.MeshPhongMaterial({ color: 0x161410, side: T.DoubleSide, shininess: 8 }),
    Jewel: finish(lichen, 0xffeedc, 81, `
      float facet=abs(dot(normalize(vNormal),normalize(vViewPosition)));
      diffuseColor.rgb*=.58+.54*facet;
      diffuseColor.rgb+=vec3(.18,.14,.092)*pow(1.-facet,3.);
    `),
    Lacquer: finish(lichen, 0x20211e, 28, `
      // Project oxidation in the same grain coordinates as the ash.
      pit=texture2D(grain,vMapUv*vec2(.48,1.53)).r;
      mottle=texture2D(grain,vMapUv*.55).g;
      float chip=smoothstep(.094,.169,.91*pit+.49*mottle);
      vec3 wood=diffuseColor.rgb*vec3(1.56,3.54,6.04);
      float flake=texture2D(grain,vMapUv*vec2(.27,3.2)).r;
      wood=mix(wood,vec3(.167,.087,.046),smoothstep(.126,.22,flake+pit*.27)*.68);
      vec3 oxide=mix(vec3(.044,.051,.033),vec3(.116,.124,.078),up);
      float grime=smoothstep(.32,.54,abs(part.x));
      wood=mix(wood,vec3(.047,.061,.044),.126+.29*grime);
      diffuseColor.rgb=mix(wood,oxide,.13+chip*.57)*clamp(.47+3.75*pit,.47,1.25);
    `, ash ?? null),
    Gilt: finish(lichen, 0x55543a, 44, `
      vec2 band=vec2(part.x,atan(part.y,part.z-.42)*.43);
      pit=texture2D(grain,band*6.4).r;
      float dark=smoothstep(.078,.154,1.04*pit+.61*mottle);
      vec3 brass=diffuseColor.rgb*vec3(.27,.36,.39);
      diffuseColor.rgb=mix(brass,vec3(.026,.057,.039),dark*.82)*(.53+3.77*pit);
      float edge=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),3.);
      diffuseColor.rgb+=vec3(.146,.087,.032)*edge;
      diffuseColor.rgb*=smoothstep(.012,.14,part.y)+.14;
    `),
    Doubloons: finish(lichen, 0xcda552, 51, `
      float edge=abs(dot(normalize(vNormal),normalize(vViewPosition)));
      diffuseColor.rgb*=vec3(.69,.59,.46)*(.55+.42*edge+pit*1.58);
      float well=max(abs(part.x)/.56,abs(part.z)/.319);
      float light=.19+.79*smoothstep(.512,.678,part.y);
      diffuseColor.rgb*=light*(1.-.64*smoothstep(.63,1.,well));
    `),
    Sediment: finish(wash, 0x141712, 8, `
      float grainSize=texture2D(grain,part.xz*1.29).r;
      diffuseColor.rgb*=vec3(.044,.052,.028)*clamp(.11+3.9*pit+2.7*grainSize,.25,2.1);
    `),
    Timber: finish(lichen, 0x433930, 27, `
      vec3 wood=diffuseColor.rgb*vec3(1.63,3.87,6.03);
      float algae=smoothstep(.078,.22,mottle+.52*pit);
      vec3 stain=mix(vec3(.047,.058,.033),vec3(.183,.157,.091),up);
      float wet=1.-smoothstep(.46,2.02,part.y+.18*pit-.19*part.x);
      float growth=smoothstep(.09,.18,texture2D(grain,part.zy*.36).g+.68*pit);
      float deposit=max((.14+.69*algae)*(.49+.47*up),wet*(.41+.58*growth));
      diffuseColor.rgb=mix(wood,stain*(.29+pit*3.56),deposit)*(1.-.78*wet);
      if(part.y>2.3){
        float level=step(3.66,part.y);
        float board=mix((6.4-part.z)*52./12.8,(6.57-part.z)/.24,level);
        float seam=abs(fract(board)-.5);
        float dirt=smoothstep(.24,.51,seam+.51*pit);
        float horizontal=up*smoothstep(.38,.9,up);
        float film=smoothstep(.043,.143,mottle+.46*pit+.039*dirt);
        vec3 moss=vec3(.072,.091,.046)*(.48+4.1*pit+mottle);
        float age=(.14+film*.49)*(.51+.49*horizontal);
        diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.68,.81,.86),moss,age);
        diffuseColor.rgb*=1.-.53*dirt*horizontal;
        float feet=1.-smoothstep(2.51,2.76,part.y);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.56,.74,.76),feet*(.46+.54*film));
      }
      if(abs(part.y-2.5)<.025){
        vec2 foot=abs(part.xz-vec2(1.5,-.8))-vec2(.478,.698);
        diffuseColor.rgb*=.056+.944*smoothstep(.0,.18,length(max(foot,vec2(0.))));
        float barrel=min(distance(part.xz,vec2(-1.21,-.24)),
          min(distance(part.xz,vec2(-1.8,-.89)),distance(part.xz,vec2(-1.05,-1.24))));
        diffuseColor.rgb*=.26+.74*smoothstep(.27,.56,barrel);
      }
      diffuseColor.rgb*=clamp(.55+3.1*pit+mottle,.5,1.37);
    `, ash ?? null),
    Bronze: finish(lichen, 0x746139, 35, `
      float oxide=smoothstep(.094,.183,mottle+.71*pit);
      vec3 metal=diffuseColor.rgb*vec3(.39,.48,.41);
      diffuseColor.rgb=mix(metal,vec3(.052,.106,.081),oxide*.81)*(.68+pit*2.39);
    `),
    Canvas: finish(lichen, 0x232623, 9, `
      vec2 cloth=vec2(part.x+.31*part.z,part.y);
      if(part.y>8.35 && abs(part.x)<.29){
        float fold=.78+.18*cos(part.z*12.+2.6*part.y);
        float fade=texture2D(grain,part.zy*1.32).g;
        diffuseColor.rgb=mix(diffuseColor.rgb*fold,vec3(.042,.061,.054),smoothstep(.089,.21,fade)*.49);
      }
      float streak=texture2D(grain,cloth*vec2(2.1,.41)).r;
      float stain=smoothstep(.054,.21,mottle+.52*streak+.26*pit);
      diffuseColor.rgb*=vec3(.89,.84,.72)*(.8+.23*stain)*clamp(.86+pit*1.17,.78,1.13);
    `),
    CabinGlass: finish(lichen, 0x79c2bc, 64, `
      diffuseColor.rgb*=.14+pit*.51+mottle;
    `),
    Lamplight: finish(lichen, 0xffc795, 68, `
      float z=part.y-(part.z>3. ? 4.73 : 3.63);
      float core=exp(-124.*z*z);
      diffuseColor.rgb=vec3(1.,.36,.066)*(.37+1.31*core)*(.74+pit*2.1);
    `),
  }
}
