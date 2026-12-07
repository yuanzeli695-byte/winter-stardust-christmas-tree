import * as THREE from 'three';
import { canopyRadius, randomGenerator, SHOW, TAU, TREE } from './choreography.js';

const DUST_COUNT = 272_000;
const LAMP_COUNT = 3264;
const ORNAMENT_COUNT = 100;
const GIFT_COUNT = 18;
const { clamp, lerp, smoothstep } = THREE.MathUtils;

function primaryPoint(branch, t, point) {
  const reach = lerp(0.09, branch.length, t);
  const side = branch.bend * (0.62 * Math.sin(Math.PI * t) + 0.53 * t * t);
  point.x = branch.originX + branch.dx * reach - branch.dz * side;
  point.z = branch.originZ + branch.dz * reach + branch.dx * side;
  point.y = branch.height + branch.lift * Math.sin(t * Math.PI)
    - branch.sag * Math.pow(t, 2.1) + branch.curl * smoothstep(t, 0.76, 1);
  return point;
}

function createSkeleton(random) {
  const branches = [];
  const point = new THREE.Vector3();
  for (let tier = 0; tier < TREE.tiers; tier++) {
    const u = (tier + 0.19) / TREE.tiers;
    const height = TREE.skirt + (TREE.height - TREE.skirt) * u + (random() - 0.5) * 0.19;
    const count = clamp(Math.round(15.2 - u * 5 + (random() - 0.5) * 3.2), 9, 16);
    const phase = tier * 2.39996323 + (random() - 0.5) * 0.44;
    const outerRadius = canopyRadius(u);
    for (let j = 0; j < count; j++) {
      const azimuth = phase + TAU * (j + 0.48 * (random() - 0.5)) / count;
      const length = outerRadius * (0.69 + 0.40 * random() + 0.12 * Math.sin(azimuth * 3 + tier * 1.19));
      const branch = {
        length, height: height + (random() - 0.5) * (0.13 + 0.23 * (1 - u)),
        dx: Math.cos(azimuth), dz: Math.sin(azimuth), azimuth,
        originX: 0.085 * Math.sin(height * 0.52), originZ: 0.067 * Math.sin(height * 0.71),
        lift: (0.07 + 0.19 * random()) * (1 - u * 0.56),
        sag: 0.034 + (0.22 + 0.54 * random()) * Math.pow(1 - u, 1.1),
        curl: 0.033 + (0.062 + 0.15 * random()) * (1 - 0.60 * u),
        bend: (random() - 0.5) * length * 0.28, twigs: [],
      };
      const joints = Math.round(4 + (1 - u) * 3.2 + 1.5 * random());
      for (let joint = 0; joint < joints; joint++) {
        for (const side of [-1, 1]) {
          const t = 0.24 + 0.72 * (joint + 0.72 * random()) / joints;
          primaryPoint(branch, t, point);
          const tilt = azimuth + side * (0.46 + 0.66 * random()) + (random() - 0.5) * 0.20;
          const reach = (0.055 + (0.135 + 0.11 * random()) * length) * Math.sin(Math.PI * (0.13 + 0.76 * t));
          branch.twigs.push({
            x: point.x, y: point.y, z: point.z, reach, dx: Math.cos(tilt), dz: Math.sin(tilt),
            droop: reach * (0.06 + 0.22 * random()), loft: 0.035 + reach * (0.14 + 0.33 * random()), t,
          });
        }
      }
      branches.push(branch);
    }
  }
  let total = 0;
  for (const branch of branches) {
    total += Math.pow(branch.length, 0.95);
    branch.weight = total;
  }
  return { branches, total };
}

