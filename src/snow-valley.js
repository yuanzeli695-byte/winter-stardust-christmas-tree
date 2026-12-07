import { randomGenerator } from './choreography.js';
import { frozenLakeGLSL } from './frozen-lake.js';
import { trailVertexGLSL, trailFragmentGLSL } from './valley-trail.js';

const CLEARING_Y = -0.069;
export const TARN_ICE_Y = -0.34;
const LAKE_X = 8.9, LAKE_Z = -13.0;
const LONG = 8.9, SHORT = 3.9;
const AX = 0.63, AZ = -Math.sqrt(1 - AX * AX);


function smooth(low, high, value) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

function shoreline(angle) {
  return 1 + 0.094 * Math.sin(3 * angle + 0.48) + 0.061 * Math.cos(5 * angle - 0.83)
    + 0.038 * Math.sin(8 * angle + 0.72) + 0.021 * Math.cos(11 * angle + 0.36);
}

// Signed distance in metres from the tarn shore, positive towards open water.
// The two smooth fields cut broad inlets and finer irregularities into the bank.
function lattice(x, z, seed) {
  let n = Math.imul(x, 0x21f0aaad) ^ Math.imul(z, 0x1533e2c9) ^ seed;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}

function groundNoise(x, z, seed) {
  const i = Math.floor(x), j = Math.floor(z);
  const u = smooth(0, 1, x - i), v = smooth(0, 1, z - j);
  const a = lattice(i, j, seed), b = lattice(i + 1, j, seed);
  const c = lattice(i, j + 1, seed), d = lattice(i + 1, j + 1, seed);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

function bankDistance(x, z) {
  const dx = x - LAKE_X, dz = z - LAKE_Z;
  if (Math.abs(dx) > 18 || Math.abs(dz) > 20) return -14;
  const u = (dx * AX + dz * AZ) / LONG, v = (-dx * AZ + dz * AX) / SHORT;
  const angle = Math.atan2(v, u);
  const width = 1 / Math.hypot(Math.cos(angle) / LONG, Math.sin(angle) / SHORT);
  const bay = groundNoise(0.24 * x + 0.11 * z, 0.27 * z - 0.07 * x, 81329) - 0.5;
  const inlet = groundNoise(0.83 * x - 0.14 * z, 0.75 * z + 0.22 * x, 64483) - 0.5;
  return (shoreline(angle) - Math.hypot(u, v)) * width + 0.95 * bay + 0.34 * inlet;
}

function clearingBlend(x, z) {
  const north = smooth(1.6, 4.5, -z);
  return smooth(6.75, 9.3 - 1.36 * north, Math.hypot(x, z * (1 + 0.45 * north)));
}

// x, z, length, half-width, inclination across the valley, crest height and curvature.
const BERMS = [
  [-14.5, 8.5, 13.0, 2.4, -0.24, 0.92, 0.98],
  [9.7, 8.3, 7.6, 1.52, -0.41, 0.56, 0.52],
  [-13.5, -5.9, 9.9, 2.55, 0.28, 0.96, 1.33],
  [-23.2, -20.0, 14.5, 4.0, -0.33, 1.63, 1.80],
  [11.8, -23.9, 10.8, 2.15, -0.32, 0.94, 1.00],
  [-5.8, -36.0, 15.5, 3.6, 0.26, 1.30, 1.60],
  [21.2, -45.2, 14.5, 7.4, -0.27, 4.28, 1.70],
  [-32.0, -54.0, 20.0, 8.4, 0.38, 3.6, 2.70],
];

function alpineHeight(x, z, shore, clearing) {
  if (clearing === 0) return CLEARING_Y;
  const rear = smooth(15, 87, -z);
  const valleyWall = smooth(8, 46, Math.abs(x + 5.8 - 3.4 * Math.sin(z * 0.049)));
  const swell = z * 0.19 + x * 0.072 + 0.91 * Math.sin(x * 0.14 - z * 0.032);
  let y = 0.045 + 0.22 * Math.sin(0.105 * x + 0.096 * z + 1.2 * Math.sin(z * 0.052));
  y += 0.14 * Math.cos(swell) + 0.072 * Math.sin(1.91 * swell - 0.18 * x);
  y += rear * (0.42 + valleyWall * 2.48) * (0.77 + 0.23 * Math.cos(0.079 * x + 0.062 * z));
  for (const [cx, cz, length, width, slope, crest, bend] of BERMS) {
    const along = (x - cx) / length;
    if (Math.abs(along) > 3.1) continue;
    const across = (z - cz - (x - cx) * slope - bend * Math.sin(along * 2.3)) / width;
    if (Math.abs(across) > 4.1) continue;
    const slipFace = across / (0.79 + 0.39 * smooth(-0.58, 0.81, across));
    y += crest * Math.exp(-along * along - slipFace * slipFace);
  }

  if (shore > -3.8) {
    const lee = 0.09 + 0.26 * groundNoise(x * 0.27, z * 0.25, 34453);
    const crest = lee * Math.exp(-((shore + 1.15) ** 2) * 1.5) * smooth(0, 0.82, -shore);
    const bank = 0.66 * Math.tanh(-0.66 * shore) + crest;
    // A smooth maximum joins a horizontal ice sheet to a sloping rim. Both are
    // vertices of this surface, so the depth buffer also interpolates during a scene change.
    const join = Math.max(0, 0.14 - Math.abs(bank));
    const surface = TARN_ICE_Y + Math.max(0, bank) + join * join / 0.56;
    y = surface + (y - surface) * smooth(1.25, 3.8, -shore);
  }
  return CLEARING_Y + (y - CLEARING_Y) * clearing;
}

export function snowValleyHeight(x, z) {
  return alpineHeight(x, z, bankDistance(x, z), clearingBlend(x, z));
}

export function frostedWoodsHeight(x, z, clearing = clearingBlend(x, z)) {
  if (clearing === 0) return CLEARING_Y;
  const broad = groundNoise(0.066 * x - 0.035 * z, 0.083 * z + 0.024 * x, 80911);
  const rootMounds = groundNoise(0.21 * x + 0.064 * z, 0.19 * z - 0.045 * x, 29083);
  const left = (x + 12.8) / 8.4, leftBank = (z + 7.8 - 0.24 * x) / 3.3;
  const right = (x - 10.2) / 7.1, rightBank = (z + 13.1 + 0.31 * (x - 10)) / 3.4;
  const depth = smooth(8, 51, -z);
  const height = -0.04 + 0.49 * broad + 0.31 * rootMounds * rootMounds + depth * (0.27 + 0.86 * broad)
    + 0.72 * Math.exp(-left * left - leftBank * leftBank) + 0.53 * Math.exp(-right * right - rightBank * rightBank);
  return CLEARING_Y + (height - CLEARING_Y) * clearing;
}

// Keep half-metre cells through the clearing and shoreline. The eye cannot resolve
// those cells on the far slopes, where spacing increases continuously towards the fog.
function terrainAxis(min, near, far, max, before, middle, after) {
  const points = new Float32Array(before + middle + after + 1);
  const step = (far - near) / middle;
  function apron(i, count, span) {
    return i * step + (span - count * step) * (i / count) ** 2;
  }
  for (let i = 0; i <= before; i++) points[before - i] = near - apron(i, before, near - min);
  for (let i = 1; i <= middle; i++) points[before + i] = near + i * step;
  for (let i = 1; i <= after; i++) points[before + middle + i] = far + apron(i, after, max - far);
  return points;
}

function makeTerrain(THREE) {
  const xs = terrainAxis(-164, -25, 25, 164, 33, 100, 33);
  const zs = terrainAxis(-155, -33, 16, 38, 36, 98, 12);
  const nx = xs.length, nz = zs.length;
  const positions = new Float32Array(nx * nz * 3), normals = new Float32Array(positions.length);
  const woods = new Float32Array(positions.length), banks = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const cell = i + nx * j, k = 3 * cell, x = xs[i], z = zs[j];
    const clearing = clearingBlend(x, z), shore = bankDistance(x, z);
    positions[k] = x; positions[k + 1] = alpineHeight(x, z, shore, clearing); positions[k + 2] = z;
    woods[k] = frostedWoodsHeight(x, z, clearing); banks[cell] = shore;
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const l = Math.max(0, i - 1), r = Math.min(nx - 1, i + 1);
    const b = Math.max(0, j - 1), f = Math.min(nz - 1, j + 1);
    const nxSlope = (positions[(nx * j + l) * 3 + 1] - positions[(nx * j + r) * 3 + 1]) / (xs[r] - xs[l]);
    const nzSlope = (positions[(nx * b + i) * 3 + 1] - positions[(nx * f + i) * 3 + 1]) / (zs[f] - zs[b]);
    const length = Math.hypot(nxSlope, 1, nzSlope), k = (i + nx * j) * 3;
    normals[k] = nxSlope / length; normals[k + 1] = 1 / length; normals[k + 2] = nzSlope / length;
    woods[k + 1] = (woods[(nx * j + l) * 3] - woods[(nx * j + r) * 3]) / (xs[r] - xs[l]);
    woods[k + 2] = (woods[(nx * b + i) * 3] - woods[(nx * f + i) * 3]) / (zs[f] - zs[b]);
  }
  // Both index ranges share the same vertices and normals. Keep the curved Alpine
  // shoreline and feathered snow shelf densely sampled at both detail levels.
  const indices = [], ranges = [];
  function lodAxis(axis, lo, hi, reduced) {
    const used = [];
    for (let i = 0; i < axis.length; i++) {
      if (!reduced || i % 2 === 0 || i === axis.length - 1 || (axis[i] >= lo && axis[i] <= hi)) used.push(i);
    }
    return used;
  }
  for (const reduced of [false, true]) {
    const ix = lodAxis(xs, 0, 17, reduced), iz = lodAxis(zs, -23, -3, reduced);
    const start = indices.length;
    for (let j = 0; j < iz.length - 1; j++) for (let i = 0; i < ix.length - 1; i++) {
      const a = ix[i] + nx * iz[j], b = ix[i + 1] + nx * iz[j];
      const c = ix[i] + nx * iz[j + 1], d = ix[i + 1] + nx * iz[j + 1];
      indices.push(a, c, b, b, c, d);
    }
    ranges.push({ start, count: indices.length - start });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('aWoods', new THREE.BufferAttribute(woods, 3));
  geometry.setAttribute('aBank', new THREE.BufferAttribute(banks, 1));
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(indices), 1));
  geometry.setDrawRange(0, ranges[0].count);
  return { geometry, ranges };
}

