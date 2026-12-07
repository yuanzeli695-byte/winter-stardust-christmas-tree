import { randomGenerator } from './choreography.js';

// The crest lines are art-directed in world units. Erosion, secondary spurs and the
// entire topography are baked into one mesh. Camera motion never resamples the terrain.
const ranges = [
  {
    z: -103, width: 27, seed: 13, fracture: 1.35,
    peaks: [-172,17, -138,25, -113,13, -95,21, -83,16, -74,23, -69,20, -59,25, -51,18, -47,16, -42,17, -34,21, -30,19, -22,12, -15,14, -6,10, 4,12.4, 15,9.6, 24,14.8, 30,14, 39,21, 46,25, 50,21.8, 59,15.5, 69,19.4, 75,17, 85,24, 97,14, 117,22, 141,15, 172,23],
  },
  {
    z: -76, width: 21, seed: 48, fracture: 0.96,
    peaks: [-172,13, -141,9, -118,18, -94,11, -78,16, -69,10, -60,11.5, -50,17.8, -45,14.5, -39,9.2, -30,15.2, -26,12.3, -18,7.4, -10,10.6, -4,8, 3,9.3, 12,7.3, 19,10.8, 25,8.2, 36,14.1, 40,12.8, 48,9.7, 59,15.2, 67,11.3, 81,17.5, 95,10, 113,16, 139,10, 172,14],
  },
  {
    z: -50, width: 17, seed: 85, fracture: 0.49,
    peaks: [-172,8, -145,6, -117,11, -92,7, -74,10, -57,8.6, -46,6.4, -34,9.1, -26,7.2, -18,4.9, -8,5.7, 3,3.9, 12,5.5, 20,7.1, 27,6.6, 35,8.7, 47,5.7, 63,9.2, 77,6.7, 94,9, 119,6, 143,9.1, 172,6.4],
  },
];

