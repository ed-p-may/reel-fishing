import * as T from 'three'

// Use the rock's metre coordinates on all three planes. The fine grain
// continues round broken faces and the folded mineral bands cut across them.
export function gneiss(grain, luminous = false) {
  const m = new T.MeshPhongMaterial({
    vertexColors: true, side: T.DoubleSide, specular: 0x222925, shininess: 16,
  })
  m.onBeforeCompile = shader => {
    shader.uniforms.grain = { value: grain }
    shader.uniforms.luminous = { value: luminous }
    shader.vertexShader = 'varying vec3 pRock;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npRock=position;')
    shader.fragmentShader = `
      uniform sampler2D grain;
      uniform bool luminous;
      varying vec3 pRock;
      vec3 strata(vec3 q, vec3 w){
        return texture2D(grain,q.zy).rgb*w.x+texture2D(grain,q.xz).rgb*w.y+
          texture2D(grain,q.xy).rgb*w.z;
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 w=normalize(cross(dFdx(pRock),dFdy(pRock)));
      w*=w;
      vec3 q=pRock;
      q.y+=.27*q.x-.17*q.z+.089*sin(2.3*q.z+q.x);
      float coarse=strata(q*.53,w).r;
      float fine=strata(q*1.83,w).g;
      float split=strata(q*vec3(.87,4.2,.87),w).r;
      float crack=abs(fract(q.y*2.7+coarse*1.2+.087*sin(q.x*17.))-.5);
      float seam=1.-smoothstep(.0,.067+fwidth(crack),crack);
      float bed=q.y*1.78+.11*sin(q.x*7.+q.z*4.)+.61*coarse;
      float band=smoothstep(.34,.8,fract(bed));
      float joint=1.-smoothstep(.025,.13,abs(fract(bed+.52)-.5));
      float pale=smoothstep(.024,.113,abs(fract(bed+.62)-.5));
      float grainHeight=coarse+.59*fine+.64*split-.073*seam;
      float up=max(0.,(normalize(vNormal)*mat3(viewMatrix)).y);
      float foot=1.-smoothstep(-.04,.72,pRock.y+coarse+.11*pRock.x);
      float lichen=smoothstep(.112,.207,coarse+.45*fine)*(.26+.59*up);
      vec3 granite=diffuseColor.rgb*vec3(1.34,1.44,1.45);
      granite=mix(granite,vec3(.097,.118,.074),lichen);
      granite=mix(granite,vec3(.034,.036,.033),foot*.72);
      float fleck=smoothstep(.195,.269,fine+.37*split);
      diffuseColor.rgb=granite*clamp(.06+grainHeight*5.48,.17,2.29)
        +vec3(.056,.065,.071)*fleck*(.41+.42*up);
      diffuseColor.rgb*=.75+.47*band-.54*joint+.41*(1.-pale);
      diffuseColor.rgb*=.59+.57*up;
      float roof=smoothstep(3.32,3.61,pRock.y)*(1.-smoothstep(3.6,4.1,pRock.y));
      diffuseColor.rgb*=1.+roof*(.82+4.3*split);
    `).replace('#include <opaque_fragment>', `
      float pocket=1.-smoothstep(.25,.96,min(distance(pRock.xz,vec2(-1.19,-1.33)),
        distance(pRock.xz,vec2(1.21,1.4))));
      float spill=roof*pocket*(.17+split*3.3+fine*1.4);
      if(luminous) outgoingLight+=vec3(.072,.235,.248)*spill;
      #include <opaque_fragment>
    `).replace('#include <normal_fragment_maps>', relief)
  }
  return m
}

