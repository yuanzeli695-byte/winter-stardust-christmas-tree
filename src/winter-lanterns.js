// Read the triangles actually under the props. Both the scene blend and the terrain's
// reduced index range affect the surface. The terrain may be created after the props.
export function createWinterGroundSampler(scene, uniforms, depression) {
  let geometry, rowSize, columns, rows, start = -1;
  const levels = new Map();
  function sync() {
    if (!geometry) {
      scene.traverse(object => {
        const mesh = object.geometry;
        if (mesh?.attributes.aBank && mesh.attributes.aWoods && mesh.index) geometry = mesh;
      });
      if (!geometry) return false;
      const points = geometry.attributes.position;
      rowSize = 1;
      while (rowSize < points.count && points.getZ(rowSize) === points.getZ(0)) rowSize++;
    }
    if (start === geometry.drawRange.start) return false;
    start = geometry.drawRange.start;
    if (!levels.has(start)) {
      const indexed = geometry.index.array;
      const xs = new Uint8Array(rowSize), zs = new Uint8Array(geometry.attributes.position.count / rowSize);
      const end = Math.min(indexed.length, start + geometry.drawRange.count);
      for (let i = start; i < end; i++) {
        const id = indexed[i];
        xs[id % rowSize] = 1;
        zs[Math.floor(id / rowSize)] = 1;
      }
      const active = flags => Array.from(flags.keys()).filter(i => flags[i]);
      levels.set(start, [active(xs), active(zs)]);
    }
    [columns, rows] = levels.get(start);
    return true;
  }
  function bracket(value, indices, stride, component) {
    const p = geometry.attributes.position.array;
    let lo = 0, hi = indices.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (p[3 * indices[mid] * stride + component] <= value) lo = mid;
      else hi = mid;
    }
    return lo;
  }
  function elevation(id) {
    const p = geometry.attributes.position, weights = uniforms.uSceneWeights.value;
    const drop = depression && weights.x > 0 ? depression(p.getX(id), p.getZ(id)) : 0;
    return weights.x * (p.getY(id) - drop) - 0.069 * weights.y + weights.z * geometry.attributes.aWoods.getX(id);
  }
  function height(x, z, fallback = -0.069) {
    if (!columns) return fallback;
    const p = geometry.attributes.position, col = bracket(x, columns, 1, 0), row = bracket(z, rows, rowSize, 2);
    const a = columns[col] + rows[row] * rowSize, b = columns[col + 1] + rows[row] * rowSize;
    const c = columns[col] + rows[row + 1] * rowSize, d = columns[col + 1] + rows[row + 1] * rowSize;
    const u = Math.max(0, Math.min(1, (x - p.getX(a)) / (p.getX(b) - p.getX(a))));
    const v = Math.max(0, Math.min(1, (z - p.getZ(a)) / (p.getZ(c) - p.getZ(a))));
    return u + v <= 1 ? (1 - u - v) * elevation(a) + u * elevation(b) + v * elevation(c)
      : (1 - v) * elevation(b) + (1 - u) * elevation(c) + (u + v - 1) * elevation(d);
  }
  return { sync, height };
}

// One indexed model includes the foot, ironwork, four amber panes, eaves and finial.
// The glass has its own coordinates on each face, so the wick reads through any pane.
function makeHousing(THREE) {
  const position = [], normal = [], paint = [], pane = [], index = [];
  const iron = [0.014, 0.024, 0.035], ironEdge = [0.044, 0.060, 0.073];
  const brass = [0.103, 0.062, 0.032], frost = [0.100, 0.140, 0.166];
  function append(part, color, glass = false) {
    const p = part.attributes.position, n = part.attributes.normal, uv = part.attributes.uv;
    const base = position.length / 3;
    for (let i = 0; i < p.count; i++) {
      position.push(p.getX(i), p.getY(i), p.getZ(i));
      normal.push(n.getX(i), n.getY(i), n.getZ(i)); paint.push(...color);
      pane.push(glass ? uv.getX(i) * 4 : -1, uv.getY(i));
    }
    for (const i of part.index.array) index.push(base + i);
    part.dispose();
  }
  const phase = Math.PI / 4;
  function collar(bottom, top, radius0, radius1, color, sides = 8, glass = false) {
    const part = new THREE.CylinderGeometry(radius1, radius0, top - bottom, sides, 1, glass, phase);
    append(part.translate(0, (bottom + top) / 2, 0), color, glass);
  }
  collar(-0.19, 0.075, 0.116, 0.097, iron);
  collar(0.075, 0.15, 0.098, 0.061, ironEdge);
  collar(0.14, 1.08, 0.054, 0.037, iron);
  collar(0.26, 0.295, 0.060, 0.059, ironEdge);
  collar(1.055, 1.10, 0.065, 0.064, brass);
  collar(1.09, 1.19, 0.057, 0.17, iron, 4);
  collar(1.18, 1.22, 0.173, 0.173, ironEdge, 4);
  collar(1.215, 1.535, 0.139, 0.181, [0.18, 0.078, 0.025], 4, true);
  for (let i = 0; i < 4; i++) {
    const a = phase + i * Math.PI / 2, x = Math.sin(a), z = Math.cos(a);
    const rod = new THREE.CylinderGeometry(0.013, 0.016, Math.hypot(0.32, 0.042), 5);
    const axis = new THREE.Vector3(0.042 * x, 0.32, 0.042 * z).normalize();
    rod.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis));
    append(rod.translate(x * 0.162, 1.375, z * 0.162), iron);
  }
  collar(1.52, 1.565, 0.217, 0.225, iron, 4);
  collar(1.565, 1.72, 0.225, 0.057, ironEdge, 4);
  collar(1.666, 1.728, 0.120, 0.059, frost, 4);
  collar(1.72, 1.768, 0.055, 0.035, brass);
  collar(1.765, 1.845, 0.036, 0.004, ironEdge);
  const mesh = new THREE.BufferGeometry();
  for (const [name, array, size] of [['position', position, 3], ['normal', normal, 3], ['aPaint', paint, 3], ['aPane', pane, 2]]) {
    mesh.setAttribute(name, new THREE.Float32BufferAttribute(array, size));
  }
  mesh.setIndex(index);
  return mesh;
}

