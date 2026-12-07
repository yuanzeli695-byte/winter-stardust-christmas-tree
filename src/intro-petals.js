import { createIntroCards } from './intro-cards.js';
import { CARDS_DURATION, HEART, cinematic, progress, reached } from './intro-timing.js';

const PETALS = 560;
const STARS = 172;
const BLOOM_SECONDS = HEART.end - HEART.holdEnd;
const PULSE_CENTERS = Object.freeze([2.73, 3.88]);
const VIEW_HEIGHT = 24 * Math.tan(19 * Math.PI / 180);
const TAU = 2 * Math.PI;
const GOLDEN_TURN = (3 - Math.sqrt(5)) / 2;

function ease(a, b, t) {
  const f = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return f * f * (3 - 2 * f);
}

function heartbeat(age) {
  let pulse = 0;
  for (const center of PULSE_CENTERS) {
    const offset = Math.min(1, Math.abs(age - center) / .39);
    pulse += Math.cos(Math.PI / 2 * offset) ** 2;
  }
  return 1 + .032 * pulse;
}

function makeRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A cupped rose blade with a narrow claw, rounded shoulders and a small nick at the lip.
function petalGeometry(THREE) {
  const columns = 8, rows = 10;
  const positions = [], uvs = [], indices = [];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    const width = 0.027 + 0.52 * Math.sin(1.88 * v) ** 0.94 * (0.60 + 0.40 * v);
    const crown = v ** 3;
    for (let i = 0; i <= columns; i++) {
      const u = i / columns, side = 2 * u - 1;
      const x = side * width;
      const y = v - 0.48 - crown * (0.225 * side ** 4 + 0.056 * Math.exp(-19 * side * side));
      const z = 0.175 * side * side * (0.23 + 0.77 * v) - 0.16 * Math.sin(Math.PI * v)
        + crown * (0.085 + 0.033 * Math.sin(5.4 * side + 0.7));
      positions.push(x, y, z);
      uvs.push(u, v);
      if (j < rows && i < columns) {
        const a = j * (columns + 1) + i, b = a + columns + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function petalMaterial(THREE) {
  const linear = hex => new THREE.Color().setHex(hex, THREE.SRGBColorSpace);
  return new THREE.ShaderMaterial({
    name: 'Rose petals · burgundy, carmine and pink',
    side: THREE.DoubleSide, depthWrite: true, toneMapped: false,
    uniforms: {
      uClock: { value: 0 },
      uDeep: { value: [linear(0x590b24), linear(0x8f163e)] },
      uBody: { value: [linear(0xc9265b), linear(0xe84c82)] },
      uEdge: { value: [linear(0xf896b8), linear(0xffd6e6)] },
    },
    vertexShader: `
      attribute vec4 aSilk;
      uniform float uClock;
      varying vec2 vUv;
      varying vec4 vSilk;
      varying vec3 vNormal, vView;
      void main() {
        vUv = uv;
        vSilk = aSilk;
        vec3 p = position;
        float h = p.y + 0.48;
        float flare = 0.48 * (aSilk.y - 0.5);
        float curl = 0.50 * (aSilk.z - 0.5);
        float twist = 0.72 * (aSilk.y - 0.5) + 0.045 * sin(uClock * 1.46 + aSilk.w);
        float widen = 1.0 + flare * h;
        p.x = position.x * widen + 0.8 * curl * h * h;
        p.z += twist * position.x * h + curl * h * h;
        // Inverse transpose of the blade deformation, then the scaled instance basis.
        vec3 n = normal;
        n.x = (n.x - n.z * twist * h) / widen;
        n.y -= n.x * (flare * position.x + 1.6 * curl * h)
             + n.z * (twist * position.x + 2.0 * curl * h);
        mat3 basis = mat3(instanceMatrix);
        n = basis * (n / vec3(dot(basis[0], basis[0]), dot(basis[1], basis[1]), dot(basis[2], basis[2])));
        vNormal = normalize(normalMatrix * n);
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        vView = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uDeep[2], uBody[2], uEdge[2];
      varying vec2 vUv;
      varying vec4 vSilk;
      varying vec3 vNormal, vView;
      const vec3 luma = vec3(0.2126, 0.7152, 0.0722);
      void main() {
        vec3 V = normalize(vView);
        vec3 N = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 key = normalize(vec3(-0.47, 0.59, 0.656));
        vec3 bounce = normalize(vec3(0.64, 0.32, -0.70));
        float wrap = smoothstep(-0.68, 0.98, dot(N, key));
        float grazing = 1.0 - clamp(dot(N, V), 0.0, 1.0);
        float fresnel = grazing * grazing;
        float s = 2.0 * vUv.x - 1.0;
        float body = smoothstep(0.10, 0.81, vUv.y);
        float tint = smoothstep(0.07, 0.95, vSilk.x);
        vec3 claw = mix(uDeep[0], uDeep[1], 0.24 + 0.68 * tint);
        float bladeLight = 0.45 + 0.17 * wrap + 0.14 * smoothstep(0.57, 0.95, vUv.y);
        vec3 blade = mix(uBody[0], uBody[1], 0.08 + 0.88 * tint) * bladeLight;
        float pocket = mix(0.73 + 0.19 * abs(s), 1.0, body);
        float vein = 64.0 * s / (0.51 + 0.49 * vUv.y)
          + 2.6 * sin(5.3 * s + 3.6 * vUv.y + vSilk.w) + 1.5 * s * sin(11.0 * vUv.y);
        float fiber = sin(vein) * (1.0 - smoothstep(0.65, 3.14, fwidth(vein)));
        float face = gl_FrontFacing ? 1.0 : 0.80;
        vec3 color = mix(claw, blade, body) * (0.55 + 0.57 * wrap) * pocket * face * (1.0 + 0.023 * fiber);
        float thickness = smoothstep(0.52, 0.98, vUv.y) * (0.58 + 0.42 * abs(s));
        float transmitted = max(0.0, -dot(N, bounce));
        float sheen = pow(max(dot(N, normalize(V + key)), 0.0), 25.0);
        color += uEdge[0] * (thickness * transmitted * (0.065 + 0.052 * fresnel)
          + body * (0.033 * sheen + 0.023 * fresnel));

        // The thick claw and blade have independent peak-channel and luminance limits.
        float peak = max(color.r, max(color.g, color.b));
        float limit = max(peak / mix(0.42, 1.13, body), dot(color, luma) / mix(0.092, 0.37, body));
        color /= max(1.0, limit);

        float lip = smoothstep(0.927, 0.996, vUv.y);
        float shoulder = smoothstep(0.954, 1.0, abs(s)) * smoothstep(0.66, 0.94, vUv.y);
        float edge = max(lip, 0.54 * shoulder);
        color = mix(color, uEdge[0], edge * (0.15 + 0.22 * wrap + 0.21 * fresnel));
        float arc = smoothstep(0.24, 0.88, sin(5.7 * s + vSilk.w));
        float glint = lip * arc * smoothstep(0.74, 0.95, vSilk.x)
          * smoothstep(0.30, 0.77, wrap + 0.38 * fresnel);
        color = mix(color, 1.08 * uEdge[1], 0.88 * glint);
        gl_FragColor = vec4(color, 1.0);
      }`,
  });
}

// Sweep the outline clockwise from the notch. Equal swept areas distribute the
// blades through the lobes and point without crowding the steep sides of the notch.
function heartProfile(THREE) {
  const curve = new THREE.Shape();
  curve.moveTo(0, 0.61);
  curve.bezierCurveTo(0.41, 1.21, 0.85, 1.88, 1.34, 1.81);
  curve.bezierCurveTo(1.87, 1.75, 2.12, 1.27, 2.10, 0.73);
  curve.bezierCurveTo(2.07, -0.03, 1.58, -0.59, 0.98, -1.13);
  curve.bezierCurveTo(0.55, -1.52, 0.17, -1.79, 0, -1.96);
  const half = curve.getPoints(18);
  const contour = half.concat(half.slice(1, -1).reverse().map(p => new THREE.Vector2(-p.x, p.y)), half[0]);
  const sweep = [0];
  for (let i = 1; i < contour.length; i++) {
    sweep.push(sweep[i - 1] + contour[i].cross(contour[i - 1]));
  }
  return { contour, sweep };
}

function makePetals(THREE) {
  const geometry = petalGeometry(THREE);
  const mesh = new THREE.InstancedMesh(geometry, petalMaterial(THREE), PETALS);
  mesh.name = 'Rose heart · 560 folded blades';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;

  const random = makeRandom(0x726f7365);
  const { contour, sweep } = heartProfile(THREE);
  const depthRadius = 0.94;
  const normal = new THREE.Vector3(), along = new THREE.Vector3(), across = new THREE.Vector3();
  const frame = new THREE.Matrix4(), tilt = new THREE.Quaternion(), motion = new THREE.Euler();
  const strands = [], silk = new Float32Array(PETALS * 4);
  for (let i = 0; i < PETALS; i++) {
    const latitude = 2 * (i + 0.5) / PETALS - 1;
    const ring = Math.sqrt(1 - latitude * latitude);
    const area = ((1 + i * GOLDEN_TURN + 0.022 * (random() - 0.5)) % 1) * sweep.at(-1);
    let edge = 1;
    while (sweep[edge] < area) edge++;
    const a = contour[edge - 1], b = contour[edge];
    const t = (area - sweep[edge - 1]) / (sweep[edge] - sweep[edge - 1]);
    const dx = b.x - a.x, dy = b.y - a.y;
    const px = a.x + t * dx, py = a.y + t * dy;
    const layer = 0.94 + 0.08 * random();
    const x = px * ring * layer, y = py * ring * layer, z = latitude * depthRadius * layer;
    const phase = random() * TAU, side = x < 0 ? -1 : 1;

    // Cross the shell's contour and latitude tangents for an outward normal on either side.
    across.set(dx, dy, 0).normalize();
    normal.set(-depthRadius * ring * dy, depthRadius * ring * dx, latitude * (py * dx - px * dy)).normalize();
    along.crossVectors(normal, across);
    frame.makeBasis(across, along, normal);
    tilt.setFromEuler(motion.set(0.85 * (random() - 0.5), 0.72 * (random() - 0.5), 1.9 * (random() - 0.5)));
    const orientation = new THREE.Quaternion().setFromRotationMatrix(frame).multiply(tilt);
    strands.push({ x, y, z, phase, side, orientation,
      size: (0.39 + 0.23 * random()) * (0.89 + 0.11 * ring) * (0.60 + 0.40 * ease(-2.12, -1.02, y)),
      width: 0.79 + 0.45 * random(), rise: .08 + .53 * random() + .14 * (y + 2) / 4,
      flight: 1.49 + .50 * random(), radius: .78 + 1.52 * random(),
      turns: 0.68 + 0.46 * random(), shed: 0.055 + 0.31 * random() + 0.14 * (1 - Math.abs(x) / 2.17),
    });
    silk.set([random(), random(), random(), phase], i * 4);
  }
  geometry.setAttribute('aSilk', new THREE.InstancedBufferAttribute(silk, 4));

  const center = new THREE.Vector3(), scale = new THREE.Vector3();
  const rotation = new THREE.Quaternion(), matrix = new THREE.Matrix4();
  function pose(age, release, clock) {
    const beat = heartbeat(age);
    const turn = ease(HEART.assembly, HEART.holdEnd, age);
    mesh.rotation.set(.045 * turn, .15 * turn, -.031 * turn);
    mesh.material.uniforms.uClock.value = clock;
    for (let i = 0; i < PETALS; i++) {
      const p = strands[i];
      const travel = progress(p.rise, Math.min(HEART.assembly, p.rise + p.flight), age);
      const t = travel * travel * (3 - 2 * travel), loose = 1 - t;
      const bloom = progress(p.shed * .52, BLOOM_SECONDS, release);
      const open = .65 * cinematic(bloom) + .35 * bloom;
      const angle = p.phase + travel * TAU * p.turns;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const radius = loose * p.radius * (.80 + 1.65 * Math.sin(Math.PI * travel));
      const flutter = Math.sin(clock * 1.24 + p.phase);
      center.set(p.x * t * beat + cos * radius + p.side * (1.1 + p.radius) * open,
        p.y * t * beat - loose * (4.65 + 0.61 * p.radius) + 0.014 * flutter * t + (0.7 + 0.6 * Math.sin(p.phase)) * open,
        p.z * t * beat - 0.64 * loose + sin * radius * 0.8 + open * (0.5 + p.radius));
      motion.set(loose * sin * 1.86 + open * 1.8 + 0.045 * flutter,
        loose * angle + open * p.side * 2.1 + 0.028 * t * Math.cos(clock + p.phase),
        loose * cos * 1.2 - open * p.side * 1.2);
      rotation.setFromEuler(motion).premultiply(p.orientation);
      const size = p.size * Math.max(.0001, ease(p.rise - .16, p.rise + .47, age) * (1 - ease(.34, 1, bloom)));
      scale.set(size * p.width, size, size);
      mesh.setMatrixAt(i, matrix.compose(center, rotation, scale));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, pose };
}

function makeDust(THREE) {
  const random = makeRandom(0x73746172);
  const geometry = new THREE.PlaneGeometry(1, 1);
  const seeds = new Float32Array(STARS * 2);
  const stars = Array.from({ length: STARS }, (_, i) => {
    const u = (i + 0.2 + random() * 0.6) / STARS * 2 - 1;
    const v = ((i * 73 % STARS) + random()) / STARS * 2 - 1;
    const bright = random();
    seeds[i * 2] = random() * TAU;
    seeds[i * 2 + 1] = bright;
    return { u, v, z: -2.4 - 4.3 * random(), size: 0.012 + 0.043 * bright ** 4 };
  });
  geometry.setAttribute('aSpark', new THREE.InstancedBufferAttribute(seeds, 2));
  const material = new THREE.ShaderMaterial({
    name: 'Distant champagne dust', transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uClock: { value: 0 }, uLight: { value: 0 } },
    vertexShader: `
      attribute vec2 aSpark;
      uniform float uClock;
      varying vec2 vDisc, vSpark;
      void main() {
        vDisc = 2.0 * uv - 1.0;
        vSpark = aSpark;
        vec4 p = instanceMatrix * vec4(position, 1.0);
        p.xy += vec2(sin(uClock * 0.22 + aSpark.x), cos(uClock * 0.26 + aSpark.x)) * 0.056;
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 vDisc, vSpark;
      uniform float uClock, uLight;
      void main() {
        float r2 = dot(vDisc, vDisc);
        float core = exp(-7.5 * r2) * (1.0 - smoothstep(0.62, 1.0, r2));
        float shimmer = 0.84 + 0.16 * sin(uClock * (0.48 + 0.54 * vSpark.y) + vSpark.x);
        float rare = smoothstep(0.94, 0.993, vSpark.y);
        float light = mix(0.022 + 0.16 * vSpark.y * vSpark.y, 0.93, rare);
        vec3 color = mix(vec3(0.45, 0.55, 0.73), vec3(1.33, 0.91, 0.49), smoothstep(0.08, 0.90, vSpark.y));
        gl_FragColor = vec4(color, core * shimmer * light * uLight);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, STARS);
  mesh.name = 'Stardust behind the bouquet';
  mesh.frustumCulled = false;
  mesh.renderOrder = -3;
  return { mesh, stars };
}

/**
 * Mount once on the independent intro stage. update(act, age, clock) takes seconds
 * and can seek or replay. resize(cameraAspect, localWidth?) overrides the window
 * aspect for embedded views; localWidth is the visible span at the heart plane
 * after parent scaling (default max(7.4, 8.26 * aspect)). No render loop is owned.
 */
export function createIntroBouquet({ THREE, stage, blessings }) {
  const group = new THREE.Group();
  group.name = 'Intro · rose heart and glass wishes';
  group.visible = false;
  const { mesh: petals, pose } = makePetals(THREE);
  const { mesh: dust, stars } = makeDust(THREE);
  // Keep the existing halo handle as a hidden stage object.
  const halo = new THREE.Object3D();
  halo.name = 'Rose halo';
  halo.visible = false;
  const stamp = new THREE.Object3D();
  group.add(dust, halo, petals);
  const cards = createIntroCards({ THREE, stage: group, blessings });
  stage.add(group);
  let explicitAspect = false, width = 0, height = 0, disposed = false;
  let currentAct = 0, currentAge = 0;

  function layout(aspect, localWidth) {
    if (!(aspect > 0 && Number.isFinite(aspect))) return;
    const w = localWidth > 0 && Number.isFinite(localWidth) ? localWidth : Math.max(7.4, VIEW_HEIGHT * aspect);
    const h = w / aspect;
    if (width === w && height === h) return;
    width = w;
    height = h;
    stars.forEach((s, i) => {
      const perspective = (12 - s.z) / 12;
      stamp.position.set(s.u * w * 0.5 * perspective, s.v * h * 0.5 * perspective, s.z);
      stamp.scale.setScalar(s.size * perspective);
      stamp.updateMatrix();
      dust.setMatrixAt(i, stamp.matrix);
    });
    dust.instanceMatrix.needsUpdate = true;
  }

  function windowAspect() {
    return globalThis.innerWidth > 0 && globalThis.innerHeight > 0 ? globalThis.innerWidth / globalThis.innerHeight : 16 / 9;
  }
  layout(windowAspect());

  function update(act, age, clock) {
    if (disposed) return;
    if (!explicitAspect) layout(windowAspect());
    currentAct = act;
    currentAge = Number.isFinite(age) ? Math.max(0, age) : 0;
    const heart = act === 2 && !reached(currentAge, HEART.end) && (!Number.isFinite(age) || reached(age, 0));
    const flight = act === 3 && !reached(currentAge, CARDS_DURATION);
    group.visible = heart || flight;
    petals.visible = heart;
    const time = Number.isFinite(clock) ? clock : currentAge;
    if (heart) pose(currentAge, Math.max(0, currentAge - HEART.holdEnd), time);
    const dustLight = heart ? ease(0, .68, currentAge) : 1 - ease(4.02, CARDS_DURATION, currentAge);
    dust.material.uniforms.uLight.value = group.visible ? dustLight : 0;
    dust.material.uniforms.uClock.value = time;
    cards.update(flight ? currentAge : -1, time, width / VIEW_HEIGHT, height);
  }

  function inspect() {
    return { disposed, act: currentAct, age: currentAge, visible: group.visible,
      petals: petals.count, petalTriangles: petals.geometry.index.count / 3, dust: dust.count,
      heartDimensions: { width: 4.6, height: 4.2, depth: 2.4, units: 'approximate stage units at rest' },
      viewport: { width, height }, durations: { heart: HEART.end, cards: CARDS_DURATION },
      stage: petals.visible ? (reached(currentAge, HEART.holdEnd) ? 'bloom'
        : reached(currentAge, HEART.assembly) ? 'hold' : 'assembly') : group.visible ? 'cards' : 'hidden',
      timings: { ...HEART, pulseCenters: PULSE_CENTERS },
      pulseScale: petals.visible ? heartbeat(currentAge) : 1,
      rotationY: petals.visible ? petals.rotation.y : 0,
      cards: cards.inspect() };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    group.visible = petals.visible = false;
    group.removeFromParent();
    cards.dispose();
    for (const mesh of [petals, dust]) {
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.removeFromParent();
    }
    halo.removeFromParent();
  }

  return { group, petals, dust, halo, cards, update, inspect, dispose,
    resize(aspect, localWidth) {
      if (disposed || !(aspect > 0 && Number.isFinite(aspect))) return;
      explicitAspect = true;
      layout(aspect, localWidth);
    } };
}
