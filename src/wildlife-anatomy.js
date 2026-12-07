// All animals face local +X. Leg pieces are authored down -Y at their joint;
// the paw's origin is its contact with the ground. One indexed skin per species.
export const bones = { body: 0, head: 1, ears: 2, tail: 4, legs: 7, count: 19 };

export const anatomy = {
  fox: {
    pivot: 0.53, top: 0.96, radius: 1.63, head: [0.34, 0.64, 0],
    ears: [[0.052, 0.107, 0.084], [0.052, 0.107, -0.084]],
    tail: [-0.45, 0.54, 0], tailJoints: [[-0.31, 0.029, 0.018], [-0.70, -0.075, 0.035]],
    fore: { hip: [0.35, 0.50, 0.132], paw: 0.36, upper: 0.264, lower: 0.253, ankle: 0.060, bend: -1 },
    hind: { hip: [-0.36, 0.49, 0.146], paw: -0.47, upper: 0.270, lower: 0.255, ankle: 0.068, bend: 1 },
    shadow: [0.89, 0.30], pad: 0.096,
  },
  hare: {
    pivot: 0.35, top: 0.94, radius: 1.13, head: [0.245, 0.46, 0],
    ears: [[0.002, 0.072, 0.063], [0.002, 0.072, -0.063]],
    fore: { hip: [0.226, 0.305, 0.093], paw: 0.245, upper: 0.193, lower: 0.181, ankle: 0.047, bend: -1 },
    hind: { hip: [-0.17, 0.315, 0.114], paw: -0.23, upper: 0.212, lower: 0.198, ankle: 0.051, bend: 1 },
    shadow: [0.56, 0.24], pad: 0.073,
  },
  reindeer: {
    pivot: 1.30, top: 2.78, radius: 2.19, head: [0.77, 1.91, 0],
    fore: { hip: [0.51, 1.22, 0.192], paw: 0.53, upper: 0.617, lower: 0.568, ankle: 0.119, bend: -1 },
    hind: { hip: [-0.57, 1.18, 0.206], paw: -0.67, upper: 0.617, lower: 0.538, ankle: 0.127, bend: 1 },
    shadow: [1.14, 0.42], pad: 0.124,
  },
};

