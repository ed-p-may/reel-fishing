import * as T from 'three'

// Coordinates are metres in the exported part, so chips stay put on a
// tilted chassis. The same rock grain breaks up paint, tarnish and rubber.
function weathered(grain, specular, shininess, wear, oxide, painted = 0) {
  const material = new T.MeshPhongMaterial({
    vertexColors: true, side: T.DoubleSide, specular, shininess,
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.painted = { value: painted }
    shader.uniforms.grain = { value: grain }
    shader.uniforms.wear = { value: wear }
    shader.uniforms.oxide = { value: new T.Color(oxide) }
    shader.vertexShader = 'varying vec3 part;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npart=position;')
    shader.fragmentShader = `
      varying vec3 part;
      uniform sampler2D grain;
      uniform vec3 oxide;
      uniform float wear;
      uniform float painted;
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 axis=abs(normalize(cross(dFdx(part),dFdy(part))));
      axis*=axis;
      vec3 q=part*1.55;
      float fleck=dot(axis,vec3(texture2D(grain,part.zy*5.).r,
        texture2D(grain,part.xz*5.).r,texture2D(grain,part.xy*5.).r));
      float patchy=dot(axis,vec3(texture2D(grain,q.zy).g,
        texture2D(grain,q.xz).g,texture2D(grain,q.xy).g));
      float drip=texture2D(grain,vec2(part.x+part.z*.61,part.y*.18)*2.8).r;
      float up=clamp((normalize(vNormal)*mat3(viewMatrix)).y,0.,1.);
      float buried=1.-smoothstep(.025,.29,part.y+.14*patchy);
      // Broad blooming oxide has ragged margins and fine pits. Vary the
      // coverage across the panel so wear doesn't read as uniform noise.
      float bloom=dot(axis,vec3(texture2D(grain,part.zy*.56).r,
        texture2D(grain,part.xz*.56).r,texture2D(grain,part.xy*.56).r));
      float crust=smoothstep(.14,.205,.83*patchy+.39*fleck+.26*drip+.071*buried+.62*bloom);
      vec3 coat=diffuseColor.rgb*vec3(1.03,.59,.56);
      if(painted<0.){
        // Horizontal pressed panels and polished trim retain broad highlights.
        float seam=min(abs(abs(part.x)-.72),abs(part.z+1.848));
        float mark=.54*bloom+.32*patchy+.043*fleck+.061*(1.-smoothstep(.0,.07,seam));
        crust=smoothstep(.131,.179,mark);
        coat=diffuseColor.rgb*vec3(.91,.76,.67);
        if(painted < -1.5){
          coat*=vec3(.14,.17,.19);
          // Rust takes hold in the lower return of the rolled bumper.
          float returnLip=1.-smoothstep(.0,.034,abs(part.y-.541));
          crust=smoothstep(.128,.195,mark+.086*returnLip);
        }
      }else if(painted>0.){
        // The rolled shoulder and leading edges lose paint first. A thin
        // band of primer remains between bare metal and intact enamel.
        float shoulder=4.*up*(1.-up);
        float damage=bloom+.35*patchy+.024*fleck+.042*shoulder;
        if(painted<1.5){
          damage=.78*bloom+.36*patchy+.036*fleck+.073*shoulder;
        }else{
          // Abrasion on the sled's rolled shoulder, nose and lower seam.
          float run=-part.z;
          float rise=part.y+.22*run;
          float ridge=abs(rise-.815+.04*sin(run*6.));
          float lip=abs(part.y-.469-.08*smoothstep(.58,.9,run));
          float strip=1.-smoothstep(.0,.068,min(ridge,lip));
          float scar=texture2D(grain,vec2(run*.83,part.y*2.9)+.26).r;
          float end=smoothstep(.94,1.14,run);
          // On the tapered nose the side projection collapses. Carry the
          // abrasion across the lip with the same three-axis grain as the metal.
          float pitting=.067+.52*bloom+.4*patchy+.086*fleck;
          damage=mix(damage*.43+(.11+strip*.68)*scar+.048*strip,pitting,end);
        }
        crust=smoothstep(.164,.205,damage);
        float primer=smoothstep(.151,.172,damage)*(1.-crust);
        coat=mix(coat,vec3(.78,.67,.44),primer*.63);
        coat=mix(coat,vec3(.49,.396,.22),up*.32);
      }
      coat=mix(coat,oxide*(.62+2.7*drip),crust*wear);
      coat+=vec3(.24,.078,.021)*crust*(1.-crust)*wear;
      float film=clamp(.018+up*(.075+2.55*patchy)+.59*buried,0.,.83);
      if(painted<0.){
        film*=painted < -1.5 ? .24 : .39;
        fleck=.072+.33*fleck;
      }
      diffuseColor.rgb=mix(coat,vec3(.179,.155,.086),film)*clamp(.5+4.3*fleck+patchy,.5,1.52);
    `).replace('#include <specularmap_fragment>', `
      #include <specularmap_fragment>
      specularStrength*=max(.04,1.-.85*crust-film);
    `).replace('#include <opaque_fragment>', `
      if(shininess>60.){
        vec3 reflected=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
        float glint=smoothstep(.24,.63,reflected.y);
        if(painted < -1.5){
          float band=part.y+.004*(drip-.1);
          float crest=min(abs(band-.615),min(abs(band-1.051),abs(band-1.689)));
          float reflectedSky=smoothstep(.08,.72,reflected.y);
          glint=.03+.64*reflectedSky+1.64*exp(-142.*crest)*(.77+.23*reflectedSky);
          outgoingLight*=.56+.53*reflectedSky;
        }
        outgoingLight+=vec3(.23,.29,.28)*glint*specularStrength;
      }
      #include <opaque_fragment>`)
  }
  return material
}

