export const RECORD_RADIUS = 0.505;
export const REST_YAW = 0.18;
export const PETAL_COUNT = 12;
const DECK_LIFT = 0.127;
const RECORD_CENTER = [0.062, 0.385, 0.084];
const RECORD_SURFACE = 0.060;
export const RECORD_TOP = DECK_LIFT + RECORD_CENTER[1] + RECORD_SURFACE;
const ARM_PIVOT = [0.602, 0.533, -0.263];
const STYLUS_LENGTH = 0.648;
const TAU = Math.PI * 2;

// The opaque and translucent winter shaders share these finish indices.
const WOOD = 0, CUTWORK = 1, GOLD = 2, VINYL = 3, CHAMPAGNE = 4, THROAT = 5;
const STONE = 6, ICE = 7, DARK = 8, LUMEN = 9, PETAL = 10, WINDOW = 11, LANTERN = 12;

function batch(THREE) {
  const position = [], normal = [], uv = [], finish = [], index = [];
  return {
    add(geometry, material) {
      const { position: p, normal: n, uv: tex } = geometry.attributes;
      const offset = position.length / 3;
      for (let i = 0; i < p.count; i++) {
        position.push(p.getX(i), p.getY(i), p.getZ(i));
        normal.push(n.getX(i), n.getY(i), n.getZ(i));
        uv.push(tex.getX(i), tex.getY(i));
        finish.push(material);
      }
      if (geometry.index) {
        for (const id of geometry.index.array) index.push(id + offset);
      } else {
        for (let i = 0; i < p.count; i++) index.push(i + offset);
      }
      geometry.dispose();
    },
    mesh(material, name) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.setAttribute('aFinish', new THREE.Float32BufferAttribute(finish, 1));
      geometry.setIndex(index);
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name;
      return mesh;
    },
  };
}

function lathe(THREE, profile, sides = 32) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides);
}

function bezier(THREE, ...points) {
  return new THREE.CubicBezierCurve3(...points.map(p => new THREE.Vector3(...p)));
}

function tube(THREE, points, radius, steps = 20, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed);
  return new THREE.TubeGeometry(curve, steps, radius, 6, closed);
}