const mix = (a, b, t) => a + (b - a) * t;
function smooth(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
function pigment(a, b, t) {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
}
function cubic(a, b, c, d, t) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

function sculpt(THREE) {
  const positions = [], colors = [], rig = [], indices = [];
  const tangent = new THREE.Vector3(), side = new THREE.Vector3(), rise = new THREE.Vector3();
  const offset = new THREE.Vector3(), axis = new THREE.Vector3();

  function loft(knots, paint, { sides = 10, steps = 2, bone = bones.body, skin, fur = 0 } = {}) {
    const first = positions.length / 3, count = (knots.length - 1) * steps + 1;
    const rings = Array.from({ length: count }, (_, i) => {
      const k = Math.min(knots.length - 2, Math.floor(i / steps)), t = i / steps - k;
      const a = knots[Math.max(0, k - 1)], b = knots[k], c = knots[k + 1], d = knots[Math.min(k + 2, knots.length - 1)];
      return b.map((value, j) => cubic(a[j], value, c[j], d[j], t));
    });
    side.set(0, 0, 1);
    for (let i = 0; i < count; i++) {
      const [x, y, z, height, width] = rings[i];
      const a = rings[Math.max(0, i - 1)], b = rings[Math.min(count - 1, i + 1)], u = i / (count - 1);
      tangent.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (Math.abs(side.dot(tangent)) > 0.97) side.set(0, 1, 0);
      side.addScaledVector(tangent, -side.dot(tangent)).normalize();
      rise.crossVectors(tangent, side);
      const weights = skin ? skin(u) : [bone, bone, 0];
      for (let j = 0; j < sides; j++) {
        const angle = 2 * Math.PI * j / sides;
        const scallop = 1 + fur * Math.sin(angle * 3 + u * 16) * Math.sin(angle * 5 - u * 19);
        const r = Math.cos(angle), s = Math.sin(angle);
        offset.copy(rise).multiplyScalar(r * Math.max(0.001, height)).addScaledVector(side, s * Math.max(0.001, width));
        positions.push(x + offset.x * scallop, y + offset.y * scallop, z + offset.z * scallop);
        axis.copy(rise).multiplyScalar(r).addScaledVector(side, s);
        colors.push(...(typeof paint === 'function' ? paint(u, axis) : paint));
        rig.push(...weights);
        if (i + 1 < count) {
          const p = first + i * sides + j, q = first + i * sides + (j + 1) % sides;
          indices.push(p, p + sides, q, q, p + sides, q + sides);
        }
      }
    }
    const last = first + (count - 1) * sides;
    for (let j = 1; j < sides - 1; j++) indices.push(first, first + j, first + j + 1, last, last + j + 1, last + j);
  }

  function oval(x, y, z, length, height, width, paint, bone) {
    loft([
      [x - length, y, z, height * 0.07, width * 0.07],
      [x - length * 0.66, y, z, height * 0.75, width * 0.75],
      [x, y, z, height, width],
      [x + length * 0.66, y, z, height * 0.75, width * 0.75],
      [x + length, y, z, height * 0.07, width * 0.07],
    ], paint, { bone, sides: 8, steps: 1 });
  }

  function finish() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aCoat', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('aRig', new THREE.Float32BufferAttribute(rig, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }
  return { loft, oval, finish };
}

const charcoal = [0.022, 0.026, 0.032];
const ivory = [0.27, 0.285, 0.277];
const russet = [0.255, 0.092, 0.036];
const umber = [0.131, 0.046, 0.026];
const hareFrost = [0.282, 0.332, 0.373];
const hareShade = [0.149, 0.194, 0.237];
const deerBrown = [0.122, 0.095, 0.079];
const deerMane = [0.094, 0.083, 0.080];
const antler = [0.201, 0.182, 0.154];

function earsAndEyes(s, species, ears, eye) {
  const hare = species === 'hare';
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1, bone = bones.ears + i;
    s.loft(ears(side, i), (u, n) => {
      const panel = smooth(0.13, 0.85, n.x) * smooth(0.07, 0.28, u) * (1 - smooth(0.73, 0.98, u));
      const back = hare ? pigment(hareShade, hareFrost, 0.55 - u * 0.16) : pigment(umber, charcoal, smooth(0.48, 1, u));
      return pigment(back, hare ? [0.156, 0.103, 0.119] : [0.203, 0.132, 0.106], panel);
    }, { bone, sides: 10 });
    const [x, y, z, size] = eye;
    s.oval(x, y, z * side, size, size * 0.72, size * 0.48, charcoal, bones.head);
    s.oval(x + size * 0.19, y + size * 0.24, (z + size * 0.39) * side,
      size * 0.27, size * 0.22, size * 0.21, [0.25, 0.25, 0.20], bones.head);
  }
}

