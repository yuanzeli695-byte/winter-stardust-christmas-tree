import { randomGenerator } from './choreography.js';
import { frostedWoodsHeight, snowValleyHeight } from './snow-valley.js';
import { createWinterLanterns } from './winter-lanterns.js';
import { createFirSprays } from './rime-needles.js';

const lakeLevel = -0.069;
const tau = 2 * Math.PI;

// World-space paths fan away from the clearing. The distant, shorter crowns close
// the wood behind the tree while the two foreground groves stand at its flanks.
const groves = [
  [-32,-43,7.7,5], [-22,-42,8.0,4], [-11,-44,5.0,3], [-1,-46,4.5,3], [9,-44,4.4,3], [25,-42,7.5,4], [36,-42,8.8,5],
  [-24,-29,8.1,4], [-15,-28,7.4,4], [-7,-30,4.8,3], [7,-29,4.3,2], [15,-31,5.0,3], [29,-30,7.9,4],
  [-22,-18,8.3,3], [-13.3,-17.5,7.9,3], [-8.9,-17,5.2,2], [7.8,-18.5,5.3,2], [17.8,-21,7.5,3],
  [-16.5,-8,8.3,2], [-11.7,-7.5,6.7,2], [10.3,-8.3,4.3,2], [16.9,-9.5,8.0,3], [-13.7,-2.4,8.6,2], [15.1,-3.7,8.4,2],
];

const focusGLSL = /* glsl */`
  uniform vec2 uCrownScreen;
  uniform vec4 uWoodsLandmarks, uCodeBounds;
  uniform float uCodeWeight, uSkyAspect;
  vec2 topScreen(vec4 clip) { return 0.5 + clip.xy / max(0.01,clip.w) * vec2(0.5,-0.5); }
  float clearings(vec2 screen) {
    vec2 fit = vec2(uSkyAspect, 1.0);
    float moon = length((screen - uWoodsLandmarks.xy) * fit);
    float house = length((screen - uWoodsLandmarks.zw) * fit);
    float crown = length((screen - uCrownScreen) * fit);
    vec2 margin = max(max(uCodeBounds.xy - screen, screen - uCodeBounds.zw), vec2(0.0));
    float editor = (1.0 - smoothstep(0.0, 0.075, length(margin * fit))) * uCodeWeight;
    return smoothstep(0.019, 0.056, moon) * smoothstep(0.023, 0.061, house)
      * (0.46 + 0.54 * smoothstep(0.025, 0.10, crown)) * (1.0 - 0.61 * editor);
  }
`;

