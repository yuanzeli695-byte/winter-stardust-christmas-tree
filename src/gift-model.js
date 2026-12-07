// Geometry is authored in the closed pose, with +Z facing the viewer and +Y up.
// Crystal, velvet and detachable foil use separate meshes so light and motion read through the open box.
const libraries = new WeakMap();
const HALF_TURN = Math.PI;
const HINGE_Y = 0.162;
const HINGE_Z = -0.390;
const SHELL = 0, LINING = 1, PIPING = 2, LIGHT = 3, STRAP = 4, BOW = 5;

const styles = [
  ['#8294ac', 0.10, 1.00, 1.00, 0.99], ['#a3818c', 0.50, 0.95, 1.04, 0.97],
  ['#b49a82', 0.14, 1.06, 0.95, 1.02], ['#9d7c85', 0.57, 1.06, 0.93, 1.01],
  ['#8d9aac', 0.08, 0.89, 1.06, 0.94], ['#ad9681', 0.23, 1.00, 0.97, 1.04],
  ['#899c9e', 0.10, 0.95, 1.06, 0.96], ['#b19a98', 0.48, 1.06, 0.94, 1.04],
];

function meshData(THREE) {
  const positions = [], uvs = [], finishes = [], releases = [], indices = [];
  return {
    vertex(x, y, z, u, v, finish, release = 0) {
      positions.push(x, y, z);
      uvs.push(u, v);
      finishes.push(finish);
      releases.push(release);
      return finishes.length - 1;
    },
    triangle(a, b, c) { indices.push(a, b, c); },
    finish() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setAttribute('aFinish', new THREE.Float32BufferAttribute(finishes, 1));
      geometry.setAttribute('aRelease', new THREE.Float32BufferAttribute(releases, 1));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      return geometry;
    },
  };
}

// Following a profile around a rounded rectangle also builds the return inside the lip.
function ringPoints([y, w, d, radius]) {
  const points = [];
  for (let corner = 0; corner < 4; corner++) {
    const cx = (corner === 0 || corner === 3 ? 1 : -1) * (w - radius);
    const cz = (corner < 2 ? 1 : -1) * (d - radius);
    for (let step = 0; step <= 5; step++) {
      const angle = (corner + step / 5) * HALF_TURN / 2;
      points.push([cx + radius * Math.cos(angle), y, cz + radius * Math.sin(angle)]);
    }
  }
  return points;
}

function profile(data, sections, finish) {
  let last;
  for (const [j, section] of sections.entries()) {
    const points = ringPoints(section);
    const row = points.map(([x, y, z], i) => data.vertex(x, y, z, i / points.length, j / sections.length, finish));
    if (last) {
      for (let i = 0; i < row.length; i++) {
        const n = (i + 1) % row.length;
        data.triangle(last[i], row[i], last[n]);
        data.triangle(last[n], row[i], row[n]);
      }
    }
    last = row;
  }
}

function cap(data, section, finish, up) {
  const points = ringPoints(section);
  const center = data.vertex(0, section[0], 0, 0.5, 0.5, finish);
  const row = points.map(([x, y, z]) => data.vertex(x, y, z, 0.5 + x, 0.5 + z, finish));
  for (let i = 0; i < row.length; i++) {
    const n = (i + 1) % row.length;
    data.triangle(center, up ? row[n] : row[i], up ? row[i] : row[n]);
  }
}