function grid(THREE, rows, columns, sample) {
  const position = [], uv = [], indices = [];
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= columns; col++) {
      const v = row / rows, u = col / columns;
      const p = sample(u, v);
      position.push(p.x, p.y, p.z);
      uv.push(u, v);
      if (row === rows || col === columns) continue;
      const a = row * (columns + 1) + col, b = a + 1, c = a + columns + 1, d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function buildPedestal(THREE, solid, glass) {
  const stone = lathe(THREE, [[0, -0.215], [0.70, -0.215], [0.81, -0.181],
    [0.884, -0.129], [0.905, -0.066], [0.904, -0.036], [0.870, -0.011],
    [0.856, 0.002], [0.86, 0.050], [0.897, 0.066], [0.896, 0.092],
    [0.875, 0.111], [0.801, 0.123], [0, 0.123]], 96);
  const p = stone.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x);
    if (Math.hypot(x, z) < 0.02) continue;
    const chisel = 1 + 0.010 * Math.sin(19 * a + 16 * p.getY(i)) + 0.005 * Math.sin(47 * a + 0.7);
    p.setXYZ(i, x * chisel, p.getY(i) + 0.006 * Math.sin(13 * a), z * chisel);
  }
  stone.computeVertexNormals();
  solid.add(stone, STONE);
  for (const [r, y] of [[0.864, 0.024], [0.884, 0.089], [0.828, 0.119]]) {
    solid.add(new THREE.TorusGeometry(r, 0.006, 6, 84).rotateX(-Math.PI / 2).translate(0, y, 0), ICE);
  }

  // The vine follows the front bevel, with buds and paired leaves on the carving.
  const vine = (t, offset = 0) => {
    const a = 0.19 + 2.68 * t;
    const r = 0.863 + 0.025 * Math.sin(7 * Math.PI * t) + offset;
    return new THREE.Vector3(r * Math.cos(a), 0.073 + 0.029 * Math.sin(7 * Math.PI * t - 0.4), r * Math.sin(a));
  };
  solid.add(tube(THREE, Array.from({ length: 28 }, (_, i) => vine(i / 27)), 0.0065, 80), LUMEN);
  for (let i = 0; i < 13; i++) {
    const t = (i + 1) / 14, bud = vine(t, 0.009);
    const leaf = vine(t + 0.019, i % 2 ? 0.027 : -0.025);
    leaf.y += i % 2 ? -0.010 : 0.020;
    solid.add(new THREE.OctahedronGeometry(0.018).scale(0.52, 1.05, 0.67)
      .rotateZ(i % 2 ? -0.65 : 0.65).translate(leaf.x, leaf.y, leaf.z), ICE);
    if (i % 3 === 0) solid.add(new THREE.IcosahedronGeometry(0.010, 0).translate(bud.x, bud.y + 0.007, bud.z), LUMEN);
  }
  for (const [i, a] of [0.03, 0.42, 0.94, 1.87, 2.48, 2.94, 3.37, 4.20, 5.38].entries()) {
    const x = 0.861 * Math.cos(a), z = 0.861 * Math.sin(a);
    solid.add(new THREE.OctahedronGeometry(0.024 + 0.005 * (i % 3)).scale(0.62, 1.47, 0.69)
      .rotateZ(0.18 * Math.sin(a)).rotateY(a).translate(x, 0.112, z), ICE);
  }
  for (const [x, z] of [[-0.605, 0.577], [0.577, 0.605]]) {
    const y = 0.114;
    solid.add(lathe(THREE, [[0, 0], [0.043, 0], [0.047, 0.013], [0.037, 0.024], [0, 0.024]], 6)
      .translate(x, y, z), GOLD);
    solid.add(lathe(THREE, [[0, 0.092], [0.038, 0.092], [0.049, 0.097], [0.046, 0.107],
      [0.020, 0.123], [0.014, 0.138], [0, 0.139]], 6).translate(x, y, z), GOLD);
    // An open-sided frame lets the cut glass and the pin of amber light show through.
    glass.add(new THREE.CylinderGeometry(0.035, 0.037, 0.070, 6, 1, true).translate(x, y + 0.058, z), LANTERN);
    solid.add(new THREE.OctahedronGeometry(0.014).scale(0.66, 1.5, 0.66).translate(x, y + 0.046, z), LUMEN);
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6;
      solid.add(new THREE.CylinderGeometry(0.003, 0.003, 0.077, 5)
        .translate(x + 0.038 * Math.sin(a), y + 0.058, z + 0.038 * Math.cos(a)), GOLD);
    }
    solid.add(new THREE.TorusGeometry(0.014, 0.0035, 6, 12).translate(x, y + 0.145, z), GOLD);
  }
}

