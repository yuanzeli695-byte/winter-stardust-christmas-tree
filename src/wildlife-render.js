import { anatomy, bones, createWildlifeAnatomy } from './wildlife-anatomy.js';
import { antlerGlowGLSL } from './wildlife-gestures.js';
import { clamp, smooth } from './wildlife-routes.js';

export function wildlifeLighting(THREE, uniforms) {
  return {
    uSceneWeights: uniforms.uSceneWeights ?? { value: new THREE.Vector3(1, 0, 0) },
    uFogColor: uniforms.uFogColor ?? { value: new THREE.Color('#172133') },
    uFogDensity: uniforms.uFogDensity ?? { value: 0.0145 },
    uAuroraBase: uniforms.uAuroraBase ?? { value: new THREE.Color('#368c8e') },
    uMoonDirection: uniforms.uMoonDirection ?? { value: new THREE.Vector3(0.21, 0.25, -0.945).normalize() },
    uAurora: uniforms.uAurora ?? { value: 0.82 },
  };
}

const coatVertex = /* glsl */`
  uniform mat4 uPose[POSE_COUNT];
  attribute vec2 aAnimal;
  attribute vec3 aCoat, aRig;
  varying vec3 vCoat, vNormal, vPlace, vWorld;
  varying vec3 vAir;
  #ifdef ANTLER_CUE
    attribute float aAntler;
    attribute vec2 aReaction;
    varying vec2 vReaction;
  #endif
  void main() {
    #ifdef ANTLER_CUE
      vReaction = vec2(aAntler * aReaction.x, aReaction.y);
    #endif
    int base = gl_InstanceID * BONE_COUNT;
    mat4 skin = uPose[base + int(aRig.x)];
    if (aRig.z > 0.0) skin += (uPose[base + int(aRig.y)] - skin) * aRig.z;
    vec4 body = skin * vec4(position, 1.0);
    vec4 world = modelMatrix * instanceMatrix * body;
    vec4 eye = viewMatrix * world;
    vWorld = world.xyz;
    vNormal = mat3(modelMatrix * instanceMatrix) * mat3(skin) * normal;
    vPlace = position + vec3(aRig.x * 0.817, aRig.x * 0.369, aRig.x * 0.271);
    vCoat = aCoat;
    vAir = vec3(-eye.z, aAnimal.x, aAnimal.y);
    gl_Position = projectionMatrix * eye;
  }
`;