function buildShells(body, lid, bodyLining, lidLining) {
  const foot = [-0.490, 0.432, 0.357, 0.035];
  const mouth = [0.172, 0.462, 0.389, 0.044];
  const insideRim = [0.172, 0.417, 0.345, 0.031];
  const floor = [-0.407, 0.376, 0.307, 0.039];
  cap(body, foot, SHELL, false);
  profile(body, [foot, [-0.486, 0.448, 0.375, 0.043], [-0.467, 0.465, 0.392, 0.050],
    [-0.439, 0.473, 0.400, 0.054], [0.117, 0.473, 0.400, 0.054], [0.149, 0.469, 0.396, 0.049], mouth], SHELL);
  profile(body, [mouth, [0.178, 0.453, 0.380, 0.041], [0.178, 0.426, 0.354, 0.035], insideRim], PIPING);
  profile(bodyLining, [insideRim, [0.153, 0.413, 0.341, 0.032], [-0.363, 0.410, 0.338, 0.041],
    [-0.394, 0.396, 0.323, 0.042], floor], LINING);
  cap(bodyLining, floor, LINING, true);
  profile(body, [[-0.448, 0.472, 0.399, 0.054], [-0.443, 0.474, 0.401, 0.054], [-0.437, 0.474, 0.401, 0.054]], PIPING);
  profile(body, [[0.129, 0.471, 0.398, 0.050], [0.137, 0.474, 0.401, 0.050], [0.151, 0.472, 0.398, 0.049]], LIGHT);

  const lip = [0.151, 0.487, 0.414, 0.050];
  const crown = [0.314, 0.466, 0.391, 0.052];
  const lidInner = [0.149, 0.474, 0.402, 0.048];
  const ceiling = [0.271, 0.425, 0.351, 0.038];
  profile(lid, [lip, [0.157, 0.498, 0.425, 0.057], [0.168, 0.502, 0.429, 0.061],
    [0.273, 0.502, 0.429, 0.061], [0.292, 0.497, 0.424, 0.061], [0.307, 0.484, 0.411, 0.058], crown], SHELL);
  cap(lid, crown, SHELL, true);
  profile(lidLining, [ceiling, [0.264, 0.460, 0.386, 0.047], [0.252, 0.472, 0.399, 0.049], lidInner], LINING);
  cap(lidLining, ceiling, LINING, false);
  profile(lid, [lidInner, lip, [0.158, 0.499, 0.426, 0.057]], PIPING);
  profile(lid, [[0.173, 0.503, 0.430, 0.061], [0.179, 0.503, 0.430, 0.061]], PIPING);
}

// A closed, crowned cross-section gives each ribbon two faces and a real selvage.
const ribbonSection = [[-1, 0], [-0.93, 0.68], [-0.71, 1], [0, 1.14], [0.71, 1],
  [0.93, 0.68], [1, 0], [0.91, -0.58], [0, -0.72], [-0.91, -0.58]];

function ribbon(THREE, data, path, acrossAt, widthAt, releaseAt, finish, thickness) {
  const tangent = new THREE.Vector3(), side = new THREE.Vector3(), normal = new THREE.Vector3();
  let last;
  for (let i = 0; i < path.length; i++) {
    const t = i / (path.length - 1);
    const p = path[i];
    tangent.subVectors(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]).normalize();
    acrossAt(t, side);
    side.addScaledVector(tangent, -side.dot(tangent)).normalize();
    normal.crossVectors(side, tangent).normalize();
    const width = widthAt(t) * 0.5;
    const row = ribbonSection.map(([u, v]) => data.vertex(
      p.x + side.x * width * u + normal.x * thickness * v,
      p.y + side.y * width * u + normal.y * thickness * v,
      p.z + side.z * width * u + normal.z * thickness * v,
      u * 0.5 + 0.5, t, finish, releaseAt(t, p)));
    if (last) {
      for (let k = 0; k < row.length; k++) {
        const n = (k + 1) % row.length;
        data.triangle(last[k], last[n], row[k]);
        data.triangle(last[n], row[n], row[k]);
      }
    }
    if (i === 0 || i === path.length - 1) {
      const center = data.vertex(p.x, p.y, p.z, 0.5, t, finish, releaseAt(t, p));
      for (let k = 0; k < row.length; k++) {
        const n = (k + 1) % row.length;
        data.triangle(center, i === 0 ? row[n] : row[k], i === 0 ? row[k] : row[n]);
      }
    }
    last = row;
  }
}

