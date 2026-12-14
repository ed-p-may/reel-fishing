import * as T from 'three'
import { woodSurface } from './driftwood.js'
import { depth } from './lake.js'
import { plants } from './habitat.js'
import { fade } from './water.js'

// Illustrative suspended sediment, separate from the fishing simulation.
// Keep the shallow southern arms tea-green even after the weeds die back.
export function turbidity(x, z, month) {
  const bed = depth(x, z)
  return fade(260, 790, z) * fade(37, 12, bed) * 0.76 + plants(x, z, month, bed) * 0.24
}

// Reconstruct each view ray up to its first solid hit or the water ceiling.
// All distances here are metres, including the optical path through the lake.
export function underwater(camera, frame, uniforms, noise) {
  const pass = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    uniforms: {
      ...uniforms,
      sceneColor: { value: frame.texture },
      depthMap: { value: frame.depthTexture },
      inverseProjection: { value: camera.projectionMatrixInverse },
      world: { value: camera.matrixWorld },
    },
    vertexShader: `
      varying vec2 screen;
      void main(){screen=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader: noise + `
    varying vec2 screen;
    uniform highp sampler2D sceneColor, depthMap;
    uniform mat4 inverseProjection, world;
    uniform float runoff, silt;
    uniform vec3 grotto;
    uniform vec4 treasure;

    // A small pool of light on nearby receivers, plus scatter along the
    // visible segment of the ray. A solid foreground occludes the source.
    vec3 gleam(vec3 delta, vec3 ray, float d, vec3 tint, float radius, vec3 albedo){
      float along=dot(ray,delta);
      float nearRay=length(delta-ray*clamp(along,0.,d));
      float r=length(delta-ray*d);
      float halo=exp(-nearRay*4./radius)*smoothstep(-.3,.5,d-along);
      return tint*(exp(-r*1.44/radius)*(.09+albedo*2.7)+.26*halo);
    }

    // Estimate contact shade over a palm-sized patch. Reconstruct in eye
    // space so a sloping bed doesn't shadow itself or halo distant objects.
    float contact(vec3 p, vec3 normal, float stone){
      // On blades close to the mask a palm-sized probe can span several
      // leaves or leave the frame. Keep their shadows soft at that scale.
      float reach=stone>.97 ? smoothstep(.51,1.53,-p.z) : 1.;
      vec2 stepUV=vec2(.13*mix(.32,1.,reach))/max(.4,-p.z)/vec2(inverseProjection[0][0],inverseProjection[1][1]);
      vec2 spoke=vec2(.86,.51);
      float shade=0.;
      for(int i=0;i<8;i++){
        vec2 uv=screen+spoke*stepUV*(.23+.11*float(i));
        vec4 q=inverseProjection*vec4(uv*2.-1.,texture2D(depthMap,uv).r*2.-1.,1.);
        vec3 v=q.xyz/q.w-p;
        float d=max(.001,length(v));
        shade+=max(0.,dot(v,normal)/d-.09)*(1.-smoothstep(.18,.56,d));
        if(stone<.8){
          ivec2 size=textureSize(sceneColor,0);
          float other=texelFetch(sceneColor,clamp(ivec2(uv*vec2(size)),ivec2(0),size-1),0).a;
          if(other<.8 && abs(other-stone)>.008)
            shade+=1.32*(1.-smoothstep(.082,.22,d));
        }
        spoke=mat2(-.737,.676,-.676,-.737)*spoke;
      }
      return 1.-reach*min(.52,shade*.185)*(1.-smoothstep(7.,16.,-p.z));
    }

    // Focus light at the edges of slowly deforming wave cells. Deep
    // receivers see a softer, dimmer pattern than shallow sand.
    float caustic(vec2 p,float depth){
      vec2 uv=p*1.64+.22*sin(p.yx*3.2+time*.6)+.16*sin(p*4.6-time*.87);
      vec2 nearest=vec2(8.);
      for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){
        vec2 cell=vec2(x,y);
        float phase=6.28*hash(floor(uv)+cell);
        vec2 delta=fract(uv)-cell-.5-.35*sin(vec2(phase,phase*3.)+time*.86);
        float r=dot(delta,delta);
        nearest.y=min(nearest.y,max(nearest.x,r));
        nearest.x=min(nearest.x,r);
      }
      float width=.047+.012*depth;
      float gap=sqrt(nearest.y)-sqrt(nearest.x);
      return exp(-gap/width)*(.52+.48*noise(uv+time*.25));
    }

    vec3 rainChop(vec3 col,vec2 p,vec2 swell,float crest,float cap,float glint,float d,vec3 tint,float strengthMix){
      vec2 grid=p*3.7+swell*.34+.11*vec2(glint,crest);
      float drop=hash(floor(grid));
      float age=fract(time*1.4+drop);
      vec2 local=fract(grid)-.5-.21*vec2(sin(drop*35.),cos(drop*91.));
      float chop=noise(p*vec2(14.,23.)+swell*3.+time*.64);
      float wake=noise(p*vec2(22.,9.)+cap*.64-time*.86);
      float r=length(local)+.081*(chop-.5)+.062*(wake-.5);
      float arc=.5+.5*dot(local/max(.02,length(local)),vec2(sin(drop*60.),cos(drop*60.)));
      float broken=smoothstep(.41,.73,.53*chop+.21*wake+.38*arc);
      col=mix(col,tint*(.42+.68*chop+.53*wake),strengthMix);
      float ring=r-.35*age;
      float strength=(.41+.67*drop)*(.56+.49*crest)*broken*(1.-smoothstep(2.,5.4,d));
      float flash=exp(-abs(ring)*37.)*(1.-age)*strength;
      col+=vec3(.42,.53,.39)*flash*rain;
      col+=vec3(.039,.066,.048)*cos(ring*61.)*exp(-abs(ring)*12.)*strength;
      return col;
    }

    // From below, the bright window of sky breaks into patches as
    // the local surface slope crosses the angle of total reflection.
    vec3 surfaceLight(vec2 p,vec2 swell,vec3 ray,float glint,float ambient,float d){
      // Intersect two families of travelling waves. The one coming toward
      // the viewer contributes most to the apparent slope of the surface.
      vec2 q=p+.26*swell+.053*vec2(noise(p*4.7+time*.46),noise(p*3.2-time*.61));
      vec2 phase=q*vec2(6.73,5.13)+1.6*swell+q.yx*vec2(.67,-.54)+time*vec2(-6.4,5.4);
      vec2 wave=sin(phase+1.19*sin(q.yx*2.7+time*.94));
      vec2 crest=sin(q*vec2(14.,19.)+wave*1.13+q.yx*2.6+time*vec2(9.,-11.7));
      vec2 detail=sin(q*vec2(39.,34.)+wave*2.6+crest*1.26+q.yx*6.+time*vec2(-18.,16.));
      vec2 slope=wave*.098+crest*.047+detail*.031;
      float face=dot(slope,ray.xz);
      float facet=noise(q*vec2(8.,13.)+crest*.34+swell*.38+time*.66);
      float window=smoothstep(.611,.697,ray.y+face+.084*(glint-.5)+(.043+.057*rain)*(facet-.5));
      float back=dot(wave,ray.xz)*(1.-smoothstep(5.,11.,d));
      float cap=noise(q*vec2(13.,19.)+wave+time*.9);
      float spark=smoothstep(.041,.121,face+.045*(cap-.5));
      float curl=noise(q*vec2(3.3,7.6)+crest*.13+wave*.17+time*.41);
      float lip=smoothstep(.46,.89,.62*curl+.41*cap+.18*back);
      vec3 reflected=vec3(.007,.064,.089)*(.71+.37*back+.21*spark+.29*glint+.57*curl);
      reflected+=vec3(.16,.217,.195)*lip*(.17+.68*cap);
      float glimmer=smoothstep(.16,.79,.62*facet+.41*cap+.12*back);
      vec3 sky=vec3(.68,.92,1.)*(.14+.21*glint+.23*back+.72*glimmer+.28*lip);
      if(rain>0.){
        float chop=noise(p*vec2(12.4,15.1)+swell+.126*crest-time*.93);
        float broken=dot(detail,ray.xz)*.087+.22*(chop-.5)+.096*(cap-.5);
        float cloudWindow=smoothstep(.534,.773,ray.y+face*.71+broken);
        window=mix(window,cloudWindow,rain);
        sky*=.42+.83*chop+.39*facet;
      }
      vec3 col=mix(reflected,sky,window);
      if(rain>0.) col=rainChop(col,p,swell,.5+.5*wave.x,cap,glint,d,vec3(.047,.157,.196),.34);
      float distanceFade=smoothstep(7.,15.,d);
      return mix(col,vec3(.014,.092,.109)*(.61+.59*curl+.27*cap),distanceFade)*ambient*(1.-.64*cloud);
    }

    void main(){
      vec4 eye=inverseProjection*vec4(screen*2.-1.,texture2D(depthMap,screen).r*2.-1.,1.);
      vec3 view=eye.xyz/eye.w;
      vec3 normal=normalize(cross(dFdx(view),dFdy(view)));
      vec3 delta=mat3(world)*view;
      vec3 ray=normalize(delta);
      float ceiling=ray.y>0. ? -cameraPosition.y/ray.y : 1.e5;
      float d=min(36.,min(length(delta),ceiling));
      vec3 hit=cameraPosition+ray*d;

      // Refraction bends even a low sun toward the vertical.
      vec3 source=sunlight>0.?sun:moon;
      vec2 slope=source.xz/sqrt(1.78-dot(source.xz,source.xz));
      vec3 lightDir=normalize(vec3(slope.x,1.,slope.y));
      float facing=max(0.,dot(ray,lightDir));
      float direct=(sunlight+.16*moonlight)*(1.-.94*cloud);
      float ambient=.095+.905*day;
      float depth=-cameraPosition.y;
      float light=exp(-depth*.098);
      float upward=smoothstep(-.65,1.,ray.y);
      vec3 haze=mix(vec3(.001,.012,.036),vec3(.025,.36,.40),pow(upward,1.65)*light);
      haze*=ambient*(1.-.33*cloud);
      haze=mix(haze,vec3(.108,.205,.079)*ambient*(.41+.76*upward),silt);
      // In the shallow arms, resolve close stems before the distant
      // green veil takes over. Advect soft clouds in lake coordinates.
      float cove=smoothstep(.24,.83,silt);
      vec3 mid=cameraPosition+ray*min(.52*d,4.2);
      vec2 eddy=mid.xz+mid.y*vec2(.53,.81)+time*vec2(.026,-.013);
      float plume=.71*noise(eddy*.54)+.29*noise(eddy*1.41-time*.029);
      float path=d*mix(1.,(.38+.62*smoothstep(1.,8.,d))*(.76+.48*plume),cove);
      vec3 transmission=exp(-vec3(.277,.119,.135)*path*(1.+.28*runoff+silt*1.5));
      float suspended=ambient*(1.-.32*cloud)*cove;
      float backlight=smoothstep(-.35,.5,ray.y)*(.43+.85*plume);
      haze=mix(haze,vec3(.081,.137,.058)*ambient*(.38+upward)*(.6+.45*plume),cove);
      haze+=suspended*(vec3(.075,.067,.027)*max(0.,-ray.y)+
        vec3(.079,.095,.067)*backlight*exp(-.36*depth));
      transmission*=1.-smoothstep(19.,35.,d);
      vec4 sampleColor=texture2D(sceneColor,screen);
      vec3 col=sampleColor.rgb;

      float screenLight=1.;
      if(ceiling<=min(36.,length(delta))){
        vec2 p=hit.xz;
        vec2 swell=vec2(noise(p*2.+time*.47),noise(p*3.-time*.53))-.5;
        float ripple=noise(p*vec2(5.,12.)+swell*3.+time*.66);
        float glint=ripple+.37*swell.x;
        vec3 top=surfaceLight(p,swell,ray,glint,ambient,d);
        if(cove>0.){
          vec2 wave=p*vec2(1.8,2.9)+.47*swell-time*vec2(.17,.34);
          float crest=noise(wave+.45*glint);
          float cap=noise(wave*vec2(2.1,4.6)+crest*1.6+time*.48);
          float rippleLight=smoothstep(.42,.94,.6*cap+.4*crest);
          vec3 ceilingLight=vec3(.088,.147,.088)*(.51+.55*glint+.93*rippleLight);
          if(rain>0.){
            ceilingLight=rainChop(ceilingLight,p,swell,crest,cap,glint,d,vec3(.129,.195,.141),.75);
          }
          ceilingLight+=vec3(.26,.263,.137)*direct*pow(rippleLight,4.);
          float fade=1.-smoothstep(3.9,10.4,d);
          top=mix(top,ceilingLight*ambient*(1.-.36*cloud),cove*.96);
          top=mix(haze,top,1.-cove*(1.-fade));
        }
        // The upper water column transmits more of the sky than
        // oblique rays crossing the bed at the same distance.
        transmission=mix(transmission,sqrt(transmission),(.88-.34*cloud)*(1.-cove)*smoothstep(.12,.6,ray.y));
        col=top+vec3(1.,.94,.68)*direct*(1.+glint*2.)*
          (pow(facing,36.)*.43+pow(facing,350.)*2.);
      }else{
        if(d<16.) col*=contact(view,normal,sampleColor.a);
        float grain=caustic(hit.xz-hit.y*slope,max(0.,-hit.y));
        col*=vec3(1.18,1.63,1.65)*(.43+.64*ambient);
        col*=mix(vec3(1.),vec3(.59,.8,.92),smoothstep(5.,15.,-hit.y));
        float up=max(0.,(mat3(world)*normal).y);
        float cover=1.-smoothstep(2.1,4.6,length((hit-grotto).xz));
        if(grotto.x < 0.){
          vec2 localCave=abs(hit.xz-grotto.xz);
          float entrance=smoothstep(2.52,5.1,localCave.y);
          cover*=1.-.69*entrance;
          cover=max(cover,.52*smoothstep(.47,2.3,localCave.x)*
            (1.-smoothstep(4.2,6.1,length(localCave))));
        }
        float mottling=.37+.69*noise(hit.xz*.61+time*.08);
        float focus=direct*exp(hit.y*.19)*grain*mottling*(.14+.86*up);
        if(sampleColor.a<.8 && abs(sampleColor.a-${woodSurface})>.005){
          // A second, shorter wave train breaks up broad patches of light
          // on wet rock. Both use the same refracted sun and depth falloff.
          float broken=caustic((hit.xz-hit.y*slope)*1.54,max(0.,-hit.y)*.61);
          float web=sampleColor.a>.50 ? 1.04*grain*mottling : 3.25*grain*mottling+2.39*broken;
          focus=direct*exp(hit.y*.19)*web*(.14+.86*up);
        }
        if(sampleColor.a>.81 && sampleColor.a<.97){
          float sandBank=1.-smoothstep(295.,780.,hit.z);
          float sunPatch=smoothstep(.82,.955,sampleColor.a);
          float narrow=(.37+2.19*grain)*(1.-.81*cloud);
          focus*=mix(1.,narrow*sunPatch*smoothstep(.017,.103,col.g),sandBank);
          col+=vec3(.097,.051,.013)*focus*sandBank;
        }
        focus*=1.-.78*smoothstep(-5.,-2.4,hit.y)*(1.-cove);
        col+=focus*(col+.084)*2.68*(1.-.63*silt)*(1.-cover);
        // Catch the incoming light on shallow upward faces. Use the
        // same moving entry pattern that illuminates the column.
        float high=smoothstep(-4.32,-1.87,hit.y)*(1.-cove)*direct;
        screenLight=mix(1.,.18,(1.-cove)*(1.-smoothstep(7.,13.,d)));
        float shelf=(.094+.91*smoothstep(.16,.79,up))*high*(1.-smoothstep(12.,23.,d));
        vec2 pool=hit.xz-hit.y*slope;
        float patchLight=noise(pool*.78+.07*time);
        float lace=noise(pool*vec2(8.,16.)+.43*grain+time*.39);
        float ripple=sin(pool.x*11.+pool.y*27.+lace*5.1+time*2.1);
        ripple=smoothstep(.78,1.,ripple)*smoothstep(.26,.66,lace);
        vec3 spill=vec3(.64,.56,.43)*(.29+.46*patchLight+.18*grain*(.36+lace)+.81*ripple);
        spill*=.34+1.25*lace;
        col*=1.+high*.81*(1.-up);
        col+=spill*shelf*clamp(.51+col.g*2.7,.24,1.29);
        col*=mix(vec3(1.),vec3(1.22,1.07,.91),cove);
        col+=vec3(.056,.056,.018)*suspended*up*direct*(.39+grain);
      }
      vec3 lightPool=vec3(0.);
      vec3 cave=grotto-cameraPosition;
      if(dot(cave,cave)<1400.){
        vec3 q=hit-grotto;
        float inside=(1.-smoothstep(1.,3.9,abs(q.z)))*(1.-smoothstep(1.,3.,abs(q.x)));
        col*=1.-.74*inside;
        if(grotto.z>0.){
          lightPool+=gleam(cave+vec3(1.6,.93,5.),ray,d,vec3(1.36,.63,.19),.94,col);
          lightPool+=gleam(cave+vec3(1.68,.87,-5.),ray,d,vec3(1.31,.61,.18),.98,col);
        }else if(grotto.x>0.){
          lightPool+=gleam(cave+vec3(.15,3.3,2.9),ray,d,vec3(.17,.36,.59),3.02,col);
          lightPool+=gleam(cave+vec3(-.23,3.58,-3.1),ray,d,vec3(.18,.46,.83),2.92,col);
        }else{
          lightPool+=gleam(cave+vec3(-2.1,.88,4.),ray,d,vec3(.16,1.04,.96),1.95,col);
          lightPool+=gleam(cave+vec3(.15,3.3,-1.5),ray,d,vec3(.09,.77,1.3),2.9,col);
        }
      }
      vec3 chest=treasure.xyz-cameraPosition;
      if(dot(chest,chest)<1600.){
        float flicker=.94+.06*sin(4.*time);
        vec3 gold=vec3(1.,.43,.065)*flicker;
        lightPool+=gleam(chest+vec3(0.,.3,0.),ray,d,gold*(.07+.29*treasure.w),1.38,col);
        // World offsets of the two stern lanterns and the lamp on the
        // barrel after the ship's list, relative to the chest latch.
        lightPool+=gleam(chest+vec3(-.065,1.26,7.37),ray,d,gold*2.14,1.89,col);
        lightPool+=gleam(chest+vec3(-2.81,1.80,7.4),ray,d,gold*2.14,1.89,col);
        lightPool+=gleam(chest+vec3(-2.68,1.05,-.39),ray,d,gold*1.89,1.85,col);
        lightPool+=gleam(chest+vec3(-1.7,4.9,2.6),ray,d,vec3(.14,.65,.94),4.,col);
        float wood=1.-smoothstep(4.,9.,length(hit-treasure.xyz));
        transmission.r=mix(transmission.r,transmission.g,.28*wood);
      }
      col=mix(haze,col,transmission)+lightPool*transmission.g;
      // Roll off reflected highlights on treasure and quartz.
      vec3 bright=max(vec3(0.),col-.59);
      col-=bright*bright/(.44+bright);

      direct*=screenLight;
      // Integrate light through the moving surface pattern. Adjacent pixels
      // sample the same sunward columns, with small dithering to hide steps.
      float clearWater=1.-cove;
      float shaft=0.;
      float span=mix(min(16.,d),10.*(1.-exp(-.115*d)),cove);
      float jitter=.49+.02*hash(gl_FragCoord.xy);
      for(int i=0;i<12;i++){
        float dist=(float(i)+jitter)*span/12.;
        vec3 p=cameraPosition+ray*dist;
        vec2 uv=p.xz-p.y*slope;
        float band=noise(uv*.74+time*.1)+.26*noise(uv*2.4-time*.19);
        shaft+=smoothstep(.68,1.15,band)*exp(p.y*.15-dist*.2);
      }
      col+=vec3(.56,.61,.294)*direct*cove*shaft*span/12.*
        (.048+.165*upward)*smoothstep(.33,3.1,d);
      col+=vec3(.54,1.,.73)*direct*shaft*span/12.*(.046+.22*pow(facing,4.))*(1.-.54*clearWater)
        *smoothstep(.0,5.,d);
      col+=vec3(.12,.36,.31)*direct*light*pow(facing,12.)*(1.-exp(-d*.44));
      // Long streaks of light through gaps between wave crests. Project
      // at three distances along the ray using the refracted sun direction.
      vec2 drift=ray.xz-ray.y*slope;
      vec2 top=cameraPosition.xz-cameraPosition.y*slope;
      float fans=0.;
      for(int i=0;i<3;i++){
        float layer=4.+float(i)*3.;
        vec2 uv=top+drift*layer;
        float gap=noise(uv*.78+.07*time);
        float streak=noise(uv*4.8-.14*time);
        fans+=smoothstep(.59,.95,gap)*(.21+.79*streak)*smoothstep(layer-2.,layer+1.,d);
      }
      // Continue the same wave bands right to the underside when looking up.
      float overhead=smoothstep(.03,.69,ray.y);
      float through=mix(light,1.,overhead);
      col+=vec3(.4,.93,.69)*fans*direct*through*(.035+.26*upward*upward)*(1.-.61*clearWater);
      vec2 entry=top+drift*min(ceiling,13.);
      float caul=noise(entry*.78+.07*time)*.7+noise(entry*3.1-.19*time)*.3;
      col+=vec3(.35,.86,.63)*direct*overhead*(1.-.73*clearWater)*smoothstep(.41,.89,caul)*
        smoothstep(.62,1.,d/min(ceiling,13.))*.23;
      // A sunward cone through the bright transmission window.
      vec2 fan=normalize(drift+.0001);
      float lines=noise(fan*13.+time*.17)*.65+noise(fan*37.-time*.21)*.35;
      // Silty shallows expose long slanting bands of scattered light.
      // Trace each ray toward the refracted sun. Crests and shafts share
      // the same direction, with colour absorbed on the way down.
      float trace=noise(fan*7.1-time*.071)*.58+noise(fan*28.+time*.17)*.42;
      float beamlets=smoothstep(.41,.88,trace)*(.35+.94*lines);
      float sourceGlow=smoothstep(-.7,.5,dot(ray,source));
      col+=vec3(.327,.347,.174)*cove*direct*sourceGlow*beamlets*
        smoothstep(.35,4.6,d)*smoothstep(-.51,.51,ray.y)*exp(-depth*.31);
      col+=vec3(.26,.64,.57)*direct*clearWater*beamlets*smoothstep(.0,6.,d)*
        (.23+.58*sourceGlow)*smoothstep(-.04,.78,ray.y)*exp(-.15*depth)
        *smoothstep(.08,.78,noise(top*.78+drift*4.7+.07*time))*(.53+.44*plume);
      float beam=pow(facing,6.)*smoothstep(.24,.94,lines);
      col+=vec3(.85,1.,.68)*direct*light*beam*.42*smoothstep(0.,4.,d);
      col*=1.-.53*dot(screen-.5,screen-.5);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
  }))
  pass.frustumCulled = false
  const bubbles = particulates(pass, pass.material.uniforms)
  return { pass, bubbles }
}