function fox(s) {
  s.loft([
    [-0.55, 0.54, 0, 0.040, 0.060], [-0.47, 0.53, 0, 0.140, 0.135], [-0.32, 0.52, 0, 0.163, 0.169],
    [-0.13, 0.52, 0, 0.136, 0.142], [0.11, 0.54, 0, 0.169, 0.137], [0.31, 0.55, 0, 0.192, 0.148],
    [0.43, 0.57, 0, 0.147, 0.119], [0.49, 0.62, 0, 0.083, 0.079],
  ], (u, n) => {
    const coat = pigment(russet, umber, smooth(0.26, 0.92, n.y) * 0.76);
    const bib = smooth(0.52, 0.89, u) * smooth(0.28, 0.88, -n.y) + 0.19 * smooth(0.42, 0.94, -n.y);
    return pigment(coat, ivory, Math.min(1, bib));
  }, { sides: 16, fur: 0.028 });
  s.loft([
    [-0.085, -0.07, 0, 0.096, 0.096], [-0.025, -0.003, 0, 0.124, 0.122], [0.085, 0.014, 0, 0.126, 0.123],
    [0.166, -0.013, 0, 0.099, 0.093], [0.24, -0.046, 0, 0.064, 0.065],
    [0.322, -0.052, 0, 0.034, 0.039], [0.353, -0.045, 0, 0.022, 0.028],
  ], (u, n) => pigment(pigment(russet, ivory, smooth(0.05, 0.70, -n.y)), charcoal, smooth(0.90, 1, u)),
  { bone: bones.head, sides: 14, fur: 0.027 });
  for (const side of [-1, 1]) {
    s.loft([
      [0.025, -0.067, 0.071 * side, 0.047, 0.051], [0.053, -0.067, 0.105 * side, 0.056, 0.056],
      [0.136, -0.069, 0.097 * side, 0.051, 0.042], [0.224, -0.071, 0.057 * side, 0.014, 0.016],
    ], (u, n) => pigment(ivory, russet, smooth(0.28, 0.91, n.y) * 0.84), { bone: bones.head, sides: 8 });
  }
  earsAndEyes(s, 'fox', (side, i) => [
    [0.003, -0.032, 0, 0.060, 0.075], [-0.005, 0.045, 0.018 * side, 0.050, 0.061],
    [-0.024, 0.128, 0.039 * side, 0.027, 0.034], [-0.036, 0.222 - i * 0.017, 0.047 * side, 0.004, 0.005],
    [-0.035, 0.234 - i * 0.017, 0.046 * side, 0.002, 0.0025],
  ], [0.157, 0.028, 0.087, 0.022]);
  s.loft([
    [0.035, 0.0, 0.0, 0.059, 0.062], [-0.14, 0.035, 0.006, 0.085, 0.086],
    [-0.31, 0.029, 0.018, 0.125, 0.121], [-0.51, -0.015, 0.049, 0.141, 0.135],
    [-0.70, -0.075, 0.035, 0.124, 0.113], [-0.87, -0.091, -0.003, 0.093, 0.080],
    [-1.00, -0.064, -0.049, 0.049, 0.051], [-1.088, -0.026, -0.068, 0.004, 0.006],
  ], (u, n) => {
    const coat = pigment(russet, umber, 0.45 + 0.29 * n.y);
    const tip = smooth(0.71, 0.90, u + n.y * 0.055 + 0.028 * Math.sin(n.z * 10));
    return pigment(coat, [0.286, 0.303, 0.296], tip);
  }, { sides: 14, fur: 0.072, skin: u => u < 0.54
    ? [bones.tail, bones.tail + 1, smooth(0.15, 0.54, u)]
    : [bones.tail + 1, bones.tail + 2, smooth(0.54, 0.9, u)] });
}

function hare(s) {
  s.loft([
    [-0.383, 0.319, 0, 0.063, 0.058], [-0.325, 0.334, 0, 0.165, 0.140],
    [-0.206, 0.336, 0, 0.202, 0.180], [-0.056, 0.326, 0, 0.176, 0.151],
    [0.103, 0.323, 0, 0.147, 0.123], [0.220, 0.362, 0, 0.139, 0.111], [0.281, 0.41, 0, 0.085, 0.084],
  ], (u, n) => pigment(hareShade, hareFrost, 0.32 + 0.68 * smooth(0.01, 0.87, Math.abs(n.y))),
  { sides: 16, fur: 0.037 });
  s.oval(-0.373, 0.353, 0.013, 0.086, 0.075, 0.072, [0.324, 0.354, 0.379], bones.body);
  s.loft([
    [-0.107, -0.03, 0, 0.076, 0.081], [-0.055, -0.001, 0, 0.109, 0.100],
    [0.037, 0.008, 0, 0.102, 0.104], [0.12, -0.027, 0, 0.072, 0.078],
    [0.169, -0.053, 0, 0.036, 0.044], [0.187, -0.048, 0, 0.017, 0.024],
  ], (u, n) => pigment(pigment(hareShade, hareFrost, 0.25 + 0.53 * smooth(0.1, 0.89, -n.y)), charcoal, smooth(0.90, 1, u)),
  { sides: 13, bone: bones.head });
  earsAndEyes(s, 'hare', (side, i) => [
    [0.0, -0.025, 0, 0.029, 0.039], [-0.014, 0.076, 0.009 * side, 0.031, 0.045],
    [-0.05, 0.182, 0.027 * side, 0.028, 0.048], [-0.102, 0.278, 0.050 * side, 0.022, 0.039],
    [-0.151 - i * 0.017, 0.344 - i * 0.03, 0.068 * side, 0.012, 0.022],
    [-0.169 - i * 0.017, 0.366 - i * 0.03, 0.073 * side, 0.003, 0.005],
  ], [0.064, 0.027, 0.099, 0.021]);
}