function giftGapPenalty(branches, anchor, angle, point) {
  const x = anchor.x + 0.14 * Math.cos(angle);
  const y = anchor.y - 0.38;
  const z = anchor.z + 0.14 * Math.sin(angle);
  const clearance = 0.45 ** 2;
  let penalty = 0;
  for (const branch of branches) {
    if (Math.abs(branch.height - y) > 1.2) continue;
    const reach = (x - branch.originX) * branch.dx + (z - branch.originZ) * branch.dz;
    if (reach < 0 || reach > branch.length + 0.85) continue;
    primaryPoint(branch, clamp((reach - 0.09) / (branch.length - 0.09), 0, 1), point);
    const spineDistance = (point.x - x) ** 2 + (point.y - y) ** 2 + (point.z - z) ** 2;
    penalty += Math.max(0, 1 - spineDistance / clearance);
    for (const twig of branch.twigs) {
      const along = clamp((x - twig.x) * twig.dx + (z - twig.z) * twig.dz, 0, twig.reach);
      const t = along / twig.reach;
      const dx = twig.x + twig.dx * along - x;
      const dz = twig.z + twig.dz * along - z;
      const dy = twig.y + twig.loft * t ** 1.71 - twig.droop * t * t - y;
      penalty += 0.38 * Math.max(0, 1 - (dx * dx + dy * dy + dz * dz) / clearance);
    }
  }
  return penalty;
}

function createGiftAnchors(skeleton) {
  const random = randomGenerator(25122518);
  const bands = [0.23, 0.38, 0.53];
  const usedBranches = new Set();
  const anchor = new THREE.Vector3();
  const nearbyPoint = new THREE.Vector3();
  return Array.from({ length: GIFT_COUNT }, (_, i) => {
    const band = (i + 1) % bands.length;
    const targetHeight = TREE.skirt + (TREE.height - TREE.skirt) * bands[band];
    const targetAngle = TAU * (i + 0.25 + (random() - 0.5) * 0.46) / GIFT_COUNT;
    let bestScore = Infinity;
    let bestAnchor;
    let bestBranch;
    for (const branch of skeleton.branches) {
      const heightDistance = Math.abs(branch.height - targetHeight);
      if (heightDistance > 0.85 || usedBranches.has(branch)) continue;
      for (const t of [0.90, 0.95, 0.99]) {
        primaryPoint(branch, t, anchor);
        const angle = Math.atan2(anchor.z, anchor.x);
        const angularDistance = Math.abs(Math.atan2(Math.sin(angle - targetAngle), Math.cos(angle - targetAngle)));
        const u = clamp((anchor.y - TREE.skirt) / (TREE.height - TREE.skirt), 0, 1);
        const depth = Math.max(0, 1.07 - Math.hypot(anchor.x, anchor.z) / canopyRadius(u));
        const score = 4.3 * angularDistance + 0.45 * heightDistance + 0.72 * depth;
        if (score >= bestScore) continue;
        const scoreWithGap = score + 0.32 * giftGapPenalty(skeleton.branches, anchor, angle, nearbyPoint);
        if (scoreWithGap >= bestScore) continue;
        bestScore = scoreWithGap;
        bestBranch = branch;
        bestAnchor = { x: anchor.x, y: anchor.y, z: anchor.z, angle };
      }
    }
    usedBranches.add(bestBranch);
    return { ...bestAnchor, delay: 0.10 + (i % 6) * 0.23 + band * 0.14 + random() * 0.28 };
  });
}

function chooseBranch(skeleton, random) {
  const { branches, total } = skeleton;
  const draw = random() * total;
  let lo = 0;
  let hi = branches.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (draw < branches[mid].weight) hi = mid;
    else lo = mid + 1;
  }
  return branches[lo];
}