// A small, periodic, mip-filtered grain tile is shared by powder, ice and spindrift.
function makeWindGrain(THREE) {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  const random = randomGenerator(0x93229b), channels = new Float32Array(4);
  const scales = [4, 8, 16, 32, 64].map((cells, index) => ({
    cells, grid: Float32Array.from({ length: cells * cells * 4 }, random), weight: 0.55 ** index,
  }));
  const sum = scales.reduce((total, scale) => total + scale.weight, 0);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    channels.fill(0);
    for (const { cells, grid, weight } of scales) {
      const u = (x + 0.5) * cells / size, v = (y + 0.5) * cells / size;
      const a = Math.floor(u), b = Math.floor(v), nextX = (a + 1) % cells, nextY = (b + 1) % cells;
      const fx = smooth(0, 1, u - a), fy = smooth(0, 1, v - b);
      const i0 = 4 * (b * cells + a), i1 = 4 * (b * cells + nextX);
      const i2 = 4 * (nextY * cells + a), i3 = 4 * (nextY * cells + nextX);
      for (let k = 0; k < 4; k++) {
        const s0 = grid[i0 + k] + fx * (grid[i1 + k] - grid[i0 + k]);
        const s1 = grid[i2 + k] + fx * (grid[i3 + k] - grid[i2 + k]);
        channels[k] += weight * (s0 + fy * (s1 - s0));
      }
    }
    for (let k = 0; k < 4; k++) pixels[(y * size + x) * 4 + k] = Math.round(channels[k] / sum * 255);
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.name = 'Wind-sifted powder grain';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true; texture.needsUpdate = true;
  return texture;
}