const coatFragment = /* glsl */`
  uniform vec3 uSceneWeights, uFogColor, uAuroraBase, uMoonDirection;
  uniform float uFogDensity, uAurora;
  varying vec3 vCoat, vNormal, vPlace, vWorld;
  varying vec3 vAir;
  #ifdef ANTLER_CUE
    varying vec2 vReaction;
    ${antlerGlowGLSL}
  #endif

  float lantern(vec3 p, vec3 n, vec3 source) {
    vec3 l = source - p;
    float r2 = dot(l, l);
    return (1.0 - smoothstep(0.5, 5.7, r2)) * (0.18 + 0.82 * max(0.0, dot(n, normalize(l))));
  }

  void main() {
    float cover = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (cover >= vAir.y) discard;
    vec3 n = normalize(vNormal);
    vec3 view = normalize(cameraPosition - vWorld);
    vec3 moon = normalize(uMoonDirection + vec3(0.21, 0.25, -0.945) * (1.0 - step(0.01, length(uMoonDirection))));
    float top = max(0.0, n.y);
    float lunar = smoothstep(-0.32, 0.90, dot(n, moon));
    float fill = 0.285 + 0.195 * top + 0.185 * lunar;
    float facing = clamp(dot(n, view), 0.0, 1.0);
    float edge = (1.0 - facing) * (1.0 - facing);

    // The coarse band survives at a distance. The finest coat breaks up only
    // while its period is larger than a pixel.
    vec3 p = vPlace;
    float nap = p.z * 109.0 + p.y * 72.0 + 2.1 * sin(p.x * 24.0 + p.y * 6.0);
    float strands = sin(nap + 1.3 * sin(p.z * 71.0 - p.x * 19.0));
    float detail = (1.0 - smoothstep(1.0, 3.5, fwidth(nap))) * strands;
    float tuft = sin(p.y * 18.0 + 0.84 * sin(p.x * 11.0 + p.z * 8.0));
    vec3 coat = vCoat * vec3(vAir.z, 0.95 + 0.05 * vAir.z, 1.024 - 0.024 * vAir.z);
    vec3 light = coat * (fill + 0.028 * tuft + 0.035 * detail) * vec3(0.90, 0.99, 1.105);
    light += vec3(0.010, 0.015, 0.022) * (0.35 + 0.65 * max(0.0, -n.y));
    light += vec3(0.075, 0.099, 0.125) * edge * (0.16 + 0.84 * lunar) * (0.19 + 0.81 * top) * (0.92 + 0.08 * tuft);
    light += uAuroraBase * uAurora * (0.029 * top + 0.025 * edge * max(0.0, n.y + 0.22));
    float warmth = lantern(vWorld, n, vec3(13.015, 1.41, -7.972));
    warmth += 0.71 * lantern(vWorld, n, vec3(16.77, 1.63, -17.68));
    light += uSceneWeights.x * warmth * vec3(0.084, 0.034, 0.009) * (coat * 1.6 + 0.32);

    #ifdef ANTLER_CUE
      if (vReaction.x > 0.0) light += antlerGlow(edge, p - vec3(0.817, 0.369, 0.271), vReaction);
    #endif
    float optical = uFogDensity * vAir.x;
    float air = exp(-optical * optical * 0.84) * mix(0.45, 1.0, smoothstep(0.0, 0.91, vAir.y));
    gl_FragColor = vec4(mix(uFogColor + vec3(0.004, 0.007, 0.011), light, air), 1.0);
  }
`;