function needlePoint(branch, p, random) {
  const spine = random() < 0.17;
  const twig = branch.twigs[Math.floor(random() * branch.twigs.length)];
  const t = spine ? 0.10 + 0.90 * Math.pow(random(), 0.69) : twig.t;
  const s = random();
  const side = random() < 0.5 ? -1 : 1;
  const spray = (random() + random() - 1) * (0.074 + 0.032 * branch.length);
  const loft = (random() + random() - 1) * (0.052 + 0.030 * branch.length);
  if (spine) {
    primaryPoint(branch, t, p);
    const n = side * (0.024 + s * (0.048 + branch.length * 0.024)) + spray;
    p.x -= branch.dz * n;
    p.z += branch.dx * n;
    p.y += loft;
  } else {
    const f = 0.14 + 0.90 * s;
    const reach = twig.reach * f;
    const ribs = Math.sin(f * Math.PI) * (0.026 + 0.115 * twig.reach);
    const lateral = side * ribs * Math.sqrt(random()) + spray * (0.46 + 0.48 * (1 - f));
    p.x = twig.x + twig.dx * reach - twig.dz * lateral;
    p.z = twig.z + twig.dz * reach + twig.dx * lateral;
    p.y = twig.y - twig.droop * f * f + twig.loft * Math.pow(f, 1.71) + loft;
  }
  return { upper: smoothstep(loft, -0.08, 0.11), tip: smoothstep(t + (spine ? 0.06 : s * 0.19), 0.76, 1.05) };
}

function lattice(x, y, z) {
  let h = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801) ^ Math.imul(z, 2798796415);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

function valueNoise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx *= fx * (3 - 2 * fx);
  fy *= fy * (3 - 2 * fy);
  fz *= fz * (3 - 2 * fz);
  const near = lerp(lerp(lattice(ix, iy, iz), lattice(ix + 1, iy, iz), fx), lerp(lattice(ix, iy + 1, iz), lattice(ix + 1, iy + 1, iz), fx), fy);
  const far = lerp(lerp(lattice(ix, iy, iz + 1), lattice(ix + 1, iy, iz + 1), fx), lerp(lattice(ix, iy + 1, iz + 1), lattice(ix + 1, iy + 1, iz + 1), fx), fy);
  return lerp(near, far, fz);
}

function fbmNoise(pos) {
  let { x, y, z } = pos;
  x *= 0.66;
  y *= 0.71;
  z *= 0.66;
  let amplitude = 0.53;
  let noise = 0;
  for (let octave = 0; octave < 4; octave++) {
    noise += amplitude * (valueNoise(x, y, z) - 0.5);
    x = 2.03 * x + 3.67;
    y = 2.03 * y - 1.44;
    z = 2.03 * z + 2.17;
    amplitude *= 0.5;
  }
  return noise;
}

