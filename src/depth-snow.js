import { randomGenerator, soloPath, TAU } from './choreography.js';
import { frostedWoodsHeight, snowValleyHeight } from './snow-valley.js';

// The frozen lake extends the level of the tree clearing across its whole surface.
const lakeLevel = snowValleyHeight(0, 0);

// Optical diameters are in CSS pixels at 1080 CSS pixels high. Depths, speeds
// and emitter dimensions use scene units. The four depths feather each volume.
const referenceHeight = 1080;
const referenceFocal = referenceHeight / (2 * Math.tan(35 * Math.PI / 360));
const fields = {
  near: {
    seed: 0x295cd1, counts: [80, 72, 60], sizePx: [16, 36], alpha: [0.10, 0.24],
    depth: [1.8, 3.6, 16, 21], referenceDepth: 11, period: 25, height: 13.5,
    speed: [1.55, 2.65], slope: [0.40, 0.67], curl: 0.29, order: 20,
  },
  mid: {
    seed: 0x457ae9, counts: [760, 650, 540], sizePx: [3.5, 9.5], alpha: [0.41, 0.78],
    depth: [10, 15, 45, 55], referenceDepth: 30, period: 66, height: 24,
    speed: [0.62, 1.25], slope: [0.15, 0.34], curl: 0.84, order: -2,
  },
  far: {
    seed: 0x8b72c3, counts: [1450, 1220, 1000], sizePx: [1.2, 2.6], alpha: [0.36, 0.68],
    depth: [42, 51, 110, 130], referenceDepth: 76, period: 150, height: 35,
    speed: [0.20, 0.49], slope: [0.10, 0.23], curl: 0.17, order: -9,
  },
};