function buildCabinet(THREE, parts, glass, machinery) {
  const x = 0.755, z = 0.603, cut = 0.218;
  const octagon = [[x, -z + cut], [x, z - cut], [x - cut, z], [-x + cut, z],
    [-x, z - cut], [-x, -z + cut], [-x + cut, -z], [x - cut, -z]];
  const levels = [
    [0.002, 0.895, WOOD], [0.027, 1.009, WOOD], [0.061, 1.024, GOLD],
    [0.071, 1.024, WOOD], [0.105, 0.958, WOOD], [0.131, 0.934, CUTWORK],
    [0.277, 0.934, WOOD], [0.302, 0.996, WOOD], [0.319, 1.026, GOLD],
    [0.329, 1.026, WOOD], [0.351, 1.016, WOOD], [0.371, 0.984, WOOD],
  ];
  const windows = new Map([[0, { start: 0.23, end: 0.67 }], [2, { start: 0.27, end: 0.74 }]]);
  for (let layer = 1; layer < levels.length; layer++) {
    const [bottom, small, finish] = levels[layer - 1];
    const [top, large] = levels[layer];
    for (let side = 0; side < octagon.length; side++) {
      const [ax, az] = octagon[side];
      const [bx, bz] = octagon[(side + 1) % octagon.length];
      const window = layer === 6 && windows.get(side);
      const runs = window ? [[0, window.start], [window.end, 1]] : [[0, 1]];
      for (const [start, end] of runs) {
        const geometry = grid(THREE, 1, 1, (u, v) => {
          const t = THREE.MathUtils.lerp(end, start, u);
          const scale = THREE.MathUtils.lerp(small, large, v);
          return { x: (ax + (bx - ax) * t) * scale, y: bottom + (top - bottom) * v, z: (az + (bz - az) * t) * scale };
        });
        parts.add(geometry, finish);
      }
    }
  }
  const [top, scale] = levels.at(-1);
  const deckOutline = new THREE.Shape(octagon.map(([a, b]) => new THREE.Vector2(a * scale, -b * scale)));
  parts.add(new THREE.ShapeGeometry(deckOutline).rotateX(-Math.PI / 2).translate(0, top, 0), WOOD);

  for (const side of [1, 3, 5, 7]) {
    const [a, b] = octagon[side], [c, d] = octagon[(side + 1) % 8];
    for (const t of [0.24, 0.76]) {
      const px = (a + (c - a) * t) * 0.947, pz = (b + (d - b) * t) * 0.947;
      const column = [[0, 0.108], [0.032, 0.108], [0.035, 0.122], [0.025, 0.136],
        [0.021, 0.153], [0.017, 0.199], [0.021, 0.249], [0.026, 0.266], [0.033, 0.276], [0.032, 0.291], [0, 0.291]];
      parts.add(lathe(THREE, column, 14).translate(px, 0, pz), GOLD);
    }
  }
  for (const side of [0, 2, 4, 6]) {
    const [a, b] = octagon[side], [c, d] = octagon[(side + 1) % 8];
    // Pierced loops of gilded tracery sit over the scored wood.
    for (const t of (windows.has(side) ? [0.13, 0.87] : [0.16, 0.33, 0.50, 0.67, 0.84])) {
      const points = Array.from({ length: 18 }, (_, i) => {
        const angle = TAU * i / 18, u = t + 0.064 * Math.cos(angle) * (0.68 + 0.32 * Math.cos(angle * 2));
        return new THREE.Vector3((a + (c - a) * u) * 0.943, 0.202 + 0.046 * Math.sin(angle), (b + (d - b) * u) * 0.943);
      });
      parts.add(tube(THREE, points, 0.0057, 22, true), GOLD);
    }
  }

  for (const [side, { start, end }] of windows) {
    const [a, b] = octagon[side], [c, d] = octagon[(side + 1) % 8];
    const along = (start + end) * 0.5;
    const cx = (a + (c - a) * along) * 0.934, cz = (b + (d - b) * along) * 0.934;
    const width = Math.hypot(c - a, d - b) * 0.934 * (end - start), height = 0.146;
    const yaw = side === 0 ? Math.PI / 2 : 0;
    const place = geometry => geometry.rotateY(yaw).translate(cx, 0.204, cz);
    const framePoints = [
      [-0.50, -0.34], [-0.47, -0.49], [0.47, -0.49], [0.50, -0.34],
      [0.50, 0.34], [0.47, 0.49], [-0.47, 0.49], [-0.50, 0.34],
    ].map(([u, v]) => new THREE.Vector3(u * width, v * height, 0.007));
    parts.add(place(tube(THREE, framePoints, 0.012, 42, true)), CHAMPAGNE);
    parts.add(place(new THREE.BoxGeometry(width, height, 0.015).translate(0, 0, -0.060)), THROAT);
    glass.add(place(new THREE.PlaneGeometry(width, height).translate(0, 0, 0.003)), WINDOW);
    for (const [index, u] of [-0.24, 0.18].entries()) {
      const mechanism = batch(THREE);
      const r = index ? 0.043 : 0.051;
      mechanism.add(new THREE.TorusGeometry(r * 0.76, 0.007, 6, 22), GOLD);
      for (let tooth = 0; tooth < 12; tooth++) {
        const angle = TAU * tooth / 12;
        mechanism.add(new THREE.BoxGeometry(0.012, 0.009, 0.011).translate(0, r * 0.89, 0).rotateZ(angle), GOLD);
      }
      for (let spoke = 0; spoke < 3; spoke++) {
        mechanism.add(new THREE.BoxGeometry(0.006, r * 0.75, 0.01).translate(0, r * 0.38, 0).rotateZ(TAU * spoke / 3), GOLD);
      }
      mechanism.add(new THREE.SphereGeometry(0.011, 9, 5), LUMEN);
      const mesh = mechanism.mesh(machinery.material, 'Turning brass wheel behind frosted glass');
      mesh.position.set(cx + Math.cos(yaw) * u * width - Math.sin(yaw) * 0.020, 0.204 + DECK_LIFT + (index ? -0.013 : 0.007),
        cz - Math.sin(yaw) * u * width - Math.cos(yaw) * 0.020);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.y = yaw;
      machinery.gears.push(mesh);
    }
  }

  parts.add(lathe(THREE, [[0, 0], [0.049, 0], [0.050, 0.010], [0.034, 0.018], [0.033, 0.036], [0, 0.036]], 20)
    .translate(0.55, top, 0.455), GOLD);
  parts.add(new THREE.BoxGeometry(0.036, 0.006, 0.009).rotateY(-0.52).translate(0.55, top + 0.038, 0.455), DARK);
  parts.add(lathe(THREE, [[0, 0], [0.043, 0], [0.047, 0.012], [0.035, 0.027], [0, 0.027]], 20)
    .rotateZ(-Math.PI / 2).translate(0.70, 0.218, 0.254), GOLD);
}