// Rasterize branching fractures into the local ice once. Mipmaps conserve the faint
// hairlines as they recede. The two channels hold the split and its frosted margin.
function makeCracks(THREE) {
  const width = 320, height = 160, pixels = new Uint8Array(width * height * 2);
  const random = randomGenerator(0x331b7);
  function raster(ax, ay, bx, by, strength) {
    const sx = bx - ax, sy = by - ay, length2 = Math.max(0.0001, sx * sx + sy * sy);
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - 3)), x1 = Math.min(width - 1, Math.ceil(Math.max(ax, bx) + 3));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - 3)), y1 = Math.min(height - 1, Math.ceil(Math.max(ay, by) + 3));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - ax, dy = y + 0.5 - ay;
      const t = Math.max(0, Math.min(1, (dx * sx + dy * sy) / length2));
      const distance2 = (dx - t * sx) ** 2 + (dy - t * sy) ** 2, k = (x + y * width) * 2;
      pixels[k] = Math.max(pixels[k], Math.round(255 * strength * Math.exp(-2.25 * distance2)));
      pixels[k + 1] = Math.max(pixels[k + 1], Math.round(255 * strength * Math.exp(-0.36 * distance2)));
    }
  }
  function trace(points, weight) {
    let ax = (0.5 + points[0] * 0.4) * width, ay = (0.5 + points[1] * 0.4) * height;
    for (let i = 2; i < points.length; i += 2) {
      const bx = (0.5 + points[i] * 0.4) * width, by = (0.5 + points[i + 1] * 0.4) * height;
      const mx = (ax + bx) * 0.5 + (random() - 0.5) * 1.8, my = (ay + by) * 0.5 + (random() - 0.5) * 1.9;
      const strength = weight * (1 - 0.48 * i / points.length);
      raster(ax, ay, mx, my, strength); raster(mx, my, bx, by, strength);
      ax = bx; ay = by;
    }
  }
  trace([-0.94,-0.47, -0.68,-0.45, -0.50,-0.62, -0.30,-0.58, -0.12,-0.71, 0.07,-0.67, 0.26,-0.75], 0.95);
  trace([-0.50,-0.62, -0.47,-0.78, -0.31,-0.88], 0.73);
  trace([-0.12,-0.71, -0.08,-0.54, 0.05,-0.44, 0.09,-0.29], 0.64);
  trace([1.03,0.26, 0.85,0.24, 0.73,0.35, 0.58,0.31, 0.46,0.44, 0.31,0.42], 0.85);
  trace([0.73,0.35, 0.70,0.51, 0.56,0.61], 0.64);
  trace([-0.53,0.88, -0.40,0.61, -0.24,0.60, -0.11,0.48, -0.02,0.48], 0.76);
  trace([-0.40,0.61, -0.43,0.49, -0.37,0.37], 0.55);
  const texture = new THREE.DataTexture(pixels, width, height, THREE.RGFormat);
  texture.name = 'Fine blue stress fractures';
  texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true; texture.needsUpdate = true;
  return texture;
}