const vertexShader = /* glsl */`
  uniform float uTime;
  uniform float uDpr;
  uniform float uDensity;
  uniform float uWishAge;
  uniform vec3 uTreeCore;
  uniform vec3 uTreeMid;
  uniform vec3 uTreeTip;
  uniform vec3 uTreeLight;
  uniform vec3 uTreeLightTip;
  uniform vec3 uTreeAccent;
  attribute vec4 aGrowth;
  attribute vec3 aPaletteMix;
  attribute vec3 aDetail;
  varying vec3 vTint;
  varying float vAlpha;
  varying float vSpark;

  void main() {
    float seed = aGrowth.w;
    float radial = aGrowth.y;
    float frost = aGrowth.z;
    float waveAge = (uTime - ${SHOW.spiral}) * 1.36 - aGrowth.x;
    #if FIELD == 0
      float open = smoothstep(-0.12, 1.0 + radial * 0.33, waveAge);
    #else
      float age = uTime - ${SHOW.ornaments} - aDetail.y;
      float open = smoothstep(0.0, 0.58 + seed * 0.69, age);
    #endif
    if (open < 0.001) {
      gl_Position = vec4(2.0, 0.0, 0.0, 1.0);
      gl_PointSize = 1.0;
      vAlpha = 0.0;
      vTint = vec3(0.0);
      vSpark = 0.0;
      return;
    }

    vec3 p = position;
    #if FIELD == 0
      float extend = smoothstep(-0.19, 1.50, waveAge);
      p.xz *= mix(0.70 + 0.13 * (1.0 - radial), 1.0, extend);
      p.y -= (1.0 - extend) * (0.044 + radial * 0.13);
    #endif
    float sway = sin(uTime * 0.79 + p.y * 0.81 + aDetail.z * 5.0);
    p.x += sway * (0.010 + 0.045 * radial) * (p.y / ${TREE.height.toFixed(1)});
    p.z += 0.019 * radial * sin(uTime * 0.64 + p.y * 0.71 + seed * 15.0);
    vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    float perspective = clamp(26.7 / -viewPosition.z, 0.68, 1.31);
    float nearSide = smoothstep(0.73, 1.22, perspective);
    float flicker = 0.74 + 0.26 * sin(uTime * (0.90 + seed * 1.80) + seed * 341.2);
    float spark = pow(max(0.0, sin(uTime * (1.01 + seed * 2.09) + seed * 205.0)), 18.0);
    vSpark = spark;
    #if FIELD == 0
      float floral = 0.16 * exp(-pow((waveAge - 0.85) * 2.1, 2.0));
      float wave = exp(-pow((uTime - ${SHOW.ornaments} - radial * 1.35 - p.y * 0.025) * 1.75, 2.0));
      float breathe = 1.0 + 0.19 * wave + 0.035 * sin(uTime * 1.64 + radial * 3.0 + p.y * 0.12);
      float brightness = 0.91 + 0.25 * frost + 0.22 * nearSide;
      float size = (0.84 + aDetail.x * 1.61 + 0.18 * spark) * mix(0.56, 1.0, extend);
      gl_PointSize = size * uDpr * perspective;
      vec3 tint = mix(uTreeCore, uTreeMid, aPaletteMix.x);
      tint = mix(tint, uTreeTip, aPaletteMix.y);
      vTint = tint * brightness * (1.0 + spark * (0.22 + frost * 0.44));
      vAlpha = (open + floral) * (0.105 + 0.187 * radial + 0.105 * frost) * flicker * breathe * uDensity;
      if (uWishAge >= 0.0) {
        float distanceFromStar = length(vec3(p.x * 0.77, ${TREE.height.toFixed(1)} - p.y, p.z * 0.77));
        float band = (distanceFromStar - 7.2 * uWishAge) * 1.5;
        float grains = smoothstep(0.59, 0.94, seed) * (0.22 + 0.78 * frost);
        float glimmer = exp(-band * band) * grains * (1.0 - smoothstep(1.25, 1.9, uWishAge));
        vTint += glimmer * vec3(1.65, 1.20, 0.73);
        vAlpha *= 1.0 + 0.95 * glimmer;
        gl_PointSize *= 1.0 + 0.31 * glimmer;
      }
    #elif FIELD == 1
      float breathing = 0.66 + 0.34 * sin(uTime * (1.72 + 0.86 * aDetail.z) + aDetail.z * 35.0 + seed * 2.0);
      gl_PointSize = (1.23 + aDetail.x * 1.62 + 0.44 * spark) * uDpr * perspective * mix(0.65, 1.0, open);
      vec3 tint = mix(uTreeLight, uTreeLightTip, aPaletteMix.x);
      vTint = tint * (1.22 + 2.28 * spark);
      vAlpha = open * (0.12 + 0.26 * breathing + 0.21 * spark) * mix(0.64, 1.0, nearSide);
    #else
      float breathing = 0.70 + 0.30 * sin(uTime * (1.45 + 0.53 * seed) + aDetail.z * 35.0);
      gl_PointSize = (5.8 + 8.8 * aDetail.x) * uDpr * perspective * mix(0.64, 1.0, open);
      vec3 glass = mix(uTreeMid, uTreeTip, 0.36);
      vec3 tint = mix(uTreeLight, uTreeLightTip, aPaletteMix.x);
      tint = mix(tint, glass, aPaletteMix.y);
      tint = mix(tint, uTreeAccent, aPaletteMix.z);
      vTint = tint * (1.11 + 0.54 * spark);
      vAlpha = open * (0.14 + 0.22 * breathing + 0.08 * spark) * mix(0.77, 1.0, nearSide);
    #endif
  }
`;