function straps(THREE, body, lid) {
  for (const lengthwise of [true, false]) {
    const radius = lengthwise ? 0.404 : 0.477;
    const capRadius = lengthwise ? 0.433 : 0.506;
    const cross = (t, v) => lengthwise ? v.set(1, 0, 0) : v.set(0, 0, -1);
    const point = ([r, y]) => lengthwise ? new THREE.Vector3(0, y, r) : new THREE.Vector3(r, y, 0);
    const bodyPath = [[-radius, 0.145], [-radius, -0.13], [-radius, -0.438],
      [-radius + 0.008, -0.465], [-radius + 0.026, -0.485], [-radius + 0.053, -0.491],
      [0, -0.491], [radius - 0.053, -0.491], [radius - 0.026, -0.485], [radius - 0.008, -0.465],
      [radius, -0.438], [radius, -0.13], [radius, 0.145]];
    ribbon(THREE, body, bodyPath.map(point), cross, () => lengthwise ? 0.131 : 0.119,
      (t, p) => 0.32 + (0.15 - p.y) * 0.88, STRAP, 0.0035);

    // The second strap rides over the first across the crown.
    const top = lengthwise ? 0.320 : 0.327;
    const lidPath = [[capRadius, 0.154], [capRadius, 0.225], [capRadius, 0.271],
      [capRadius - 0.006, 0.294], [capRadius - 0.020, 0.311], [capRadius - 0.041, top],
      [capRadius * 0.48, top], [0, top], [-capRadius * 0.48, top], [-capRadius + 0.041, top],
      [-capRadius + 0.020, 0.311], [-capRadius + 0.006, 0.294], [-capRadius, 0.271],
      [-capRadius, 0.225], [-capRadius, 0.154]];
    ribbon(THREE, lid, lidPath.map(point), cross, () => lengthwise ? 0.134 : 0.122,
      t => 0.09 + Math.abs(2 * t - 1) * 0.25, STRAP, 0.004);
  }
}

function bow(THREE, data) {
  function bezier(p0, p1, p2, p3, steps) {
    return new THREE.CubicBezierCurve3(...[p0, p1, p2, p3].map(v => new THREE.Vector3(...v))).getPoints(steps);
  }
  const join = [0, 0.363, -0.011];
  for (const sign of [-1, 1]) {
    const high = sign < 0 ? 0.020 : 0;
    const end = [sign * 0.307, 0.438 + high, -0.032 + sign * 0.037];
    const loop = bezier(join, [sign * 0.085, 0.456, -0.015], [sign * 0.331, 0.609 + high, -0.093], end, 19);
    loop.push(...bezier(end, [sign * 0.285, 0.382, 0.011 + sign * 0.062],
      [sign * 0.111, 0.321, 0.040], join, 17).slice(1));
    ribbon(THREE, data, loop, (t, v) => v.set(sign * 0.18 * Math.sin(t * HALF_TURN),
      0.20 + 0.52 * Math.sin(2 * HALF_TURN * t - 0.52), 1),
    t => 0.055 + 0.057 * Math.sin(t * HALF_TURN) ** 0.7,
    t => 0.085 + 0.28 * Math.sin(t * HALF_TURN), BOW, 0.0045);

    // One tail hangs over the front, the shorter tail folds across the top.
    const tailEnd = sign < 0 ? [-0.202, 0.246, 0.451] : [0.283, 0.339, 0.289];
    const midpoint = [sign * 0.120, 0.358, 0.219];
    const tail = bezier(join, [sign * 0.041, 0.385, 0.084], [sign * 0.153, 0.315, 0.121], midpoint, 13);
    tail.push(...bezier(midpoint, [sign * 0.112, 0.396, 0.308],
      sign < 0 ? [-0.216, 0.367, 0.443] : [0.245, 0.305, 0.299], tailEnd, 14).slice(1));
    ribbon(THREE, data, tail, (t, v) => v.set(1, 0.12 * Math.sin(7 * t), -sign * (0.22 + 0.43 * t)),
      t => 0.062 + 0.054 * t, t => 0.14 + 0.34 * t, BOW, 0.0038);
  }
  const knot = [];
  for (let i = 0; i <= 22; i++) {
    const a = i / 22 * HALF_TURN * 2;
    knot.push(new THREE.Vector3(0.011 * Math.sin(a + 0.3), 0.366 + 0.044 * Math.cos(a), -0.010 + 0.056 * Math.sin(a)));
  }
  ribbon(THREE, data, knot, (t, v) => v.set(1, 0.12, -0.10),
    t => 0.087 + 0.012 * Math.cos(t * HALF_TURN * 2), () => 0.07, BOW, 0.007);
}