function reindeer(s) {
  s.loft([
    [-0.815, 1.31, 0, 0.139, 0.151], [-0.714, 1.33, 0, 0.237, 0.225],
    [-0.52, 1.34, 0, 0.290, 0.257], [-0.20, 1.32, 0, 0.278, 0.229],
    [0.12, 1.31, 0, 0.295, 0.224], [0.43, 1.32, 0, 0.343, 0.254],
    [0.62, 1.37, 0, 0.283, 0.206], [0.71, 1.45, 0, 0.159, 0.137],
  ], (u, n) => pigment(deerBrown, [0.069, 0.062, 0.064], smooth(0.21, 0.94, n.y)), { sides: 16, fur: 0.024 });
  s.loft([
    [0.40, 1.19, 0, 0.19, 0.186], [0.53, 1.40, 0, 0.248, 0.196],
    [0.604, 1.57, 0, 0.214, 0.166], [0.67, 1.746, 0, 0.172, 0.126],
    [0.75, 1.915, 0, 0.108, 0.105], [0.785, 1.978, 0, 0.060, 0.070],
  ], (u, n) => pigment(deerMane, [0.207, 0.188, 0.162], smooth(0.14, 0.96, n.x) * (0.91 - 0.37 * u)),
  { sides: 14, fur: 0.052 });
  s.loft([
    [-0.77, 1.41, 0, 0.065, 0.075], [-0.876, 1.39, 0, 0.071, 0.064],
    [-0.931, 1.28, 0, 0.042, 0.049], [-0.926, 1.208, 0, 0.010, 0.016],
  ], [0.155, 0.138, 0.119], { sides: 8 });
  s.loft([
    [-0.115, 0.016, 0, 0.070, 0.084], [-0.065, 0.039, 0, 0.134, 0.121],
    [0.089, 0.024, 0, 0.140, 0.133], [0.225, -0.054, 0, 0.112, 0.110],
    [0.356, -0.101, 0, 0.076, 0.092], [0.434, -0.096, 0, 0.058, 0.082],
    [0.467, -0.082, 0, 0.032, 0.054],
  ], (u, n) => pigment(pigment(deerMane, deerBrown, smooth(0.15, 0.85, -n.y)), charcoal, smooth(0.81, 1, u)),
  { bone: bones.head, sides: 14 });
  for (const side of [-1, 1]) {
    s.oval(0.152, 0.049, 0.127 * side, 0.025, 0.020, 0.014, charcoal, bones.head);
    s.loft([
      [-0.065, 0.040, 0.088 * side, 0.063, 0.064], [-0.149, 0.097, 0.170 * side, 0.055, 0.049],
      [-0.216, 0.137, 0.260 * side, 0.040, 0.031], [-0.278, 0.161, 0.323 * side, 0.006, 0.009],
    ], (u, n) => pigment(deerBrown, [0.078, 0.054, 0.052], 0.6 * smooth(0.1, 0.94, n.x)), { bone: bones.head, sides: 9 });
    const tine = (knots, sides = 7) => s.loft(knots.map(([x, y, z, r]) =>
      [x + y * (side < 0 ? 0.067 : -0.025), y * (side < 0 ? 0.91 : 1), z * side, r, r * 0.9]), antler,
    { bone: bones.head, sides });
    tine([[-0.017, 0.101, 0.084, 0.046], [-0.073, 0.229, 0.145, 0.043], [-0.183, 0.404, 0.225, 0.039],
      [-0.303, 0.527, 0.310, 0.034], [-0.457, 0.626, 0.380, 0.027], [-0.534, 0.726, 0.392, 0.018],
      [-0.552, 0.828, 0.375, 0.006]], 8);
    tine([[-0.062, 0.219, 0.139, 0.042], [0.029, 0.281, 0.175, 0.033], [0.181, 0.326, 0.188, 0.021],
      [0.250, 0.414, 0.166, 0.006]]);
    tine([[-0.191, 0.408, 0.226, 0.036], [-0.131, 0.523, 0.256, 0.027], [-0.074, 0.626, 0.239, 0.016],
      [-0.053, 0.721, 0.223, 0.006]]);
    tine([[-0.314, 0.532, 0.319, 0.032], [-0.254, 0.648, 0.357, 0.024], [-0.241, 0.762, 0.357, 0.014],
      [-0.207, 0.830, 0.332, 0.006]]);
    tine([[-0.454, 0.622, 0.374, 0.024], [-0.390, 0.745, 0.426, 0.019], [-0.367, 0.834, 0.421, 0.012],
      [-0.350, 0.889, 0.397, 0.006]]);
  }
}