const vertexShader = /* glsl */`
  uniform float uTime, uStorm, uAurora, uFogDensity, uPixelRatio, uViewportHeight;
  uniform vec3 uTreeMid, uAuroraMid, uSceneWeights;
  uniform vec2 uCrownScreen, uFieldCenter, uSizePx;
  uniform vec4 uCodeBounds, uDepth;
  uniform float uCodeWeight, uPeriod, uCurl;
  attribute vec4 aLanding, aFlight, aOptics;
  varying vec2 vDisc;
  varying vec3 vTint;
  varying float vAlpha;
  #ifndef SNOW_FAR
    varying vec2 vRotation;
  #endif

  void main() {
    // Reverse the distance above a fixed landing site to follow gravity and wind.
    // Each cycle starts and ends invisible, including after a seek or replay.
    float h = fract(aFlight.x - uTime * aFlight.z / aFlight.y) * aFlight.y;
    float phase = aOptics.z;
    float grain = aOptics.w;
    float turn = phase + uTime * (0.54 + 0.57 * grain);
    float curl = uCurl * (0.45 + 0.72 * grain) * smoothstep(0.0, 1.45, h);
    float drift = aFlight.w * (0.84 + 0.34 * uStorm) * h;
    float ground = dot(vec3(aLanding.y, ${lakeLevel.toFixed(6)}, aLanding.w), uSceneWeights);
    vec3 point = vec3(aLanding.x - drift, ground + h, aLanding.z + 0.28 * drift);
    point += curl * vec3(sin(turn), 0.29 * sin(1.41 * turn + phase), cos(0.83 * turn + 0.67 * phase));
    vec4 eye = modelViewMatrix * vec4(point, 1.0);
    float depth = -eye.z;
    if (depth <= uDepth.x || depth >= uDepth.w) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    vec4 clip = projectionMatrix * eye;
    vec2 screen = 0.5 + 0.5 * clip.xy / clip.w * vec2(1.0, -1.0);
    vec2 aspect = vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.0);
    float crown = 1.0 - smoothstep(0.028, 0.148, length((screen - uCrownScreen) * aspect));
    vec2 outside = max(max(uCodeBounds.xy - screen, screen - uCodeBounds.zw), vec2(0.0));
    float editor = uCodeWeight * (1.0 - smoothstep(0.0, 0.085, length(outside * aspect)));
    vec2 edge = abs(aLanding.xz - uFieldCenter) / uPeriod;
    float life = smoothstep(0.0, 0.24, h) * smoothstep(0.0, 1.15, aFlight.y - h);
    float band = smoothstep(uDepth.x, uDepth.y, depth) * (1.0 - smoothstep(uDepth.z, uDepth.w, depth));
    float thickness = depth * uFogDensity;
    vAlpha = aOptics.y * life * band * exp(-thickness * thickness);
    vAlpha *= 1.0 - smoothstep(0.395, 0.45, max(edge.x, edge.y));

    float cssHeight = uViewportHeight / uPixelRatio;
    float cssFocal = 0.5 * cssHeight * projectionMatrix[1][1];
    vec2 limits = uSizePx * (cssHeight / ${referenceHeight.toFixed(1)});
    float diameter = uPixelRatio * clamp(aOptics.x * cssFocal / depth, limits.x, limits.y);
    float footprint = diameter;
    #ifdef SNOW_FAR
      // Filter a subpixel flake over neighbouring samples and preserve its flux.
      footprint = sqrt(diameter * diameter + 1.45 * 1.45);
      vAlpha *= diameter * diameter / (footprint * footprint);
      vAlpha *= (0.79 + 0.21 * uStorm) * (1.0 - 0.32 * max(crown, editor));
      vTint = mix(vec3(0.43, 0.55, 0.71), vec3(0.70, 0.78, 0.88), grain);
    #else
      float spin = mix(-1.0, 1.0, step(3.14159, phase)) * (0.38 + 1.18 * grain);
      #ifdef SNOW_MID
        float treeLight = 1.0 / (1.0 + 0.011 * dot(point.xz, point.xz));
        float skyLight = (0.11 + 0.25 * smoothstep(1.0, 17.0, point.y)) * uAurora;
        vTint = mix(vec3(0.74, 0.82, 0.95), uTreeMid, 0.42 * treeLight);
        vTint = mix(vTint, uAuroraMid, skyLight);
        vAlpha *= (0.84 + 0.16 * uStorm) * (0.89 + 0.11 * sin(2.3 * turn + 0.7 * phase));
        vAlpha *= 1.0 - 0.53 * max(crown, editor);
      #else
        spin *= 0.18;
        vTint = mix(vec3(0.46, 0.58, 0.76), vec3(0.79, 0.81, 0.83), grain);
        vAlpha *= 1.0 - 0.68 * max(crown, editor);
      #endif
      float angle = phase + uTime * spin;
      vRotation = vec2(cos(angle), sin(angle));
    #endif

    // Expand the quad in the eye plane at its real depth. This also allows a
    // 36-CSS-pixel aperture at high DPR on devices with small hardware points.
    vDisc = 2.0 * position.xy;
    eye.xy += position.xy * (footprint * depth / (uPixelRatio * cssFocal));
    gl_Position = projectionMatrix * eye;
  }
`;

const optics = {
  near: /* glsl */`
    vec2 q = abs(rotatedDisc());
    float hex = max(q.x, dot(q, vec2(0.5, 0.8660254)));
    float aperture = mix(length(q), 1.035 * hex, 0.46);
    float mask = 0.84 * (1.0 - smoothstep(0.43, 0.98, aperture))
               + 0.16 * (1.0 - smoothstep(0.12, 1.0, aperture));
    vec3 light = vTint;
  `,
  mid: /* glsl */`
    vec2 q = rotatedDisc();
    float r = length(q);
    // Distance to the nearest of three crystal axes gives six tapered lobes.
    float side = min(abs(q.y), min(abs(dot(q, vec2(0.8660254, 0.5))),
                                    abs(dot(q, vec2(-0.8660254, 0.5)))));
    float aa = min(0.22, 0.45 * fwidth(q.x));
    float lobe = 1.0 - smoothstep(0.025, 0.113 + aa, side);
    float core = exp(-7.8 * r * r);
    float mask = (core + (1.0 - core) * (0.065 + 0.30 * lobe)) * (1.0 - smoothstep(0.62, 1.0, r));
    vec3 light = vTint * (0.84 + 0.48 * core);
  `,
  far: /* glsl */`
    float r2 = dot(vDisc, vDisc);
    float mask = exp(-2.9 * r2) * (1.0 - smoothstep(0.55, 1.0, r2));
    vec3 light = vTint;
  `,
};