// Keep the extrema of the actual bow, lid and base for a close match to the hero handoff.
function silhouette(THREE, geometries) {
  const points = geometries.flatMap(g => {
    const a = g.attributes.position;
    return Array.from({ length: a.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(a, i));
  });
  const extremes = new Set();
  const axis = new THREE.Vector3();
  for (let j = -6; j <= 6; j++) {
    const elevation = j * HALF_TURN / 12;
    for (let i = 0; i < 24; i++) {
      const a = i * HALF_TURN / 12;
      axis.set(Math.cos(a) * Math.cos(elevation), Math.sin(elevation), Math.sin(a) * Math.cos(elevation));
      let best = points[0], score = -Infinity;
      for (const p of points) {
        const s = p.dot(axis);
        if (s > score) { best = p; score = s; }
      }
      extremes.add(best);
    }
  }
  return [...extremes];
}

function library(THREE) {
  if (libraries.has(THREE)) return libraries.get(THREE);
  const parts = ['body', 'lid', 'bodyLining', 'lidLining', 'bodyRibbon', 'lidRibbon', 'bow'];
  const data = Object.fromEntries(parts.map(name => [name, meshData(THREE)]));
  buildShells(data.body, data.lid, data.bodyLining, data.lidLining);
  straps(THREE, data.bodyRibbon, data.lidRibbon);
  bow(THREE, data.bow);
  const geometries = Object.fromEntries(parts.map(name => [name, data[name].finish()]));
  const motes = new THREE.BufferGeometry();
  const seeds = Array.from({ length: 9 }, (_, i) => [i / 9, (i * 0.618 + 0.17) % 1, (i * 0.371 + 0.29) % 1]);
  motes.setAttribute('position', new THREE.Float32BufferAttribute(seeds.flat(), 3));
  motes.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.20);
  const value = { ...geometries, motes, silhouette: silhouette(THREE,
    [geometries.body, geometries.lid, geometries.bodyRibbon, geometries.lidRibbon, geometries.bow]) };
  libraries.set(THREE, value);
  return value;
}

const surfaceVertex = /* glsl */`
  attribute float aFinish;
  attribute float aRelease;
  uniform float uUntie;
  varying vec3 vLocal;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec2 vUv;
  varying float vFinish;
  varying float vRelease;
  void main() {
    vLocal = position;
    vUv = uv;
    vFinish = aFinish;
    vRelease = aRelease;
    vec3 p = position;
    if (aFinish > 3.5 && uUntie > 0.0) {
      float slip = smoothstep(max(0.0, aRelease - 0.21), aRelease + 0.10, uUntie);
      vec2 outward = p.xz / max(0.08, length(p.xz));
      p.xz += outward * slip * (0.030 + 0.067 * step(4.5, aFinish));
      p.y += slip * (0.028 + 0.125 * step(4.5, aFinish)) * (0.62 + 0.38 * sin(vUv.y * 3.14159));
    }
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vView = -mv.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }
`;