function legs(s, kind, spec) {
  const deer = kind === 'reindeer', rabbit = kind === 'hare';
  const fur = deer ? deerBrown : rabbit ? hareShade : russet;
  for (let i = 0; i < 4; i++) {
    const fore = i < 2, { upper, lower, ankle } = fore ? spec.fore : spec.hind;
    const bone = bones.legs + i * 3;
    const muscle = deer ? (fore ? 0.113 : 0.166) : rabbit ? (fore ? 0.053 : 0.103) : (fore ? 0.075 : 0.118);
    const knee = deer ? 0.062 : rabbit ? 0.032 : 0.043;
    const pastern = deer ? 0.039 : rabbit ? 0.023 : 0.032;
    s.loft([
      [0, muscle * 0.59, 0, muscle * 0.44, muscle * 0.47],
      [0, 0.004, 0, muscle, muscle * 0.89], [fore ? -0.012 : 0.029, -upper * 0.36, 0, muscle * 0.78, muscle * 0.77],
      [0.005, -upper * 0.74, 0, knee * 1.07, knee * 1.09],
      [0, -upper, 0, knee, knee * 0.92], [0, -upper - knee * 0.59, 0, knee * 0.49, knee * 0.52],
    ], u => pigment(fur, rabbit ? hareShade : charcoal, smooth(0.47, 0.99, u) * (deer ? 0.54 : 0.82)), { bone, sides: 9, fur: 0.023 });
    s.loft([
      [0, knee * 0.61, 0, knee * 0.63, knee * 0.55], [0.001, -0.002, 0, knee * 0.89, knee * 0.83],
      [fore ? -0.013 : -0.033, -lower * 0.28, 0, knee * 0.73, knee * 0.70],
      [-0.012, -lower * 0.70, 0, pastern, pastern * 0.88],
      [0, -lower, 0, pastern * 0.94, pastern * 0.89], [0, -lower - pastern * 0.48, 0, pastern * 0.54, pastern * 0.54],
    ], rabbit ? pigment(hareShade, hareFrost, 0.19) : pigment(charcoal, fur, deer ? 0.24 : 0.12), { bone: bone + 1, sides: 8, steps: 1 });
    const toe = deer ? 0.097 : rabbit ? (fore ? 0.082 : 0.147) : (fore ? 0.076 : 0.088);
    const pad = deer ? 0.060 : rabbit ? 0.042 : 0.050;
    s.loft([
      [-0.025, ankle * 1.22, 0, pastern * 0.55, pastern * 0.55],
      [-0.018, ankle * 0.90, 0, pastern * 0.93, pastern * 0.88],
      [-0.004, ankle * 0.49, 0, pad * 0.83, pad * 0.80],
      [toe * 0.44, ankle * 0.36, 0, ankle * 0.36, pad],
      [toe * 0.82, ankle * 0.31, 0, ankle * 0.29, pad * 0.76],
      [toe, ankle * 0.30, 0, ankle * 0.14, pad * 0.42],
    ], rabbit ? [0.212, 0.260, 0.299] : charcoal, { bone: bone + 2, sides: 9, steps: 1 });
  }
}

export function createWildlifeAnatomy(THREE, kind) {
  const builder = sculpt(THREE), spec = anatomy[kind];
  ({ fox, hare, reindeer })[kind](builder);
  legs(builder, kind, spec);
  const geometry = builder.finish();
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, spec.top * 0.46, 0), spec.radius);
  return geometry;
}