// Both the swimmer and the discovery trails draw after attenuation.
// Read the opaque scene depth here to keep air behind intervening objects.
const bubbleLens = `
  uniform highp sampler2D depthMap;
  uniform float silt,cloud;
  uniform vec3 sun;
  uniform vec2 size;
  vec4 lens(vec2 uv,vec3 shape,vec3 tint,float alpha){
    // A slight wobble flattens the larger bubbles as they climb.
    vec2 q=uv;
    q.y*=1.04+shape.x*(.09+.077*shape.y);
    q.y+=.086*shape.z*q.x+.063*q.x*q.x;
    float r=length(q);
    float mask=1.-smoothstep(.84,1.,r);
    float rim=smoothstep(.48,.89,r);
    float top=smoothstep(-.1,.86,-q.y+.47*shape.y*q.x);
    float side=(viewMatrix*vec4(sun,0.)).x;
    vec2 glint=q-vec2(.41*side+.24*shape.z,-.58+.07*shape.y);
    float pin=exp(-dot(glint,glint)*56.);
    float gleam=exp(-abs(r-.77)*9.)*(.21+.81*top+.36*q.x*shape.z);
    float foot=exp(-abs(r-.79)*9.)*smoothstep(.36,.86,q.y-.66*shape.y*q.x);
    // Keep the core transparent. Sampling the ungraded color buffer
    // here would reveal silhouettes through dense silt.
    vec3 air=tint*(.51+.44*top-.19*rim);
    air+=mix(tint,vec3(1.),.38)*(gleam*1.25+foot*1.39+pin*(1.57-.36*cloud));
    float caul=exp(-8.*abs(r-.54))*(.59+.51*shape.y*q.x);
    air=mix(air,vec3(.04,.15,.13),caul*(1.-top));
    float a=.17+.26*caul+.28*rim+.64*gleam+.61*pin+.51*foot;
    // A warm reflection on the wreck trail has a much higher contrast
    // against the blue bed. Break the sides and darken the inner lip.
    if(tint.r>.9){
      float slant=q.y+(.15+.25*shape.y)*q.x;
      float lip=exp(-8.*abs(r-.50))*smoothstep(.01,.30,slant);
      float sky=exp(-8.*abs(r-.48))*smoothstep(.12,.47,-slant);
      air=mix(air,vec3(.015,.039,.041),min(1.,lip*1.83));
      air+=vec3(.54,.56,.44)*sky;
      a*=.45+.56*smoothstep(.08,.58,abs(slant));
      a+=lip*.81+sky*.45;
    }
    return vec4(air,mask*min(1.,alpha*a));
  }`