export function makeWildlifeBatch(THREE, group, herd, lighting) {
  const geometry = createWildlifeAnatomy(THREE, herd.kind);
  const attributes = new THREE.InstancedBufferAttribute(new Float32Array(herd.animals.length * 2), 2).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aAnimal', attributes);
  const pose = new Float32Array(herd.animals.length * bones.count * 16);
  const defines = { BONE_COUNT: bones.count, POSE_COUNT: herd.animals.length * bones.count };
  let reaction;
  if (herd.kind === 'reindeer') {
    const paint = geometry.attributes.aCoat, rig = geometry.attributes.aRig, mask = new Float32Array(paint.count);
    for (let i = 0; i < paint.count; i++) {
      // The sculpt assigns this flat pigment only to antler beams and tines.
      mask[i] = Number(rig.getX(i) === bones.head && Math.abs(paint.getX(i) - 0.201) < 0.000001
        && Math.abs(paint.getY(i) - 0.182) < 0.000001 && Math.abs(paint.getZ(i) - 0.154) < 0.000001);
    }
    reaction = new THREE.InstancedBufferAttribute(new Float32Array(herd.animals.length * 2), 2).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aAntler', new THREE.BufferAttribute(mask, 1));
    geometry.setAttribute('aReaction', reaction);
    defines.ANTLER_CUE = 1;
  }
  const material = new THREE.ShaderMaterial({
    defines, uniforms: { ...lighting, uPose: { value: pose } },
    vertexShader: coatVertex, fragmentShader: coatFragment, toneMapped: false,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, herd.animals.length);
  mesh.name = `Wildlife · ${herd.key}`;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.visible = false;
  group.add(mesh);
  return { mesh, pose, attributes, reaction };
}

const shadowVertex = /* glsl */`
  attribute float aOpacity;
  varying vec2 vDisc;
  varying vec2 vShadow;
  void main() {
    vec4 eye = modelViewMatrix * vec4(position, 1.0);
    vDisc = uv;
    vShadow = vec2(aOpacity, -eye.z);
    gl_Position = projectionMatrix * eye;
  }
`;

const shadowFragment = /* glsl */`
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  varying vec2 vDisc;
  varying vec2 vShadow;
  void main() {
    float r2 = dot(vDisc, vDisc);
    float black = exp(-3.5 * r2) * (1.0 - smoothstep(0.53, 1.0, r2));
    float optical = vShadow.y * uFogDensity;
    float air = exp(-0.85 * optical * optical);
    gl_FragColor = vec4(uFogColor * 0.53 + vec3(0.005, 0.009, 0.016), vShadow.x * black * air);
  }
`;

const powderVertex = /* glsl */`
  uniform float uDpr, uFogDensity;
  attribute vec2 aPowder;
  varying float vOpacity;
  void main() {
    vec4 eye = modelViewMatrix * vec4(position, 1.0);
    float depth = max(1.0, -eye.z);
    float optical = depth * uFogDensity;
    vOpacity = aPowder.x * exp(-optical * optical * 0.92);
    gl_PointSize = aPowder.y * uDpr * clamp(38.0 / depth, 0.55, 1.30);
    gl_Position = projectionMatrix * eye;
  }
`;

const powderFragment = /* glsl */`
  uniform vec3 uAuroraBase;
  varying float vOpacity;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(q, q);
    float crystal = exp(-2.7 * r2) * (1.0 - smoothstep(0.46, 1.0, r2));
    gl_FragColor = vec4(vec3(0.61, 0.71, 0.80) + uAuroraBase * 0.045, vOpacity * crystal);
  }
`;

const shadowCells = 4;
const patchSide = shadowCells + 1;
const patchVertices = patchSide * patchSide;
const patchIndices = shadowCells * shadowCells * 6;
const powderCapacity = 96;
const powderLifetime = 0.64;

function dynamicAttribute(THREE, count, stride) {
  return new THREE.BufferAttribute(new Float32Array(count * stride), stride).setUsage(THREE.DynamicDrawUsage);
}

function makeShadows(THREE, group, lighting, capacity) {
  const geometry = new THREE.BufferGeometry(), uv = [], indices = [];
  const position = dynamicAttribute(THREE, capacity * patchVertices, 3);
  const opacity = dynamicAttribute(THREE, capacity * patchVertices, 1);
  for (let i = 0; i < capacity; i++) for (let z = 0; z < patchSide; z++) for (let x = 0; x < patchSide; x++) {
    uv.push(x * 2 / shadowCells - 1, z * 2 / shadowCells - 1);
    if (x < shadowCells && z < shadowCells) {
      const a = i * patchVertices + z * patchSide + x;
      indices.push(a, a + patchSide, a + 1, a + 1, a + patchSide, a + patchSide + 1);
    }
  }
  geometry.setAttribute('position', position);
  geometry.setAttribute('aOpacity', opacity);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: lighting, vertexShader: shadowVertex, fragmentShader: shadowFragment,
    transparent: true, depthWrite: false, toneMapped: false,
  }));
  mesh.name = 'Wildlife · soft terrain contact';
  mesh.renderOrder = -9;
  mesh.visible = false;
  mesh.frustumCulled = false;
  group.add(mesh);
  return { mesh, position, opacity };
}

function makePowder(THREE, group, lighting) {
  const geometry = new THREE.BufferGeometry();
  const position = dynamicAttribute(THREE, powderCapacity, 3), particles = dynamicAttribute(THREE, powderCapacity, 2);
  geometry.setAttribute('position', position);
  geometry.setAttribute('aPowder', particles);
  const dpr = { value: 1 };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { ...lighting, uDpr: dpr }, vertexShader: powderVertex, fragmentShader: powderFragment,
    transparent: true, depthWrite: false, toneMapped: false,
  }));
  points.name = 'Wildlife · footfall powder';
  points.renderOrder = 1;
  points.frustumCulled = false;
  points.visible = false;
  group.add(points);
  return { points, position, particles, dpr };
}

