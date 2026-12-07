import { LANDING, cinematic, cinematicGLSL, progress, reached } from './intro-timing.js';

const { core: DWELL_START, launch: LAUNCH, impact: IMPACT, end: END } = LANDING;
const CORE_FADE_START = .25;
const CORE_FADE_END = 2.51;
const RIBBON_END = 2.53;
const LETTER_GRAINS = 240;
const TRAIL_GRAINS = 96;
const SNOW_GRAINS = 144;

const flightGLSL = /* glsl */`
  uniform float uAge;
  uniform vec3 uStart, uBend, uApproach, uRoot;
  ${cinematicGLSL}
  float fall(float seconds) {
    float t = clamp((seconds - ${LAUNCH}) / (${IMPACT} - ${LAUNCH}), 0.0, 1.0);
    return mix(t * t * (2.0 - t), 1.0 - cinematic(1.0 - t), .32);
  }
  vec3 flight(float seconds) {
    float t = fall(seconds);
    vec3 a = mix(uStart, uBend, t), b = mix(uBend, uApproach, t), c = mix(uApproach, uRoot, t);
    return mix(mix(a, b, t), mix(b, c, t), t);
  }
`;

const grainVertex = /* glsl */`
  ${flightGLSL}
  uniform float uClock, uLaunchWeight, uPaperCurl;
  uniform mat4 uPaper;
  uniform vec2 uHalfSize;
  attribute vec4 aSeed;
  attribute vec3 aSite;
  varying vec2 vDisc;
  varying float vEnergy, vSilver;
  void main() {
    float phase = aSeed.x * 6.2831853;
    float radius = mix(0.017, 0.047, aSeed.y * aSeed.y);
    float energy;
    vec3 center;
    if (aSite.z < 0.5) {
      vec2 st = .5 + .5 * aSite.xy;
      float paperDepth = uPaperCurl * (.08 * sin(5.0 * st.x + 2.0 * st.y) + .10 * sin(3.14159265 * st.y));
      vec3 edge = (uPaper * vec4(aSite.xy * uHalfSize, .012 + paperDepth, 1.0)).xyz;
      float corner = min(abs(aSite.x), abs(aSite.y));
      float delay = 0.13 * (1.0 - corner) + 0.08 * aSeed.z;
      float gather = smoothstep(delay, 0.45 + 0.23 * aSeed.z, uAge);
      float arc = sin(3.14159265 * gather);
      float angle = phase + 2.4 * gather + 2.9 * uAge;
      vec3 curl = vec3(-aSite.y * 0.26, aSite.x * 0.22, 0.26 + 0.25 * aSeed.w);
      vec3 orbit = vec3(cos(angle), 0.59 * sin(angle) + 0.23 * sin(phase), 0.67 * sin(angle));
      orbit *= (0.10 + 0.18 * aSeed.z) * gather;
      center = mix(edge, flight(uAge), gather) + (mat3(uPaper) * (arc * curl + orbit));
      energy = smoothstep(delay, delay + 0.08, uAge) * mix(1.0, 0.22, gather);
      energy *= mix(uLaunchWeight, 1.0, gather) * (1.0 - smoothstep(.86, ${LAUNCH}, uAge));
    } else if (aSite.z < 1.5) {
      float lag = 0.025 + 0.34 * aSeed.z;
      float sampleAge = uAge - lag;
      float spread = (0.016 + 0.10 * aSeed.z) * sin(3.14159265 * fall(sampleAge));
      center = flight(sampleAge) + spread * vec3(cos(phase), sin(phase), 0.45 * sin(1.7 * phase));
      radius *= 1.0 - 0.48 * aSeed.z;
      energy = smoothstep(${LAUNCH}, 1.48, sampleAge) * (1.0 - smoothstep(2.26, ${IMPACT}, sampleAge));
      energy *= 1.0 - smoothstep(${IMPACT}, ${END}, uAge);
      energy *= 0.62 * (1.0 - 0.75 * aSeed.z);
    } else {
      float elapsed = uAge - ${IMPACT} - aSeed.w * 0.024;
      float t = clamp(elapsed / (${END} - ${IMPACT}), 0.0, 1.0);
      float wave = 1.0 - (1.0 - t) * (1.0 - t);
      float distanceOut = wave * (0.68 + 0.62 * aSeed.z);
      center = uRoot + vec3(cos(phase) * distanceOut, sin(t * 3.14159265) * (0.035 + 0.14 * aSeed.y), sin(phase) * distanceOut);
      radius *= 0.85 + 0.40 * t;
      energy = smoothstep(0.0, 0.046, elapsed) * (1.0 - smoothstep(2.42, ${END}, uAge)) * 0.67;
    }
    vec4 eye = viewMatrix * vec4(center, 1.0);
    eye.xy += position.xy * radius;
    gl_Position = projectionMatrix * eye;
    vDisc = position.xy;
    vSilver = aSeed.w;
    vEnergy = energy * (0.72 + 0.28 * sin(phase + uClock * (1.8 + aSeed.z)));
  }
`;

