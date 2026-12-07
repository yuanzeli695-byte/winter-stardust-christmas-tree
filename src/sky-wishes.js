import { pathGLSL, randomGenerator, TREE } from './choreography.js';
import { createStardustSleigh } from './stardust-sleigh.js';

const METEOR_SLOTS = 8;
const METEOR_GRAINS = [236, 177, 126];
const HELIX_GRAINS = [6500, 4800, 3300];
const FINALE_TIME = 6;
const SPARK_CAPACITY = 1280;
const SPARK_LIFE = 2.5;

const grainHeader = /* glsl */`
  uniform float uDpr;
  uniform float uGain;
  uniform float uAspect;
  varying vec3 vTint;
  varying float vAlpha;
  varying float vFlare;
`;

const grainFragment = /* glsl */`
  varying vec3 vTint;
  varying float vAlpha;
  varying float vFlare;
  void main() {
    vec2 q = gl_PointCoord*2.0-1.0;
    float r2 = dot(q,q);
    if (r2>=1.0 || vAlpha<0.002) discard;
    float feather = 1.0-smoothstep(0.48,1.0,r2);
    float radiance = exp(-3.05*r2);
    if (vFlare>0.0) {
      float rays = exp(-26.0*abs(q.x)-3.5*abs(q.y)) + exp(-23.0*abs(q.y)-3.9*abs(q.x));
      radiance = mix(radiance,0.24*exp(-3.9*r2)+0.75*exp(-24.0*r2)+0.10*rays,vFlare);
    }
    gl_FragColor = vec4(vTint,vAlpha*feather*radiance);
  }
`;

// The needles are transparent. Attenuate distant lights along sight lines through
// the crown so a passing deer or meteor genuinely reads behind the dense boughs.
const crownShade = /* glsl */`
  float crownTransmission(vec3 world) {
    vec3 ray = world-cameraPosition;
    float fraction = -dot(cameraPosition.xz,ray.xz)/max(0.001,dot(ray.xz,ray.xz));
    vec3 nearAxis = cameraPosition+ray*fraction;
    float u = clamp((nearAxis.y-${TREE.skirt.toFixed(2)})/${(TREE.height-TREE.skirt).toFixed(2)},0.0,1.0);
    float r = ${TREE.baseRadius.toFixed(2)}*pow(1.0-u,1.04)*(0.92+0.22*sin(3.141593*u)+0.08*exp(-72.0*u*u)-0.08*u);
    float coverage = (1.0-smoothstep(0.61*r,1.09*r+0.005,length(nearAxis.xz)))
      *(1.0-smoothstep(10.78,11.10,nearAxis.y))*smoothstep(0.42,1.10,nearAxis.y);
    return 1.0-0.94*coverage*step(0.0,fraction)*step(fraction,1.0);
  }
`;