function fragmentShader(key) {
  return /* glsl */`
    varying vec2 vDisc;
    varying vec3 vTint;
    varying float vAlpha;
    #ifndef SNOW_FAR
      varying vec2 vRotation;
      vec2 rotatedDisc() {
        return vec2(dot(vDisc, vRotation), dot(vDisc, vec2(-vRotation.y, vRotation.x)));
      }
    #endif
    void main() {
      ${optics[key]}
      float alpha = vAlpha * mask;
      if (alpha < 0.0008) discard;
      gl_FragColor = vec4(light, alpha);
    }
  `;
}

function makeField(THREE, key, spec, shared) {
  const random = randomGenerator(spec.seed);
  const sample = ([min, max]) => min + random() * (max - min);
  const count = spec.counts[0];
  const sites = new Float32Array(count * 2);
  const landings = new Float32Array(count * 4).fill(NaN);
  const flight = new Float32Array(count * 4), opticsData = new Float32Array(count * 4);
  const offsetX = random(), offsetZ = random(), offsetH = random();
  const jitter = 0.72 / Math.sqrt(spec.counts[2]);
  for (let i = 0; i < count; i++) {
    // A jittered R2 sequence distributes every quality prefix across the field.
    sites[2 * i] = spec.period * ((offsetX + (i + 1) * 0.754877666 + (random() - 0.5) * jitter) % 1);
    sites[2 * i + 1] = spec.period * ((offsetZ + (i + 1) * 0.569840291 + (random() - 0.5) * jitter) % 1);
    const k = 4 * i;
    flight[k] = (offsetH + (i + 1) * 0.618033989 + 0.17 * random()) % 1;
    flight[k + 1] = spec.height * (0.85 + 0.34 * random());
    flight[k + 2] = sample(spec.speed);
    flight[k + 3] = sample(spec.slope);
    opticsData[k] = sample(spec.sizePx) * spec.referenceDepth / referenceFocal;
    opticsData[k + 1] = sample(spec.alpha);
    opticsData[k + 2] = random() * TAU;
    opticsData[k + 3] = random();
  }

  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0,
  ], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const landingAttribute = new THREE.InstancedBufferAttribute(landings, 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aLanding', landingAttribute);
  geometry.setAttribute('aFlight', new THREE.InstancedBufferAttribute(flight, 4));
  geometry.setAttribute('aOptics', new THREE.InstancedBufferAttribute(opticsData, 4));
  geometry.instanceCount = count;

  const center = new THREE.Vector2();
  const material = new THREE.ShaderMaterial({
    defines: { [`SNOW_${key.toUpperCase()}`]: 1 },
    uniforms: {
      ...shared, uFieldCenter: { value: center }, uPeriod: { value: spec.period }, uCurl: { value: spec.curl },
      uDepth: { value: new THREE.Vector4(...spec.depth) }, uSizePx: { value: new THREE.Vector2(...spec.sizePx) },
    },
    vertexShader, fragmentShader: fragmentShader(key), transparent: true, depthTest: true,
    depthWrite: false, blending: THREE.NormalBlending, toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `Depth snow (${key})`;
  mesh.renderOrder = spec.order;
  mesh.frustumCulled = false;

  let lastX = NaN, lastZ = NaN;
  function place(eye, direction) {
    // The view selects whole copies of a world-space tile. A site stays put until
    // it crosses the invisible rim. Translation within a tile is pure parallax.
    const meanDrift = (spec.slope[0] + spec.slope[1]) * 0.25 * spec.height;
    center.set(eye.x + direction.x * spec.referenceDepth + meanDrift,
      eye.z + direction.z * spec.referenceDepth - 0.28 * meanDrift);
    const step = spec.period / 16;
    const cx = Math.round(center.x / step) * step, cz = Math.round(center.y / step) * step;
    if (cx === lastX && cz === lastZ) return;
    lastX = cx; lastZ = cz;
    let changed = false;
    for (let i = 0; i < count; i++) {
      const sx = sites[2 * i], sz = sites[2 * i + 1];
      const x = Math.fround(sx + spec.period * Math.round((cx - sx) / spec.period));
      const z = Math.fround(sz + spec.period * Math.round((cz - sz) / spec.period));
      const k = 4 * i;
      if (landings[k] === x && landings[k + 2] === z) continue;
      landings[k] = x;
      landings[k + 1] = snowValleyHeight(x, z);
      landings[k + 2] = z;
      landings[k + 3] = frostedWoodsHeight(x, z);
      changed = true;
    }
    if (changed) landingAttribute.needsUpdate = true;
  }
  return { key, spec, mesh, place };
}

export function createDepthSnow({ THREE, scene, camera, uniforms }) {
  const eye = new THREE.Vector3(), direction = new THREE.Vector3();
  const crown = soloPath(1, new THREE.Vector3()), projected = new THREE.Vector3();
  const shared = {
    uTime: uniforms.uTime, uStorm: uniforms.uStorm, uAurora: uniforms.uAurora,
    uTreeMid: uniforms.uTreeMid, uAuroraMid: uniforms.uAuroraMid, uFogDensity: uniforms.uFogDensity,
    uSceneWeights: uniforms.uSceneWeights ?? { value: new THREE.Vector3(1, 0, 0) },
    uCrownScreen: uniforms.uCrownScreen ?? { value: new THREE.Vector2() },
    uCodeBounds: uniforms.uCodeBounds ?? { value: new THREE.Vector4() },
    uCodeWeight: uniforms.uCodeWeight ?? { value: uniforms.uCodeBounds ? 1 : 0 },
    uPixelRatio: { value: 1 }, uViewportHeight: { value: referenceHeight },
  };
  const layers = Object.entries(fields).map(([key, spec]) => makeField(THREE, key, spec, shared));
  scene.add(...layers.map(layer => layer.mesh));

  // viewportHeight is the renderer's drawing-buffer height; dpr is its active pixel ratio.
  function update(quality = 0, dpr = shared.uPixelRatio.value, viewportHeight = shared.uViewportHeight.value) {
    const tier = Number.isFinite(quality) ? Math.max(0, Math.min(2, Math.trunc(quality))) : 0;
    if (Number.isFinite(dpr) && dpr > 0) shared.uPixelRatio.value = dpr;
    if (Number.isFinite(viewportHeight) && viewportHeight > 0) shared.uViewportHeight.value = viewportHeight;
    camera.getWorldPosition(eye);
    camera.getWorldDirection(direction);
    if (!uniforms.uCrownScreen) {
      projected.copy(crown).applyMatrix4(camera.matrixWorldInverse);
      if (projected.z < -camera.near) {
        projected.applyMatrix4(camera.projectionMatrix);
        shared.uCrownScreen.value.set(0.5 + 0.5 * projected.x, 0.5 - 0.5 * projected.y);
      } else {
        shared.uCrownScreen.value.set(-4, -4);
      }
    }
    for (const { spec, mesh, place } of layers) {
      mesh.geometry.instanceCount = spec.counts[tier];
      place(eye, direction);
    }
  }

  // Evaluate the vertex shader's flake centers only when diagnostics are read.
  // Counts include the live field envelope and camera clipping, before scene occlusion.
  function measureCenters(mesh, spec, cssFocal, lo, hi) {
    const geometry = mesh.geometry;
    const landing = geometry.attributes.aLanding.array, flight = geometry.attributes.aFlight.array;
    const optics = geometry.attributes.aOptics.array, center = mesh.material.uniforms.uFieldCenter.value;
    const time = shared.uTime.value, wind = 0.84 + 0.34 * shared.uStorm.value;
    mesh.updateWorldMatrix(true, false);
    const view = new THREE.Matrix4().multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
    const weights = shared.uSceneWeights.value, depths = [];
    let minGround = Infinity, maxGround = -Infinity;
    let minPx = Infinity, maxPx = -Infinity;
    for (let i = 0; i < geometry.instanceCount; i++) {
      const k = 4 * i;
      const edge = Math.max(Math.abs(landing[k] - center.x), Math.abs(landing[k + 2] - center.y));
      if (edge >= 0.45 * spec.period) continue;
      const cycle = flight[k] - time * flight[k + 2] / flight[k + 1];
      const h = (cycle - Math.floor(cycle)) * flight[k + 1];
      if (h === 0) continue;
      const phase = optics[k + 2], grain = optics[k + 3], turn = phase + time * (0.54 + 0.57 * grain);
      const curl = spec.curl * (0.45 + 0.72 * grain) * THREE.MathUtils.smoothstep(h, 0, 1.45);
      const drift = flight[k + 3] * wind * h;
      const ground = landing[k + 1] * weights.x + lakeLevel * weights.y + landing[k + 3] * weights.z;
      projected.set(landing[k] - drift + curl * Math.sin(turn),
        ground + h + 0.29 * curl * Math.sin(1.41 * turn + phase),
        landing[k + 2] + 0.28 * drift + curl * Math.cos(0.83 * turn + 0.67 * phase)).applyMatrix4(view);
      const depth = -projected.z;
      if (depth <= Math.max(camera.near, spec.depth[0]) || depth >= Math.min(camera.far, spec.depth[3])) continue;
      projected.applyMatrix4(camera.projectionMatrix);
      if (Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1) continue;
      depths.push(depth);
      minGround = Math.min(minGround, ground); maxGround = Math.max(maxGround, ground);
      const px = THREE.MathUtils.clamp(optics[k] * cssFocal / depth, lo, hi);
      minPx = Math.min(minPx, px); maxPx = Math.max(maxPx, px);
    }
    depths.sort((a, b) => a - b);
    const n = depths.length;
    return { count: n, depthRange: n ? [depths[0], depths[n - 1]] : [],
      medianDepth: n ? (depths[(n - 1) >> 1] + depths[n >> 1]) / 2 : null,
      sizeCssPx: n ? [minPx, maxPx] : [], landingYRange: n ? [minGround, maxGround] : [] };
  }

  function inspect() {
    camera.updateWorldMatrix(true, false);
    const dpr = shared.uPixelRatio.value, bufferHeight = shared.uViewportHeight.value;
    const cssHeight = bufferHeight / dpr, projectionY = camera.projectionMatrix.elements[5];
    const cssFocal = 0.5 * cssHeight * projectionY;
    return Object.fromEntries(layers.map(({ key, spec, mesh }) => {
      const minDepth = Math.max(camera.near, spec.depth[0]), maxDepth = Math.min(camera.far, spec.depth[3]);
      const fullMin = Math.max(camera.near, spec.depth[1]), fullMax = Math.min(camera.far, spec.depth[2]);
      const worldDiameter = spec.sizePx.map(px => px * spec.referenceDepth / referenceFocal);
      const [lo, hi] = spec.sizePx.map(px => px * cssHeight / referenceHeight);
      const referenceCssPx = worldDiameter.map(d => THREE.MathUtils.clamp(cssFocal * d / spec.referenceDepth, lo, hi));
      const count = mesh.geometry.instanceCount;
      return [key, {
        count, capacity: mesh.geometry.attributes.aLanding.count, drawRange: { start: 0, count },
        countsByQuality: [...spec.counts], sizePx: [...spec.sizePx], alpha: [...spec.alpha],
        depthRange: minDepth < maxDepth ? [minDepth, maxDepth] : [], fullDepthRange: fullMin < fullMax ? [fullMin, fullMax] : [],
        referenceDepth: spec.referenceDepth, worldDiameter, referenceCssPx, fallSpeed: [...spec.speed],
        sceneWeights: shared.uSceneWeights.value.toArray(), inFrustum: measureCenters(mesh, spec, cssFocal, lo, hi),
        referenceFogTransmission: Math.exp(-((spec.referenceDepth * uniforms.uFogDensity.value) ** 2)),
        dpr, bufferHeight, fovDegrees: 2 * Math.atan(1 / projectionY) * 180 / Math.PI,
        transparent: mesh.material.transparent, depthTest: mesh.material.depthTest, depthWrite: mesh.material.depthWrite,
      }];
    }));
  }

  update();
  return { update, inspect };
}