function buildHorn(THREE, fittings, crystal) {
  const curve = bezier(THREE, [-0.460, 0.466, -0.302], [-0.576, 0.710, -0.557],
    [-0.585, 1.070, -0.341], [0.084, 1.288, 0.289]);
  const center = new THREE.Vector3(), tangent = new THREE.Vector3();
  const side = new THREE.Vector3(), up = new THREE.Vector3(), sample = new THREE.Vector3();
  const reference = new THREE.Vector3(0.699, 0, -0.715);
  let last = -1;
  function frame(t) {
    if (t === last) return;
    curve.getPoint(t, center);
    curve.getTangent(t, tangent);
    side.copy(reference).addScaledVector(tangent, -reference.dot(tangent)).normalize();
    up.crossVectors(tangent, side);
    last = t;
  }
  function point(a, r, ahead) {
    return sample.copy(center).addScaledVector(tangent, ahead)
      .addScaledVector(side, r * Math.cos(a)).addScaledVector(up, r * Math.sin(a));
  }
  const radius = t => 0.064 + 0.092 * t + 0.397 * t ** 3.5;
  const throat = (u, v, inner) => {
    const t = 0.76 * v, a = TAU * u;
    frame(t);
    return point(a, radius(t) * (1 + 0.030 * t * Math.cos(a * PETAL_COUNT)) - (inner ? 0.010 : 0), 0);
  };
  fittings.add(grid(THREE, 23, 72, (u, v) => throat(u, v, false)), GOLD);
  fittings.add(grid(THREE, 23, 72, (u, v) => throat(1 - u, v, true)), THROAT);

  // Every lobe has its own mesh patch. The tips draw back and turn out past the radius of the bell.
  function petal(index, u, s, offset = 0) {
    const across = 2 * u - 1, round = Math.cos(across * Math.PI / 2);
    const t = 0.695 + 0.305 * s;
    const curl = THREE.MathUtils.smoothstep(s, 0.73, 1);
    const a = TAU * (index + 0.5) / PETAL_COUNT
      + across * Math.PI / PETAL_COUNT * (1.13 - 0.31 * s ** 3) + 0.062 * s ** 2;
    const r = radius(t) + (0.071 * round - 0.038 * across ** 2) * s ** 1.8 + 0.030 * curl + offset;
    frame(t);
    return point(a, r, 0.092 * s ** 3 * round - 0.081 * curl + 0.017 * Math.sin(across * Math.PI) * s ** 3);
  }
  for (let i = 0; i < PETAL_COUNT; i++) {
    crystal.add(grid(THREE, 22, 12, (u, s) => petal(i, u, s)), PETAL);
    const spine = Array.from({ length: 16 }, (_, j) => petal(i, 0.48, j / 15, 0.010).clone());
    fittings.add(tube(THREE, spine, 0.008, 25), GOLD);
    const tip = Array.from({ length: 13 }, (_, j) => petal(i, j / 12, 1, 0.001).clone());
    fittings.add(tube(THREE, tip, 0.006, 17), CHAMPAGNE);
  }

  const axis = new THREE.Vector3(0, 1, 0), rotation = new THREE.Quaternion();
  for (const t of [0.018, 0.116, 0.245, 0.66]) {
    frame(t);
    rotation.setFromUnitVectors(axis, tangent);
    const r = radius(t);
    fittings.add(lathe(THREE, [[r - 0.002, -0.015], [r + 0.012, -0.010], [r + 0.014, 0.004],
      [r + 0.004, 0.012], [r - 0.002, 0.014]], 32).applyQuaternion(rotation).translate(center.x, center.y, center.z), CHAMPAGNE);
  }
  fittings.add(lathe(THREE, [[0, 0.368], [0.134, 0.368], [0.135, 0.385], [0.111, 0.396],
    [0.080, 0.428], [0.075, 0.480], [0, 0.482]], 28).translate(-0.460, 0, -0.302), GOLD);
  const direction = curve.getTangent(1);
  const mouth = curve.getPoint(1).add(new THREE.Vector3(0, DECK_LIFT, 0));
  return { mouth, direction, petals: PETAL_COUNT };
}