export function diveTrail(pass, surface) {
  const source = surface.material
  const points = new T.Points(surface.geometry, new T.ShaderMaterial({
    uniforms: { ...pass.material.uniforms, ...source.uniforms },
    defines: { DIVE: 1 },
    transparent: true, depthTest: false, depthWrite: false,
    vertexShader: source.vertexShader,
    fragmentShader: `
      ${bubbleLens}
      uniform vec3 tint;
      varying float fade;
      varying vec3 shape;
      void main(){
        if(gl_FragCoord.z>texture2D(depthMap,gl_FragCoord.xy/size).r) discard;
        vec3 color=tint.r>.9 ? vec3(1.,.675,.215) : vec3(.49,.87,.78);
        gl_FragColor=lens(gl_PointCoord*2.-1.,shape,color,fade);
      }`,
  }))
  points.position.copy(surface.position)
  points.frustumCulled = false
  pass.add(points)
  return points
}

// A small world-space cloud of suspended particles and rising air bubbles.
// Wrap distant motes around the camera, but leave each exhalation behind.
function particulates(pass, uniforms) {
  const count = 132
  const base = count + 2300
  const points = new Float32Array((base + 4600) * 3)
  const geometry = new T.BufferGeometry()
  const positions = new T.BufferAttribute(points, 3)
  geometry.setAttribute('position', positions)
  const oldest = { value: 0 }
  const particles = new T.Points(geometry, new T.ShaderMaterial({
    uniforms: { ...uniforms, oldest },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      uniform float time,day,silt,oldest;
      uniform vec4 treasure;
      uniform vec3 grotto;
      varying float sparkle;
      varying vec3 mote;
      uniform vec2 size;
      varying float alpha,bubble;
      varying vec3 shape;
      void main(){
        float i=float(gl_VertexID);
        vec3 p=position;
        float seed=fract(i*.618);
        bubble=1.-step(${count}.,i);
        shape=vec3(0.);
        if(bubble>.5){
          float phase=i*4.13+time*(4.1+seed*1.7);
          shape=vec3(seed,sin(phase),cos(phase*.68));
        }else{
          p=fract(sin(i*vec3(3.78,18.35,1.987))*1012.8)*16.;
          p+=.13*sin(i+time*vec3(.41,.53,.35));
          p=mod(p-cameraPosition+8.,16.)-8.+cameraPosition;
        }
        sparkle=0.;
        mote=vec3(.64,.96,1.);
        bool grain=i>=${base}.;
        if(grain){
          p=mod(p-cameraPosition+4.,8.)-4.+cameraPosition;
          mote=mix(vec3(.133,.11,.059),vec3(.99,.97,.78),seed);
        }
        if(!grain && i>2280. && grotto.z<0. && distance(cameraPosition,grotto)<22.){
          float t=fract(time*.089+i*.618);
          float a=i*2.23+t*1.7;
          p=grotto+vec3(cos(a)*1.84,.39+t*2.88,4.35*sin(i*62.37)+.23*sin(a));
          sparkle=sin(t*3.14)*(.49+.39*sin(2.7*time+i));
          mote=mix(vec3(.2,1.,.94),vec3(.76,.53,1.),seed);
        }
        if(!grain && i>2300. && treasure.w>0. && distance(cameraPosition,treasure.xyz)<17.){
          float t=fract(time*.35+i*.618);
          float a=i*2.23+t*2.;
          p=treasure.xyz+vec3(cos(a)*(.28+t*.46),.15+t*1.82,sin(a)*.37-.22);
          mote=vec3(1.,.86,.38);
          sparkle=sin(t*3.14)*treasure.w*(.52+.48*sin(5.*time+i));
        }
        vec4 eye=viewMatrix*vec4(p,1.);
        float d=length(eye.xyz);
        alpha=smoothstep(.0,.24,-p.y)*(1.-smoothstep(5.,8.,d))
          *smoothstep(.3,1.2,d)*(.2+.8*day)*(1.+silt*(1.-bubble));
        // Ease out the oldest air before recycling a full ring on ascent.
        if(bubble>.5) alpha*=smoothstep(0.,24.,mod(i-oldest+${count}.,${count}.));
        if(grain) alpha*=mix(.24,1.,smoothstep(.21,.84,silt))*(1.-smoothstep(2.,4.,d))*.89;
        gl_Position=projectionMatrix*eye;
        gl_PointSize=grain ? clamp((.003+.006*seed)*size.y/d,1.,6.) : clamp((.003+.008*seed)*size.y*(.98+2.5*bubble)/d,1.,17.)+sparkle*(10.+20.*seed);
      }`,
    fragmentShader: `
      ${bubbleLens}
      varying float sparkle;
      varying vec3 mote;
      varying float alpha,bubble;
      varying vec3 shape;
      void main(){
        if(gl_FragCoord.z>texture2D(depthMap,gl_FragCoord.xy/size).r) discard;
        vec2 uv=gl_PointCoord*2.-1.;
        float d=length(uv);
        if(d>1.) discard;
        if(bubble>.5){
          vec3 tint=mix(vec3(.47,.79,.89),vec3(.67,.89,.78),silt);
          gl_FragColor=lens(uv,shape,tint,alpha);
          return;
        }
        if(sparkle>0.){
          float star=exp(-abs(uv.x*uv.y)*93.)*(1.-d);
          gl_FragColor=vec4(mote,sparkle*(star*.26+exp(-d*d*6.)+.19*exp(-d*d*2.)));
        }else gl_FragColor=vec4(mote,alpha*.34*(1.-smoothstep(.15,1.,d)));
      }`,
  }))
  particles.frustumCulled = false
  particles.visible = false
  pass.add(particles)
  let next = 0, delay = 0
  const origin = new T.Vector3()
  function release(n) {
    for (let i = 0; i < n; i++) {
      positions.setXYZ(next, origin.x + 0.052 * Math.sin(next * 7), origin.y + i * 0.017,
        origin.z + 0.054 * Math.cos(next * 4))
      next = (next + 1) % count
    }
  }
  return (player, swimmer, dt) => {
    if (!particles.visible && !swimmer.depth) return
    particles.visible = swimmer.depth > 0.2
    if (!particles.visible) {
      points.fill(0, 0, 3 * count)
      delay = 0
      return
    }
    for (let i = 0; i < count; i++) {
      if (points[i * 3 + 1] >= 0) continue
      points[i * 3] += dt * 0.08 * Math.sin(i + uniforms.time.value * 5)
      points[i * 3 + 1] += dt * (0.45 + (i % 9) * 0.051)
    }
    delay -= dt
    if (delay <= 0) {
      player.head.localToWorld(origin.set(0, 0.035, -0.14))
      release(8)
      delay = swimmer.rising ? 0.08 : 1.32
    }
    if (swimmer.beat && swimmer.effort > 0.45) {
      for (const joint of swimmer.beat === 'pull' ? player.hands : player.shoes) {
        joint.getWorldPosition(origin)
        release(4)
      }
    }
    oldest.value = next
    positions.needsUpdate = true
  }
}