const meteorVertex = /* glsl */`
  attribute vec4 aGrain;
  uniform float uAge;
  uniform float uCount;
  uniform vec4 uRoute[8];
  uniform vec4 uFlight[8];
  uniform vec2 uLens;
  uniform mat4 uFrame;
  void main() {
    int k = int(position.x+0.1);
    vec4 flight = uFlight[k];
    float kind = position.y;
    float seed = position.z;
    float lag = aGrain.x;
    float age = uAge-flight.x-lag*flight.z;
    if (position.x>=uCount || age<0.0 || age>=flight.y) {
      vAlpha=0.0; vTint=vec3(0.0); vFlare=0.0; gl_PointSize=1.0; gl_Position=vec4(2.0,0.0,0.0,1.0); return;
    }
    float u = age/flight.y;
    vec4 route = uRoute[k];
    vec2 sky = route.xy + route.zw * vec2(u, u*(0.91+0.09*u));
    float depth = flight.w*(1.0-0.055*u);
    float dust = 1.0-step(0.5,kind);
    float spread = dust*(0.0004+0.010*lag*lag) + 0.00020*step(0.5,kind)*lag;
    sky += vec2(aGrain.y*spread*uLens.x/uLens.y, (aGrain.z*spread+0.009*dust*lag*lag));
    vec3 view = vec3((2.0*sky.x-1.0)*depth/uLens.x,(1.0-2.0*sky.y)*depth/uLens.y,-depth);
    vec3 world = (uFrame*vec4(view,1.0)).xyz;
    vec4 eye = viewMatrix*vec4(world,1.0);
    float fade = smoothstep(0.0,0.10,age)*(1.0-smoothstep(flight.y-0.24,flight.y,age));
    float near = clamp((112.0-flight.w)/51.0,0.0,1.0);
    float size;
    float silver = fract(flight.w*0.0821);
    vTint = mix(vec3(1.76,1.24,0.72),vec3(1.52,1.64,1.71),silver);
    vFlare=0.0;
    if (kind>2.5) {
      size=3.7+1.75*near; vAlpha=1.03; vTint=mix(vTint,vec3(2.15,2.05,1.81),0.68); vFlare=0.28;
    } else if (kind>1.5) {
      size=10.1+4.9*near; vAlpha=0.51; vFlare=1.0;
    } else if (kind>0.5) {
      size=1.15+0.54*near+0.40*(1.0-lag); vAlpha=(0.24+0.24*near)*pow(1.0-lag,1.40);
    } else {
      float flicker=0.60+0.40*pow(max(0.0,sin(uAge*(7.0+3.0*seed)+seed*145.0)),3.0);
      size=1.15+1.06*aGrain.w+0.25*near; vAlpha=(0.24+0.35*aGrain.w)*pow(1.0-lag,1.12)*flicker;
      vTint=mix(vTint,vec3(1.20,0.73,0.41),0.26*lag);
    }
    vAlpha*=fade*crownTransmission(world)*mix(1.0,uGain,step(kind,1.5));
    gl_PointSize=max(1.0,size*uDpr);
    gl_Position=projectionMatrix*eye;
  }
`;