const grainFragment = /* glsl */`
  varying vec2 vDisc;
  varying float vEnergy, vSilver;
  void main() {
    float r2 = dot(vDisc, vDisc);
    float grain = 0.77 * exp(-4.8 * r2) + 0.23 * exp(-14.0 * r2);
    float alpha = vEnergy * grain * (1.0 - smoothstep(0.58, 1.0, r2));
    if (alpha < 0.001) discard;
    vec3 tint = mix(vec3(1.27, 0.92, 0.54), vec3(1.05, 1.16, 1.26), smoothstep(0.15, 0.88, vSilver));
    gl_FragColor = vec4(tint, alpha);
  }
`;

const ribbonVertex = /* glsl */`
  ${flightGLSL}
  varying vec2 vRibbon;
  varying float vFade;
  void main() {
    float lag = uv.y;
    float sampleAge = uAge - 0.38 * lag;
    vec4 eye = viewMatrix * vec4(flight(sampleAge), 1.0);
    vec4 clip = projectionMatrix * eye;
    vec4 next = projectionMatrix * viewMatrix * vec4(flight(sampleAge + 0.003), 1.0);
    vec2 tangent = (next.xy * clip.w - clip.xy * next.w) / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
    vec2 normal = vec2(-tangent.y, tangent.x) / max(length(tangent), 0.000001);
    eye.xy += normal * position.x * mix(0.055, 0.004, lag);
    gl_Position = projectionMatrix * eye;
    vRibbon = vec2(position.x, lag);
    vFade = smoothstep(${LAUNCH}, 1.50, sampleAge) * (1.0 - smoothstep(${IMPACT}, ${RIBBON_END}, uAge));
  }
`;

const ribbonFragment = /* glsl */`
  varying vec2 vRibbon;
  varying float vFade;
  void main() {
    float x = vRibbon.x;
    float alpha = vFade * (1.0 - vRibbon.y) * exp(-4.8 * x * x) * (1.0 - x * x);
    gl_FragColor = vec4(1.30, 1.07, 0.78, 0.72 * alpha);
  }
`;

// Analytic sphere lighting with a soft aureole on the same camera-facing quad.
const coreVertex = /* glsl */`
  ${flightGLSL}
  varying vec2 vDisc;
  varying float vEnergy;
  void main() {
    float peak = (uAge - .78) / .20;
    float pulse = exp(-peak * peak);
    float arrival = smoothstep(2.08, ${IMPACT}, uAge);
    float radius = (0.48 + 0.075 * pulse) * mix(1.0, 0.71, arrival);
    vec4 eye = viewMatrix * vec4(flight(uAge), 1.0);
    eye.xy += position.xy * radius;
    gl_Position = projectionMatrix * eye;
    vDisc = position.xy;
    vEnergy = smoothstep(${CORE_FADE_START}, ${DWELL_START}, uAge) * (.90 + .10 * pulse)
      * (1.0 - smoothstep(${IMPACT}, ${CORE_FADE_END}, uAge));
  }
`;

const coreFragment = /* glsl */`
  varying vec2 vDisc;
  varying float vEnergy;
  void main() {
    vec2 p = vDisc / 0.27;
    float r = length(p);
    float aa = max(fwidth(r), 0.012);
    float rim = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
    vec3 n = vec3(p, sqrt(max(0.0, 1.0 - dot(p, p))));
    float pearl = clamp(dot(n, vec3(-0.42, 0.57, 0.70)), 0.0, 1.0);
    vec3 surface = mix(vec3(.56, .85, 1.26), vec3(1.41, 1.56, 1.73), pearl);
    float halo = 0.30 * exp(-1.12 * r) * (1.0 - smoothstep(0.62, 1.0, length(vDisc)));
    float alpha = mix(halo, 1.0, rim) * vEnergy;
    if (alpha < 0.001) discard;
    gl_FragColor = vec4(mix(vec3(.57, .87, 1.28), surface, rim), alpha);
  }
`;

function makeGrains(THREE) {
  const count = LETTER_GRAINS + TRAIL_GRAINS + SNOW_GRAINS;
  const sites = new Float32Array(3 * count);
  const seeds = new Float32Array(4 * count);
  let state = 0x4c657474;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < 4; j++) seeds[4 * i + j] = random();
    if (i < LETTER_GRAINS) {
      // Stratify each edge. A second population grazes the four pointed corners.
      const edge = i % 4;
      const u = (Math.floor(i / 4) + random()) / (LETTER_GRAINS / 4);
      const along = i % 8 < 4 ? 2 * u - 1 : Math.sign(u - 0.5) * (1 - 4 * Math.min(u, 1 - u) ** 3);
      sites[3 * i] = edge % 2 === 0 ? along : edge === 1 ? 1 : -1;
      sites[3 * i + 1] = edge % 2 === 1 ? along : edge === 0 ? 1 : -1;
    } else {
      sites[3 * i + 2] = i < LETTER_GRAINS + TRAIL_GRAINS ? 1 : 2;
    }
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], 3));
  geometry.setAttribute('aSite', new THREE.InstancedBufferAttribute(sites, 3));
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.instanceCount = count;
  return geometry;
}

