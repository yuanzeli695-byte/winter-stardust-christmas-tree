import { SHOW, TAU, randomGenerator } from './choreography.js';

export const AUTO_START = SHOW.star + 1.42;
export const WAVE_DURATION = 14.5;
export const WAVE_SLOTS = 3;
export const COUNTS = { mid: [94, 130, 168], near: [6, 8, 10], far: [36, 49, 64] };
export const GROUND_GRID = { x: 5.5, z: -32.5, dx: 3.6, dz: 6, size: 5 };

export const lerp = (a, b, t) => a + (b - a) * t;
export function ease(a, b, value) {
  const t = Math.min(1, Math.max(0, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function makePear(THREE) {
  const profile = [
    [0, -1.24], [0.092, -1.23], [0.10, -1.17], [0.050, -1.115],
    [0.15, -1.06], [0.32, -0.96], [0.53, -0.80], [0.73, -0.59],
    [0.89, -0.35], [0.98, -0.08], [1.00, 0.19], [0.96, 0.44],
    [0.85, 0.68], [0.69, 0.87], [0.48, 1.01], [0.24, 1.095], [0, 1.12],
  ];
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 18);
}

export function makeHeart(THREE) {
  const sections = 64, rings = 13, depth = 0.56, centerY = 0.08;
  const positions = [0, centerY, depth], indices = [];
  for (let row = 1; row < rings; row++) {
    const arc = Math.PI * row / rings;
    const width = Math.sin(arc), z = depth * Math.cos(arc);
    for (let j = 0; j < sections; j++) {
      const t = TAU * j / sections;
      const x = Math.sin(t) ** 3;
      const y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) / 14.5;
      positions.push(width * x, centerY + width * (y - centerY), z);
    }
  }
  const back = positions.length / 3;
  positions.push(0, centerY, -depth);
  for (let j = 0; j < sections; j++) {
    const next = (j + 1) % sections;
    indices.push(0, 1 + next, 1 + j);
    for (let row = 0; row < rings - 2; row++) {
      const a = 1 + row * sections;
      indices.push(a + j, a + next, a + j + sections, a + next, a + next + sections, a + j + sections);
    }
    const last = back - sections;
    indices.push(last + j, last + next, back);
  }
  const stem = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.985, 0), new THREE.Vector3(0.055, -1.27, 0.036),
    new THREE.Vector3(0.25, -1.47, 0.12), new THREE.Vector3(0.23, -1.66, 0.052),
    new THREE.Vector3(0.12, -1.91, -0.095), new THREE.Vector3(0.28, -2.13, -0.11),
  ]), 16, 0.022, 6, false);
  const stemPositions = stem.getAttribute('position');
  for (let i = 0; i < stemPositions.array.length; i++) positions.push(stemPositions.array[i]);
  for (const index of stem.index.array) indices.push(back + 1 + index);
  const metal = new Float32Array(positions.length / 3).fill(1, back + 1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aMetal', new THREE.BufferAttribute(metal, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  stem.dispose();
  return geometry;
}