function buildRecord(THREE, platter, disc) {
  platter.add(lathe(THREE, [[0, 0], [0.465, 0], [0.504, 0.007], [0.521, 0.014], [0.521, 0.019],
    [0.530, 0.021], [0.530, 0.029], [0.520, 0.032], [0.520, 0.037], [0.528, 0.040],
    [0.523, 0.048], [0.477, 0.050], [0, 0.050]], 96), CHAMPAGNE);
  platter.add(lathe(THREE, [[0.529, 0.022], [0.532, 0.023], [0.532, 0.026], [0.529, 0.027]], 96), GOLD);
  disc.add(lathe(THREE, [[0.491, 0.047], [0.502, 0.049], [RECORD_RADIUS, 0.053],
    [RECORD_RADIUS, 0.056], [0.502, RECORD_SURFACE]], 96), DARK);
  disc.add(new THREE.CircleGeometry(0.502, 112).rotateX(-Math.PI / 2).translate(0, RECORD_SURFACE, 0), VINYL);
  disc.add(lathe(THREE, [[0.016, 0.060], [0.017, 0.064], [0.011, 0.067], [0.010, 0.090],
    [0.006, 0.097], [0, 0.097]], 20), GOLD);
}

function buildArm(THREE, cabinet, parts) {
  const [x, y, z] = ARM_PIVOT;
  cabinet.add(lathe(THREE, [[0, 0.371], [0.105, 0.371], [0.111, 0.391], [0.088, 0.401],
    [0.065, 0.426], [0.065, y - 0.021], [0.061, y + 0.005], [0, y + 0.005]], 32).translate(x, 0, z), GOLD);
  const restX = x + 0.445 * Math.sin(REST_YAW), restZ = z + 0.445 * Math.cos(REST_YAW);
  cabinet.add(lathe(THREE, [[0, 0.371], [0.041, 0.371], [0.041, 0.387], [0.019, 0.399],
    [0.019, 0.526], [0.036, 0.544], [0.034, 0.552], [0.023, 0.556], [0, 0.549]], 18)
    .translate(restX, 0, restZ), DARK);
  const curve = new THREE.CurvePath();
  curve.add(bezier(THREE, [0, 0, -0.086], [0.006, 0.004, 0.048], [0.058, 0.014, 0.155], [-0.031, 0.004, 0.251]));
  curve.add(bezier(THREE, [-0.031, 0.004, 0.251], [-0.169, -0.007, 0.390], [-0.058, -0.025, 0.481], [0, -0.039, 0.610]));
  parts.add(new THREE.TubeGeometry(curve, 40, 0.021, 10, false), CHAMPAGNE);
  parts.add(new THREE.SphereGeometry(0.059, 22, 10).scale(1.0, 0.72, 1.05), GOLD);
  parts.add(lathe(THREE, [[0, 0.059], [0.045, 0.059], [0.053, 0.072], [0.054, 0.126],
    [0.045, 0.143], [0, 0.143]], 26).rotateX(-Math.PI / 2), DARK);
  for (const z of [0.076, 0.119]) {
    parts.add(lathe(THREE, [[0.053, z], [0.056, z + 0.003], [0.056, z + 0.007], [0.053, z + 0.009]], 26)
      .rotateX(-Math.PI / 2), GOLD);
  }
  parts.add(new THREE.SphereGeometry(1, 20, 10).scale(0.056, 0.016, 0.063).rotateY(-0.21).translate(-0.004, -0.042, 0.624), CHAMPAGNE);
  parts.add(new THREE.BoxGeometry(0.054, 0.022, 0.043).rotateY(-0.21).translate(0, -0.059, 0.638), DARK);
  const tip = new THREE.Vector3(0, RECORD_TOP - DECK_LIFT - y + 0.0008, STYLUS_LENGTH);
  parts.add(new THREE.OctahedronGeometry(0.009).scale(0.69, 1.27, 0.68).translate(0, tip.y + 0.0114, tip.z), ICE);
  return tip;
}