const surfaceFragment = /* glsl */`
  uniform vec3 uStone;
  uniform vec3 uTreeMid;
  uniform vec3 uTreeTip;
  uniform vec3 uTreeRibbon;
  uniform vec3 uTreeLight;
  uniform float uRose;
  uniform float uSeed;
  uniform float uClock;
  uniform float uOpacity;
  uniform float uHover;
  uniform float uOpen;
  uniform float uUntie;
  uniform float uWarmth;
  varying vec3 vLocal;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec2 vUv;
  varying float vFinish;
  varying float vRelease;

  float noise(vec2 v) {
    vec3 p = fract(vec3(v.xyx) * vec3(0.1031, 0.11369, 0.13787));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }
  float gaussian(float x) { return exp(-x * x); }
  float etched(float distance, float width) {
    float edge = max(0.00032, fwidth(distance) * 0.75);
    return 1.0 - smoothstep(width, width + edge, abs(distance));
  }
  void main() {
    if (uOpacity < 0.002) discard;
    vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 eye = normalize(vView);
    vec3 key = normalize(vec3(-0.46, 0.72, 0.84));
    vec3 fill = normalize(vec3(0.81, 0.32, -0.31));
    float facing = max(0.0, dot(n, eye));
    float fresnel = pow(1.0 - facing, 2.6);
    float lambert = max(0.0, dot(n, key));
    float bounce = max(0.0, dot(n, fill));
    vec3 reflection = reflect(-eye, n);
    // Long studio reflections across the rails and softly curved satin.
    float softbox = gaussian((reflection.x + 0.31 + 0.28 * reflection.y) * 3.2);
    float slash = gaussian((reflection.x - 0.37 - 0.32 * reflection.y) * 10.0);
    float glint = pow(max(0.0, dot(n, normalize(key + eye))), 42.0);
    float breath = 0.5 + 0.5 * sin(uClock * 1.12 + uSeed * 21.8);
    vec3 cream = mix(vec3(1.05, 0.78, 0.51), uTreeRibbon, 0.16);
    vec3 gold = mix(vec3(0.77, 0.43, 0.185), vec3(0.77, 0.36, 0.288), uRose);
    vec3 stone = mix(uStone, uTreeMid, 0.22);
    vec3 ice = mix(vec3(0.79, 0.79, 0.82), uTreeTip, 0.35);
    vec3 tint;
    float alpha = 1.0;
    vec3 p = vLocal;
    if (vFinish < 0.5) {
      // Frosted glass over a velvet core, with broad refraction and a fine engraved frame.
      float diagonal = dot(p, vec3(0.64, -0.42, 0.43));
      float depth = 0.5 + 0.5 * cos(diagonal * 13.0 + uSeed);
      float facet = gaussian((diagonal - 0.12) * 11.0);
      float mineral = sin(p.x * 49.0 + p.y * 83.0 + sin(p.z * 64.0)) * sin(p.y * 75.0 - p.z * 52.0);
      vec2 surface = abs(p.x) > 0.452 ? vec2(p.z, p.y) : vec2(p.x, p.y);
      float w = abs(p.x) > 0.452 ? 0.400 : 0.473;
      float side = smoothstep(0.376, 0.402, max(abs(p.x) * 0.85, abs(p.z)));
      float within = smoothstep(-0.435, -0.408, p.y) * (1.0 - smoothstep(0.085, 0.116, p.y));
      float frame = etched(max(abs(surface.x) - (w - 0.049), max(-0.400 - p.y, p.y - 0.093)), 0.0018) * side * within;
      vec2 emblem = abs(vec2(abs(surface.x) - (w - 0.093), p.y + 0.354));
      float diamond = etched(emblem.x + emblem.y * 0.67 - 0.018, 0.0019) * side;
      float star = (etched(emblem.x, 0.0012) * (1.0 - smoothstep(0.011, 0.031, emblem.y))
        + etched(emblem.y, 0.0012) * (1.0 - smoothstep(0.006, 0.020, emblem.x))) * side;
      float grain = noise(floor((surface + vec2(p.z * 0.17, p.x * 0.13)) * 770.0));
      tint = stone * (0.31 + 0.51 * lambert + 0.13 * bounce + 0.14 * depth + 0.027 * mineral);
      tint += ice * (0.020 + 0.15 * fresnel + 0.039 * softbox + 0.23 * glint + 0.028 * facet);
      tint += cream * (0.13 * frame + 0.18 * diamond + 0.18 * star) * (0.73 + lambert);
      tint += ice * (grain - 0.48) * 0.025;
      tint += mix(cream, ice, 0.50) * (0.024 * breath + 0.078 * uHover + 0.022 * uWarmth);
      alpha = 0.55 + 0.27 * fresnel + 0.066 * depth;
    } else if (vFinish < 1.5) {
      float pile = 0.5 + 0.5 * sin(p.x * 370.0 + p.y * 260.0) * sin(p.z * 283.0 - p.y * 336.0);
      float pooled = exp(-dot(p.xz, p.xz) * 9.0);
      vec3 lining = mix(stone * 0.29, vec3(0.108, 0.044, 0.052), 0.39);
      tint = lining * (0.62 + 0.53 * lambert + 0.12 * pile) + ice * fresnel * 0.036;
      tint += cream * pooled * (0.018 + (0.072 + 0.132 * uWarmth) * uOpen) * (0.86 + 0.14 * breath);
      alpha = mix(0.46, 0.97, uOpen * (gl_FrontFacing ? 1.0 : 0.12));
    } else if (vFinish < 2.5) {
      tint = gold * (0.24 + 0.42 * lambert + 0.27 * softbox) + cream * (0.18 + 0.66 * slash + 0.39 * glint + 0.21 * fresnel);
    } else if (vFinish < 3.5) {
      tint = mix(cream, uTreeLight, 0.16) * (0.73 + 0.26 * breath + 0.60 * uHover + 0.90 * uWarmth);
    } else {
      if (uUntie >= 0.997) discard;
      float dissolve = uUntie * 1.24 - 0.10;
      float speckle = noise(floor((vUv * vec2(38.0, 112.0)) + vec2(uSeed * 84.0)));
      float boundary = vRelease + (speckle - 0.5) * 0.073 - dissolve;
      if (boundary < -0.042) discard;
      float edgeU = min(vUv.x, 1.0 - vUv.x);
      float thread = etched(edgeU - 0.089, 0.012);
      float rim = 1.0 - smoothstep(0.014, 0.058, edgeU);
      float fold = 0.5 + 0.5 * cos(vUv.x * 7.5 - 3.52);
      float weave = sin(vUv.x * 292.0 + vUv.y * 139.0) * sin(vUv.y * 330.0 - vUv.x * 19.0);
      tint = gold * (0.33 + 0.37 * lambert + 0.33 * fold + 0.35 * softbox + 0.040 * weave);
      tint += cream * (0.055 + 0.28 * thread + 0.41 * rim + 0.44 * slash + 0.75 * glint + fresnel * 0.20);
      tint += cream * (0.32 * gaussian(boundary * 24.0) + 0.10 * uHover);
      alpha *= smoothstep(-0.042, 0.030, boundary);
    }
    gl_FragColor = vec4(tint, uOpacity * alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const moteVertex = /* glsl */`
  uniform float uClock;
  uniform float uSeed;
  uniform float uHover;
  uniform float uOpacity;
  uniform float uPointHeight;
  uniform float uDpr;
  varying float vSpark;
  varying float vAlpha;
  void main() {
    float a = 6.28318 * (position.x + uSeed) + uClock * (0.23 + 0.15 * position.y);
    float r = 0.55 + position.y * 0.13;
    vec3 p = vec3(cos(a) * r, -0.18 + position.z * 0.81 + sin(a * 1.8) * 0.09, sin(a) * r * 0.83);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float h = uPointHeight * 0.5 * abs(projectionMatrix[1][1]) * length(modelViewMatrix[1].xyz) / max(0.001, gl_Position.w);
    float b = 0.5 + 0.5 * sin(uClock * (0.97 + position.y * 0.74) + position.z * 36.0 + uSeed);
    vSpark = pow(b, 5.0);
    gl_PointSize = clamp(h * (0.014 + 0.014 * position.y + vSpark * 0.018), 1.15 * uDpr, 6.8 * uDpr);
    vAlpha = uOpacity * (0.12 + vSpark * 0.65 + uHover * 0.21);
  }