function noise(seed) {
  const n = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function makeWildlifeEffects(THREE, group, lighting, groundHeight, animals) {
  const shadows = makeShadows(THREE, group, lighting, animals * 5);
  const powder = makePowder(THREE, group, lighting);
  let shadowCount = 0, count = 0, footfalls = 0;

  function stamp(cx, cz, tx, tz, long, wide, alpha) {
    if (alpha < 0.003) return;
    const start = shadowCount++ * patchVertices;
    let i = start;
    for (let row = 0; row < patchSide; row++) for (let col = 0; col < patchSide; col++) {
      const u = long * (col * 2 / shadowCells - 1), v = wide * (row * 2 / shadowCells - 1);
      const x = cx + tx * u - tz * v, z = cz + tz * u + tx * v;
      shadows.position.setXYZ(i, x, groundHeight(x, z) + 0.018, z);
      shadows.opacity.setX(i++, alpha);
    }
  }

  function shade(animal, kind, gaitSpace) {
    const spec = anatomy[kind], { scale, path, rise, opacity } = animal;
    const moon = lighting.uMoonDirection.value;
    const height = Math.max(0, rise);
    const spread = 1 + height * 0.68;
    stamp(path.x - moon.x * (0.09 + height * 0.61), path.z - moon.z * (0.09 + height * 0.61),
      path.tx, path.tz, spec.shadow[0] * scale * spread, spec.shadow[1] * scale * spread,
      opacity * (kind === 'reindeer' ? 0.29 : 0.36) * Math.exp(-height * 3.9));
    if (gaitSpace < 0.01) return;
    for (const foot of animal.feet) {
      const contact = 1 - smooth(0.018, 0.105 * scale, foot.clearance);
      if (contact > 0.02) stamp(foot.position.x, foot.position.z, path.tx, path.tz,
        spec.pad * scale * 1.80, spec.pad * scale * 1.22, opacity * 0.33 * contact);
    }
  }

  function kick(animal, kind, track, quality, gain = 1) {
    if (gain <= 0) return;
    const events = track.events, time = animal.phase;
    let lo = 0, hi = events.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (events[mid].time <= time) lo = mid + 1;
      else hi = mid;
    }
    const particles = Math.max(1, (kind === 'reindeer' ? 3 : 4) - quality);
    for (let i = lo - 1; i >= 0 && count < powderCapacity; i--) {
      const event = events[i], age = time - event.time;
      if (age > powderLifetime) break;
      const floor = groundHeight(event.x, event.z);
      let burstUsed = false;
      for (let j = 0; j < particles && count < powderCapacity; j++) {
        const seed = 9079 * (animal.ordinal + 1) + 4931 * (i + 1) + 5333 * (j + 1);
        const a = noise(seed), b = noise(seed + 3749), c = noise(seed + 8317);
        const life = 0.38 + 0.25 * a;
        if (age >= life) continue;
        const y = floor + 0.023 + age * (0.81 + 0.78 * b - 1.87 * age);
        const drift = age * (0.21 + 0.41 * a), across = (c - 0.5) * (0.045 + age * 0.86);
        const x = event.x - event.tx * drift - event.tz * across;
        const z = event.z - event.tz * drift + event.tx * across;
        const alpha = (1 - smooth(0.09, life, age)) * smooth(0, 0.035, age) * animal.opacity * event.strength * gain;
        if (alpha < 0.012 || y < groundHeight(x, z) - 0.010) continue;
        powder.position.setXYZ(count, x, y, z);
        powder.particles.setXY(count++, alpha * (0.48 + 0.12 * b), 1.23 + 2.10 * c + age * 0.82);
        burstUsed = true;
      }
      footfalls += Number(burstUsed);
    }
  }

  return {
    start(dpr) { shadowCount = count = footfalls = 0; powder.dpr.value = clamp(dpr, 0.5, 3); },
    shade, kick,
    finish() {
      shadows.mesh.visible = shadowCount > 0;
      shadows.mesh.geometry.setDrawRange(0, shadowCount * patchIndices);
      if (shadowCount) shadows.position.needsUpdate = shadows.opacity.needsUpdate = true;
      powder.points.visible = count > 0;
      powder.points.geometry.setDrawRange(0, count);
      if (count) powder.position.needsUpdate = powder.particles.needsUpdate = true;
    },
    inspect() { return { count, capacity: powderCapacity, footfalls, shadowPatches: shadowCount }; },
  };
}