function hash(x) {
  let n = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function noise(x) {
  const cell = Math.floor(x);
  const f = x - cell;
  return 2 * (hash(cell) + (hash(cell + 1) - hash(cell)) * f * f * (3 - 2 * f)) - 1;
}

function crest(range, x) {
  const list = range.peaks;
  let i = 2;
  while (i < list.length - 2 && x > list[i]) i += 2;
  const span = (x - list[i - 2]) / (list[i] - list[i - 2]);
  const top = list[i - 1] + (list[i + 1] - list[i - 1]) * Math.max(0, Math.min(1, span));
  const seam = x * 0.34 + range.seed;
  return top + range.fracture * (0.78 * noise(seam) + 0.39 * noise(seam * 2.37) + 0.18 * noise(seam * 5.83));
}

function ridgeDepth(range, x) {
  return range.z + 2.15 * noise(x * 0.068 + range.seed) + 1.75 * noise(x * 0.033 - range.seed);
}

function surfaceHeight(range, x, along) {
  const t = Math.min(1, Math.abs(along));
  const bend = t * (3.3 * noise(x * 0.071 + range.seed) + 1.5 * noise(3.6 * t + range.seed));
  const section = x + bend;
  const top = crest(range, section);
  const rolls = 1 - t * t * (3 - 2 * t);
  const rib = 1 - 2 * Math.abs(noise(section * 0.23 + 0.75 * t + range.seed));
  const gully = 1 - 2 * Math.abs(noise(section * 0.52 - 1.7 * t - range.seed));
  const shelves = noise(t * 6.1 + 0.26 * section + range.seed) * 0.55;
  const relief = Math.sin(Math.PI * t) * (0.145 * rib + 0.072 * gully + 0.035 * shelves);
  return -1.45 + (top + 1.45) * (rolls + relief);
}

const cabinX = 18.4;
const cabinSlope = 0.36;
const nearRange = ranges[2];
export const cabinSite = Object.freeze({
  x: cabinX,
  y: surfaceHeight(nearRange, cabinX, cabinSlope) + 1.18,
  z: ridgeDepth(nearRange, cabinX) + cabinSlope * nearRange.width,
});

function leveledHeight(range, x, z, slope) {
  const height = surfaceHeight(range, x, slope);
  if (range !== nearRange) return height;
  // A small natural shoulder supports the foundation, including the uphill wall.
  const dx = (x - cabinSite.x) / 2.05, dz = (z - cabinSite.z) / 2.15;
  const distance = Math.sqrt(dx * dx + dz * dz);
  const f = Math.max(0, Math.min(1, (distance - 0.7) / 0.74));
  return cabinSite.y + (height - cabinSite.y) * f * f * (3 - 2 * f);
}

export const cabinYaw = -0.46;
export const cabinReplyGLSL = /* glsl */`
  float cabinReply(float age) {
    return exp(-37.0 * (age - 0.36) * (age - 0.36)) + 0.83 * exp(-15.0 * (age - 1.25) * (age - 1.25));
  }
`;

function sceneHeight(range, x, z, alpine, lake) {
  const far = (ranges.length - 1 - ranges.indexOf(range)) * 0.5;
  const shoulder = lake ? 0.18 + far * 0.075 : 0.36 + far * 0.092;
  const roll = noise(x * 0.054 + range.seed * 0.72);
  let y = -1.45 + (alpine + 1.45) * shoulder + (lake ? 0.42 : 0.57) * roll;
  if (range === nearRange) {
    const d = Math.hypot((x - cabinSite.x) / 12.8, (z - cabinSite.z) / 9.8);
    const t = Math.max(0, Math.min(1, (d - 0.27) / 0.89));
    y = alpine + (y - alpine) * (t * t * (3 - 2 * t));
  }
  return y;
}

const mountainVertex = /* glsl */`
  attribute vec2 aRidge, aProfiles;
  attribute vec4 aProfileSlope;
  uniform vec3 uSceneWeights;
  varying vec3 vSlope;
  varying vec3 vRock;
  varying vec2 vRidge;
  varying float vDepth;
  void main() {
    vec3 p = position;
    p.y = dot(vec3(position.y, aProfiles), uSceneWeights);
    vec3 lakeNormal = vec3(-aProfileSlope.x, 1.0, -aProfileSlope.y);
    vec3 woodNormal = vec3(-aProfileSlope.z, 1.0, -aProfileSlope.w);
    vec3 slope = normal / max(0.01, normal.y) * uSceneWeights.x + lakeNormal * uSceneWeights.y + woodNormal * uSceneWeights.z;
    vec4 eye = modelViewMatrix * vec4(p, 1.0);
    vDepth = -eye.z;
    vSlope = mat3(modelMatrix) * slope;
    vRock = p;
    vRidge = aRidge;
    gl_Position = projectionMatrix * eye;
  }
`;

const mountainFragment = /* glsl */`
  uniform vec3 uMoonDirection;
  uniform vec3 uAuroraBase, uAuroraMid;
  uniform float uAurora, uTide, uFestival, uCabinAge;
  uniform vec3 uSceneWeights;
  ${cabinReplyGLSL}
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform sampler2D uRockNoise;
  varying vec3 vSlope;
  varying vec3 vRock;
  varying vec2 vRidge;
  varying float vDepth;
  void main() {
    vec3 face = normalize(vSlope);
    vec2 slopeUV = vec2(vRock.x * 0.037 + vRock.z * 0.013, vRock.y * 0.057 - vRock.z * 0.029);
    vec3 ice = texture2D(uRockNoise, slopeUV).rgb;
    float fluting = texture2D(uRockNoise, 3.6 * slopeUV + 0.31 * ice.gb).r;
    float frost = smoothstep(0.31, 0.72, 0.73 * ice.r + 0.27 * fluting);
    float sunward = dot(face, uMoonDirection);
    float snow = smoothstep(-0.035, 0.24, sunward) * smoothstep(0.31, 0.79, face.y);
    snow *= (0.36 + 0.64 * frost) * (1.0 - smoothstep(0.36, 0.82, vRidge.x));
    // Only the moon-facing cornices and exposed folds catch direct silver light.
    float rim = exp2(-vRidge.x * 46.0) * smoothstep(-0.17, 0.17, sunward) * (0.56 + 0.44 * ice.b);
    float reflected = smoothstep(0.48, 0.82, face.y) * (0.28 + 0.72 * ice.g);
    vec3 rock = vec3(0.0017, 0.0040, 0.0102) + reflected * vec3(0.0018, 0.0030, 0.0059);
    rock += vec3(0.043, 0.080, 0.130) * snow + vec3(0.070, 0.118, 0.177) * rim;
    vec3 polarBase = mix(uAuroraBase, vec3(1.00, 0.19, 0.43), uFestival);
    vec3 polarMid = mix(uAuroraMid, vec3(1.00, 0.43, 0.19), uFestival);
    vec3 polarLight = mix(polarBase, polarMid, 0.23 + 0.42 * ice.b);
    float iceReflection = (0.011 * rim + 0.007 * snow) * (1.0 + 0.28 * uTide);
    rock += polarLight * (uAurora * iceReflection);
    float lowMist = (1.0 - smoothstep(0.7, 6.0, vRock.y)) * (0.67 + 0.18 * ice.g);
    float aerial = 1.0 - exp(-uFogDensity * vDepth * (0.22 + 0.18 * vRidge.y));
    float mist = 1.0 - (1.0 - lowMist) * (1.0 - aerial);
    vec3 air = uFogColor * vec3(1.00, 1.05, 1.12) + vRidge.y * vec3(0.0018, 0.0036, 0.0065);
    vec3 alpine = mix(rock, air, mist);
    float seam = smoothstep(0.45, 0.70, ice.b * 0.67 + fluting * 0.33);
    float blue = (0.25 + 0.75 * frost) * (0.30 + 0.70 * max(0.0, face.y));
    vec3 glacier = vec3(0.0028, 0.0115, 0.024) + blue * vec3(0.0048, 0.035, 0.057);
    glacier += (0.63 * rim + 0.23 * seam * snow) * vec3(0.067, 0.115, 0.143);
    glacier += polarLight * uAurora * (0.0050 * snow + 0.0030 * rim);
    glacier = mix(glacier, air + vec3(0.003, 0.008, 0.013), 0.43 + 0.46 * mist);
    vec3 wooded = mix(alpine, air + vec3(0.0022, 0.0044, 0.0062), 0.63 + 0.16 * vRidge.y);
    vec3 surface = alpine * uSceneWeights.x + glacier * uSceneWeights.y + wooded * uSceneWeights.z;
    // Warm light lies on the actual near shoulder, directly outside the two windows.
    vec2 porch = vRock.xz - vec2(${cabinSite.x.toFixed(5)}, ${cabinSite.z.toFixed(5)});
    if (vRidge.y < 0.1 && dot(porch, porch) < 12.5) {
      vec2 front = vec2(${Math.sin(cabinYaw).toFixed(7)}, ${Math.cos(cabinYaw).toFixed(7)});
      float across = dot(porch, vec2(front.y, -front.x));
      float down = dot(porch, front) - 0.81;
      float falloff = exp(-1.72 * max(0.0, down)) * smoothstep(-0.12, 0.10, down);
      float width = 0.27 + max(0.0, down) * 0.26;
      vec2 apertures = (across + vec2(0.445, -0.445)) / width;
      vec2 replies = vec2(cabinReply(uCabinAge), cabinReply(uCabinAge - 0.14));
      float light = dot(exp(-apertures * apertures), 0.48 + 1.25 * replies);
      surface += vec3(0.138, 0.055, 0.012) * light * falloff * (0.73 + 0.27 * ice.b);
    }
    gl_FragColor = vec4(surface, 1.0);
  }
`;

function makeMountains(THREE, uniforms) {
  const positions = [], ridges = [], profiles = [], indices = [];
  const columns = 602, rows = 31;
  for (let band = 0; band < ranges.length; band++) {
    const range = ranges[band];
    const first = positions.length / 3;
    for (let row = 0; row <= rows; row++) {
      // Include the hidden backs of the crests. Their real normals shape the rim.
      const slope = (row - 3) / (rows - 3);
      for (let col = 0; col <= columns; col++) {
        const x = -172 + col / columns * 344;
        const z = ridgeDepth(range, x) + slope * range.width;
        const y = leveledHeight(range, x, z, slope);
        positions.push(x, y, z);
        profiles.push(sceneHeight(range, x, z, y, true), sceneHeight(range, x, z, y, false));
        ridges.push(Math.abs(slope), 1 - band * 0.5);
        if (row && col) {
          const d = first + row * (columns + 1) + col;
          const b = d - columns - 1;
          indices.push(b - 1, d - 1, b, b, d - 1, d);
        }
      }
    }
  }
  // Store actual dz/dx gradients for both target profiles. The changing normal is
  // the gradient of the interpolated landform throughout each dissolve.
  const profileSlopes = new Float32Array(positions.length / 3 * 4);
  const stride = columns + 1;
  for (let band = 0; band < ranges.length; band++) for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= columns; col++) {
      const i = (band * (rows + 1) + row) * stride + col;
      const l = i - Number(col > 0), r = i + Number(col < columns);
      const b = i - stride * Number(row > 0), f = i + stride * Number(row < rows);
      const dx = positions[r * 3] - positions[l * 3], dzx = positions[r * 3 + 2] - positions[l * 3 + 2];
      const dz = positions[f * 3 + 2] - positions[b * 3 + 2];
      for (let mode = 0; mode < 2; mode++) {
        const sz = (profiles[f * 2 + mode] - profiles[b * 2 + mode]) / dz;
        profileSlopes[i * 4 + mode * 2] = (profiles[r * 2 + mode] - profiles[l * 2 + mode] - sz * dzx) / dx;
        profileSlopes[i * 4 + mode * 2 + 1] = sz;
      }
    }
  }
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  mesh.setAttribute('aProfiles', new THREE.Float32BufferAttribute(profiles, 2));
  mesh.setAttribute('aProfileSlope', new THREE.BufferAttribute(profileSlopes, 4));
  mesh.setAttribute('aRidge', new THREE.Float32BufferAttribute(ridges, 2));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: mountainVertex, fragmentShader: mountainFragment, toneMapped: false });
  const mountains = new THREE.Mesh(mesh, material);
  mountains.name = 'Three glacial ridges';
  return mountains;
}

