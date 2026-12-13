import * as T from 'three'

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
    uniform float runoff;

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

    void main(){
      vec4 eye=inverseProjection*vec4(screen*2.-1.,texture2D(depthMap,screen).r*2.-1.,1.);
      vec3 delta=mat3(world)*(eye.xyz/eye.w);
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
      vec3 transmission=exp(-vec3(.32,.119,.135)*d*(1.+.28*runoff));
      transmission*=1.-smoothstep(19.,35.,d);
      vec3 col=texture2D(sceneColor,screen).rgb;

      if(ceiling<=min(36.,length(delta))){
        vec2 p=hit.xz;
        vec2 swell=vec2(noise(p*2.+time*.47),noise(p*3.-time*.53))-.5;
        float ripple=noise(p*vec2(5.,12.)+swell*3.+time*.66);
        float glint=ripple+.37*swell.x;
        float window=smoothstep(.61,.74,ray.y+.22*(glint-.5));
        vec3 top=mix(vec3(.018,.17,.18),vec3(.43,.85,.83),window);
        top*=ambient*(.52+glint*.71)*(1.-.36*cloud);
        col=top+vec3(1.,.94,.68)*direct*(1.+glint*2.)*
          (pow(facing,36.)*.43+pow(facing,350.)*2.);
      }else{
        float grain=caustic(hit.xz-hit.y*slope,max(0.,-hit.y));
        col*=vec3(1.18,1.63,1.65)*(.43+.64*ambient);
        col+=direct*exp(hit.y*.19)*grain*(col+.084)*2.45;
      }
      col=mix(haze,col,transmission);

      // Integrate light through the moving surface pattern. Adjacent pixels
      // sample the same sunward columns, with small dithering to hide steps.
      float shaft=0.;
      float span=min(16.,d);
      float jitter=.47+.06*hash(gl_FragCoord.xy);
      for(int i=0;i<12;i++){
        float dist=(float(i)+jitter)*span/12.;
        vec3 p=cameraPosition+ray*dist;
        vec2 uv=p.xz-p.y*slope;
        float band=noise(uv*.74+time*.1)+.26*noise(uv*2.4-time*.19);
        shaft+=smoothstep(.68,1.15,band)*exp(p.y*.15-dist*.2);
      }
      col+=vec3(.54,1.,.73)*direct*shaft*span/12.*(.046+.22*pow(facing,4.))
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
      col+=vec3(.4,.93,.69)*fans*direct*through*(.035+.26*upward*upward);
      vec2 entry=top+drift*min(ceiling,13.);
      float caul=noise(entry*.78+.07*time)*.7+noise(entry*3.1-.19*time)*.3;
      col+=vec3(.35,.86,.63)*direct*overhead*smoothstep(.41,.89,caul)*
        smoothstep(.62,1.,d/min(ceiling,13.))*.23;
      // A sunward cone through the bright transmission window.
      vec2 fan=normalize(drift+.0001);
      float lines=noise(fan*13.+time*.17)*.65+noise(fan*37.-time*.21)*.35;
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

// A small world-space cloud of suspended particles and rising air bubbles.
// Wrap distant motes around the camera, but leave each exhalation behind.
function particulates(pass, uniforms) {
  const count = 132
  const points = new Float32Array((count + 2300) * 3)
  const geometry = new T.BufferGeometry()
  const positions = new T.BufferAttribute(points, 3)
  geometry.setAttribute('position', positions)
  const particles = new T.Points(geometry, new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      uniform float time,day;
      uniform vec2 size;
      varying float alpha,bubble;
      void main(){
        float i=float(gl_VertexID);
        vec3 p=position;
        float seed=fract(i*.618);
        bubble=1.-step(${count}.,i);
        if(bubble<.5){
          p=fract(sin(i*vec3(3.78,18.35,1.987))*1012.8)*16.;
          p+=.13*sin(i+time*vec3(.41,.53,.35));
          p=mod(p-cameraPosition+8.,16.)-8.+cameraPosition;
        }
        vec4 eye=viewMatrix*vec4(p,1.);
        float d=length(eye.xyz);
        alpha=smoothstep(.0,.24,-p.y)*(1.-smoothstep(5.,8.,d))
          *smoothstep(.3,1.2,d)*(.2+.8*day);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((.003+.008*seed)*size.y*(.98+2.5*bubble)/d,1.,17.);
      }`,
    fragmentShader: `
      uniform highp sampler2D depthMap;
      uniform vec2 size;
      varying float alpha,bubble;
      void main(){
        if(gl_FragCoord.z>texture2D(depthMap,gl_FragCoord.xy/size).r) discard;
        vec2 uv=gl_PointCoord*2.-1.;
        float d=length(uv);
        if(d>1.) discard;
        vec3 n=vec3(uv,sqrt(max(0.,1.-d*d)));
        float shine=pow(max(0.,dot(n,normalize(vec3(-.38,-.54,.75)))),22.);
        float inside=pow(max(0.,dot(n,normalize(vec3(.38,.85,.32)))),9.);
        float edge=smoothstep(.6,.94,d);
        vec3 air=mix(vec3(.025,.21,.28),vec3(.51,.96,1.),edge*.66+inside*.64+shine);
        float a=mix(.34*(1.-smoothstep(.15,1.,d)),.21+.29*edge+.84*shine+.31*inside,bubble);
        gl_FragColor=vec4(mix(vec3(.64,.96,1.),air,bubble),alpha*a);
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
    positions.needsUpdate = true
  }
}
