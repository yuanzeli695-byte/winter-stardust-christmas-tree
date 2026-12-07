import * as THREE from 'three';
import { randomGenerator, SHOW, TAU } from './choreography.js';

const ROOT_COUNT = 7;
const H = 1.37;
const STARS = 7700;
const ROOT_DUST = 16700;

function rootPoint(root, u, point) {
  const a = root.angle + root.bend * Math.sin(Math.PI * u * 0.74) + 0.13 * u * u;
  const r = 0.17 + root.reach * Math.pow(u, 1.04);
  const crest = Math.exp(-u * 4.4) * (0.13 + 0.27 * Math.sin(u * Math.PI * 2.5));
  return point.set(Math.cos(a) * r, 0.015 + crest + root.lift * Math.sin(Math.PI * u) * (1 - u), Math.sin(a) * r);
}

const rootVertex = /* glsl */`
  uniform float uTime;
  uniform float uDpr;
  attribute vec4 aLight;
  varying float vAlpha;
  varying vec3 vTint;

  void main() {
    float seed = aLight.x;
    float streak = aLight.y;
    float activation = aLight.z;
    float kind = aLight.w;
    vec3 p = position;
    float awake = smoothstep(activation - 0.16, activation + 0.49, uTime);
    float traveling = exp(-pow((uTime - activation - 0.24) * 3.20, 2.0));
    float memory = (1.0 + 0.15 * sin(uTime * 1.25 + p.y * 2.0)) * (0.68 + 0.32 * sin(seed * 821.0 + uTime * 1.3));
    float ice = smoothstep(0.54, 0.94, seed);
    vec3 bronze = mix(vec3(0.044, 0.023, 0.014), vec3(0.37, 0.185, 0.102), streak);
    vec3 lumen = mix(vec3(0.62, 0.32, 0.14), vec3(0.25, 0.52, 0.86), ice);
    vTint = bronze + lumen * streak * (0.21 + 0.62 * traveling);
    vAlpha = (0.025 + awake * (0.31 + traveling * 0.35)) * (0.48 + 0.52 * memory);
    float size = 0.70 + streak * 1.25 + 0.30 * seed;
    if (kind > 1.5) {
      float glimmer = pow(max(0.0, sin(seed * 217.0 + uTime * (1.14 + seed))), 13.0);
      vTint = mix(vec3(0.19, 0.40, 0.75), vec3(0.27, 0.82, 0.65), ice);
      vAlpha = awake * (0.064 + 0.31 * glimmer) * (0.49 + 0.51 * memory);
      size = 0.68 + seed * 1.14 + glimmer * 0.58;
    }
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = size * uDpr * clamp(27.0 / -mv.z, 0.73, 1.38);
    gl_Position = projectionMatrix * mv;
  }
`;

const driftVertex = /* glsl */`
  uniform float uTime;
  uniform float uDpr;
  attribute vec4 aSeed;
  varying float vAlpha;
  varying vec3 vTint;
  const float TAU = 6.28318530718;
  void main() {
    float seed = aSeed.x;
    float wind = aSeed.y;
    float start = aSeed.z * 0.69 - 0.09;
    float duration = 1.22 + aSeed.w * 0.38;
    float t = clamp((uTime - start) / duration, 0.0, 1.0);
    float flow = smoothstep(0.0, 1.0, t);
    float a = position.y + flow * (0.14 + wind * 1.39) + sin(flow * TAU + seed * 48.0) * 0.13 * flow;
    float rad = mix(position.x, 0.13 + wind * 0.44, flow);
    float y = (0.031 + position.z) * (1.0 - flow) + 0.055 + sin(t * 3.14159) * (0.08 + seed * 0.33);
    vec3 p = vec3(cos(a) * rad, y, sin(a) * rad);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (0.73 + seed * 1.28) * uDpr * clamp(27.0 / -mv.z, 0.68, 1.44);
    float head = smoothstep(0.0, 0.27, t);
    float tail = 1.0 - smoothstep(0.71, 1.0, t);
    vAlpha = head * tail * (0.095 + seed * 0.30) * smoothstep(0.0, 0.42, uTime);
    vTint = mix(vec3(0.34, 0.52, 0.91), vec3(0.91, 0.55, 0.27), smoothstep(0.42, 0.87, wind)) * (0.78 + seed * 0.64);
  }
`;