export function makeGramophoneHardware(THREE, material, translucent) {
  const cabinet = batch(THREE), pedestal = batch(THREE), lanternGlass = batch(THREE), windows = batch(THREE);
  const horn = batch(THREE), petals = batch(THREE), disc = batch(THREE), platter = batch(THREE);
  const armParts = batch(THREE), crankParts = batch(THREE), machinery = { material, gears: [] };
  buildPedestal(THREE, pedestal, lanternGlass);
  buildCabinet(THREE, cabinet, windows, machinery);
  const bell = buildHorn(THREE, horn, petals);
  buildRecord(THREE, platter, disc);
  const stylus = buildArm(THREE, cabinet, armParts);
  crankParts.add(new THREE.TubeGeometry(bezier(THREE, [0, 0, 0], [0.106, 0.001, 0.003],
    [0.110, -0.100, 0.025], [0.147, -0.105, 0.085]), 20, 0.014, 8, false), CHAMPAGNE);
  crankParts.add(new THREE.SphereGeometry(1, 16, 10).scale(0.047, 0.026, 0.028).translate(0.170, -0.105, 0.085), WOOD);

  const base = cabinet.mesh(material, 'Violet obsidian rosewood cabinet and cutwork');
  const plinth = pedestal.mesh(material, 'Carved moon-frost stone, crystals, vine and lanterns');
  const lampGlass = lanternGlass.mesh(translucent, 'Lantern glass');
  const windowGlass = windows.mesh(translucent, 'Two frosted machinery windows');
  const bellMesh = horn.mesh(material, 'Rose-gold horn throat and twelve petal ribs');
  const crystal = petals.mesh(translucent, 'Twelve individually curled crystal petals');
  const table = platter.mesh(material, 'Rose-champagne stepped platter');
  const record = disc.mesh(material, 'Spinning midnight indigo vinyl and foil seal');
  const arm = armParts.mesh(material, 'S-shaped tonearm, counterweight and diamond stylus');
  const crank = crankParts.mesh(material, 'Turning side crank');
  for (const mesh of [base, bellMesh, crystal, windowGlass]) mesh.position.y = DECK_LIFT;
  for (const mesh of [table, record]) {
    mesh.position.set(...RECORD_CENTER);
    mesh.position.y += DECK_LIFT;
  }
  arm.position.set(...ARM_PIVOT);
  arm.position.y += DECK_LIFT;
  arm.rotation.order = 'YXZ';
  crank.position.set(0.716, 0.218 + DECK_LIFT, 0.254);
  const toRecordX = RECORD_CENTER[0] - ARM_PIVOT[0], toRecordZ = RECORD_CENTER[2] - ARM_PIVOT[2];
  const pivotSpan = Math.hypot(toRecordX, toRecordZ);
  const centerYaw = Math.atan2(toRecordX, toRecordZ);
  const meshes = [base, plinth, lampGlass, windowGlass, bellMesh, crystal, table, record, arm, crank, ...machinery.gears];
  return {
    meshes, plinth, bell, record, arm, crank, gears: machinery.gears, stylus,
    trackYaw(radius, pitch) {
      const reach = stylus.z * Math.cos(pitch) + stylus.y * Math.sin(pitch);
      const cosine = (pivotSpan ** 2 + reach ** 2 - radius ** 2) / (2 * pivotSpan * reach);
      return centerYaw + Math.acos(THREE.MathUtils.clamp(cosine, -1, 1));
    },
    label: new THREE.Vector3(bell.mouth.x, DECK_LIFT + crystal.geometry.boundingBox.max.y + 0.083, bell.mouth.z),
    triangles: meshes.reduce((sum, mesh) => sum + mesh.geometry.index.count / 3, 0),
  };
}