function firAtlas(THREE) {
  const tile = 64, height = 128, variants = 8, width = variants * tile;
  const data = new Uint8Array(width * height);
  for (let tree = 0; tree < variants; tree++) {
    const seed = 103 + tree * 23;
    for (let y = 0; y < height; y++) {
      const h = (y + 0.5) / height;
      const taper = (1 - h) ** (0.72 + hash(seed) * 0.27);
      const lean = (hash(seed + 1) - 0.5) * (h * h - 0.26) * 0.13;
      for (let x = 0; x < tile; x++) {
        const side = (x + 0.5) / tile - 0.5 - lean;
        const hand = seed + (side < 0 ? 32 : 64);
        const fork = h + 0.20 * Math.abs(side) + noise(h * 11 + hand) * 0.014;
        const branch = 0.5 + 0.5 * Math.cos(fork * (46 + 13 * hash(hand)) + hash(hand + 1) * 5);
        const needles = (0.047 * noise(h * 54 + hand) + 0.022 * noise(h * 110 - hand)) * taper;
        const span = taper * (0.19 + 0.25 * branch + 0.032 * noise(h * 15 + hand)) + needles;
        const feather = Math.max(0, Math.min(1, 0.5 + (span - Math.abs(side)) * tile));
        const skirt = Math.max(0, Math.min(1, (h - 0.04 - 0.105 * Math.abs(side) * (1.3 + noise(26 * side + seed))) * 34));
        data[y * width + tree * tile + x] = Math.round(255 * feather * skirt);
      }
    }
  }
  const map = new THREE.DataTexture(data, width, height, THREE.RedFormat);
  map.name = 'Misted fir silhouettes';
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const firVertex = /* glsl */`
  attribute float aDistance;
  attribute vec2 aProfiles;
  uniform vec3 uSceneWeights;
  varying vec2 vFir;
  varying vec3 vInk;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  void main() {
    vec3 p = position;
    p.y = dot(vec3(position.y, aProfiles), uSceneWeights);
    vec4 eye = modelViewMatrix * vec4(p, 1.0);
    vFir = uv;
    float air = 1.0 - exp(-uFogDensity * max(0.0, -eye.z) * (0.23 + aDistance * 0.22));
    air += (1.0 - air) * 0.53 * (1.0 - smoothstep(0.9, 5.3, p.y));
    vInk = mix(vec3(0.0014, 0.0037, 0.0090), uFogColor * vec3(0.94, 1.02, 1.08), air);
    gl_Position = projectionMatrix * eye;
  }
`;
const firFragment = /* glsl */`
  uniform sampler2D uFirAtlas;
  uniform vec3 uSceneWeights;
  varying vec2 vFir;
  varying vec3 vInk;
  void main() {
    float cover = texture2D(uFirAtlas, vFir).r * (uSceneWeights.x + 0.44 * uSceneWeights.z);
    if (cover < 0.035) discard;
    gl_FragColor = vec4(vInk, cover * 0.94);
  }
`;

function makeFirs(THREE, uniforms) {
  const random = randomGenerator(0x18ea103);
  const positions = [], uv = [], bands = [], profiles = [], indices = [];
  for (let band = 0; band < 2; band++) {
    const range = ranges[band + 1];
    let x = -154;
    while (x < 154) {
      const grouping = 0.5 + 0.5 * noise(x * 0.097 + range.seed);
      x += (0.58 + random() * 0.69) * (1.23 - 0.56 * grouping);
      const t = 0.37 + 0.52 * random();
      const z = ridgeDepth(range, x) + t * range.width;
      if (band && Math.abs(x - cabinSite.x) < 3.55 && z > cabinSite.z - 2) continue;
      const y = leveledHeight(range, x, z, t) - 0.12;
      const height = (0.9 + 2.32 * random()) * (0.66 + 0.57 * grouping) * (band ? 0.77 : 1);
      const width = height * (0.31 + 0.17 * random());
      const lake = sceneHeight(range, x, z, y, true), woods = sceneHeight(range, x, z, y, false);
      profiles.push(lake, woods, lake, woods, lake + height * 0.11, woods + height * 0.86, lake + height * 0.11, woods + height * 0.86);
      const first = positions.length / 3, tile = Math.floor(random() * 8);
      positions.push(x - width / 2, y, z, x + width / 2, y, z, x - width / 2, y + height, z, x + width / 2, y + height, z);
      uv.push(tile / 8, 0, (tile + 1) / 8, 0, tile / 8, 1, (tile + 1) / 8, 1);
      bands.push(1 - band, 1 - band, 1 - band, 1 - band);
      indices.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('aProfiles', new THREE.Float32BufferAttribute(profiles, 2));
  geometry.setAttribute('aDistance', new THREE.Float32BufferAttribute(bands, 1));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uFirAtlas: { value: firAtlas(THREE) } },
    vertexShader: firVertex, fragmentShader: firFragment, transparent: true, depthWrite: false, toneMapped: false,
  });
  const firs = new THREE.Mesh(geometry, material);
  firs.name = 'Two fir bands in valley fog';
  firs.renderOrder = -8;
  return firs;
}

export function createMountains(THREE, group, uniforms) {
  group.add(makeMountains(THREE, uniforms), makeFirs(THREE, uniforms));
}