/** Act 5 uses seconds since act entry, including the impact afterglow.
 * The optional fourth argument is a weight or { launchWeight, letterMatrix, width, height, curl }.
 * letterMatrix maps centered letter-local XY into stage-local coordinates and is latched on entry.
 * launchWeight is the visible fraction of the paper dust at handoff (default 1).
 */
export function createIntroLanding({ THREE, scene, stage, rootPosition }) {
  const group = new THREE.Group();
  group.name = 'Intro letter landing';
  group.visible = false;
  const curve = new THREE.CubicBezierCurve3();
  const head = new THREE.Vector3();
  const uniforms = {
    uAge: { value: 0 }, uClock: { value: 0 }, uLaunchWeight: { value: 1 }, uPaperCurl: { value: 0 },
    uPaper: { value: new THREE.Matrix4() }, uHalfSize: { value: new THREE.Vector2(2.7, 1.775) },
    uStart: { value: curve.v0 }, uBend: { value: curve.v1 }, uApproach: { value: curve.v2 }, uRoot: { value: curve.v3 },
  };
  function layer(name, geometry, vertexShader, fragmentShader, order) {
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader,
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.frustumCulled = false; // Vertices are placed in world space in the shader.
    mesh.renderOrder = order;
    group.add(mesh);
    return mesh;
  }
  const grains = layer('Silver-gold dust', makeGrains(THREE), grainVertex, grainFragment, 1);
  const ribbon = layer('Comet filament', new THREE.PlaneGeometry(2, 1, 1, 48), ribbonVertex, ribbonFragment, 2);
  // The projected curve can turn in either direction as the camera moves.
  ribbon.material.side = THREE.DoubleSide;
  ribbon.material.forceSinglePass = true;
  const core = layer('Blue-white core', new THREE.PlaneGeometry(2, 2), coreVertex, coreFragment, 3);
  scene.add(group);

  let entered = false, disposed = false, age = 0;
  function capture(pose) {
    const paper = uniforms.uPaper.value;
    paper.identity();
    if (pose?.letterMatrix?.isMatrix4) paper.copy(pose.letterMatrix);
    curve.v0.setFromMatrixPosition(paper);
    stage.localToWorld(curve.v0);
    paper.premultiply(stage.matrixWorld);
    uniforms.uHalfSize.value.set((pose?.width ?? 5.4) / 2, (pose?.height ?? 3.55) / 2);
    uniforms.uLaunchWeight.value = THREE.MathUtils.clamp(typeof pose === 'number' ? pose : pose?.launchWeight ?? 1, 0, 1);
    uniforms.uPaperCurl.value = pose?.curl ?? 0;
    curve.v3.copy(rootPosition);
    // A small lift out of the paper, then an almost vertical arrival in world Y.
    curve.v1.set(0.42, 0.27, -1.08).applyMatrix4(paper);
    curve.v2.lerpVectors(curve.v3, curve.v0, 0.13);
    curve.v2.y += 1.25;
    head.copy(curve.v0);
    entered = true;
  }
  function update(act, seconds, clock, pose) {
    if (disposed) return;
    if (act !== 5 || !Number.isFinite(seconds) || seconds < 0) {
      group.visible = entered = false;
      age = 0;
      return;
    }
    if (!entered || (seconds === 0 && age > 0)) capture(pose);
    age = seconds;
    uniforms.uAge.value = age;
    uniforms.uClock.value = Number.isFinite(clock) ? clock % 65536 : age;
    group.visible = !reached(age, END);
    grains.visible = group.visible;
    ribbon.visible = age > LAUNCH && age < RIBBON_END;
    core.visible = age > CORE_FADE_START && age < CORE_FADE_END;
    const t = progress(LAUNCH, IMPACT, age);
    // The reflected CSS curve accelerates into contact. The polynomial keeps motion through the tail.
    curve.getPoint(THREE.MathUtils.lerp(t * t * (2 - t), 1 - cinematic(1 - t), .32), head);
  }
  function inspect() {
    return {
      age, visible: group.visible, disposed, impactTime: IMPACT, endTime: END,
      impacted: entered && reached(age, IMPACT),
      stage: !entered ? 'hidden' : reached(age, END) ? 'complete' : reached(age, IMPACT) ? 'impact'
        : reached(age, LAUNCH) ? 'fall' : reached(age, DWELL_START) ? 'core-dwell' : 'gather',
      dwellStart: DWELL_START, launchTime: LAUNCH, dwellSeconds: .8,
      coreVisible: entered && core.visible, tailVisible: entered && ribbon.visible,
      launchWeight: entered ? uniforms.uLaunchWeight.value : null,
      launchCurl: entered ? uniforms.uPaperCurl.value : null,
      headWorld: entered ? head.toArray() : null,
      rootWorld: (entered ? curve.v3 : rootPosition).toArray(),
    };
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    group.visible = entered = false;
    group.removeFromParent();
    for (const mesh of group.children) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    group.clear();
  }
  return { update, dispose, inspect };
}