const woodVertex = /* glsl */`
  uniform vec3 uSceneWeights;
  uniform float uPixelHeight, uFogDensity;
  attribute vec3 aTangent;
  attribute vec4 aBark;
  attribute vec2 aGround;
  varying vec4 vStem;
  varying vec3 vWood;
  varying vec2 vBark;
  ${focusGLSL}
  void main() {
    vec3 p = position;
    p.y += dot(aGround, uSceneWeights.xy);
    vec4 eye = modelViewMatrix * vec4(p, 1.0);
    vec3 t = mat3(modelViewMatrix) * aTangent;
    vec2 axis = t.xy * (-eye.z) + eye.xy * t.z;
    vec2 side = vec2(-axis.y,axis.x) * inversesqrt(max(0.00001,dot(axis,axis)));
    float pixel = max(0.0001, -2.0 * eye.z / (uPixelHeight * projectionMatrix[1][1]));
    float radius = aBark.y;
    eye.xy += side * aBark.x * (radius + pixel * 0.58);
    vec4 clip = projectionMatrix * eye;
    float air = exp(-uFogDensity * max(0.0, -eye.z) * 0.93);
    vStem = vec4(aBark.x,radius / (radius + pixel * 0.58),aBark.z,clamp(radius / (0.63 * pixel),0.0,1.0));
    vWood = vec3(air,clearings(topScreen(clip)) * uSceneWeights.z,aBark.w);
    vBark = p.xy;
    gl_Position = clip;
  }
`;
const woodFragment = /* glsl */`
  uniform vec3 uFogColor, uAuroraBase, uAuroraMid;
  uniform float uAurora, uFestival;
  varying vec4 vStem;
  varying vec3 vWood;
  varying vec2 vBark;
  void main() {
    float feather = max(0.055, fwidth(vStem.x) * 0.65);
    float cover = (1.0 - smoothstep(vStem.y-feather,vStem.y+feather,abs(vStem.x))) * vStem.w * vWood.y;
    if (cover < 0.007) discard;
    float stripe = sin(vBark.y * 24.6 + sin(vBark.x * 18.1 + vWood.z * 8.0) + 1.76 * sin(vBark.y * 7.9));
    float bark = 1.0 - 0.45 * smoothstep(0.69,0.99,stripe) * (1.0 - vStem.z);
    float silver = vStem.z * (0.71 + 0.29 * smoothstep(-0.55,0.72,vStem.x));
    vec3 wood = vec3(0.021,0.029,0.040) * bark + vec3(0.024,0.035,0.049) * (0.52 + 0.48 * vWood.z);
    wood += silver * vec3(0.161,0.201,0.243) * (0.74 + 0.26 * vWood.z) * bark;
    vec3 polar = mix(mix(uAuroraBase,uAuroraMid,0.41),vec3(0.99,0.38,0.39),uFestival);
    wood += polar * (0.018 * silver * uAurora);
    wood = mix(uFogColor + vec3(0.004,0.008,0.013),wood,vWood.x);
    gl_FragColor = vec4(wood,cover * 0.94);
  }
`;

