import { randomGenerator, TAU } from './choreography.js';

const TRANSIT = 12;
const GRAINS = [6200, 4600, 3100];

// Each entry is a strand through the sculpture. Arc-length weighting preserves the
// silhouette when the renderer samples fewer grains, including the fine antler tines.
function buildSculpture(THREE) {
  const random = randomGenerator(0x51e196);
  const strands = [];
  let length = 0;
  let origin = [0, 0, 0], scale = 1, figure = 0;

  function stroke(coords, light = 1, width = 0.012, density = 1, joint) {
    const vertices = coords.map(([x, y, z]) => new THREE.Vector3(
      origin[0] + x * scale, origin[1] + y * scale, origin[2] + z * scale));
    const curve = new THREE.CatmullRomCurve3(vertices, false, 'centripetal');
    curve.arcLengthDivisions = vertices.length * 7;
    length += curve.getLength() * density;
    strands.push({ curve, light, width: width * scale, end: length, figure, joint: joint && [
      origin[0] + joint[0] * scale, origin[1] + joint[1] * scale, joint[2], joint[3],
    ] });
  }

  // Sweep longitudinal strands over oval cross sections perpendicular to the
  // anatomical centerline. The taper is independent in the profile and depth axes.
  function loft(stations, ribs, light, density, joint) {
    for (let rib = 0; rib < ribs; rib++) {
      const angle = TAU * (rib + 0.12) / ribs;
      const coords = stations.map(([x, y, z, radius, breadth], index) => {
        const prev = stations[Math.max(0, index - 1)];
        const next = stations[Math.min(stations.length - 1, index + 1)];
        const dx = next[0] - prev[0], dy = next[1] - prev[1];
        const normal = radius * Math.cos(angle) / (Math.hypot(dx, dy) || 1);
        return [x - dy * normal, y + dx * normal, z + breadth * Math.sin(angle)];
      });
      const edge = Math.abs(Math.cos(angle));
      stroke(coords, light * (0.42 + 0.58 * edge), 0.008 + 0.009 * (1 - edge),
        density * (0.48 + 0.52 * edge), joint);
    }
  }

  function deer(id, offset, size, phase) {
    figure = id; origin = offset; scale = size;
    loft([[-1.01,0.29,0,0.05,0.055],[-0.85,0.31,0,0.26,0.18],[-0.54,0.34,0,0.36,0.275],
      [-0.14,0.32,0,0.30,0.26],[0.22,0.32,0,0.34,0.28],[0.48,0.38,0,0.40,0.26],
      [0.65,0.54,0,0.28,0.205],[0.73,0.69,0,0.16,0.13]], 11, 0.94, 0.94);
    loft([[0.40,0.43,0,0.21,0.21],[0.60,0.64,0,0.23,0.19],[0.74,0.86,0,0.17,0.135],
      [0.84,1.06,0,0.13,0.118],[0.99,1.14,0,0.13,0.12]], 8, 0.92, 0.8);
    loft([[0.82,1.12,0,0.105,0.105],[0.97,1.17,0,0.156,0.139],[1.12,1.15,0,0.119,0.107],
      [1.27,1.09,0,0.076,0.085],[1.43,1.10,0,0.058,0.064],[1.47,1.12,0,0.022,0.038]], 8, 1.03, 1.03);
    loft([[-0.82,0.48,0,0.07,0.06],[-1.03,0.61,0,0.09,0.07],[-1.18,0.76,-0.02,0.007,0.01]], 5, 0.84, 0.64);

    const limbs = [
      [[0.49,0.32,0.175],[0.49,0.04,0.22],[0.67,-0.27,0.24],[0.84,-0.48,0.25],[1.18,-0.57,0.25],[1.34,-0.55,0.25]],
      [[0.42,0.30,-0.17],[0.49,-0.03,-0.19],[0.81,-0.20,-0.205],[0.95,-0.25,-0.22],[0.82,-0.51,-0.22],[0.72,-0.65,-0.23]],
      [[-0.60,0.32,0.17],[-0.53,0.08,0.22],[-0.55,-0.14,0.24],[-0.92,-0.37,0.235],[-1.11,-0.69,0.245],[-1.21,-0.78,0.255]],
      [[-0.72,0.32,-0.15],[-0.65,0.07,-0.18],[-0.78,-0.13,-0.21],[-1.19,-0.23,-0.22],[-1.46,-0.44,-0.235],[-1.63,-0.44,-0.25]],
    ];
    const radii = [0.155, 0.098, 0.059, 0.042, 0.021, 0.015];
    limbs.forEach((limb, index) => {
      // Alternate extension at the two animals and between paired legs.
      const gait = [limb[0][0], limb[0][1], phase + [0.4, 3.3, 2.5, 5.5][index], 0.175];
      const stations = limb.map(([x, y, z], i) => {
        const shift = id === 2 ? Math.max(0, i - 1) * (index % 2 ? -0.056 : 0.052) : 0;
        return [x + shift, y + shift * 0.35, z, radii[i], radii[i] * 0.81];
      });
      loft(stations, 4, index % 2 ? 0.72 : 1.05, 0.83, gait);
      const [x, y, z] = stations[5];
      stroke([[x-0.03,y+0.016,z],[x+0.016,y-0.033,z+0.01],[x+0.088,y-0.02,z+0.01]], 1.17, 0.014, 1.6, gait);
    });

    for (const side of [-1, 1]) {
      loft([[0.85,1.24,0.065*side,0.025,0.027],[0.75,1.37,0.128*side,0.069,0.046],
        [0.67,1.47,0.17*side,0.008,0.009]], 4, 1.04, 0.88);
      const sweep = side === 1 ? 0 : -0.12;
      const antler = coords => coords.map(([x, y, z]) => [x+sweep*Math.max(0,y-1.23), y, side*z]);
      stroke(antler([[0.94,1.25,0.069],[1.01,1.43,0.115],[0.94,1.60,0.19],[0.73,1.76,0.27],
        [0.48,1.86,0.35],[0.32,2.05,0.39],[0.27,2.17,0.405]]), 1.23, 0.010, 1.8);
      stroke(antler([[1.007,1.43,0.116],[1.15,1.51,0.16],[1.26,1.62,0.195],[1.27,1.73,0.21]]), 1.06, 0.009, 1.3);
      stroke(antler([[0.94,1.60,0.19],[0.99,1.77,0.22],[0.95,1.91,0.245]]), 1.10, 0.008, 1.4);
      stroke(antler([[0.73,1.76,0.27],[0.74,1.92,0.32],[0.68,2.06,0.34]]), 1.18, 0.009, 1.42);
      stroke(antler([[0.48,1.86,0.35],[0.39,1.99,0.47],[0.35,2.09,0.515]]), 1.05, 0.008, 1.25);
      // A long shoulder glint and the V of the collar break up the flank's softer strands.
      stroke([[-0.52,0.57,0.11*side],[-0.13,0.49,0.235*side],[0.23,0.52,0.238*side],[0.48,0.69,0.14*side]], 0.58, 0.018, 0.58);
      stroke([[0.57,0.75,0.10*side],[0.65,0.55,0.244*side],[0.74,0.35,0.14*side],[0.73,0.30,0]], 1.18, 0.009, 1.12);
      stroke([[1.03,1.19,0.125*side],[1.067,1.183,0.13*side]], 1.58, 0.009, 1.9);
    }
  }

  // Side rails, shell, far rail, crosspieces and runner scrolls occupy distinct depths.
  for (const side of [-1, 1]) {
    const rail = (coords, light, density, breadth = 0.33) => stroke(
      coords.map(([x,y,z = breadth]) => [x,y,side*z]), light, 0.010, density);
    rail([[-3.35,0.90],[-3.26,0.99],[-3.12,0.94],[-2.99,0.62],[-2.80,0.37],[-2.42,0.23],
      [-2.00,0.27],[-1.70,0.41],[-1.47,0.65],[-1.35,0.77],[-1.26,0.77]], 1.22, 1.75);
    rail([[-3.33,0.90],[-3.34,0.64],[-3.19,0.26],[-2.93,-0.01],[-2.52,-0.13],[-2.04,-0.105],
      [-1.71,0.065],[-1.47,0.38],[-1.26,0.77]], 1.03, 1.5, 0.27);
    rail([[-3.22,0.64],[-3.04,0.29],[-2.82,0.12],[-2.42,0.025],[-2.00,0.077],[-1.68,0.30],[-1.46,0.56]], 0.67, 0.85);
    rail([[-3.52,-0.39],[-3.61,-0.43],[-3.55,-0.48],[-3.12,-0.52],[-2.54,-0.55],[-1.86,-0.49],
      [-1.40,-0.39],[-1.095,-0.21],[-0.99,0.005],[-1.06,0.135],[-1.185,0.13],[-1.235,0.047]], 1.36, 2.0, 0.36);
    rail([[-3.15,-0.03],[-2.99,-0.22],[-2.94,-0.405],[-3.03,-0.51]], 0.94, 1.15, 0.30);
    rail([[-1.72,0.045],[-1.85,-0.105],[-1.96,-0.32],[-1.89,-0.48]], 1.03, 1.15, 0.30);
    for (let i = 0; i < 5; i++) {
      const x = -2.88 + i * 0.25;
      const arch = 0.10 * (i-2) ** 2;
      rail([[x,0.12+arch*0.42],[x+0.075,0.16+arch*0.36],[x+0.12,0.22+arch*0.46]], 0.62, 0.78, 0.34);
    }
  }
  for (const [x,y,breadth] of [[-3.26,0.98,0.32],[-2.88,0.37,0.32],[-2.49,0.24,0.32],
    [-1.60,0.53,0.32],[-1.29,0.77,0.31],[-1.85,-0.47,0.36],[-3.05,-0.51,0.36]]) {
    stroke([[x,y,-breadth],[x+0.017,y+0.025,0],[x,y,breadth]], 0.77, 0.01, 0.9);
  }
  // Curved seat back, with the interior inlaid behind the nearer gunwale.
  for (const z of [-0.20,-0.065,0.09,0.22]) {
    stroke([[-3.10,0.79,z],[-3.00,0.78,z],[-2.88,0.55,z],[-2.71,0.39,z],[-2.39,0.36,z]], 0.72, 0.015, 0.70);
  }
  figure = 3;
  for (const s of [-1,1]) {
    stroke([[-1.48,0.53,0.275*s],[-1.03,0.43,0.22*s],[-0.38,0.36,0.22*s],
      [0.24,0.45,0.23*s],[0.66,0.55,0.18*s]], 0.82, 0.008, 0.93);
    stroke([[0.68,0.55,0.18*s],[1.26,0.59,0.04+0.14*s],[1.91,0.72,-0.17+0.15*s],
      [2.78,0.90,-0.32+0.12*s]], 0.70, 0.008, 0.86);
  }
  deer(1, [0.035,0.045,0.02], 0.91, 0.35);
  deer(2, [2.20,0.35,-0.34], 0.895, 2.55);

  const count = GRAINS[0];
  const positions = new Float32Array(count*3);
  const facets = new Float32Array(count*4), joints = new Float32Array(count*4);
  const point = new THREE.Vector3();
  for (let i=0; i<count; i++) {
    const seed = random();
    if (i%7 === 3) {
      positions.set([random(),random()*2-1,random()*2-1], i*3);
      facets.set([seed,0.30+0.65*random(),-1,random()], i*4);
      continue;
    }
    const target = ((i*0.61803398875 + 0.21) % 1) * length;
    let lo=0, hi=strands.length-1;
    while (lo<hi) { const mid=(lo+hi)>>>1; if (target < strands[mid].end) hi=mid; else lo=mid+1; }
    const strand = strands[lo];
    strand.curve.getPointAt(random(), point);
    const width = strand.width * (random()<0.12 ? 2.7 : 1);
    point.x += (random()+random()-1)*width;
    point.y += (random()+random()-1)*width;
    point.z += (random()+random()-1)*width;
    point.toArray(positions, i*3);
    facets.set([seed,strand.light,strand.figure,random()], i*4);
    if (strand.joint) joints.set(strand.joint, i*4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geometry.setAttribute('aFacet',new THREE.BufferAttribute(facets,4));
  geometry.setAttribute('aJoint',new THREE.BufferAttribute(joints,4));
  return geometry;
}

const flightVertex = /* glsl */`
  attribute vec4 aFacet;
  attribute vec4 aJoint;
  uniform float uAge;
  uniform float uFade;
  void main() {
    vec3 p = position;
    float seed = aFacet.x;
    float glint = pow(max(0.0,sin(uAge*(1.6+seed*1.9)+aFacet.w*79.0)),9.0);
    float size;
    vFlare = 0.0;
    if (aFacet.z < -0.5) {
      float drift = fract(position.x + uAge*0.31);
      float spread = 0.052 + drift*(0.20+0.25*drift);
      float twist = drift*7.3 - uAge*0.18;
      p = vec3(-3.13-drift*4.1, -0.38+0.10*sin(twist)-0.17*drift, 0.0);
      p.yz += spread * (vec2(position.y,position.z)+0.31*vec2(sin(twist),cos(twist)));
      size = 1.1 + 0.95*aFacet.w + 0.60*glint;
      vTint = mix(vec3(1.10,0.56,0.28),vec3(1.38,1.16,0.86),seed);
      vAlpha = smoothstep(0.0,0.085,drift)*pow(1.0-drift,1.35)*aFacet.y*(0.22+0.24*glint);
    } else {
      if (aFacet.z > 0.5 && aFacet.z < 2.5) {
        float beat = uAge*2.72 + aFacet.z*2.21;
        float angle = sin(uAge*2.72+aJoint.z)*aJoint.w;
        vec2 leg = p.xy-aJoint.xy;
        p.xy = aJoint.xy + vec2(cos(angle)*leg.x-sin(angle)*leg.y,sin(angle)*leg.x+cos(angle)*leg.y);
        p.y += 0.059*sin(beat) + 0.012*sin(2.0*beat);
        p.x += 0.033*cos(beat);
      } else if (aFacet.z > 2.5) {
        p.y += 0.034*sin(uAge*2.72+p.x*1.35)*smoothstep(-1.48,0.72,p.x);
      }
      float nearSide = smoothstep(-0.66,0.30,p.z);
      size = 1.13 + 0.64*seed + 0.39*glint;
      vTint = mix(vec3(1.22,0.76,0.42),vec3(1.70,1.42,1.01),0.26+0.55*seed+0.16*glint);
      vAlpha = aFacet.y*(0.20+0.24*nearSide)*(0.78+0.28*aFacet.w+0.27*glint);
    }
    vec3 world = (modelMatrix*vec4(p,1.0)).xyz;
    vAlpha *= uFade*uGain*crownTransmission(world);
    gl_PointSize = max(1.0,size*uDpr);
    gl_Position = projectionMatrix*viewMatrix*vec4(world,1.0);
  }
`;

export function createStardustSleigh({ THREE, camera, addPoints, crownShade }) {
  const geometry = buildSculpture(THREE);
  const uniforms = { uAge:{value:0}, uFade:{value:0} };
  const points = addPoints('Champagne reindeer and repoussé sleigh', geometry, crownShade+flightVertex, uniforms);
  const horizon = new THREE.Matrix4();
  let start = null, flights = 0;
  function launch(clock) {
    if (start !== null && clock-start < TRANSIT) return false;
    start = clock; flights++;
    camera.updateWorldMatrix(true,false);
    horizon.copy(camera.matrixWorld);
    points.visible = true;
    return true;
  }
  function update(clock, quality) {
    const age = start === null ? -1 : clock-start;
    points.visible = age>=0 && age<TRANSIT;
    if (!points.visible) return;
    const t = age/TRANSIT;
    const {smoothstep} = THREE.MathUtils;
    const arch = Math.sin(Math.PI*t);
    const portrait = 1-smoothstep(camera.aspect,0.65,1.25);
    const perUnit = Math.min(0.033,0.056*camera.aspect);
    const pad = 0.07 + 3.1*perUnit/camera.aspect;
    const x = -pad + (1+2*pad)*t;
    const y = 0.359+0.036*portrait - 0.044*arch + 0.008*Math.sin(TAU*t);
    const depth = 91-4.2*arch + 1.8*Math.sin(TAU*t);
    const lens = camera.projectionMatrix.elements;
    points.position.set((2*x-1)*depth/lens[0],(1-2*y)*depth/lens[5],-depth).applyMatrix4(horizon);
    // Keep the figures in the landscape's world axes as the viewer orbits them.
    points.rotation.set(0.045+0.014*Math.cos(TAU*t),-0.26+0.11*Math.sin(TAU*t),0.055-0.12*t);
    points.scale.setScalar(2*depth/lens[5]*perUnit);
    uniforms.uAge.value = age;
    uniforms.uFade.value = smoothstep(age,0,0.95)*(1-smoothstep(age,TRANSIT-1.15,TRANSIT));
    geometry.setDrawRange(0,GRAINS[quality]);
  }
  function reset() { start=null; flights=0; points.visible=false; }
  function inspect(clock) {
    const age=start===null?null:clock-start;
    const active=age!==null && age>=0 && age<TRANSIT;
    return {sleighCount:flights,lastSleighAt:start,sleighActive:active,sleighAge:age,sleighDuration:TRANSIT,
      sleighParticles:active?geometry.drawRange.count:0};
  }
  geometry.setDrawRange(0,GRAINS[0]);
  return {launch,update,inspect,reset};
}