function createMeteors(THREE, camera, addPoints) {
  const random = randomGenerator(0x6d37e0);
  const count = METEOR_GRAINS[0]*METEOR_SLOTS;
  const positions = new Float32Array(count*3), grains = new Float32Array(count*4);
  for (let n=0; n<METEOR_GRAINS[0]; n++) {
    for (let k=0; k<METEOR_SLOTS; k++) {
      const i=n*METEOR_SLOTS+k;
      const kind = n===0 ? 3 : n===1 ? 2 : n%3===2 ? 1 : 0;
      const rank = (Math.floor(n/3)*0.61803399 + 0.031*k) % 1;
      const lag = kind>1 ? 0 : kind===1 ? 0.006+0.83*rank : 0.012+0.988*Math.pow(random(),0.95);
      positions.set([k,kind,random()],i*3);
      grains.set([lag,random()*2-1,random()*2-1,random()],i*4);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geometry.setAttribute('aGrain',new THREE.BufferAttribute(grains,4));
  const batches = Array.from({length:3},(_,i) => {
    const routes = Array.from({length:METEOR_SLOTS},()=>new THREE.Vector4());
    const flights = Array.from({length:METEOR_SLOTS},()=>new THREE.Vector4());
    const uniforms = {uAge:{value:0},uCount:{value:0},uRoute:{value:routes},uFlight:{value:flights},
      uFrame:{value:new THREE.Matrix4()},uLens:{value:new THREE.Vector2()}};
    const points = addPoints(`Silver and gold meteor shower ${i+1}`,geometry,crownShade+meteorVertex,uniforms);
    return {routes,flights,uniforms,points,start:-Infinity,end:-Infinity,count:0};
  });
  let wishes=0, lastWishAt=null, lastWishMeteors=0;
  function wish(clock) {
    const rng = randomGenerator(0x73cf19 + wishes*932477);
    const batch = batches[wishes % batches.length];
    const n = 5+Math.floor(rng()*4);
    const aspect = camera.aspect;
    const phase=rng();
    camera.updateWorldMatrix(true,false);
    batch.uniforms.uFrame.value.copy(camera.matrixWorld);
    batch.uniforms.uLens.value.set(camera.projectionMatrix.elements[0],camera.projectionMatrix.elements[5]);
    batch.start=clock; batch.end=clock; batch.count=n;
    for (let i=0; i<n; i++) {
      const travel = Math.min(0.50,(0.23+0.24*rng())/aspect);
      const lane = (phase + i*0.61803399 + 0.06*rng()) % 1;
      const left = 0.045+travel*0.83;
      const x = left+(1.025-left)*lane;
      const y = 0.026+0.204*rng();
      batch.routes[i].set(x,y,-travel,travel*aspect*(0.43+0.25*rng()));
      const delay = i===0 ? 0 : i*0.119+rng()*0.16;
      const flight = 0.85+0.66*rng(), tail = 0.32+0.46*rng();
      batch.flights[i].set(delay,flight,tail,61+46*rng());
      batch.end=Math.max(batch.end,clock+delay+flight+tail);
    }
    batch.uniforms.uCount.value=n; batch.uniforms.uAge.value=0; batch.points.visible=true;
    wishes++; lastWishAt=clock; lastWishMeteors=n;
    return n;
  }
  function update(clock, quality) {
    geometry.setDrawRange(0,METEOR_GRAINS[quality]*METEOR_SLOTS);
    for (const batch of batches) {
      batch.points.visible=clock>=batch.start && clock<batch.end;
      if (batch.points.visible) batch.uniforms.uAge.value=clock-batch.start;
    }
  }
  function inspect(clock) {
    let activeMeteors=0, queuedMeteors=0, activeStorms=0;
    for (const batch of batches) {
      if (clock<batch.start || clock>=batch.end) continue;
      activeStorms++;
      for (let i=0; i<batch.count; i++) {
        const f=batch.flights[i], age=clock-batch.start-f.x;
        if (age<0) queuedMeteors++; else if (age<f.y+f.z) activeMeteors++;
      }
    }
    return {wishCount:wishes,lastWishAt,lastWishMeteors,activeStorms,activeMeteors,queuedMeteors};
  }
  function reset() {
    wishes=0; lastWishAt=null; lastWishMeteors=0;
    for (const b of batches) { b.start=b.end=-Infinity; b.points.visible=false; }
  }
  return {wish,update,inspect,reset};
}

const helixVertex = /* glsl */`
  ${pathGLSL}
  uniform float uAge;
  uniform vec3 uRibbon;
  attribute vec4 aFoil;
  void main() {
    float h=position.x, seed=aFoil.x, side=position.y;
    float born=0.025+h*4.20+0.063*(aFoil.w-0.5);
    float elapsed=uAge-born;
    float after=max(0.0,elapsed);
    float angle=side*PI+0.38+TAU*(2.82*h+0.027*sin(TAU*h))+0.13*uAge;
    float radius=canopyRadius(h)*(1.09+0.015*sin(3.0*angle)) + 0.37+0.50*(1.0-h);
    float wandering=smoothstep(0.68,0.99,aFoil.w);
    float width=0.025+0.21*wandering;
    radius += position.z*width + 0.055*after*wandering;
    angle += aFoil.y*width/max(0.45,radius)+0.041*after*(0.3+wandering);
    vec3 p=vec3(radius*cos(angle),0.89+10.33*h+aFoil.z*width,radius*sin(angle));
    p.y += after*(0.026+0.055*wandering)+0.031*sin(3.0*angle)*sin(PI*h);
    vec2 outward=normalize(p.xz+vec2(0.0001,0.0));
    float facing=smoothstep(-0.30,0.55,dot(outward,normalize(cameraPosition.xz)));
    float polar=0.19+0.81*facing;
    float ignite=smoothstep(-0.025,0.095,elapsed);
    float head=exp(-7.8*abs(elapsed-0.08));
    float life=ignite*(0.20+0.80*exp(-0.69*after))*(1.0-smoothstep(4.45,6.0,uAge));
    float shimmer=pow(max(0.0,sin(uAge*(2.4+1.5*seed)+aFoil.w*94.0)),7.0);
    vec3 metal=mix(vec3(1.68,1.16,0.65),vec3(1.34,0.66,0.64),side);
    vTint=mix(metal,mix(vec3(1.68,1.54,1.17),uRibbon,0.16),0.17+0.42*seed+0.18*shimmer);
    vAlpha=life*polar*(0.31+0.33*seed+0.27*shimmer+0.39*head)*uGain;
    vFlare=0.12*head;
    vec4 eye=modelViewMatrix*vec4(p,1.0);
    gl_PointSize=max(1.0,(1.23+1.09*seed+0.78*head+0.37*shimmer)*uDpr*clamp(26.7/-eye.z,0.70,1.35));
    gl_Position=projectionMatrix*eye;
  }
`;

function createFinale(THREE, addPoints, palette) {
  const random=randomGenerator(0xc0a17e), count=HELIX_GRAINS[0];
  const positions=new Float32Array(count*3), foil=new Float32Array(count*4);
  for (let i=0; i<count; i++) {
    positions.set([random(),i%2,random()+random()-1],i*3);
    foil.set([random(),random()+random()-1,random()+random()-1,random()],i*4);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geometry.setAttribute('aFoil',new THREE.BufferAttribute(foil,4));
  geometry.setDrawRange(0,count);
  const uniforms={uAge:{value:0},uRibbon:palette.uTreeRibbon || {value:new THREE.Color(0xffdfb5)}};
  const points=addPoints('Rising double helix of champagne and rose foil',geometry,helixVertex,uniforms,2);
  let start=null, finales=0;
  function launch(clock, restart = false) {
    if (!restart && start !== null && clock - start < FINALE_TIME) return false;
    start = clock;
    finales++;
    uniforms.uAge.value = 0;
    points.visible = true;
    return true;
  }
  function update(clock,quality) {
    const age=start===null ? -1 : clock-start;
    points.visible=age>=0 && age<FINALE_TIME;
    if (!points.visible) return;
    uniforms.uAge.value=age; geometry.setDrawRange(0,HELIX_GRAINS[quality]);
  }
  function inspect(clock) {
    const age=start===null?null:clock-start;
    const active=age!==null && age>=0 && age<FINALE_TIME;
    return {finaleCount:finales,lastFinaleAt:start,finaleActive:active,finaleAge:age,
      finaleDuration:FINALE_TIME,finaleParticles:active?geometry.drawRange.count:0};
  }
  function reset() { start=null; finales=0; points.visible=false; }
  return {launch,update,inspect,reset};
}

const sparkVertex = /* glsl */`
  attribute vec4 aEmber;
  uniform float uClock;
  uniform float uHeld;
  void main() {
    float age=uClock-position.z;
    vec2 uv=position.xy;
    float size;
    if (aEmber.w<0.0) {
      bool core=aEmber.w> -1.5;
      float breathe=0.95+0.05*sin(16.2*uClock);
      size=core ? 4.8 : 17.8;
      vTint=core ? vec3(2.10,1.78,1.34) : vec3(1.72,0.99,0.40);
      vAlpha=uHeld*breathe*(core?1.03:0.68); vFlare=core?0.18:0.92;
    } else {
      float life=1.50+${(SPARK_LIFE-1.5).toFixed(2)}*aEmber.z;
      float elapsed=clamp(age,0.0,life);
      float glide=(1.0-exp(-2.15*elapsed))/2.15;
      uv.x += ((aEmber.x-0.5)*0.093*glide+0.0025*sin(elapsed*3.3+aEmber.w*27.0)*elapsed)/uAspect;
      uv.y += (aEmber.y-0.65)*0.084*glide + (0.016+0.023*aEmber.x)*elapsed*elapsed;
      float cooling=elapsed/life;
      float glint=pow(max(0.0,sin(elapsed*(11.0+5.0*aEmber.z)+aEmber.y*58.0)),5.0);
      size=(1.32+1.21*aEmber.w+0.52*glint)*(1.0-0.22*cooling);
      vTint=mix(vec3(1.94,1.43,0.84),vec3(1.14,0.51,0.31),cooling*(0.63+0.27*aEmber.y));
      vAlpha=step(0.0,age)*(1.0-smoothstep(0.17,1.0,cooling))*(0.53+0.32*glint+0.13*aEmber.z);
      vFlare=0.0;
    }
    gl_PointSize=max(1.0,size*uDpr);
    gl_Position=vec4(uv*vec2(2.0,-2.0)+vec2(-1.0,1.0),0.0,1.0);
  }
`;

function createSparkler(THREE, camera, addPoints) {
  const random=randomGenerator(0x5aa713);
  const positions=new Float32Array((SPARK_CAPACITY+2)*3);
  const embers=new Float32Array((SPARK_CAPACITY+2)*4);
  embers[3]=-1; embers[7]=-2;
  for (let i=2; i<SPARK_CAPACITY+2; i++) {
    for (let j=0; j<4; j++) embers[i*4+j]=random();
  }
  const geometry=new THREE.BufferGeometry();
  const coords=new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position',coords);
  geometry.setAttribute('aEmber',new THREE.BufferAttribute(embers,4));
  geometry.setDrawRange(0,0);
  const uniforms={uClock:{value:0},uHeld:{value:0}};
  const points=addPoints('Hand-drawn sparkler embers',geometry,sparkVertex,uniforms,30,false);
  let x=0, y=0, held=false, quality=0, epoch=null, lastInput=null, lastBirth=-Infinity, lastIdle=-Infinity;
  let cursor=0, used=0, emitted=0, spacingCarry=0, dirtyStart=0, dirtyCount=0, dirtyTip=false;
  const spacing=[0.0039,0.0050,0.0066], idleRate=[37,29,21];
  function grain(px,py,clock) {
    if (!dirtyCount) dirtyStart=cursor;
    const i=(cursor+2)*3;
    positions[i]=px; positions[i+1]=py; positions[i+2]=clock-epoch;
    cursor=(cursor+1)%SPARK_CAPACITY;
    used=Math.min(SPARK_CAPACITY,used+1); dirtyCount=Math.min(SPARK_CAPACITY,dirtyCount+1);
    lastBirth=Math.max(clock,lastBirth); emitted++;
  }
  function spark(px,py,clock) {
    if (!Number.isFinite(px)||!Number.isFinite(py)||!Number.isFinite(clock)) return false;
    px=THREE.MathUtils.clamp(px,0,1); py=THREE.MathUtils.clamp(py,0,1);
    if (!held) {
      if (clock-lastBirth>=SPARK_LIFE) { used=cursor=dirtyCount=0; epoch=clock; }
      held=true; uniforms.uHeld.value=1; spacingCarry=0; lastIdle=clock;
      for (let i=0; i<5; i++) grain(px,py,clock);
    } else {
      const distance=Math.hypot((px-x)*camera.aspect,py-y), dt=Math.max(0,clock-lastInput);
      const step=spacing[quality];
      if (dt>0.25 && distance>0.13) {
        spacingCarry=0; grain(px,py,clock);
      } else if (distance>0) {
        const total=spacingCarry+distance;
        const samples=Math.floor(total/step), count=Math.min(64,samples);
        for (let i=0; i<count; i++) {
          const index=Math.floor((i+0.5)*samples/count);
          const t=Math.min(1,((index+1)*step-spacingCarry)/distance);
          grain(x+(px-x)*t,y+(py-y)*t,clock-dt*(1-t));
        }
        spacingCarry=total-samples*step;
      }
    }
    x=px; y=py; lastInput=clock;
    positions[0]=positions[3]=px; positions[1]=positions[4]=py; dirtyTip=true; points.visible=true;
    return true;
  }
  function endSpark() { held=false; uniforms.uHeld.value=0; spacingCarry=0; }
  function upload() {
    if (!dirtyCount && !dirtyTip) return;
    if (dirtyTip) coords.addUpdateRange(0,6);
    if (dirtyCount) {
      const first=Math.min(dirtyCount,SPARK_CAPACITY-dirtyStart);
      coords.addUpdateRange((dirtyStart+2)*3,first*3);
      if (dirtyCount>first) coords.addUpdateRange(6,(dirtyCount-first)*3);
    }
    coords.needsUpdate=true; dirtyTip=false; dirtyCount=0;
  }
  function update(clock,level) {
    quality=level;
    if (held) {
      const rate=idleRate[quality];
      const elapsed=Math.max(0,clock-lastIdle), steps=Math.floor(elapsed*rate);
      if (steps) {
        const newest=lastIdle+steps/rate;
        for (let i=Math.min(steps,4)-1; i>=0; i--) grain(x,y,newest-i/rate);
        lastIdle=newest;
      }
    }
    points.visible=held || clock-lastBirth<SPARK_LIFE;
    if (!points.visible) return;
    uniforms.uClock.value=clock-epoch;
    geometry.setDrawRange(0,used+2); upload();
  }
  function inspect(clock) {
    let sparkParticles=0;
    for (let slot=2; slot<used+2; slot++) {
      const age=clock-epoch-positions[slot*3+2];
      if (age>=-0.00001 && age<1.5+(SPARK_LIFE-1.5)*embers[slot*4+2]) sparkParticles++;
    }
    return {sparkHeld:held,sparkParticles,sparkCapacity:SPARK_CAPACITY,sparkEmitted:emitted,
      lastSparkAt:lastInput,lastSparkEmissionAt:Number.isFinite(lastBirth)?lastBirth:null,sparkLifetime:SPARK_LIFE};
  }
  function reset() {
    endSpark(); epoch=lastInput=null; lastBirth=lastIdle=-Infinity;
    cursor=used=emitted=dirtyCount=0; dirtyTip=false; points.visible=false; geometry.setDrawRange(0,0);
  }
  return {spark,endSpark,update,inspect,reset};
}

export function createSkyWishes({ THREE, scene, camera, uniforms = {} }) {
  const group = new THREE.Group();
  group.name = 'Sky wishes';
  scene.add(group);
  const shared = { uDpr: { value: 1 }, uGain: { value: 1 }, uAspect: { value: camera.aspect } };
  const qualityGain = [1, 1.13, 1.32];

  function addPoints(name, geometry, vertexShader, local, order = 0, depthTest = true) {
    const material = new THREE.ShaderMaterial({
      uniforms: { ...shared, ...local }, vertexShader: grainHeader + vertexShader, fragmentShader: grainFragment,
      transparent: true, blending: THREE.AdditiveBlending, depthTest, depthWrite: false, toneMapped: false,
    });
    const points = new THREE.Points(geometry, material);
    points.name = name;
    points.visible = false;
    points.frustumCulled = false;
    points.renderOrder = order;
    group.add(points);
    return points;
  }

  const meteors = createMeteors(THREE, camera, addPoints);
  const finale = createFinale(THREE, addPoints, uniforms);
  const flight = createStardustSleigh({ THREE, camera, addPoints, crownShade });
  const sparkler = createSparkler(THREE, camera, addPoints);
  let clock = 0;

  function eventTime(t) {
    if (!Number.isFinite(t)) return clock;
    clock = Math.max(clock, t);
    return t;
  }

  function update(t, quality = 0, dpr = 1) {
    clock = t;
    const level = THREE.MathUtils.clamp(Math.round(quality) || 0, 0, 2);
    shared.uDpr.value = Math.max(0.5, dpr);
    shared.uGain.value = qualityGain[level];
    shared.uAspect.value = camera.aspect;
    meteors.update(t, level);
    flight.update(t, level);
    finale.update(t, level);
    sparkler.update(t, level);
  }

  function reset() {
    clock = 0;
    meteors.reset();
    flight.reset();
    finale.reset();
    sparkler.reset();
  }

  function inspect() {
    return {
      ...meteors.inspect(clock), ...flight.inspect(clock), ...finale.inspect(clock), ...sparkler.inspect(clock),
      drawCalls: group.children.reduce((n, child) => n + Number(child.visible), 0),
    };
  }

  return {
    wish: t => meteors.wish(eventTime(t)),
    sleigh: t => flight.launch(eventTime(t)),
    finale: (t, restart = false) => finale.launch(eventTime(t), restart),
    spark: (x, y, t) => sparkler.spark(x, y, eventTime(t)),
    endSpark: sparkler.endSpark, update, reset, inspect,
  };
}