function makeSpindrift(THREE) {
  const positions = [], uvs = [], floors = [], indices = [];
  const banks = [
    [-22, -6.4, 17.5, 0.22, 0.58], [0.3, -24.1, 21.2, -0.27, 0.63], [-27, -38.0, 29, 0.16, 0.9],
  ];
  const steps = 36;
  for (const [left, back, length, slope, thickness] of banks) {
    const base = positions.length / 3;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, x = left + u * length;
      const z = back + (u - 0.5) * length * slope + Math.sin(u * 5.5 + left) * 0.64;
      const floor = snowValleyHeight(x, z), forest = frostedWoodsHeight(x, z);
      floors.push(floor, forest, floor, forest);
      positions.push(x, floor + 0.025, z, x, floor + thickness * (1.08 + 0.20 * Math.sin(7 * u + slope)), z - 0.23);
      uvs.push(u, 0, u, 1);
      if (i < steps) { const a = base + i * 2; indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aFloors', new THREE.Float32BufferAttribute(floors, 2));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geometry.setIndex(indices);
  return geometry;
}

const sharedGLSL = /* glsl */`
  uniform float uTime, uQuality, uAurora, uFogDensity;
  uniform vec3 uFogColor, uAuroraBase, uAuroraMid, uAuroraTip, uMoonDirection, uSceneWeights;
  uniform vec2 uEvents;
  uniform sampler2D uWindGrain;
  varying vec3 vWorld;
  varying float vDepth;
  vec3 air(vec3 light) {
    float opticalDepth = uFogDensity * vDepth;
    return mix(uFogColor, light, exp(-opticalDepth * opticalDepth));
  }
  vec3 auroralLight(vec3 weights) {
    vec3 live = weights.r * uAuroraBase + weights.g * uAuroraMid + weights.b * uAuroraTip;
    vec3 festival = weights.r * vec3(1.0, 0.19, 0.43) + weights.g * vec3(1.0, 0.43, 0.19)
      + weights.b * vec3(1.0, 0.79, 0.38);
    return mix(live, festival, uEvents.y);
  }
  vec3 hashCell(vec2 cell) {
    vec3 p = fract(vec3(cell.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yzz) * p.zyx);
  }
`;

const terrainVertex = /* glsl */`
  uniform vec3 uSceneWeights;
  attribute vec3 aWoods;
  attribute float aBank;
  varying vec3 vWorld, vNormal;
  varying float vDepth, vBank, vTrailDrop;
  ${trailVertexGLSL}
  void main() {
    vec3 surface = position;
    surface.y = dot(uSceneWeights, vec3(position.y, ${CLEARING_Y}, aWoods.x));
    vTrailDrop = 0.0;
    if (uSceneWeights.x > 0.0) {
      float clearing = smoothstep(6.65, 7.60, length(position.xz));
      vTrailDrop = uSceneWeights.x * clearing * trailDepression(position.xz);
      surface.y -= vTrailDrop;
    }
    vec4 world = modelMatrix * vec4(surface, 1.0), eye = viewMatrix * world;
    vec2 slope = (normal.xz / max(normal.y, 0.001)) * uSceneWeights.x + aWoods.yz * uSceneWeights.z;
    vNormal = mat3(modelMatrix) * vec3(slope.x, 1.0, slope.y);
    vWorld = world.xyz; vDepth = -eye.z; vBank = aBank;
    gl_Position = projectionMatrix * eye;
  }
`;

const alpineLakeGLSL = /* glsl */`
  uniform sampler2D uCracks, uTarnLights;
  uniform mat4 uTarnLightProjection;
  uniform vec2 uTarnLightTexel;
  uniform float uTarnLightReady;
  #ifdef HAS_SKY_WEIGHTS
    uniform sampler2D uAirWeights;
    uniform mat4 projectionMatrix;
  #endif

  vec3 reflectedAurora(vec3 ray, vec4 brush) {
    float angle = atan(ray.x, -ray.z);
    float sweep = 0.52 + 0.15 * sin(angle * 11.5 - 0.042 * uTime);
    vec3 field = texture2D(uWindGrain, vec2(angle * 0.69 + 0.005 * uTime,
      ray.y * 0.51 + 0.17 * brush.g)).rgb;
    float column = smoothstep(0.17, 0.77, 0.64 * field.r + 0.36 * brush.r);
    vec3 weights = vec3(0.28 + 0.55 * column, 0.18 + 0.44 * (1.0 - column), 0.13 * field.b);
    weights *= (0.07 + 0.40 * column) * (0.66 + 0.42 * sweep);
    #ifdef HAS_SKY_WEIGHTS
      vec4 clip = projectionMatrix * viewMatrix * vec4(ray, 0.0);
      vec2 uv = 0.5 + 0.5 * clip.xy / max(0.001, clip.w);
      vec2 margin = min(uv, 1.0 - uv);
      float inside = smoothstep(0.0, 0.035, min(margin.x, margin.y));
      vec2 spread = vec2(0.003 + 0.004 * brush.g, 0.009 + 0.012 * brush.b);
      vec3 reflected = 0.46 * texture2D(uAirWeights, uv).rgb;
      reflected += 0.27 * texture2D(uAirWeights, uv + spread).rgb;
      reflected += 0.27 * texture2D(uAirWeights, uv - spread).rgb;
      weights = mix(weights, reflected, inside);
    #endif
    return auroralLight(weights);
  }

  float starlight(vec3 ray) {
    vec2 place = vec2(atan(ray.x, -ray.z) * 109.0, asin(clamp(ray.y, -1.0, 1.0)) * 78.0);
    vec3 star = hashCell(floor(place) + vec2(3.4, 24.1));
    vec2 p = fract(place) - (0.22 + 0.56 * star.xy);
    vec2 width = max(vec2(0.038, 0.092), 0.57 * fwidth(place));
    vec2 delta = p / width;
    float flux = min(1.0, 0.0035 / (width.x * width.y));
    return smoothstep(0.72, 0.93, star.z) * exp(-dot(delta, delta)) * flux;
  }

  float shoreFeathers(vec2 wind, vec4 density) {
    vec2 tile = wind * vec2(0.94, 1.18) + 0.32 * density.rg;
    vec3 seed = hashCell(floor(tile) + vec2(18.2, -2.9));
    vec2 feather = fract(tile) - 0.5 - (seed.rg - 0.5) * 0.16;
    float tilt = seed.b - 0.32;
    vec2 axis = vec2(feather.x + tilt * feather.y, feather.y - tilt * feather.x);
    float t = axis.x + 0.46, vane = abs(axis.y - 0.17 * t * (t - 0.62));
    float width = 0.25 * smoothstep(0.0, 0.21, t) * (1.0 - smoothstep(0.24, 0.91, t));
    float pixel = max(0.012, min(0.10, fwidth(vane)));
    float rim = 1.0 - smoothstep(width - pixel, width + pixel, vane);
    float rib = abs(fract((t - 0.96 * vane) * 5.2 + seed.g) - 0.5);
    float barbs = 1.0 - smoothstep(0.06, 0.19 + 0.45 * pixel, rib);
    float shaft = 1.0 - smoothstep(0.012, 0.034 + 0.5 * pixel, vane);
    float tip = smoothstep(0.015, 0.16, t) * (1.0 - smoothstep(0.74, 0.94, t));
    return max(shaft * 0.56, rim * barbs) * tip * (0.30 + 0.70 * seed.r);
  }

  vec3 alpineTarn(vec3 snow, vec2 wind, vec3 eye, float shore) {
    vec2 d = vWorld.xz - vec2(${LAKE_X}, ${LAKE_Z});
    vec2 local = vec2(dot(d, vec2(${AX}, ${AZ})) / ${LONG}, dot(d, vec2(${-AZ}, ${AX})) / ${SHORT});
    vec4 grain = texture2D(uWindGrain, wind * vec2(0.064, 0.092) + vec2(0.27, 0.46));
    vec2 flow = vec2(dot(wind, vec2(0.69, 0.72)), dot(wind, vec2(-0.72, 0.69)));
    vec4 fleck = texture2D(uWindGrain, flow * vec2(0.31, 0.48) + 0.24 * grain.bg);
    vec4 brush = texture2D(uWindGrain, flow * vec2(0.13, 0.24) + 0.22 * grain.rg
      + vec2(-0.0054, 0.0031) * uTime);
    float edge = shore + 0.77 * (grain.a - 0.5) + 0.38 * (fleck.g - 0.5);
    float pixel = max(0.045, min(0.35, fwidth(edge)));
    float waterline = smoothstep(-0.42 - pixel, 0.72 + pixel, edge);
    float shelf = 0.40 + 0.91 * smoothstep(-0.68, 0.73, -local.y + 0.24 * local.x)
      + 0.85 * (grain.b - 0.42) + 0.38 * (fleck.r - 0.49);
    float ice = 1.0 - smoothstep(shelf - 0.24 - pixel, shelf + 0.34 + pixel, edge);
    vec2 slope = (grain.gr - 0.5) * vec2(0.044, 0.039)
      + (brush.rb - 0.5) * vec2(0.035, 0.055) + (fleck.ag - 0.5) * 0.015;
    vec3 ripple = normalize(vec3(slope.x, 1.0, slope.y)), ray = reflect(-eye, ripple);
    float fresnel = pow(1.0 - max(0.0, dot(eye, ripple)), 3.0);
    vec3 water = vec3(0.011, 0.027, 0.050) + vec3(0.008, 0.018, 0.026) * fresnel;
    float wash = 0.76 + 0.27 * brush.r + 0.14 * grain.b;
    vec3 sky = vec3(0.0);
    if (uAurora > 0.0001) sky = reflectedAurora(ray, brush) * (0.34 + 0.25 * fresnel) * wash;
    water += sky * uAurora * (1.0 + 0.78 * uEvents.x + 0.30 * uEvents.y);
    vec2 towardMoon = (ray.xy - uMoonDirection.xy) * vec2(10.8, 5.3);
    float silver = exp(-dot(towardMoon, towardMoon)) * smoothstep(0.28, 0.75, brush.g);
    water += vec3(0.026, 0.039, 0.054) * silver;
    water += vec3(0.29, 0.40, 0.56) * starlight(ray) * (0.52 + 0.48 * brush.a);

    vec3 glass = mix(vec3(0.024, 0.056, 0.089), vec3(0.068, 0.109, 0.141), fleck.b);
    glass += 0.21 * sky * uAurora + vec3(0.003, 0.010, 0.015) * fresnel;
    vec2 cracks = texture2D(uCracks, local * 0.4 + 0.5).rg;
    glass += vec3(0.017, 0.065, 0.125) * cracks.r - vec3(0.012, 0.029, 0.034) * cracks.g;
    vec3 lake = mix(water, glass, ice * (0.91 + 0.07 * grain.g));
    if (uTarnLightReady > 0.5) {
      vec3 flatRay = vec3(-eye.x, eye.y, -eye.z);
      vec4 clip = uTarnLightProjection * vec4(vWorld.x, ${TARN_ICE_Y}, vWorld.z, 1.0);
      clip += uTarnLightProjection * vec4((ray - flatRay) * (0.18 * length(cameraPosition - vWorld)), 0.0);
      vec2 uv = 0.5 + 0.5 * clip.xy / max(clip.w, 0.0001);
      vec2 border = min(uv, 1.0 - uv);
      float coverage = step(0.0001, clip.w) * smoothstep(0.004, 0.025, min(border.x, border.y));
      vec2 streak = uTarnLightTexel * vec2(0.63, 1.6 + 2.1 * ice + brush.g);
      vec3 lanterns = 0.42 * texture2D(uTarnLights, uv).rgb;
      lanterns += 0.21 * texture2D(uTarnLights, uv + streak * vec2(0.32, 0.78)).rgb;
      lanterns += 0.21 * texture2D(uTarnLights, uv - streak * vec2(0.40, 0.96)).rgb;
      lanterns += 0.16 * texture2D(uTarnLights, uv + streak * vec2(-0.67, 0.17)).rgb;
      lake += lanterns * coverage * (0.30 + 0.34 * fresnel) * (1.0 - 0.58 * ice);
    }
    float rime = (1.0 - smoothstep(0.12, 1.58, edge)) * smoothstep(0.28, 0.73, fleck.r);
    float feathers = shoreFeathers(wind, grain) * (1.0 - smoothstep(0.26, 1.84, edge));
    vec3 powderedIce = snow * (1.04 + 0.24 * fleck.a) + vec3(0.002, 0.005, 0.008);
    lake = mix(lake, powderedIce, clamp(0.47 * rime + 0.76 * feathers, 0.0, 0.91));
    return mix(snow, lake, waterline);
  }
`;

const terrainFragment = /* glsl */`
  ${sharedGLSL}
  uniform vec3 uTreeMid, uTreeRibbon;
  uniform float uSamplingRatio;
  varying vec3 vNormal;
  varying float vBank, vTrailDrop;
  ${alpineLakeGLSL}
  ${frozenLakeGLSL}
  ${trailFragmentGLSL}

  // Convolve the small crystal highlight with the projected pixel footprint.
  // At grazing incidence a pixel can cover much more ground in z than in x.
  float crystal(vec2 ground, vec3 surface, vec3 halfway) {
    vec2 grid = ground * 3.8;
    vec3 grain = hashCell(floor(grid));
    vec2 xPixel = dFdx(grid), yPixel = dFdy(grid);
    vec2 p = fract(grid) - (0.20 + 0.60 * grain.xy);
    float r = (0.043 + 0.031 * grain.z) * mix(1.10, 1.0, uSamplingRatio);
    float r2 = r * r;
    vec2 diag = r2 + (xPixel * xPixel + yPixel * yPixel) / 12.0;
    float crossTerm = (xPixel.x * xPixel.y + yPixel.x * yPixel.y) / 12.0;
    float det = max(1e-8, diag.x * diag.y - crossTerm * crossTerm);
    float d2 = (diag.y * p.x * p.x - 2.0 * crossTerm * p.x * p.y + diag.x * p.y * p.y) / det;
    float area = exp(-0.5 * d2) * r2 * inversesqrt(det);
    vec2 facets = (grain.yx - 0.45) * 1.46 + surface.xz;
    float breeze = sin(0.39 * uTime + grain.z * 29.0 + dot(ground, vec2(0.14, -0.09)));
    facets += vec2(0.105, -0.075) * breeze;
    vec2 angle = facets - halfway.xz;
    float flash = exp2(-25.0 * dot(angle, angle));
    float resolved = 1.0 - smoothstep(0.38, 1.00, max(length(xPixel), length(yPixel)));
    return area * resolved * smoothstep(0.51, 0.89, grain.z) * (0.028 + 1.22 * flash);
  }

  void main() {
    vec3 eye = normalize(cameraPosition - vWorld);
    if (uSceneWeights.y >= 1.0) {
      gl_FragColor = vec4(air(frozenLakeSurface(vWorld, eye)), 1.0);
      return;
    }
    vec2 ground = vWorld.xz;
    vec2 wind = vec2(dot(ground, vec2(0.95, -0.31)), dot(ground, vec2(0.31, 0.95)));
    vec4 pack = texture2D(uWindGrain, wind * vec2(0.042, 0.081));
    vec4 sift = texture2D(uWindGrain, wind * vec2(0.145, 0.46) + 0.105 * pack.gb);
    float nearby = 1.0 - smoothstep(42.0 - 5.0 * uQuality, 89.0 - 9.0 * uQuality, vDepth);
    // Recover the path gradient from its displacement on the actual mesh, while
    // leaving the undisturbed terrain's smoothly interpolated normals intact.
    vec2 dx = dFdx(ground), dy = dFdy(ground);
    float det = dx.x * dy.y - dx.y * dy.x;
    vec2 slope = (dFdx(vTrailDrop) * vec2(dy.y, -dy.x) + dFdy(vTrailDrop) * vec2(-dx.y, dx.x))
      * (sign(det) / max(abs(det), 1e-7));
    vec3 normal = normalize(vNormal + vec3(slope.x + (pack.g - 0.5) * 0.12, 0.0,
      slope.y + (pack.b - 0.5) * 0.16 + nearby * (sift.g - 0.5) * 0.087));
    vec3 moon = uMoonDirection;
    float incidence = dot(normal, moon);
    float lambert = smoothstep(-0.070, 0.51, incidence);
    float facing = smoothstep(-0.15, 0.45, dot(normal.xz, moon.xz));
    float powder = 0.82 + 0.26 * pack.r + 0.14 * nearby * (sift.b - 0.5);
    float crest = smoothstep(0.39, 0.77, pack.b * 0.74 + sift.r * 0.26);
    vec3 shadow = vec3(0.0030, 0.0072, 0.0180);
    // With the scene's ACES exposure, sheltered powder falls near midnight #040a18.
    float skyFill = mix(0.55, 1.0, smoothstep(-0.21, 0.17, incidence));
    vec3 light = shadow + vec3(0.0060, 0.0105, 0.0180) * skyFill * (0.64 + 0.55 * pack.a);
    light += vec3(0.062, 0.093, 0.135) * lambert * powder;
    light += vec3(0.019, 0.028, 0.037) * facing * (0.37 + 0.63 * crest);
    float grazing = 1.0 - max(0.0, dot(normal, eye));
    light += vec3(0.0030, 0.0068, 0.0108) * grazing * grazing * (0.27 + 0.73 * facing);

    vec2 shadowAxis = -normalize(moon.xz), offset = ground - shadowAxis * 1.65;
    vec2 shade = vec2(dot(offset, vec2(shadowAxis.y, -shadowAxis.x)) / 4.6, dot(offset, shadowAxis) / 6.3);
    float litTree = smoothstep(0.8, 6.8, uTime);
    light *= 1.0 - 0.30 * litTree * exp(-dot(shade, shade));
    float halo = exp(-dot(ground * vec2(0.174, 0.21), ground * vec2(0.174, 0.21)));
    light += litTree * halo * (0.012 * uTreeMid + 0.0035 * uTreeRibbon) * powder;
    float mid = 0.21 + 0.51 * pack.g, tip = 0.17 * sift.r;
    vec3 skyTint = auroralLight(vec3((1.0 - mid) * (1.0 - tip), mid * (1.0 - tip), tip));
    light += skyTint * uAurora * (0.0032 + 0.010 * facing * crest) * (1.0 + 0.45 * uEvents.x);
    if (nearby > 0.01) light += vec3(0.42, 0.62, 0.92) * nearby * crystal(wind, normal, normalize(eye + moon));

    vec3 landscape = light * (uSceneWeights.x + uSceneWeights.z);
    if (uSceneWeights.x > 0.0) {
      float trail = smoothstep(6.65, 7.60, length(ground));
      vec3 alpine = mix(light, lightValleyTrail(light, vWorld), trail);
      if (vBank > -1.35) alpine = alpineTarn(alpine, wind, eye, vBank);
      landscape += (alpine - light) * uSceneWeights.x;
    }
    if (uSceneWeights.z > 0.0) {
      float canopy = smoothstep(6.5, 21.0, length(ground)) * smoothstep(0.20, 0.75, 0.69 * pack.b + 0.31 * sift.g);
      vec3 wooded = light * mix(vec3(0.95, 1.00, 1.04), vec3(0.68, 0.81, 0.88), canopy);
      landscape += (wooded - light) * uSceneWeights.z;
    }
    if (uSceneWeights.y > 0.0) landscape += uSceneWeights.y * frozenLakeSurface(vWorld, eye);
    gl_FragColor = vec4(air(landscape), 1.0);
  }
`;

const driftVertex = /* glsl */`
  uniform float uTime;
  uniform vec3 uSceneWeights;
  attribute vec2 aFloors;
  varying vec3 vWorld;
  varying float vDepth;
  varying vec2 vUv;
  void main() {
    vec3 p = position;
    p.y += dot(uSceneWeights, vec3(aFloors.x, ${CLEARING_Y}, aFloors.y)) - aFloors.x;
    p.y += 0.065 * uv.y * sin(p.x * 0.71 - uTime * 0.70 + p.z * 0.21);
    vec4 world = modelMatrix * vec4(p, 1.0), eye = viewMatrix * world;
    vWorld = world.xyz; vDepth = -eye.z; vUv = uv;
    gl_Position = projectionMatrix * eye;
  }
`;

const driftFragment = /* glsl */`
  ${sharedGLSL}
  varying vec2 vUv;
  void main() {
    vec2 coord = vec2(vWorld.x * 0.072 + vWorld.z * 0.018, vUv.y * 0.24 + vWorld.z * 0.068);
    vec4 plume = texture2D(uWindGrain, coord - vec2(0.019, 0.0022) * uTime);
    vec4 twist = texture2D(uWindGrain, coord * vec2(2.5, 2.1) + plume.bg * 0.17 - vec2(0.033, 0.005) * uTime);
    float height = (vUv.y - 0.28 - 0.39 * (plume.g - 0.44)) / (0.13 + 0.19 * twist.r);
    float ends = smoothstep(0.0, 0.19, vUv.x) * (1.0 - smoothstep(0.73, 1.0, vUv.x));
    float opacity = ends * exp(-height * height) * smoothstep(0.31, 0.77, 0.69 * plume.r + 0.31 * twist.b);
    opacity *= smoothstep(0.0, 0.09, vUv.y) * (1.0 - smoothstep(0.70, 1.0, vUv.y));
    vec3 light = vec3(0.105, 0.153, 0.211) + uAuroraMid * (0.014 * uAurora);
    gl_FragColor = vec4(air(light), opacity * (0.17 * uSceneWeights.x + 0.075 * uSceneWeights.z));
  }
`;

export function createSnowValley({ THREE, scene, uniforms }) {
  const materialUniforms = {
    ...uniforms, uWindGrain: { value: makeWindGrain(THREE) }, uCracks: { value: makeCracks(THREE) },
    uSceneWeights: uniforms.uSceneWeights ?? { value: new THREE.Vector3(1, 0, 0) },
    uCabinGround: uniforms.uCabinGround ?? { value: new THREE.Vector3(19.8, 5.74, -44.1) },
    uMoonDirection: uniforms.uMoonDirection ?? { value: new THREE.Vector3(0.22, 0.201, -0.955).normalize() },
    uEvents: { value: new THREE.Vector2() }, uSamplingRatio: { value: 1 },
  };
  const terrain = makeTerrain(THREE);
  const snow = new THREE.Mesh(terrain.geometry, new THREE.ShaderMaterial({
    defines: uniforms.uAirWeights ? { HAS_SKY_WEIGHTS: 1 } : {},
    uniforms: materialUniforms, vertexShader: terrainVertex, fragmentShader: terrainFragment, toneMapped: false,
  }));
  snow.name = 'Moonlit snow valley'; snow.renderOrder = -30;
  const spindrift = new THREE.Mesh(makeSpindrift(THREE), new THREE.ShaderMaterial({
    uniforms: materialUniforms, vertexShader: driftVertex, fragmentShader: driftFragment,
    side: THREE.FrontSide, transparent: true, depthWrite: false, toneMapped: false,
  }));
  spindrift.name = 'Wind-lifted ribbons of snow'; spindrift.renderOrder = -1;
  scene.add(snow, spindrift);
  let lastRange = 0;
  return {
    update(time, quality = 0, dpr = 1, events) {
      uniforms.uTime.value = time; uniforms.uQuality.value = quality;
      materialUniforms.uSamplingRatio.value = Math.min(1, Math.max(0.4, 0.68 * dpr));
      materialUniforms.uEvents.value.set(events?.tide ?? uniforms.uTide?.value ?? 0,
        events?.festival ?? uniforms.uFestival?.value ?? 0);
      spindrift.visible = materialUniforms.uSceneWeights.value.y < 1;
      const level = quality >= 1 ? 1 : 0;
      if (lastRange !== level) {
        lastRange = level;
        const range = terrain.ranges[level]; terrain.geometry.setDrawRange(range.start, range.count);
      }
    },
  };
}