// Sweep a real three-dimensional branching skeleton. The ribbon normals face the
// lens only across each twig's diameter; joints, bends and occlusion are in 3D.
function makeRime(THREE, uniforms) {
  const rng = randomGenerator(0x4b35a8);
  const sprays = createFirSprays(THREE,uniforms,focusGLSL);
  const positions = [], tangents = [], bark = [], bases = [], indices = [];
  let groundX = 0, groundY = 0, strokes = 0;
  const layers = { foreground: 0, middle: 0, distant: 0 };
  function stroke(path, rootWidth, endWidth, glaze, seed) {
    strokes++;
    const first = positions.length / 3;
    for (let i=0; i<path.length; i++) {
      const t = i / (path.length-1), p = path[i];
      const before = path[Math.max(0,i-1)], after = path[Math.min(path.length-1,i+1)];
      const dx = after[0]-before[0], dy = after[1]-before[1], dz = after[2]-before[2];
      const radius = rootWidth * (1-t) + endWidth * t;
      const frost = Math.min(1,glaze + 0.19 * t);
      for (const side of [-1,1]) {
        positions.push(...p); tangents.push(dx,dy,dz); bases.push(groundX,groundY);
        bark.push(side,radius,frost,seed);
      }
      if (i) { const k=first+2*i; indices.push(k-2,k-1,k,k,k-1,k+1); }
    }
  }
  function limb(root, angle, length, rise, curl, arch, radius, glaze, segments) {
    const path=[], seed=rng(), drift=(rng()-0.48)*0.12;
    for (let i=0;i<=segments;i++) {
      const t=i/segments, arc=angle+curl*t+drift*Math.sin(Math.PI*t);
      const reach=length*t;
      path.push([root[0]+Math.cos(arc)*reach, root[1]+length*(rise*t+arch*t*(1-t)), root[2]+Math.sin(arc)*reach]);
    }
    stroke(path,radius,Math.max(0.0038,radius*0.16),glaze,seed);
    return path;
  }
  function tree(x,z,h,far) {
    const floor = frostedWoodsHeight(x,z), y = floor-0.047;
    groundX = snowValleyHeight(x,z)-floor;
    groundY = lakeLevel-floor;
    const leanX=(rng()-0.48)*h*0.10, leanZ=(rng()-0.5)*h*0.085;
    const phase=rng()*tau, seed=rng(), sweep=(rng()-0.5)*h*0.037;
    const radius=h*(0.0104+0.0044*rng()), trunk=[];
    function knot(t) {
      return [x+leanX*t*t+sweep*Math.sin(t*Math.PI*1.7)*t,
        y+h*t,z+leanZ*t*t+0.019*h*Math.sin(t*5.4+phase)*t];
    }
    for(let i=0;i<=10;i++) trunk.push(knot(i/10));
    stroke(trunk,radius,0.004,0.12+0.11*seed,seed);
    const skirt=0.13+0.085*rng(), spread=0.236+0.098*rng();
    const tiers=far?7+Math.floor(2*rng()):9+Math.floor(3*rng());
    // Alternate naturally spaced whorls. Lower boughs reach outward before snow
    // load bends their tips below the attachment; the upper tiers taper to a leader.
    for(let tier=0;tier<tiers;tier++) {
      const fraction=(tier+0.20+0.38*rng())/tiers;
      const u=skirt+(0.977-skirt)*fraction;
      const tierRadius=h*spread*(1-fraction)**0.81*(0.91+0.16*rng());
      const multitude=4+Math.floor(2.7*rng())-Number(tier>tiers-3);
      const wheel=phase+tier*2.39996+(rng()-0.5)*0.57;
      for(let bough=0;bough<multitude;bough++) {
        const az=wheel+tau*bough/multitude+(rng()-0.5)*0.35;
        const length=tierRadius*(0.77+0.39*rng());
        const load=0.115+0.184*rng()-0.09*fraction;
        const root=knot(u+(rng()-0.5)*0.021);
        const primary=limb(root,az,length,-load,(rng()-0.5)*0.24,0.32+0.18*rng(),
          radius*(0.20+0.24*(1-fraction)),0.35+0.27*seed,5);
        const ranks=far?3:4;
        for(let j=0;j<ranks;j++) {
          const at=j+1, origin=primary[at], t=at/5;
          for(const hand of [-1,1]) {
            const heading=az+hand*(0.67+0.45*rng());
            const reach=length*(0.12+0.245*(1-t))*(0.83+0.29*rng())+0.028*h;
            const tip=[origin[0]+Math.cos(heading)*reach,origin[1]-reach*(0.14+0.25*rng()),origin[2]+Math.sin(heading)*reach];
            const ice=0.62+0.35*rng()+0.04*fraction;
            sprays.add(origin,tip,reach*(0.24+0.09*rng()),ice,Math.floor(8*rng()),groundX,groundY);
            // A few smaller paired shoots feather the gaps between neighbouring fans.
            if(!far && j<2) {
              const bud=[0.45*origin[0]+0.55*tip[0],0.45*origin[1]+0.55*tip[1],0.45*origin[2]+0.55*tip[2]];
              const secondary=heading+hand*(0.48+0.40*rng()), q=reach*(0.39+0.20*rng());
              const end=[bud[0]+q*Math.cos(secondary),bud[1]-q*(0.20+0.31*rng()),bud[2]+q*Math.sin(secondary)];
              sprays.add(bud,end,0.26*q,ice*0.98,Math.floor(8*rng()),groundX,groundY);
            }
          }
        }
        sprays.add(primary[4],primary[5],length*0.057,0.78+0.19*rng(),Math.floor(8*rng()),groundX,groundY);
      }
    }
    const leader=knot(1), top=knot(0.95);
    sprays.add(top,leader,0.018*h,0.91,Math.floor(8*rng()),groundX,groundY);
  }
  for(const [cx,cz,height,count] of groves) {
    const layer=cz<-35?'distant':cz<-14?'middle':'foreground';
    layers[layer]+=count;
    for(let i=0;i<count;i++) {
      const x=cx+(i===0?0:(rng()-0.5)*(cz<-23?6.4:4.1));
      const z=cz+(i===0?0:(rng()-0.5)*4.3);
      tree(x,z,height*(i===0?1:0.56+0.43*rng()),cz<-35);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('aTangent',new THREE.Float32BufferAttribute(tangents,3));
  geometry.setAttribute('aBark',new THREE.Float32BufferAttribute(bark,4));
  geometry.setAttribute('aGround',new THREE.Float32BufferAttribute(bases,2));
  geometry.setIndex(indices);
  const mesh=new THREE.Mesh(geometry,new THREE.ShaderMaterial({uniforms,vertexShader:woodVertex,fragmentShader:woodFragment,
    side:THREE.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,toneMapped:false}));
  mesh.name='Whorled silver firs with drooping boughs';
  mesh.userData.treeLayers=layers;
  mesh.userData.strokes=strokes;
  mesh.renderOrder=-4;
  return {wood:mesh,needles:sprays.finish()};
}

const mistVertex = /* glsl */`
  uniform vec3 uSceneWeights;
  attribute vec3 aMist;
  varying vec2 vVeil;
  varying vec3 vAir;
  ${focusGLSL}
  void main() {
    vec4 clip = projectionMatrix * modelViewMatrix * vec4(position,1.0);
    vVeil = uv;
    float weight = mix(uSceneWeights.y,uSceneWeights.z,aMist.x);
    vAir = vec3(aMist.x,aMist.y,weight * aMist.z * clearings(topScreen(clip)));
    gl_Position = clip;
  }
`;
const mistFragment = /* glsl */`
  uniform sampler2D uRockNoise;
  uniform float uTime, uAurora;
  uniform vec3 uAuroraMid;
  varying vec2 vVeil;
  varying vec3 vAir;
  void main() {
    vec2 uv = vVeil;
    vec2 world = mix(uv * vec2(1.21,0.26),uv*vec2(0.38,0.52),vAir.x) + vAir.y * vec2(0.33,0.67);
    vec2 drift = mix(vec2(-0.010,-0.0009),vec2(0.0014,-0.014),vAir.x) * uTime;
    vec2 grain = texture2D(uRockNoise,world+drift).rg;
    float curl = texture2D(uRockNoise,world*2.71+drift*1.63+grain.yx*0.22).b;
    float centre = mix(0.44+(grain.y-0.5)*0.35,0.50+(grain.y-0.5)*0.23,vAir.x);
    float across = mix(uv.y,uv.x,vAir.x)-centre;
    float width = mix(0.21+0.12*grain.x,0.16+0.22*uv.y,vAir.x);
    float body = exp(-across*across/(width*width)) * smoothstep(0.27,0.73,grain.x*0.68+curl*0.32);
    vec2 edge = smoothstep(vec2(0.0),vec2(0.18,0.13),uv)*(1.0-smoothstep(vec2(0.76,0.66),vec2(1.0),uv));
    float alpha = vAir.z * body * edge.x * edge.y;
    if (alpha < 0.0015) discard;
    vec3 colour = mix(vec3(0.115,0.152,0.180),vec3(0.139,0.183,0.221),vAir.x) + 0.008*uAurora*uAuroraMid;
    gl_FragColor = vec4(colour,alpha);
  }
`;

function makeMist(THREE, uniforms) {
  const pos=[],uv=[],mist=[],idx=[];
  // centre x/z, base, width, rise, horizontal lean, wood/lake, opacity.
  const banks=[[-21,-45,0.18,47,1.65,1,0,0.26],[16,-54,0.26,49,1.47,-2,0,0.23],[-7,-29,0.04,26,1.05,-1,0,0.18],
    [18,-28,0.10,23,1.31,1.8,0,0.18],[-20,-15,0.02,19,0.73,1,0,0.13],
    [-15.8,-23,0.1,3.3,8.8,-1.9,1,0.13],[-9.1,-29,0.2,2.0,6.7,-1.1,1,0.15],
    [8.4,-24,0.2,2.5,6.2,-0.9,1,0.14],[18.0,-27,0.2,3.2,8.4,-1.55,1,0.15]];
  for(const [x,z,bottom,width,h,lean,wood,opacity] of banks) {
    const start=pos.length/3, y=bottom+(wood?frostedWoodsHeight(x,z):lakeLevel);
    // Several stations let the physical optical column broaden and bend with height.
    for(let i=0;i<=5;i++) {
      const t=i/5, w=width*(wood?0.65+0.60*t:1);
      const cx=x+lean*t*(0.72+0.28*t);
      pos.push(cx-w/2,y+t*h,z-0.4*t,cx+w/2,y+t*h,z-0.4*t);
      uv.push(0,t,1,t); mist.push(wood,0.064*x,opacity,wood,0.064*x,opacity);
      if(i) {const k=start+2*i;idx.push(k-2,k-1,k,k,k-1,k+1);}
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('aMist',new THREE.Float32BufferAttribute(mist,3));
  geometry.setIndex(idx);
  const mesh=new THREE.Mesh(geometry,new THREE.ShaderMaterial({uniforms,vertexShader:mistVertex,fragmentShader:mistFragment,
    transparent:true,depthWrite:false,toneMapped:false}));
  mesh.name='Silver lake fog and rising light in the grove';mesh.renderOrder=-5;
  mesh.userData.stations=banks.map(([x,z,bottom,,h,,wood])=>({x,z,y:bottom+(wood?frostedWoodsHeight(x,z):lakeLevel)+h*0.38,wood}));
  return mesh;
}

const fireflyVertex = /* glsl */`
  uniform float uTime, uPixelHeight;
  uniform vec3 uSceneWeights;
  attribute vec4 aFly;
  attribute vec2 aGround;
  varying vec2 vFire;
  ${focusGLSL}
  void main() {
    vec3 p=position;
    p.y+=dot(aGround,uSceneWeights.xy);
    float clock=uTime*(0.26+0.18*aFly.y)+6.283185*aFly.x;
    p+=vec3(0.50*sin(clock)+0.14*sin(2.9*clock),0.33*sin(0.77*clock+5.7*aFly.z),0.39*cos(1.14*clock));
    vec4 eye=modelViewMatrix*vec4(p,1.0);
    vec4 clip=projectionMatrix*eye;
    float pulse=smoothstep(-0.76,0.72,sin(clock*1.32+5.8*aFly.w));
    float distanceFade=1.0-0.47*smoothstep(30.0,72.0,-eye.z);
    vFire=vec2((0.10+0.80*pulse*pulse)*uSceneWeights.z*clearings(topScreen(clip))*distanceFade,aFly.y);
    gl_PointSize=clamp((0.125+0.115*aFly.z)*uPixelHeight*projectionMatrix[1][1]/max(0.01,-2.0*eye.z),1.5,13.0);
    gl_Position=clip;
  }
`;
const fireflyFragment = /* glsl */`
  varying vec2 vFire;
  void main() {
    vec2 p=gl_PointCoord*2.0-1.0;
    float r2=dot(p,p);
    float glow=exp(-3.9*r2)*0.25+exp(-23.0*r2)*0.85;
    vec3 gold=mix(vec3(1.0,0.41,0.073),vec3(1.12,0.71,0.27),vFire.y);
    gl_FragColor=vec4(gold,vFire.x*glow*(1.0-smoothstep(0.58,1.0,r2)));
  }
`;
function makeFireflies(THREE, uniforms) {
  const rng=randomGenerator(0xf10c8), pos=[], flies=[],bases=[];
  for(let i=0;i<43;i++) {
    const [cx,cz,h]=groves[Math.floor(rng()*groves.length)];
    const low=i%10===0;
    const angle=rng()*tau,reach=h*(0.15+0.17*rng());
    const x=cx+reach*Math.cos(angle),z=cz+reach*Math.sin(angle);
    const y=frostedWoodsHeight(x,z);
    pos.push(x,y+(low?0.54+0.71*rng():h*(0.49+0.36*rng())),z);
    bases.push(snowValleyHeight(x,z)-y,lakeLevel-y); flies.push(rng(),rng(),rng(),rng());
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('aFly',new THREE.Float32BufferAttribute(flies,4));
  geometry.setAttribute('aGround',new THREE.Float32BufferAttribute(bases,2));
  const swarm=new THREE.Points(geometry,new THREE.ShaderMaterial({uniforms,vertexShader:fireflyVertex,fragmentShader:fireflyFragment,
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));
  swarm.name='Slow golden fireflies along the silver fir crowns';swarm.renderOrder=0;
  return swarm;
}

export function createFrostedWoods(THREE, scene, uniforms) {
  const {wood:rime,needles}=makeRime(THREE,uniforms);
  const veil=makeMist(THREE,uniforms), fireflies=makeFireflies(THREE,uniforms);
  const geometry=[rime,needles,veil,fireflies];
  for(const mesh of geometry) {
    mesh.frustumCulled=false;
    mesh.userData.warm=false;
    mesh.onAfterRender=()=>{mesh.userData.warm=true;};
  }
  scene.add(rime,needles,veil,fireflies);
  const garden=[[-9.35,-4.6,1.02,-0.24],[-8.4,-17.9,0.80,0.32],[-5.0,-27.3,0.73,0.18],[7.1,-13.8,0.89,-0.12],[11.2,-5.8,1.01,0.42]];
  const lamps=garden.map(([x,z,scale,yaw])=>({x,z,scale,yaw,y:frostedWoodsHeight(x,z)}));
  const soil=lamps.map(({x,y,z})=>[snowValleyHeight(x,z),y]);
  const lanterns=createWinterLanterns({THREE,scene,uniforms,placements:lamps,weight:'z',groundPools:true});
  let lastX=NaN,lastY=NaN;
  function update() {
    const {x,y,z}=uniforms.uSceneWeights.value;
    // Submit zero-count buffers once at startup; the shared renderer.compile also
    // compiles their programs. A first scene switch then only changes existing data.
    for(const mesh of geometry) {
      const active=(mesh===veil?y+z:z)>0.00005;
      mesh.visible=active || !mesh.userData.warm;
      mesh.geometry.setDrawRange(0,active?Infinity:0);
    }
    const moved=x!==lastX || y!==lastY;
    if(moved) {
      for(let i=0;i<lamps.length;i++) lamps[i].y=x*soil[i][0]+y*lakeLevel+z*soil[i][1];
      lastX=x;lastY=y;
    }
    if(moved || z>0) lanterns.update(lamps);
  }
  function inspect(place) {
    const {foreground,middle,distant}=rime.userData.treeLayers;
    const stations=veil.userData.stations;
    return {
      trees:foreground+middle+distant, species:'silver fir', firSprays:needles.userData.sprays, treeLayers:{foreground,middle,distant}, rimeStrokes:rime.userData.strokes,
      treeSamples:[[-11.7,-7.5,6.7],[7.8,-18.5,5.3],[-11,-44,5.0]].map(([x,z,h])=>place(x,frostedWoodsHeight(x,z)+0.67*h,z)),
      lanterns:lamps.map(({x,y,z})=>place(x,y,z)),
      woodlandShafts:stations.filter(p=>p.wood).map(p=>place(p.x,p.y,p.z)),
      lakeFog:stations.filter(p=>!p.wood).map(p=>place(p.x,p.y,p.z)),
      fireflies:fireflies.geometry.attributes.position.count, canopyFireflies:38, nearGroundFireflies:5,
    };
  }
  return {update,inspect};
}