const dustFragment = /* glsl */`
  varying float vAlpha;
  varying vec3 vTint;
  void main() {
    if (vAlpha < 0.003) discard;
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    float r = dot(q, q);
    float lens = exp(-r * 3.65) * (1.0 - smoothstep(0.52, 1.0, r));
    gl_FragColor = vec4(vTint, vAlpha * lens);
  }
`;

const glowVertex = /* glsl */`
  varying vec2 vGlow;
  void main() {
    vGlow = uv * 2.0 - 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const glowFragment = /* glsl */`
  uniform float uTime;
  uniform vec3 uTreeMid;
  uniform vec3 uTreeTip;
  uniform vec3 uAuroraBase;
  uniform vec3 uAuroraMid;
  varying vec2 vGlow;
  void main() {
    vec2 p = vGlow;
    float boundary = 1.0 - smoothstep(0.67, 1.0, length(p));
    float root = smoothstep(0.11, 2.05, uTime);
    float pulse = 0.43 * exp(-pow((uTime - 1.85) * 1.45, 2.0));
    float cold = smoothstep(2.45, 6.45, uTime);
    float mist = exp(-dot(p * vec2(2.39, 2.76), p * vec2(2.39, 2.76)));
    float contact = exp(-dot(p * vec2(4.6, 7.9), p * vec2(4.6, 7.9)));
    float grain = 0.87 + 0.12 * sin(p.x * 82.0 + sin(p.y * 141.0)) * sin(p.y * 92.0 + sin(p.x * 39.0));
    float rill = exp(-pow((length(p * vec2(1.0, 1.25)) - 0.34) * 7.1, 2.0));
    float veil = 0.89 + 0.11 * sin(p.x * 11.0 + p.y * 13.0 + uTime * 0.5);
    float rooted = root * mix(0.57, 0.34, cold);
    float aurora = smoothstep(${SHOW.aurora.toFixed(1)}, ${(SHOW.aurora + 3.5).toFixed(1)}, uTime);
    vec3 treeLight = mix(uTreeMid, uTreeTip, 0.08);
    vec3 auroraLight = mix(uAuroraBase, uAuroraMid, 0.36);
    vec3 snow = mix(vec3(0.020, 0.061, 0.130), treeLight * 0.19, 0.40 + cold * 0.60)
      * mist * (rooted + 0.62 * cold + pulse);
    snow += auroraLight * 0.11 * rill * (0.18 * cold + 0.54 * aurora + 0.25 * pulse);
    snow += auroraLight * 0.031 * aurora * mist;
    snow += vec3(0.075, 0.043, 0.021) * contact * (root * mix(0.51, 0.39, cold) + pulse);
    gl_FragColor = vec4(snow * veil * grain, boundary);
  }