`;
const moteFragment = /* glsl */`
  uniform vec3 uTreeTip;
  varying float vSpark;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = dot(p, p);
    if (r > 1.0) discard;
    float core = exp(-r * 6.0);
    float rays = exp(-min(abs(p.x), abs(p.y)) * 20.0) * exp(-length(p) * 2.1);
    gl_FragColor = vec4(mix(vec3(1.0, 0.72, 0.44), uTreeTip, 0.47) * (0.90 + vSpark * 0.74),
      vAlpha * (core + 0.4 * rays * vSpark) * (1.0 - smoothstep(0.65, 1.0, r)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createGiftModel(THREE, uniforms, index) {
  const geometry = library(THREE);
  const [stone, rose, width, height, depth] = styles[index % styles.length] || styles[0];
  const shared = {
    uTreeMid: uniforms.uTreeMid, uTreeTip: uniforms.uTreeTip,
    uTreeRibbon: uniforms.uTreeRibbon, uTreeLight: uniforms.uTreeLight,
    uStone: { value: new THREE.Color(stone) }, uRose: { value: rose }, uSeed: { value: (index * 0.618 + 0.19) % 1 },
    uClock: { value: 0 }, uOpacity: { value: 1 }, uHover: { value: 0 }, uOpen: { value: 0 },
    uUntie: { value: 0 }, uWarmth: { value: 0 }, uDpr: { value: 1 }, uPointHeight: { value: 840 },
  };
  const root = new THREE.Group(), shape = new THREE.Group(), hinge = new THREE.Group();
  root.name = `Keepsake gift ${index + 1}`;
  shape.scale.set(width, height, depth);
  const surface = {
    uniforms: shared, vertexShader: surfaceVertex, fragmentShader: surfaceFragment,
    transparent: true, forceSinglePass: true, toneMapped: false,
  };
  const glass = new THREE.ShaderMaterial({ ...surface, side: THREE.FrontSide, depthWrite: false });
  const velvet = new THREE.ShaderMaterial({ ...surface, side: THREE.DoubleSide, depthWrite: true });
  const foil = new THREE.ShaderMaterial({ ...surface, side: THREE.FrontSide, depthWrite: true });
  function part(name, material, label, order) {
    const mesh = new THREE.Mesh(geometry[name], material);
    mesh.name = label;
    mesh.userData.giftIndex = index;
    mesh.renderOrder = order;
    return mesh;
  }
  const body = part('body', glass, 'Hollow frosted crystal case', 2);
  const lid = part('lid', glass, 'Beveled crystal lid', 2);
  const bodyLining = part('bodyLining', velvet, 'Recessed velvet lining', 1);
  const lidLining = part('lidLining', velvet, 'Velvet-lined underside', 1);
  const bodyRibbon = part('bodyRibbon', foil, 'Crossed foil bands around base', 3);
  const lidRibbon = part('lidRibbon', foil, 'Crossed foil bands over lid', 3);
  const tiedBow = part('bow', foil, 'Folded satin loops, knot and tails', 3);
  body.add(bodyLining, bodyRibbon);
  lid.add(lidLining, lidRibbon, tiedBow);
  hinge.position.set(0, HINGE_Y, HINGE_Z);
  lid.position.set(0, -HINGE_Y, -HINGE_Z);
  hinge.add(lid);
  const moteMaterial = new THREE.ShaderMaterial({
    uniforms: shared, vertexShader: moteVertex, fragmentShader: moteFragment,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const motes = new THREE.Points(geometry.motes, moteMaterial);
  motes.name = 'Orbiting pinpoints';
  motes.renderOrder = 4;
  shape.add(body, hinge, motes);
  root.add(shape);
  return {
    root, shape, body, lid, bodyRibbon, lidRibbon, bow: tiedBow,
    hit: [body, lid, bodyRibbon, lidRibbon, tiedBow, bodyLining, lidLining], silhouette: geometry.silhouette,
    base: -0.496 * height,
    setPixelRatio(value) { shared.uDpr.value = value; },
    pose({ time, opacity = 1, hover = 0, open = 0, untie = 0, warmth = 0 }) {
      shared.uClock.value = time;
      shared.uOpacity.value = opacity;
      shared.uHover.value = hover;
      shared.uOpen.value = open;
      shared.uUntie.value = untie;
      shared.uWarmth.value = warmth;
      shared.uPointHeight.value = (globalThis.innerHeight || 840) * shared.uDpr.value;
      velvet.depthWrite = opacity >= 0.985;
      foil.depthWrite = opacity >= 0.985 && untie < 0.005;
      bodyRibbon.visible = lidRibbon.visible = tiedBow.visible = untie < 0.997;
      // The hinge sits inside the rear lip. Towards the end the lid clears its hinge and floats.
      const arc = open * open * (3 - 2 * open);
      hinge.position.y = HINGE_Y + 0.095 * open + 0.068 * arc;
      hinge.position.z = HINGE_Z - 0.080 * arc;
      hinge.rotation.x = -(1.67 * arc);
    },
    dispose() { root.removeFromParent(); glass.dispose(); velvet.dispose(); foil.dispose(); moteMaterial.dispose(); },
  };
}