const fragmentShader = /* glsl */`
  uniform vec3 uTreeLightTip;
  varying vec3 vTint;
  varying float vAlpha;
  varying float vSpark;
  void main() {
    if (vAlpha < 0.002) discard;
    vec2 q = 2.0 * gl_PointCoord - 1.0;
    float r2 = dot(q, q);
    if (r2 > 1.0) discard;
    float edge = 1.0 - smoothstep(0.38, 1.0, r2);
    #if FIELD == 2
      vec2 glint = q - vec2(-0.25, -0.29);
      float crescent = exp(-dot(glint, glint) * 16.0);
      float disk = exp(-r2 * 4.65);
      float softRim = exp(-abs(r2 - 0.54) * 14.0) * (0.043 + 0.047 * q.y);
      vec3 tint = vTint * (0.46 + 0.44 * disk) + uTreeLightTip * (0.55 * crescent);
      gl_FragColor = vec4(tint, edge * vAlpha * (0.15 + disk * 0.65 + crescent * 0.42 + softRim));
    #else
      float core = exp(-r2 * 3.16);
      float corona = (0.12 + 0.12 * vSpark) * exp(-r2 * 1.3);
      gl_FragColor = vec4(vTint, vAlpha * edge * (core + corona));
    #endif
  }
`;

function buildField(kind, count, skeleton, clusters, random, group, uniforms) {
  const positions = new Float32Array(count * 3);
  const growth = new Float32Array(count * 4);
  const paletteMix = new Float32Array(count * 3);
  const detail = new Float32Array(count * 3);
  const point = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    let softness = 0;
    let tip = 0;
    let clusterDelay = 0;
    let phase = random();
    if (kind === 0) {
      const branch = chooseBranch(skeleton, random);
      const needle = needlePoint(branch, point, random);
      tip = needle.tip;
      softness = needle.upper;
      phase = (branch.azimuth * 0.134 + branch.height * 0.047) % 1;
      if (i < 780) {
        const u = random();
        const a = random() * TAU;
        const r = Math.sqrt(random()) * (0.084 + 0.18 * (1 - u));
        point.set(Math.cos(a) * r - 0.043 * u, 10.28 + 0.77 * u, Math.sin(a) * r);
        tip = 0.19 + 0.31 * u;
      }
    } else {
      const cluster = clusters[i % clusters.length];
      phase = cluster.phase;
      clusterDelay = cluster.delay + random() * (kind === 1 ? 0.46 : 0.70);
      const branch = cluster.branch;
      const p = cluster.anchor;
      const scatter = kind === 1 ? cluster.spread : 0.11;
      const n = (random() + random() - 1) * scatter;
      const t = (random() + random() - 1) * scatter * 1.1;
      point.set(p.x + n * branch.dx - t * branch.dz, p.y + (random() - 0.62) * scatter * 0.80,
        p.z + n * branch.dz + t * branch.dx);
    }

    const yNorm = clamp(point.y / TREE.height, 0, 1);
    const u = clamp((point.y - TREE.skirt) / (TREE.height - TREE.skirt), 0, 1);
    const radialNorm = clamp(Math.hypot(point.x, point.z) / Math.max(0.21, canopyRadius(u)), 0, 1);
    const edgeSnow = tip * softness * smoothstep(radialNorm, 0.59, 0.98);
    let awakeTime = 0;
    const j = i * 3;
    // Keep color sampling in this order so all subsequent geometry draws stay seeded identically.
    if (kind === 0) {
      awakeTime = yNorm * 3.8 + radialNorm * 1.15 + fbmNoise(point) * 0.75;
      const outside = smoothstep(radialNorm, 0.22, 0.87);
      const outerTips = Math.max(tip, smoothstep(radialNorm, 0.72, 1.0));
      const grain = yNorm * 0.23 + random() * 0.73;
      const mids = outside * (0.68 + 0.32 * outerTips) * (0.51 + 0.48 * random());
      paletteMix[j] = lerp(0.026 + 0.055 * grain, 1, mids);
      let frostCoverage = Math.pow(edgeSnow, 0.74) * (0.44 + 0.50 * Math.pow(random(), 1.75));
      if (random() < 0.052 * edgeSnow) frostCoverage = lerp(frostCoverage, 1, 0.67);
      paletteMix[j + 1] = frostCoverage;
    } else if (kind === 1) {
      paletteMix[j] = 0.13 + random() * 0.60;
    } else {
      const hue = random();
      paletteMix[j] = hue < 0.35 ? 1 : 0;
      paletteMix[j + 1] = hue >= 0.65 && hue < 0.93 ? 1 : 0;
      paletteMix[j + 2] = hue >= 0.93 ? 1 : 0;
    }
    positions[j] = point.x;
    positions[j + 1] = point.y;
    positions[j + 2] = point.z;
    growth.set([awakeTime, radialNorm, edgeSnow, random()], i * 4);
    detail.set([Math.pow(random(), 1.34), clusterDelay, phase], j);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aGrowth', new THREE.BufferAttribute(growth, 4));
  geometry.setAttribute('aPaletteMix', new THREE.BufferAttribute(paletteMix, 3));
  geometry.setAttribute('aDetail', new THREE.BufferAttribute(detail, 3));
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, defines: { FIELD: kind },
    uniforms: {
      ...uniforms, uTime: { value: 0 }, uDpr: { value: 1 }, uDensity: { value: 1 }, uWishAge: { value: -1 },
    },
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false,
  });
  const points = new THREE.Points(geometry, material);
  points.name = ['Frost needles on fir branches', 'Clustered lights', 'Optical bokeh ornaments'][kind];
  points.frustumCulled = false;
  group.add(points);
  return points;
}