// Matte plastic, oxidized rack tubing and mud on the knobby ATV tyres.
// The folded return takes scratches. Upward faces collect a softer film.
function quadFinish(grain, plastic, rubber = false) {
  const material = new T.MeshPhongMaterial({
    vertexColors: true, side: T.DoubleSide,
    specular: rubber ? 0x212224 : 0x414641, shininess: plastic ? 34 : 22,
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.grain = { value: grain }
    shader.uniforms.plastic = { value: plastic }
    shader.uniforms.rubber = { value: rubber }
    shader.vertexShader = 'varying vec3 part;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npart=position;')
    shader.fragmentShader = `
      varying vec3 part;
      uniform sampler2D grain;
      uniform bool plastic, rubber;
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 axis=abs(normalize(cross(dFdx(part),dFdy(part))));
      axis*=axis;
      vec2 uv=part.xz+part.y*vec2(.64,.73);
      float up=max(0.,(normalize(vNormal)*mat3(viewMatrix)).y);
      float bloom=dot(axis,vec3(texture2D(grain,part.zy*.5,2.).r,
        texture2D(grain,part.xz*.5,2.).r,texture2D(grain,part.xy*.5,2.).r));
      float chips=dot(axis,vec3(texture2D(grain,part.zy*1.6).r,
        texture2D(grain,part.xz*1.6).r,texture2D(grain,part.xy*1.6).r));
      float grit=texture2D(grain,uv*5.2).r;
      float film=smoothstep(.052,.139,bloom+.23*chips+.023*up);
      vec3 base=diffuseColor.rgb;
      vec3 deposit=vec3(.113,.104,.067);
      float bed=1.-smoothstep(.155,.237,part.y-.34*(chips+grit-.16));
      if(plastic){
        float edge=1.-smoothstep(.0,.058,abs(abs(part.x)-.588));
        float rub=smoothstep(.134,.188,.48*chips+.11*grit+.49*bloom+.075*edge);
        base=mix(base*vec3(.436,.73,.51),vec3(.184,.058,.042),film*.73);
        base=mix(base,vec3(.199,.108,.071),rub*.57);
        base*=mix(.27,1.,smoothstep(.28,.46,part.y));
      }else{
        base*=rubber ? .72 : .21;
        if(!rubber && part.y<.55){
          base=mix(base,vec3(.037,.032,.021),.59+.28*film);
          base*=.47+1.87*chips;
        }
        base=mix(base,vec3(.093,.058,.034),smoothstep(.109,.203,chips+.31*grit)*.81);
      }
      base=mix(base,deposit,film*(.062+.19*up));
      base=mix(base,vec3(.063,.072,.05),bed*.9);
      diffuseColor.rgb=base*clamp(.76+grit*1.63+chips,.71,1.27);
    `).replace('#include <specularmap_fragment>', `
      #include <specularmap_fragment>
      specularStrength*=max(.07,1.-.79*film-bed);
    `)
  }
  return material
}

export function relicFinishes(maps) {
  const glass = new T.MeshPhongMaterial({
    color: 0x568784, specular: 0xd4fffa, shininess: 82,
    transparent: true, opacity: 0.29, depthWrite: false,
  })
  glass.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      outgoingLight+=vec3(.28,.46,.51)*edge;
      diffuseColor.a+=.51*edge;
      #include <opaque_fragment>`)
  }
  const autoGlass = new T.MeshPhongMaterial({
    color: 0x16383a, specular: 0x9cc9c5, shininess: 64,
    transparent: true, opacity: 0.68, depthWrite: false,
  })
  autoGlass.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 reflection=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
      float sky=smoothstep(-.05,.73,reflection.y+.05*sin(reflection.x*19.));
      float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
      float stripe=exp(-28.*abs(reflection.y-.41+.22*reflection.x));
      outgoingLight+=vec3(.082,.145,.144)*(.78*sky+.57*stripe+rim);
      #include <opaque_fragment>`)
  }
  return {
    Moulding: quadFinish(maps.lichen, true),
    Pewter: quadFinish(maps.lichen, false),
    Tread: quadFinish(maps.lichen, false, true),
    Coachwork: weathered(maps.lichen, 0x536369, 44, .94, 0x904720, -1),
    Brightwork: weathered(maps.lichen, 0xe5fbff, 80, .98, 0x744427, -2),
    AutoGlass: autoGlass,
    Badge: new T.MeshPhongMaterial({ vertexColors: true, shininess: 28 }),
    Cowl: weathered(maps.lichen, 0x687771, 39, .96, 0xce6023, 2),
    Enamel: weathered(maps.lichen, 0x687771, 39, .96, 0x995329, 1),
    Alloy: weathered(maps.lichen, 0xaccad0, 68, .87, 0x774526),
    Rubber: weathered(maps.lichen, 0x29312f, 13, .69, 0x72604b),
    Glazing: glass,
  }
}