const wickGLSL = /* glsl */`
  uniform float uTime;
  varying float vWick;
  float winterWick(float phase) {
    return 0.96 + 0.072 * sin(0.73 * uTime + phase) + 0.029 * sin(1.31 * uTime - 0.68 * phase);
  }
`;
const housingVertex = /* glsl */`${wickGLSL}
  attribute vec3 aPaint;
  attribute vec2 aPane;
  varying vec3 vPaint;
  varying vec2 vPane;
  void main() {
    vec3 n = normalize(mat3(modelMatrix * instanceMatrix) * normal);
    float silver = 0.54 + 0.46 * max(0.0, dot(n, vec3(-0.44, 0.72, 0.53)));
    vPaint = aPaint * silver;
    vPane = aPane;
    vWick = winterWick(dot(instanceMatrix[3].xz, vec2(0.73, 0.41)));
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const haloVertex = /* glsl */`${wickGLSL}
  varying vec2 vDisc;
  void main() {
    vec4 eye = modelViewMatrix * instanceMatrix * vec4(0.0, 1.375, 0.0, 1.0);
    eye.xy += position.xy * (1.48 * length(instanceMatrix[0].xyz));
    vDisc = uv * 2.0 - 1.0;
    vWick = winterWick(dot(instanceMatrix[3].xz, vec2(0.73, 0.41)));
    gl_Position = projectionMatrix * eye;
  }