export function createTree(scene, { uTreeCore, uTreeMid, uTreeTip, uTreeLight, uTreeLightTip, uTreeAccent }) {
  const uniforms = { uTreeCore, uTreeMid, uTreeTip, uTreeLight, uTreeLightTip, uTreeAccent };
  const group = new THREE.Group();
  group.name = 'Fir crown';
  scene.add(group);
  const random = randomGenerator(12252026);
  const skeleton = createSkeleton(random);
  const clusters = Array.from({ length: ORNAMENT_COUNT }, () => {
    const branch = chooseBranch(skeleton, random);
    const u = 0.57 + 0.39 * random();
    const anchor = primaryPoint(branch, u, new THREE.Vector3());
    const phase = random();
    return { branch, anchor, phase, delay: 0.12 + 2.31 * phase + anchor.y * 0.041, spread: 0.13 + branch.length * 0.12 };
  });
  const particles = buildField(0, DUST_COUNT, skeleton, clusters, random, group, uniforms);
  const lamps = buildField(1, LAMP_COUNT, skeleton, clusters, random, group, uniforms);
  const ornaments = buildField(2, ORNAMENT_COUNT, skeleton, clusters, random, group, uniforms);
  const giftAnchors = createGiftAnchors(skeleton);
  const levels = [DUST_COUNT, 228_000, 148_000];
  const fields = [particles, lamps, ornaments];
  let lastQuality = -1;
  return {
    update(time, quality, dpr, wishAge = -1) {
      particles.material.uniforms.uWishAge.value = wishAge;
      group.rotation.y = time * 0.019 + 0.075 * Math.sin(time * 0.29);
      if (quality !== lastQuality) {
        particles.geometry.setDrawRange(0, levels[quality]);
        particles.material.uniforms.uDensity.value = [1, 1.10, 1.28][quality];
        lastQuality = quality;
      }
      for (const points of fields) {
        points.material.uniforms.uTime.value = time;
        points.material.uniforms.uDpr.value = dpr;
      }
      particles.visible = time >= SHOW.spiral;
      lamps.visible = ornaments.visible = time >= SHOW.ornaments;
    },
    count: () => particles.geometry.drawRange.count,
    branchCount: skeleton.branches.length,
    giftAnchors,
  };
}