function makeWave(THREE, slot, palette) {
  const random = randomGenerator(0x3459185 + Math.imul(slot, 0x9e3779b9));
  const between = (a, b) => lerp(a, b, random());
  const jitter = (i, n) => (i + between(0.13, 0.87)) / n;
  const mid = [], near = [], far = [];
  const pearlOrder = [0, 2, 1, 2, 3, 0, 1, 3];
  let pearlIndex = slot;
  function record(x, y, z, radius, rise, woodsLift = 0, kind = 0) {
    const light = kind === 2;
    const seed = random();
    const tone = light ? 0 : pearlOrder[(pearlIndex++) % pearlOrder.length];
    const neighbor = light ? 2 : (tone + 1 + Math.floor(random() * 3)) % palette.length;
    const color = palette[tone].clone().lerp(palette[neighbor], between(0.045, 0.15)).multiplyScalar(between(0.92, 1.01));
    return { x, y, z, radius, rise, woodsLift, kind, shore: kind === 1, seed, color, slot,
      delay: between(0.0, kind === 3 ? 0.82 : light ? 1.72 : 1.46), priority: random(), tier: 0 };
  }

  // Two strata outside the canopy and a wider, higher arc with a gap at the topper.
  for (const side of [-1, 1]) {
    for (let row = 0; row < 9; row++) for (let column = 0; column < 6; column++) {
      const depth = between(36.5, 62.0);
      const h = jitter(row, 9), u = jitter(column, 6);
      const slope = side < 0 ? lerp(-0.550, -0.152, u) : lerp(0.136, 0.345, u);
      const y = 5.05 + depth * lerp(-0.009, 0.221, h);
      mid.push(record(depth * slope, y, 26.85 - depth, between(0.163, 0.289), between(0.068, 0.227), 3.7 * (1 - ease(5, 11, y))));
    }
    for (let row = 0; row < 2; row++) for (let column = 0; column < 7; column++) {
      const depth = between(42, 63), u = jitter(column, 7);
      const slope = side < 0 ? lerp(-0.543, -0.083, u) : lerp(0.077, 0.342, u);
      const y = 5.05 + depth * lerp(0.224, 0.279, jitter(row, 2));
      mid.push(record(depth * slope, y, 26.85 - depth, between(0.151, 0.275), between(0.045, 0.135)));
    }
    for (let i = 0; i < 5; i++) {
      const depth = between(16.8, 23.6);
      const slope = side < 0 ? between(-0.584, -0.429) : between(0.228, 0.314);
      near.push(record(depth * slope, lerp(1.7, 7.35, jitter(i, 5)), 26.85 - depth,
        between(0.34, 0.54), between(0.205, 0.305), 0.18, 3));
    }
  }

  // The lake sees low balloons beyond its shore, on the continuation of the view ray.
  for (let row = 0; row < 8; row++) for (let column = 0; column < 4; column++) {
    const t = jitter(row, 8), u = jitter(column, 4);
    const x = 9.9 + 4.95 * t + 5.15 * (u - 0.5);
    const z = -16.1 - 12.2 * t;
    const y = 0.76 + 0.44 * t + 0.40 * u;
    mid.push(record(x, y, z, between(0.17, 0.277), between(0.035, 0.078), between(4.45, 6.4), 1));
  }
  for (let i = 0; i < 48; i++) {
    const depth = between(62, 105);
    const u = jitter(i % 12, 12), v = jitter(Math.floor(i / 12), 4);
    far.push(record(depth * lerp(-0.62, 0.40, u), 5.05 + depth * lerp(0.045, 0.264, v),
      26.85 - depth, between(0.112, 0.235), between(0.020, 0.112), 1.8 * (1 - v), 2));
  }
  for (let i = 0; i < 16; i++) {
    const y = between(2.9, 5.8);
    const ray = 5.67 / (6.01 + y);
    const u = jitter(i % 4, 4), v = jitter(Math.floor(i / 4), 4);
    const waterX = 6.65 + 5.0 * v + 2.8 * (u - 0.5);
    const waterZ = -9.9 - 7.2 * v + 2.3 * (u - 0.5);
    far.push(record(waterX / ray, y, 26.85 + (waterZ - 26.85) / ray,
      between(0.14, 0.24), between(0.026, 0.072), 3.1, 2));
  }

  function order(population, counts) {
    population.sort((a, b) => a.priority - b.priority);
    let start = 0;
    return counts.flatMap((end, tier) => {
      const batch = population.slice(start, end).sort((a, b) => a.z - b.z);
      for (const item of batch) item.tier = tier;
      start = end;
      return batch;
    });
  }
  return { mid: order(mid, COUNTS.mid), near: order(near, COUNTS.near), far: order(far, COUNTS.far) };
}