const gestureParticleVertex = /* glsl */`
  uniform float uDpr, uFogDensity;
  attribute vec4 aCue;
  varying vec3 vCue;
  void main() {
    vec4 eye = modelViewMatrix * vec4(position, 1.0);
    float depth = max(1.0, -eye.z), optical = depth * uFogDensity;
    vCue = vec3(aCue.x * exp(-optical * optical * 0.72), aCue.z, aCue.w);
    gl_PointSize = aCue.y * uDpr * clamp(43.0 / depth, 0.65, 1.15);
    gl_Position = projectionMatrix * eye;
  }
`;

const gestureParticleFragment = /* glsl */`
  varying vec3 vCue;
  void main() {
    vec2 p = abs(gl_PointCoord * 2.0 - 1.0);
    float r = length(p), shape;
    vec3 color;
    if (vCue.y < 0.5) {
      shape = (1.0 - smoothstep(0.13, 0.81, p.x + p.y)) * (1.0 - 0.36 * r);
      color = mix(vec3(0.62, 0.80, 1.05), vec3(0.93, 0.96, 1.04), vCue.z);
    } else if (vCue.y < 1.5) {
      shape = exp(-3.8 * r * r) * (1.0 - smoothstep(0.60, 1.0, r));
      color = vec3(0.76, 0.79, 0.81);
    } else if (vCue.y < 3.5) {
      float point = max(p.x, p.y * 0.83) + 2.8 * min(p.x, p.y * 0.83);
      float arms = 1.0 - smoothstep(0.39, 0.91, point);
      float core = 1.0 - smoothstep(0.04, 0.27, r);
      shape = max(arms * 0.92, 0.24 * exp(-4.0 * r * r) * (1.0 - smoothstep(0.72, 1.0, r)));
      color = mix(vCue.y < 2.5 ? vec3(1.28, 0.35, 0.65) : vec3(1.27, 0.89, 0.39), vec3(1.38, 1.20, 1.06), core);
    } else {
      float core = 1.0 - smoothstep(0.16, 0.43, r);
      shape = max(core, 0.48 * exp(-3.0 * r * r)) * (1.0 - smoothstep(0.65, 1.0, r));
      color = mix(vec3(1.05, 0.62, 0.17), vec3(1.22, 0.95, 0.54), core);
    }
    gl_FragColor = vec4(color, vCue.x * shape);
  }
`;

const iceDust = 0, softPowder = 1, roseStar = 2, goldStar = 3, firefly = 4;