`;

function buildPoints(scene, name, count, attribute, vertexShader, fill, random) {
  const position = new Float32Array(count * 3);
  const data = new Float32Array(count * 4);
  const point = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    fill(i, point, data, random);
    point.toArray(position, i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute(attribute, new THREE.BufferAttribute(data, 4));
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uDpr: { value: 1 } }, vertexShader, fragmentShader: dustFragment,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  points.name = name;
  points.frustumCulled = false;
  scene.add(points);
  return points;
}

export function createGrounding(scene, { uTreeMid, uTreeTip, uAuroraBase, uAuroraMid }) {
  const random = randomGenerator(638517);
  const roots = Array.from({ length: ROOT_COUNT }, (_, i) => ({
    angle: 0.23 + (i + (random() - 0.5) * 0.39) * TAU / ROOT_COUNT,
    reach: 1.17 + random() * 2.78, bend: (random() - 0.5) * 0.74, lift: 0.035 + random() * 0.22,
  }));
  const grounded = buildPoints(scene, 'Stardust trunk, seven roots and snow crystals', ROOT_DUST, 'aLight', rootVertex, (i, point, data, rng) => {
    const kind = i % 16 < 6 ? 0 : i % 16 < 12 ? 1 : 2;
    const seed = rng();
    const a = rng() * TAU;
    let streak;
    let activation;
    if (kind === 0) {
      const u = rng();
      const y = 0.045 + H * u;
      const taper = 0.18 + 0.18 * Math.pow(1 - u, 2.4);
      const ridges = 1 + 0.10 * Math.sin(a * 7 + y * 2.5) + 0.075 * Math.sin(a * 13 - 2 * y);
      const r = taper * ridges * Math.pow(rng(), 0.33);
      point.set(Math.cos(a) * r + 0.038 * Math.sin(4 * y), y, Math.sin(a) * r + 0.031 * Math.sin(y * 4.2));
      streak = (0.12 + 0.47 * Math.pow(rng(), 2.0)) * (1 - 0.43 * u) + 0.14 * Math.pow(Math.max(0, Math.sin(a * 5.0 + y * 2.9)), 8);
      activation = 0.84 + 0.86 * u + rng() * 0.21;
    } else if (kind === 1) {
      const root = roots[Math.floor(rng() * roots.length)];
      const u = Math.pow(rng(), 1.23);
      rootPoint(root, u, point);
      const width = (0.018 + 0.158 * Math.pow(1 - u, 1.8)) * Math.sqrt(rng());
      point.x += Math.cos(a) * width;
      point.z += Math.sin(a) * width;
      point.y += 0.49 * Math.sin(a) * width + (rng() - 0.5) * 0.05;
      point.y = Math.max(-0.044, point.y);
      streak = 0.24 + 0.49 * Math.pow(rng(), 1.45) + 0.16 * Math.sin(u * Math.PI);
      activation = 0.22 + (1 - u) * 0.72 + rng() * 0.21;
    } else {
      const r = 0.52 + Math.pow(rng(), 1.54) * 6.64;
      point.set(Math.cos(a) * r, -0.046 + Math.pow(rng(), 3.1) * 0.28, Math.sin(a) * r);
      streak = 0.16 + seed * 0.43;
      activation = 0.04 + rng() * 1.7 + r * 0.14;
    }
    data.set([seed, streak, activation, kind], i * 4);
  }, random);
  const drift = buildPoints(scene, 'Inward drifting winter dust', STARS, 'aSeed', driftVertex, (i, point, data, rng) => {
    point.set(1.9 + Math.pow(rng(), 0.68) * 6.7, rng() * TAU, Math.pow(rng(), 2.1) * 0.54);
    data.set([rng(), rng(), rng(), rng()], i * 4);
  }, random);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(17, 16), new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uTreeMid, uTreeTip, uAuroraBase, uAuroraMid },
    vertexShader: glowVertex, fragmentShader: glowFragment,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  glow.rotation.x = -Math.PI * 0.5;
  glow.position.set(0, -0.051, 0.16);
  glow.name = 'Blue mint snow reflection';
  scene.add(glow);
  return {
    update(time, quality, dpr) {
      drift.visible = time < SHOW.spiral;
      drift.geometry.setDrawRange(0, [STARS, 5800, 3600][quality]);
      grounded.geometry.setDrawRange(0, [ROOT_DUST, 13700, 9400][quality]);
      for (const points of [grounded, drift]) {
        points.material.uniforms.uTime.value = time;
        points.material.uniforms.uDpr.value = dpr;
      }
      glow.material.uniforms.uTime.value = time;
    },
    rootCount: ROOT_COUNT,
  };
}