export function fieldstone(grain) {
  const m = new T.MeshPhongMaterial({
    vertexColors: true, specular: 0x232c32, shininess: 22,
  })
  m.onBeforeCompile = shader => {
    shader.uniforms.grain = { value: grain }
    shader.vertexShader = 'varying vec3 pRock; varying float level, tilt, pebble;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      pRock=(instanceMatrix*vec4(position,1.)).xyz;
      pebble=1.-smoothstep(.26,.35,length(instanceMatrix[0].xyz));
      tilt=sin(dot(instanceMatrix[3].xz,vec2(4.1,1.98)));
      level=position.y;`)
    shader.fragmentShader = `
      uniform sampler2D grain;
      varying vec3 pRock;
      varying float level, tilt, pebble;
      float strata(vec3 q, vec3 w){
        return texture2D(grain,q.zy).r*w.x+texture2D(grain,q.xz).r*w.y+
          texture2D(grain,q.xy).r*w.z;
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 N=normalize(vNormal)*mat3(viewMatrix);
      vec3 plane=normalize(cross(dFdx(pRock),dFdy(pRock)));
      vec3 w=plane*plane;
      vec3 q=pRock;
      q.y+=.31*q.x-.24*q.z+tilt*(.27*q.z+.29*q.x);
      q.x+=tilt*4.;
      q*=1.+2.6*pebble;
      float mineral=strata(q*.19,w);
      float grit=strata(q*1.47,w);
      float stain=strata(q*vec3(.66,.92,.66),w);
      float up=smoothstep(-.18,.83,mix(N.y,plane.y,.47));
      float algae=smoothstep(.078,.218,mineral+.41*grit)*(.21+.53*up);
      float bed=q.y*2.38+.135*sin(q.z*6.+q.x*4.)+.72*mineral;
      float seam=abs(fract(bed)-.5);
      float slot=(1.-smoothstep(.0,.062+fwidth(bed),seam))*smoothstep(.035,.131,grit);
      float edge=1.-smoothstep(.0,.096+fwidth(bed),abs(fract(bed-.106)-.5));
      float pale=smoothstep(.057,.137,stain)*edge;
      float ash=smoothstep(.172,.267,grit+.26*mineral);
      float grainHeight=.67*mineral+.23*grit+.61*stain-.107*slot+.043*pale;
      float band=smoothstep(.17,.67,fract(bed+.49))*smoothstep(.048,.096,mineral);
      vec3 stone=mix(diffuseColor.rgb,vec3(.089,.089,.041),algae);
      stone*=clamp(.24+5.4*grainHeight,.23,1.88);
      stone+=vec3(.19,.19,.161)*(.46*pale+.17*ash);
      stone*=.43+.58*up+.21*band;
      stone*=mix(vec3(1.),vec3(1.13,.94,.73),pebble);
      stone/=1.+pebble*(.07+stone*2.74);
      stone*=1.+pebble*(.045+.36*ash+.24*pale);
      float base=1.-smoothstep(-.23,.43+.17*pebble,level+.35*stain);
      diffuseColor.rgb=mix(stone,stone*.37+vec3(.007,.009,.012),base);
    `).replace('#include <normal_fragment_begin>', `
      #include <normal_fragment_begin>
      normal=normalize(mix(normal,mat3(viewMatrix)*plane,.69-.44*pebble));
    `).replace('#include <specularmap_fragment>', `
      #include <specularmap_fragment>
      specularStrength*=1.-.92*pebble;
    `).replace('#include <opaque_fragment>', `
      float cap=smoothstep(.44,.81,level)*smoothstep(420.,780.,pRock.z)*pebble;
      outgoingLight+=vec3(.058,.042,.028)*cap*(.59+.47*ash);
      #include <opaque_fragment>
    `).replace('#include <dithering_fragment>', `
      #include <dithering_fragment>
      // Mark adjacent stones in the underwater target's unused alpha.
      gl_FragColor.a=mix(.25+.23*tilt,.65+.139*tilt,pebble);
    `).replace('#include <normal_fragment_maps>', relief)
  }
  return m
}

const relief = `
      #include <normal_fragment_maps>
      vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
      vec3 r1=cross(dy,normal), r2=cross(normal,dx);
      float det=dot(dx,r1);
      vec3 slope=dFdx(grainHeight)*r1+dFdy(grainHeight)*r2;
      normal=normalize(normal-.014*slope*sign(det)/max(1e-6,abs(det)));
`

export function prism(grain) {
  const m = new T.MeshPhongMaterial({
    vertexColors: true, side: T.DoubleSide, specular: 0xd9ffff, shininess: 58,
    transparent: true, opacity: .56, depthWrite: false,
  })
  m.onBeforeCompile = shader => {
    shader.uniforms.grain = { value: grain }
    shader.vertexShader = 'varying vec2 faceUV; varying vec3 point;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npoint=position; faceUV=vec2(uv.x,1.-uv.y);')
    shader.fragmentShader = 'uniform sampler2D grain; varying vec2 faceUV; varying vec3 point;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', `
        float edge=1.-abs(dot(normal,normalize(vViewPosition)));
        vec2 cut=vec2(point.x+.54*point.z+.21*point.y,point.y-.81*point.z);
        // Let the rear facets show through the front ones. Pale fracture
        // planes shift with the view inside the translucent body.
        vec3 N=normal*mat3(viewMatrix);
        vec3 V=normalize(vViewPosition)*mat3(viewMatrix);
        vec3 R=reflect(-V,N);
        float rim=1.-smoothstep(.004,.041,min(faceUV.x,1.-faceUV.x));
        float root=smoothstep(.16,.48,faceUV.y);
        vec3 tint=diffuseColor.rgb;
        float facet=.5+.45*sin(dot(N,vec3(7.,3.,5.)));
        float depth=sin(3.14*faceUV.x)*sin(3.14*faceUV.y);
        vec2 through=cut+refract(-V,N,.67).xy*.19;
        float veil=texture2D(grain,through*.62,3.).g;
        float rift=texture2D(grain,through*1.04+vec2(.17,-.21),1.).r;
        float plane=abs(veil+.46*rift-.127);
        float flaw=(1.-smoothstep(.002,.013,plane))*smoothstep(.051,.13,veil);
        float cloud=smoothstep(.076,.173,rift+.53*veil);
        float glint=pow(max(0.,dot(R,normalize(vec3(.4,.63,.49)))),8.);
        vec3 ice=mix(tint,sqrt(tint),.26);
        outgoingLight=outgoingLight*.068+ice*(.044+.146*facet+.24*depth+.55*veil)
          +vec3(.66,.89,1.)*(.19*flaw+.39*pow(edge,3.)+.21*rim+.9*glint+.22*cloud)*tint.g;
        outgoingLight=mix(vec3(.018,.037,.043),outgoingLight,root);
        diffuseColor.a=mix(.95,clamp(.61+.14*facet+.21*edge+.22*depth+.17*cloud,.56,.95),root);
        #include <opaque_fragment>`)
  }
  return m
}

// Large quartz faces write depth for the lake fog. Shade the cloudy
// interior below the glass surface with a view-dependent refracted ray.
export function icefall(grain) {
  return new T.ShaderMaterial({
    vertexColors: true,
    uniforms: { grain: { value: grain } },
    vertexShader: `
      varying vec3 point, n, ray;
      varying vec2 face, crystal;
      void main(){
        crystal=color.rg;
        point=position;
        n=normalMatrix*normal;
        face=vec2(uv.x,1.-uv.y);
        vec4 p=modelViewMatrix*vec4(position,1.);
        ray=p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      uniform sampler2D grain;
      varying vec3 point, n, ray;
      varying vec2 face, crystal;
      float seam(float x,float w){
        float d=abs(x);
        return 1.-smoothstep(.0,w+min(.08,fwidth(x)),d);
      }
      void main(){
        vec3 N=normalize(n)*mat3(viewMatrix);
        vec3 V=normalize(ray)*mat3(viewMatrix);
        vec3 R=reflect(V,N);
        vec3 P=point+refract(V,N,.69)*.12;
        vec3 w=N*N;
        float dust=texture2D(grain,P.xy*.28,3.).g*w.z+
          texture2D(grain,P.yz*.28,3.).g*w.x+texture2D(grain,P.xz*.28,3.).g*w.y;
        float fog=smoothstep(.046,.159,dust);
        float facet=.5+.5*dot(N,normalize(vec3(.51,.77,.68)));
        float shift=sin(5.3*N.x+2.7*N.y+3.7*N.z);
        float variation=2.*crystal.x-1.;
        float sheet=face.y+.24*(shift+variation)*face.x+.11*dust-.16*dot(R,N);
        float veil=smoothstep(.37,.58,sheet)*(1.-smoothstep(.61,.86,sheet));
        float vein=seam(sheet-.58,.014)*(.22+.78*fog);
        float cleave=face.y-.37*(shift+.86*variation)*(face.x-.5)+.052*R.x+.084*dust+.17*variation;
        vein+=seam(cleave-.42,.008)*(.52-.32*fog);
        float cloud=texture2D(grain,face*vec2(.12,.28)+vec2(shift*.22+.15*variation,facet)+R.xy*.043,3.7).r;
        float haze=smoothstep(.045,.163,cloud);
        float cap=face.y-(.126+.05*variation)*(1.-abs(2.*face.x-1.))+.086*variation+.026*shift;
        float twin=smoothstep(.54,.555,cap+.34*dust)*(1.-smoothstep(.56,.77,cap));
        float ghost=seam(cap-.55+.068*dust,.006);
        float grit=texture2D(grain,face*vec2(.73,2.97)+variation).g;
        float frost=smoothstep(.066,.162,grit);
        float split=face.y+.24*face.x*shift+.14*variation-.09*R.x;
        float inner=smoothstep(.28,.29,split)*(1.-smoothstep(.29,.49,split));
        float tip=smoothstep(.81,.96,face.y)*(.23+.77*facet)*(.76+.54*shift);
        float plate=smoothstep(.57,.59,cleave)*(1.-smoothstep(.59,.83,cleave));
        float fracture=seam(cleave+.25*cloud-.73,.007)*haze;
        float rim=1.-smoothstep(.0,.021,min(face.x,1.-face.x));
        float edge=pow(1.-abs(dot(N,V)),3.);
        float flash=pow(max(0.,dot(R,normalize(vec3(-.32,.58,.61)))),13.);
        float light=smoothstep(.05,1.,face.y);
        vec3 body=mix(vec3(.021,.046,.092),vec3(.19,.285,.397),light);
        body*=max(.09,.18+.65*facet+.23*fog+.37*shift+.136*haze);
        float collar=smoothstep(3.46,4.04,point.y)*crystal.y;
        body*=1.-.93*collar;
        float base=smoothstep(.04,.39,face.y);
        float core=sin(3.14*face.x)*(.3+veil*.7);
        body+=vec3(.72,.91,1.)*(.027*fog+.069*core+.143*vein+.042*veil+
          .047*twin+.046*ghost+.059*plate+.049*smoothstep(.67,1.,face.y)+
          .034*haze+.123*fracture+
          .212*rim+.141*edge+.48*flash)*(.13+.87*base)*(1.-.94*collar);
        body*=.52+.48*base;
        body+=vec3(.88,.94,1.)*(.058*inner+.036*frost+.096*seam(split-.28,.005)
          +.29*tip+.025*core)*(.24+.76*base)*(1.-collar);
        // White granular highlights on the exposed upper bevels. Allow
        // for the faster loss of red light on the return through the lake.
        float crown=(1.-crystal.y)*smoothstep(.85,.885,face.y)*smoothstep(1.3,2.2,point.y);
        float sugar=texture2D(grain,face*vec2(.33,2.1)+variation,.8).r;
        body+=vec3(1.64,.81,.71)*crown*(.136+.215*smoothstep(.061,.158,sugar)+.11*haze)*
          (.16+.84*facet)*(.29+.71*face.x);
        vec3 foot=vec3(.018,.028,.036)*(.49+.91*fog);
        gl_FragColor=vec4(mix(foot,body,smoothstep(.01,.32,face.y+.25*dust)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

// Root rings carry the same colour and normal maps as shoreline bark.
export function rootBark(maps) {
  const m = new T.MeshPhongMaterial({
    vertexColors: true, side: T.DoubleSide, specular: 0x282723, shininess: 33,
    map: maps.bark ?? null, normalMap: maps.barkNormal ?? null, normalScale: new T.Vector2(.52, .36),
  })
  m.onBeforeCompile = shader => {
    shader.uniforms.mottle = { value: maps.lichen }
    shader.vertexShader = 'varying vec3 wood;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nwood=position;')
    shader.fragmentShader = 'uniform sampler2D mottle; varying vec3 wood;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
      // The root can turn parallel to any one projection. Blend surface
      // deposits by the geometric normal to avoid transverse streaks.
      vec3 w=normalize(cross(dFdx(wood),dFdy(wood)));
      w*=w;
      vec3 p=wood*vec3(.94,.59,.94);
      float spot=texture2D(mottle,p.zy*.58,2.).g*w.x+
        texture2D(mottle,p.xz*.58,2.).g*w.y+texture2D(mottle,p.xy*.58,2.).g*w.z;
      float stain=texture2D(mottle,p.zy,1.6).g*w.x+
        texture2D(mottle,p.xz,1.6).g*w.y+texture2D(mottle,p.xy,1.6).g*w.z;
      float crust=smoothstep(.062,.179,spot+.36*stain);
      vec2 uv=vMapUv;
      uv.x+=.074*spot+.021*sin(8.*uv.y+6.283185*uv.x);
      uv.y*=.56;
      float fold=sin(25.13274*uv.x+.81*sin(12.*uv.y+6.283185*uv.x)+3.*stain);
      float fissure=smoothstep(.51,.94,fold)*smoothstep(.019,.074,spot);
      float ridge=smoothstep(-.41,.23,fold)*(1.-fissure);
      vec3 bark=texture2D(map,uv,1.1).rgb;
      float grain=smoothstep(.048,.136,bark.r);
      diffuseColor.rgb*=mix(bark,vec3(.151,.086,.042),.61*crust);
      diffuseColor.rgb*=vec3(10.9,9.8,8.6)*(.49+grain)*(.28+5.7*stain);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.065,.027)*(.23+grain),.47*crust);
      diffuseColor.rgb*=.78+.53*ridge-.74*fissure;
    `).replace('#include <opaque_fragment>', `
      outgoingLight+=diffuseColor.rgb*(.133+.34*grain);
      #include <opaque_fragment>`)
  }
  return m
}