export function makeGestureParticles(THREE, group, lighting, groundHeight, capacity = 128) {
  const geometry = new THREE.BufferGeometry();
  const position = dynamicAttribute(THREE, capacity, 3), style = dynamicAttribute(THREE, capacity, 4);
  const types = new Uint16Array(5), dpr = { value: 1 };
  geometry.setAttribute('position', position);
  geometry.setAttribute('aCue', style);
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { uFogDensity: lighting.uFogDensity, uDpr: dpr },
    vertexShader: gestureParticleVertex, fragmentShader: gestureParticleFragment,
    transparent: true, depthWrite: false, toneMapped: false,
  }));
  points.name = 'Wildlife · reaction sparks';
  points.renderOrder = 2;
  points.frustumCulled = false;
  points.visible = false;
  group.add(points);
  let count = 0, previousCount = 0;

  function write(type, x, y, z, alpha, size, tint = 0) {
    if (alpha < 0.007 || count >= capacity) return;
    position.setXYZ(count, x, y, z);
    style.setXYZW(count++, alpha, size, type, tint);
    types[type]++;
  }

  function draw(gesture, ordinal, opacity, scale, head, quality = 0) {
    if (!gesture.active) return;
    const { kind, age, origin } = gesture;
    const seed = 7837 * (ordinal + 1);
    if (kind === 'reindeer' || kind === 'stag') {
      if (age < 0.78) return;
      if (!gesture.emitted) { origin.copy(head); gesture.emitted = true; }
      for (let i = 0; i < 9 - quality; i++) {
        const key = seed + i * 5011, a = noise(key), b = noise(key + 4793);
        const t = age - 0.78 - 0.35 * b, life = 1.43 + 0.37 * a;
        if (t <= 0 || t >= life) continue;
        const angle = i * 2.399963 + a * 0.4, radius = scale * (0.14 + a * 0.22 + t * (0.23 + b * 0.33));
        const alpha = smooth(0, 0.16, t) * (1 - smooth(0.62, life, t)) * opacity
          * (0.52 + 0.36 * Math.sin(t * (6 + 5 * a) + i));
        write(firefly, origin.x + Math.cos(angle) * radius, origin.y + scale * (t * (0.23 + a * 0.54) + 0.12 * Math.sin(i)),
          origin.z + Math.sin(angle) * radius, alpha, 3.4 + b * 4.0);
      }
      return;
    }

    const isFox = kind === 'fox', landings = gesture.timing.landings;
    for (let i = 0; i < landings.length; i++) {
      const t = age - landings[i];
      if (t <= 0 || t >= 0.64) continue;
      for (let j = 0; j < (isFox ? 19 : 13) - quality * 2; j++) {
        const key = seed + i * 1637 + j * 5333, a = noise(key), b = noise(key + 3749), c = noise(key + 8317);
        const life = 0.43 + 0.21 * c;
        if (t >= life) continue;
        const angle = j * 2.399963 + a * 0.7;
        const radius = scale * (0.20 + 0.19 * a + t * (0.44 + 1.28 * b));
        const x = origin.x + Math.cos(angle) * radius, z = origin.z + Math.sin(angle) * radius;
        const floor = groundHeight(x, z);
        const loft = t * ((isFox ? 1.19 : 0.78) + 0.76 * a - (isFox ? 2.25 : 1.78) * t);
        const alpha = opacity * smooth(0, 0.055, t) * (1 - smooth(0.15, life, t)) * (isFox ? 0.87 : 0.57);
        if (loft < 0) continue;
        write(isFox ? iceDust : softPowder, x, floor + 0.026 + scale * loft, z, alpha,
          isFox ? 2.8 + c * 3.2 : 4.1 + 4.6 * c + 3 * t, a);
      }
    }
    const rise = age - landings[landings.length - 1] + 0.04, life = isFox ? 1.08 : 0.98;
    if (rise <= 0 || rise >= life) return;
    const alpha = opacity * smooth(0, 0.13, rise) * (1 - smooth(0.51, life, rise));
    const size = (isFox ? 27 : 23) * (0.76 + 0.24 * Math.sin(Math.PI * rise / life));
    write(isFox ? roseStar : goldStar, origin.x + scale * 0.24 * rise,
      origin.y + scale * ((isFox ? 0.83 : 0.78) + 0.53 * rise), origin.z + scale * 0.14 * rise, alpha, size);
  }

  function start(pixelRatio) {
    count = 0;
    types.fill(0);
    dpr.value = clamp(pixelRatio, 0.5, 3);
  }

  function finish() {
    if (!count && !previousCount) return;
    points.visible = count > 0;
    geometry.setDrawRange(0, count);
    if (count) position.needsUpdate = style.needsUpdate = true;
    previousCount = count;
  }

  return { start, draw, finish, reset() { start(dpr.value); finish(); },
    inspect: () => ({ count, capacity, iceDust: types[iceDust], powder: types[softPowder],
      roseStars: types[roseStar], goldStars: types[goldStar], fireflies: types[firefly] }) };
}