`;

const poolVertex = /* glsl */`${wickGLSL}
  attribute float aPhase;
  varying vec2 vDisc;
  void main() {
    vDisc = uv;
    vWick = winterWick(aPhase);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const poolCells = 8;
function makePools(THREE, capacity) {
  const side = poolCells + 1, perLight = side * side;
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(capacity * perLight * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const coords = [], index = [];
  for (let light = 0; light < capacity; light++) for (let z = 0; z < side; z++) for (let x = 0; x < side; x++) {
    coords.push(2 * x / poolCells - 1, 2 * z / poolCells - 1);
    if (x < poolCells && z < poolCells) {
      const a = light * perLight + z * side + x;
      index.push(a, a + side, a + 1, a + 1, a + side, a + side + 1);
    }
  }
  geometry.setAttribute('position', positions); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(coords, 2));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(capacity * perLight), 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(index);
  return geometry;
}

// Placements give the foot of each post in world metres. Only the solid and the air
// halo are needed when the terrain shader already draws the pool under each lamp.
export function createWinterLanterns({ THREE, scene, uniforms, placements, weight, groundPools = true }) {
  if (weight !== 'x' && weight !== 'z') throw new RangeError('Lantern weight must be x or z');
  const shared = { uSceneWeights: uniforms.uSceneWeights, uTime: uniforms.uTime ?? { value: 0 } };
  const presence = `uniform vec3 uSceneWeights;\nvarying float vWick;\n#define LAMP_WEIGHT uSceneWeights.${weight}\n`;
  const hardware = new THREE.ShaderMaterial({ uniforms: shared, vertexShader: housingVertex, toneMapped: false,
    fragmentShader: presence + /* glsl */`
      varying vec3 vPaint;
      varying vec2 vPane;
      void main() {
        float coverage = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (LAMP_WEIGHT <= coverage) discard;
        vec3 light = vPaint;
        if (vPane.x >= 0.0) {
          vec2 pane = vec2(fract(vPane.x) - 0.5, vPane.y - 0.43);
          float wick = exp(-dot(pane * vec2(5.2, 2.9), pane * vec2(5.2, 2.9)));
          float edge = 1.0 - smoothstep(0.30, 0.50, abs(pane.x));
          light += vWick * (vec3(0.34, 0.148, 0.041) * edge + vec3(0.56, 0.36, 0.142) * wick);
        }
        gl_FragColor = vec4(light, 1.0);
      }`,
  });
  function glowMaterial(vertexShader, isPool) {
    return new THREE.ShaderMaterial({ uniforms: shared, vertexShader, toneMapped: false,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      polygonOffset: isPool, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      fragmentShader: presence + /* glsl */`
        varying vec2 vDisc;
        void main() {
          float r2 = dot(vDisc, vDisc);
          float soft = exp(-${isPool ? '3.2' : '4.8'} * r2) * (1.0 - smoothstep(0.62, 1.0, r2));
          gl_FragColor = vec4(vec3(0.62, 0.271, 0.078), ${isPool ? '0.165' : '0.115'} * vWick * LAMP_WEIGHT * soft);
        }`,
    });
  }
  const lantern = makeHousing(THREE), quad = new THREE.PlaneGeometry(1, 1);
  const glassGlow = glowMaterial(haloVertex, false), bounce = groundPools ? glowMaterial(poolVertex, true) : null;
  const surface = groundPools ? createWinterGroundSampler(scene, uniforms) : null;
  const group = new THREE.Group(); group.name = weight === 'x' ? 'Valley trail lanterns' : 'Frosted woods lanterns';
  scene.add(group);
  const stamp = new THREE.Object3D(), previousWeights = new THREE.Vector3(Infinity, 0, 0);
  let capacity = 0, count = -1, saved, posts, halos, pools;
  function reserve(size) {
    if (posts) {
      group.remove(posts, halos); posts.dispose(); halos.dispose();
      if (pools) { group.remove(pools); pools.geometry.dispose(); }
    }
    capacity = Math.max(1, size, capacity * 2); saved = new Float64Array(capacity * 5).fill(NaN);
    posts = new THREE.InstancedMesh(lantern, hardware, capacity);
    halos = new THREE.InstancedMesh(quad, glassGlow, capacity);
    posts.name = 'Cast-iron posts and amber glass'; halos.name = 'Warm air around the wicks';
    for (const mesh of [posts, halos]) {
      mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(mesh);
    }
    halos.renderOrder = -3;
    if (groundPools) {
      pools = new THREE.Mesh(makePools(THREE, capacity), bounce); pools.name = 'Lamplight on the snow';
      pools.frustumCulled = false; pools.renderOrder = -4; group.add(pools);
    }
  }
  function fitPool(i, p) {
    const coords = pools.geometry.attributes.uv, points = pools.geometry.attributes.position;
    const perLight = (poolCells + 1) ** 2, start = i * perLight;
    const phase = 0.73 * p.x + 0.41 * p.z;
    for (let j = start; j < start + perLight; j++) {
      const x = p.x + coords.getX(j) * 1.77 * p.scale, z = p.z + coords.getY(j) * 1.77 * p.scale;
      points.setXYZ(j, x, surface.height(x, z, p.y) + 0.012, z);
      pools.geometry.attributes.aPhase.setX(j, phase);
    }
  }
  function update(next = placements) {
    placements = next;
    if (!posts || next.length > capacity) reserve(next.length);
    const weights = uniforms.uSceneWeights.value;
    group.visible = weights[weight] > 0 && next.length > 0;
    posts.count = halos.count = next.length;
    if (pools) pools.geometry.setDrawRange(0, next.length * poolCells * poolCells * 6);
    if (!group.visible) { count = -1; return; }
    const terrainChanged = surface?.sync() || !previousWeights.equals(weights);
    let changed = false, poolsChanged = false;
    for (let i = 0; i < next.length; i++) {
      const p = next[i], k = i * 5, yaw = p.yaw ?? 0;
      const moved = i >= count || saved[k] !== p.x || saved[k+1] !== p.y || saved[k+2] !== p.z || saved[k+3] !== p.scale || saved[k+4] !== yaw;
      if (moved) {
        stamp.position.set(p.x, p.y, p.z); stamp.rotation.y = yaw; stamp.scale.setScalar(p.scale); stamp.updateMatrix();
        posts.setMatrixAt(i, stamp.matrix); halos.setMatrixAt(i, stamp.matrix);
        saved[k] = p.x; saved[k+1] = p.y; saved[k+2] = p.z; saved[k+3] = p.scale; saved[k+4] = yaw;
        changed = true;
      }
      if (pools && (moved || terrainChanged)) { fitPool(i, p); poolsChanged = true; }
    }
    if (changed) { posts.instanceMatrix.needsUpdate = true; halos.instanceMatrix.needsUpdate = true; }
    if (poolsChanged) {
      pools.geometry.attributes.position.needsUpdate = true;
      pools.geometry.attributes.aPhase.needsUpdate = true;
    }
    previousWeights.copy(weights); count = next.length;
  }
  update(placements);
  return { update };
}