function instanceGeometry(THREE, form, records) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(form.index);
  for (const key of Object.keys(form.attributes)) geometry.setAttribute(key, form.attributes[key]);
  const origin = new Float32Array(records.length * 4), route = new Float32Array(records.length * 4);
  const flight = new Float32Array(records.length * 3), tint = new Float32Array(records.length * 3);
  for (const [i, p] of records.entries()) {
    origin.set([p.x, p.y, p.z, p.radius], i * 4);
    route.set([p.slot, p.woodsLift, p.kind, p.tier], i * 4);
    flight.set([p.delay, p.rise, p.seed], i * 3);
    tint.set([p.color.r, p.color.g, p.color.b], i * 3);
  }
  geometry.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(origin, 4));
  geometry.setAttribute('aRoute', new THREE.InstancedBufferAttribute(route, 4));
  geometry.setAttribute('aFlight', new THREE.InstancedBufferAttribute(flight, 3));
  geometry.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  geometry.instanceCount = 0;
  return geometry;
}

export function makeField(THREE) {
  const palette = ['#FFE3B3', '#FFB5D2', '#FFF8F0', '#D2C2FF'].map(hex => new THREE.Color(hex));
  const waves = Array.from({ length: WAVE_SLOTS }, (_, slot) => makeWave(THREE, slot, palette));
  const pear = makePear(THREE);
  const mid = instanceGeometry(THREE, pear, waves.flatMap(wave => wave.mid));
  const near = instanceGeometry(THREE, pear, waves.flatMap(wave => wave.near));
  const far = instanceGeometry(THREE, new THREE.PlaneGeometry(2, 2), waves.flatMap(wave => wave.far));
  const threads = instanceGeometry(THREE, new THREE.PlaneGeometry(2, 1, 1, 12), waves.flatMap(wave => {
    const all = [...wave.mid, ...wave.near];
    return all.sort((a, b) => a.tier - b.tier || a.z - b.z);
  }));
  return { waves, mid, near, far, threads };
}

export function sampleGround(grid, x, z) {
  const { x: startX, z: startZ, dx, dz, size } = GROUND_GRID;
  const u = Math.min(size - 1, Math.max(0, (x - startX) / dx));
  const v = Math.min(size - 1, Math.max(0, (z - startZ) / dz));
  const column = Math.min(size - 2, Math.floor(u)), row = Math.min(size - 2, Math.floor(v));
  const i = row * size + column;
  return lerp(lerp(grid[i], grid[i + 1], u - column), lerp(grid[i + size], grid[i + size + 1], u - column), v - row);
}

// CPU counterpart of the shader flight for inspection and projection checks.
export function sampleFlight(p, waveAge, detail, woods, grid, gain, phaseOffset) {
  const t = Math.max(0, waveAge - p.delay);
  const phase = (p.seed + phaseOffset) * TAU;
  const fade = waveAge - 0.44 * p.delay - 0.30 * p.seed;
  const alpha = gain * ease(0, 0.67, t) * (1 - ease(11.02, 13.49, fade)) * ease(0, 1, detail - p.tier + 1);
  const radius = p.radius * lerp(0.68, 1.0, ease(0, 1.4, t));
  const x = p.x + (0.06 + 0.08 * p.seed) * t + 0.29 * (Math.sin(0.61 * t + phase) - Math.sin(phase));
  const z = p.z - (0.05 + 0.075 * p.seed) * t + 0.22 * (Math.cos(0.52 * t + phase) - Math.cos(phase));
  let y = p.y;
  if (p.kind === 0) y = lerp(0.48 + 0.94 * p.seed, y, ease(0, 4.65 + 1.22 * p.seed, t));
  if (p.kind === 3) y = lerp(-2.25 - 2.08 * p.seed, y, ease(0, 2.35 + 1.48 * p.seed, t));
  y += p.rise * t + 0.19 * Math.sin(t * 1.03 + phase) - 0.25 * (1 - ease(0, 1.55, t));
  if (p.shore) y = Math.max(y, sampleGround(grid, x, z) + 0.12 + 4.20 * radius);
  y += p.woodsLift * woods;
  return { position: [x, y, z], radius, alpha };
}
