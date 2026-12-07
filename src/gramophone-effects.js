const TRAIL_SECONDS = 5.6;
const RING_SECONDS = 1.66;
const DUST_COUNT = [124, 82, 48];
const NOTE_COUNT = [6, 5, 3];
const HEART_COUNT = [4, 3, 2];
const BURST_COUNT = [8, 6, 5];
const RING_COUNT = [4, 3, 2];
const NOTE_CAPACITY = 8;
const TAU = 2 * Math.PI;

const noteVertex = /* glsl */ `
  attribute float aStrength;
  varying float vStrength;
  varying vec3 vGoldNormal, vGoldWorld;
  varying float vGoldDepth;
  void main() {
    vec4 p = instanceMatrix * vec4(position, 1.0);
    vGoldWorld = (modelMatrix * p).xyz;
    vGoldNormal = normalize(mat3(modelMatrix * instanceMatrix) * normal);
    vStrength = aStrength;
    vec4 eye = modelViewMatrix * p;
    vGoldDepth = -eye.z;
    gl_Position = projectionMatrix * eye;
  }
`;

const noteFragment = /* glsl */ `
  uniform vec3 uMoonDirection, uAuroraMid, uFogColor;
  uniform float uFogDensity, uAurora, uRose;
  varying float vStrength, vGoldDepth;
  varying vec3 vGoldNormal, vGoldWorld;
  void main() {
    float coverage = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (vStrength <= coverage) discard;
    vec3 n = normalize(vGoldNormal);
    vec3 eye = normalize(cameraPosition - vGoldWorld);
    vec3 moon = normalize(uMoonDirection + vec3(0.12, 0.80, 0.08));
    float edge = pow(1.0 - max(0.0, dot(n, eye)), 2.5);
    float shine = max(0.0, dot(n, normalize(eye + moon)));
    vec3 bronze = mix(vec3(0.30, 0.128, 0.071), vec3(0.38, 0.105, 0.176), uRose);
    vec3 foil = mix(vec3(0.85, 0.47, 0.24), vec3(0.82, 0.28, 0.39), uRose);
    vec3 gold = mix(bronze, foil, 0.39 + 0.29 * max(0.0, dot(n, moon)) + 0.19 * vStrength);
    gold += (0.19 * edge + 0.28 * pow(shine, 9.0)) * vec3(1.0, 0.75, 0.54) + 0.10 * uAurora * edge * uAuroraMid;
    float fog = max(0.0, vGoldDepth) * uFogDensity;
    gl_FragColor = vec4(mix(gold, uFogColor, 1.0 - exp(-fog * fog)), 1.0);
  }
`;

const ringVertex = /* glsl */ `
  varying vec2 vRing;
  varying float vFog;
  void main() {
    vRing = 2.0 * uv - 1.0;
    vec4 eye = modelViewMatrix * vec4(position, 1.0);
    vFog = max(0.0, -eye.z);
    gl_Position = projectionMatrix * eye;
  }
`;

const ringFragment = /* glsl */ `
  uniform float uFade, uPhase, uFogDensity;
  varying vec2 vRing;
  varying float vFog;
  void main() {
    float r = length(vRing);
    float theta = atan(vRing.y, vRing.x);
    float crest = 0.884 + 0.017 * sin(3.0 * theta - uPhase * 3.0);
    float distanceToCrest = r - crest;
    float width = max(fwidth(r), 0.012);
    float threadDistance = distanceToCrest / (0.019 + width);
    float hazeDistance = distanceToCrest / (0.049 + width);
    float thread = exp(-threadDistance * threadDistance);
    float haze = exp(-hazeDistance * hazeDistance);
    float arc = 0.41 + 0.59 * pow(0.5 + 0.5 * cos(2.0 * theta + uPhase * 2.8), 1.46);
    float fog = vFog * uFogDensity;
    vec3 tint = mix(vec3(0.58, 0.22, 0.35), vec3(0.88, 0.53, 0.30), arc);
    gl_FragColor = vec4(tint, uFade * arc * (0.73 * thread + 0.27 * haze) * exp(-fog * fog));
  }
`;

const dustVertex = /* glsl */ `
  attribute vec3 aSeed;
  uniform vec3 uTrailFrom, uTrailFirst, uTrailLast, uTrailTo;
  uniform float uTrailTime, uTrailGain, uSkipAge, uDpr;
  varying float vDustAlpha, vDustDepth, vDustGold;
  const float pi = 3.14159265;

  vec3 trail(float t) {
    float s = 1.0 - t;
    vec3 p = s * s * s * uTrailFrom + 3.0 * s * s * t * uTrailFirst
      + 3.0 * s * t * t * uTrailLast + t * t * t * uTrailTo;
    p += sin(2.0 * pi * t) * sin(pi * t) * vec3(-0.18, 0.24, 1.23);
    return p;
  }

  void main() {
    float life = 4.65 + 1.29 * aSeed.y;
    float born = uTrailTime - life * aSeed.x;
    float t = fract(born / life);
    float envelope = step(0.0, born) * smoothstep(0.0, 0.11, t) * (1.0 - smoothstep(0.66, 0.98, t));
    float phase = aSeed.y * 43.0 + t * 10.0 + 2.0 * aSeed.z;
    float radius = (0.057 + 0.37 * aSeed.z) * sin(pi * t);
    vec3 p = trail(t) + radius * vec3(0.45 * sin(phase), cos(phase), sin(phase));
    vDustAlpha = envelope * uTrailGain * (0.18 + 0.41 * aSeed.z) * (0.75 + 0.25 * sin(phase * 1.8));
    float skip = (uSkipAge - 0.20 * aSeed.x) / (0.95 + 0.73 * aSeed.z);
    if (aSeed.x < 0.37 && skip > 0.0 && skip < 1.0) {
      float wing = (aSeed.y - 0.5) * 6.2831853;
      float fan = (0.16 + 0.65 * aSeed.z) * sin(skip * 2.8);
      p = trail(0.04 + 0.67 * (1.0 - pow(1.0 - skip, 1.42)))
        + fan * vec3(0.35 * sin(wing), cos(wing) + 0.30, sin(wing));
      vDustAlpha = (0.24 + 0.43 * aSeed.z) * smoothstep(0.0, 0.12, skip) * (1.0 - smoothstep(0.39, 1.0, skip));
    }
    vec4 eye = modelViewMatrix * vec4(p, 1.0);
    vDustDepth = -eye.z;
    vDustGold = aSeed.y;
    gl_PointSize = clamp((1.09 + aSeed.z * 2.32) * uDpr * 26.0 / max(0.1, -eye.z), 1.0, 6.2);
    gl_Position = projectionMatrix * eye;
  }
`;

const dustFragment = /* glsl */ `
  uniform float uFogDensity;
  varying float vDustAlpha, vDustDepth, vDustGold;
  void main() {
    vec2 p = abs(2.0 * gl_PointCoord - 1.0);
    float r2 = dot(p, p);
    if (r2 >= 1.0 || vDustAlpha < 0.002) discard;
    float core = exp(-6.2 * r2) * (1.0 - smoothstep(0.62, 1.0, r2));
    float star = exp(-6.4 * (min(p.x, p.y) * 3.2 + max(p.x, p.y) * 0.44));
    float fog = max(0.0, vDustDepth) * uFogDensity;
    vec3 light = mix(vec3(0.70, 0.24, 0.36), vec3(0.94, 0.67, 0.39), vDustGold);
    gl_FragColor = vec4(light, max(core, 0.76 * star) * vDustAlpha * exp(-fog * fog));
  }
`;

function melody(THREE, kind) {
  const shape = new THREE.Shape();
  if (kind === 3) {
    shape.moveTo(0, -0.40);
    shape.bezierCurveTo(-0.86, 0.16, -0.35, 0.61, 0, 0.25);
    shape.bezierCurveTo(0.35, 0.61, 0.86, 0.16, 0, -0.40);
  } else if (kind === 0) {
    shape.moveTo(0.096, -0.271);
    shape.bezierCurveTo(0.096, -0.373, -0.142, -0.427, -0.222, -0.349);
    shape.bezierCurveTo(-0.294, -0.277, -0.128, -0.171, 0.009, -0.206);
    shape.lineTo(0.009, 0.395);
    shape.lineTo(0.085, 0.407);
    shape.bezierCurveTo(0.125, 0.344, 0.225, 0.299, 0.282, 0.230);
    shape.bezierCurveTo(0.350, 0.146, 0.304, 0.072, 0.242, 0.038);
    shape.bezierCurveTo(0.290, 0.131, 0.199, 0.165, 0.096, 0.224);
  } else {
    shape.moveTo(-0.145, -0.287);
    shape.bezierCurveTo(-0.151, -0.380, -0.358, -0.424, -0.408, -0.352);
    shape.bezierCurveTo(-0.461, -0.270, -0.334, -0.209, -0.230, -0.232);
    shape.lineTo(-0.230, 0.249);
    shape.lineTo(0.308, 0.401);
    shape.lineTo(0.308, -0.164);
    shape.bezierCurveTo(0.302, -0.263, 0.091, -0.297, 0.049, -0.221);
    shape.bezierCurveTo(0.008, -0.147, 0.119, -0.083, 0.222, -0.108);
    shape.lineTo(0.222, kind === 1 ? 0.265 : 0.147);
    if (kind === 2) {
      shape.lineTo(-0.145, 0.042);
      const hole = new THREE.Path();
      hole.moveTo(-0.145, 0.174);
      hole.lineTo(-0.145, 0.124);
      hole.lineTo(0.222, 0.229);
      hole.lineTo(0.222, 0.280);
      hole.closePath();
      shape.holes.push(hole);
    } else {
      shape.lineTo(-0.145, 0.163);
    }
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.052, steps: 1, curveSegments: 8, bevelEnabled: true, bevelThickness: 0.013,
    bevelSize: 0.011, bevelSegments: 2,
  });
  return geometry.center();
}

function seed(i) {
  const n = Math.sin(43.17 + i * 171.81) * 10018.5453;
  return n - Math.floor(n);
}

export function createGramophoneEffects(THREE, lighting, camera) {
  const group = new THREE.Group();
  group.name = 'Acoustic rings and rose-gold music rising into the fir';
  group.visible = false;

  const notes = [0, 1, 2, 3].map(kind => {
    const material = new THREE.ShaderMaterial({
      uniforms: { ...lighting, uRose: { value: kind === 3 ? 1 : 0 } },
      vertexShader: noteVertex, fragmentShader: noteFragment, toneMapped: false,
    });
    const geometry = melody(THREE, kind);
    const strength = new THREE.InstancedBufferAttribute(new Float32Array(NOTE_CAPACITY), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aStrength', strength);
    const mesh = new THREE.InstancedMesh(geometry, material, NOTE_CAPACITY);
    mesh.name = ['♪ Eighth note', '♫ Beamed eighth notes', '♬ Beamed sixteenth notes', 'Tiny rose hearts'][kind];
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
    return { mesh, strength };
  });

  const flight = new THREE.CubicBezierCurve3();
  const dustUniforms = {
    uTrailFrom: { value: flight.v0 }, uTrailFirst: { value: flight.v1 }, uTrailLast: { value: flight.v2 }, uTrailTo: { value: flight.v3 },
    uTrailTime: { value: 0 }, uTrailGain: { value: 0 }, uSkipAge: { value: 100 }, uDpr: { value: 1 },
    uFogDensity: lighting.uFogDensity,
  };
  const dustGeometry = new THREE.BufferGeometry();
  const dustSeeds = new Float32Array(DUST_COUNT[0] * 3);
  for (let i = 0; i < dustSeeds.length; i++) dustSeeds[i] = seed(i + 58);
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(dustSeeds.length), 3));
  dustGeometry.setAttribute('aSeed', new THREE.BufferAttribute(dustSeeds, 3));
  const dust = new THREE.Points(dustGeometry, new THREE.ShaderMaterial({
    uniforms: dustUniforms, vertexShader: dustVertex, fragmentShader: dustFragment,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  dust.name = 'Rose and champagne micro-stardust';
  dust.frustumCulled = false;
  group.add(dust);

  const annulus = new THREE.RingGeometry(0.69, 1, 64);
  const rings = Array.from({ length: RING_COUNT[0] }, (_, i) => {
    const uniforms = { uFade: { value: 0 }, uPhase: { value: 0 }, uFogDensity: lighting.uFogDensity };
    const mesh = new THREE.Mesh(annulus, new THREE.ShaderMaterial({
      uniforms, vertexShader: ringVertex, fragmentShader: ringFragment, side: THREE.DoubleSide, forceSinglePass: true,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    mesh.name = `Acoustic wavefront ${i + 1}`;
    mesh.visible = false;
    group.add(mesh);
    return { mesh, uniforms };
  });

  const pose = new THREE.Object3D();
  pose.rotation.order = 'YXZ';
  const unitZ = new THREE.Vector3(0, 0, 1), direction = new THREE.Vector3(), tangent = new THREE.Vector3();
  const next = new THREE.Vector3(), turn = new THREE.Vector3(-0.18, 0.24, 1.23);
  const cameraPosition = new THREE.Vector3();
  const bursts = [{ time: -Infinity, seed: 0 }, { time: -Infinity, seed: 1 }];
  let nextBurst = 0, serial = 0, time = 0, gain = 0, sourceScale = 1;
  let regularCount = 0, burstCount = 0, dustCount = 0, heartCount = 0, ringCount = 0;
  const { smoothstep, lerp } = THREE.MathUtils;

  function trail(t, out) {
    return flight.getPoint(t, out).addScaledVector(turn, Math.sin(TAU * t) * Math.sin(Math.PI * t));
  }

  function setSource(mouth, forward, scale) {
    direction.copy(forward);
    sourceScale = scale;
    flight.v0.copy(mouth).addScaledVector(direction, 0.055 * scale);
    flight.v1.copy(flight.v0).addScaledVector(direction, 1.43 * scale);
    flight.v1.y += 0.22;
    flight.v2.set(-2.52, 5.25, -1.38);
    flight.v3.set(-0.85, 6.09, -0.61);
  }

  function write(kind, strength, scale, phase, t) {
    const note = notes[kind];
    const i = note.mesh.count++;
    const bearing = Math.atan2(cameraPosition.x - pose.position.x, cameraPosition.z - pose.position.z);
    pose.rotation.set(-0.08 + 0.13 * Math.sin(phase), bearing + 0.34 * Math.cos(phase * 0.8),
      -0.10 + 0.24 * Math.sin(0.62 * phase + t));
    pose.scale.setScalar(scale);
    pose.updateMatrix();
    note.mesh.setMatrixAt(i, pose.matrix);
    note.strength.setX(i, strength);
  }

  function update(delta, now, playing, energy, quality, dpr) {
    if (playing && gain < 0.008) time = 0;
    const elapsed = Math.min(delta, 0.16);
    gain += ((playing ? 1 : 0) - gain) * (1 - Math.exp(-elapsed * (playing ? 5.8 : 2.8)));
    if (playing || gain > 0.004) time += delta;
    camera.getWorldPosition(cameraPosition);
    for (const { mesh } of notes) mesh.count = 0;
    regularCount = burstCount = heartCount = ringCount = 0;

    const emitters = NOTE_COUNT[quality];
    for (let i = 0; gain > 0.009 && i < emitters; i++) {
      const since = time - i * TRAIL_SECONDS / emitters;
      if (since <= 0) continue;
      const t = (since % TRAIL_SECONDS) / TRAIL_SECONDS;
      const enter = smoothstep(t, 0.018, 0.14), exit = 1 - smoothstep(t, 0.72, 1);
      const strength = gain * enter * exit * (0.79 + 0.21 * energy);
      if (strength <= 0.016) continue;
      const phase = 7.2 * t + i * 2.4;
      trail(t, pose.position);
      pose.position.y += 0.15 * Math.sin(phase) * Math.sin(Math.PI * t);
      pose.position.z += 0.25 * Math.cos(phase) * Math.sin(Math.PI * t);
      write(i % 3, strength, (0.37 + 0.10 * seed(i)) * (0.41 + 0.59 * enter) * (0.50 + 0.50 * exit), phase, t);
      regularCount++;
    }

    for (let i = 0; gain > 0.009 && i < HEART_COUNT[quality]; i++) {
      const since = time - 0.52 - i * TRAIL_SECONDS / HEART_COUNT[quality];
      if (since <= 0) continue;
      const t = (since % TRAIL_SECONDS) / TRAIL_SECONDS;
      const fade = smoothstep(t, 0.10, 0.21) * (1 - smoothstep(t, 0.68, 0.94));
      if (fade < 0.025) continue;
      const phase = 8.4 * t + 5.3 * i;
      trail(t, pose.position);
      pose.position.y += 0.34 * Math.sin(phase) * Math.sin(Math.PI * t);
      pose.position.z += 0.54 * Math.cos(phase) * Math.sin(Math.PI * t);
      write(3, gain * fade * (0.57 + 0.13 * energy), fade * (0.12 + 0.04 * seed(i + 51)), phase, t);
      heartCount++;
    }

    let latest = 100;
    for (const burst of bursts) {
      const age = (now - burst.time) * 0.001;
      if (age < 0 || age > 2.25) continue;
      latest = Math.min(latest, age);
      for (let i = 0; i < BURST_COUNT[quality]; i++) {
        const life = 1.17 + 0.65 * seed(i + burst.seed * 11);
        const t = (age - i * 0.035) / life;
        if (t <= 0 || t >= 1) continue;
        const inFade = smoothstep(t, 0, 0.15), outFade = 1 - smoothstep(t, 0.52, 1);
        const phase = i * 2.399963 + 2.9 * t + 0.47 * burst.seed;
        const travel = 0.025 + (0.53 + 0.24 * seed(i + 33)) * (1 - (1 - t) ** 1.5);
        const fan = (0.22 + 0.48 * seed(i + 69)) * Math.sin(2.55 * t);
        trail(travel, pose.position);
        pose.position.x += 0.20 * fan * Math.cos(phase);
        pose.position.y += fan * (0.35 + Math.sin(phase));
        pose.position.z += fan * Math.cos(phase);
        write((i + burst.seed) % 3, 0.82 * inFade * outFade, (0.31 + 0.13 * seed(i + 3))
          * (0.28 + 0.72 * inFade) * (0.50 + 0.50 * outFade), phase, t);
        burstCount++;
      }
    }

    const waveCount = RING_COUNT[quality];
    for (const [i, { mesh, uniforms }] of rings.entries()) {
      const since = time - i * RING_SECONDS / waveCount;
      const triggered = i < Math.min(2, waveCount) && latest >= i * 0.21 && latest < RING_SECONDS * 0.96;
      const phase = triggered ? (latest - i * 0.21) / RING_SECONDS : (since % RING_SECONDS) / RING_SECONDS;
      const envelope = smoothstep(phase, 0.01, 0.19) * (1 - smoothstep(phase, 0.46, 1));
      const alpha = envelope * (triggered ? 0.48 : gain * (0.24 + 0.19 * energy));
      mesh.visible = i < waveCount && (since > 0 || triggered) && alpha > 0.009;
      if (!mesh.visible) continue;
      const t = 0.013 + 0.228 * phase;
      trail(t, mesh.position);
      trail(t + 0.012, next);
      tangent.subVectors(next, mesh.position).normalize().lerp(direction, 0.34).normalize();
      mesh.quaternion.setFromUnitVectors(unitZ, tangent);
      const radius = lerp(0.43, 0.89, phase) * sourceScale;
      mesh.scale.set(radius, radius * 0.91, 1);
      uniforms.uFade.value = alpha;
      uniforms.uPhase.value = phase;
      ringCount++;
    }
    for (const { mesh, strength } of notes) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = strength.needsUpdate = true;
    }
    dust.visible = gain > 0.01 || latest < 1.85;
    dustCount = dust.visible ? DUST_COUNT[quality] : 0;
    dustGeometry.setDrawRange(0, dustCount);
    dustUniforms.uTrailTime.value = time;
    dustUniforms.uTrailGain.value = gain * (0.77 + 0.23 * energy);
    dustUniforms.uSkipAge.value = latest;
    dustUniforms.uDpr.value = dpr;
    group.visible = dust.visible || regularCount + burstCount + heartCount + ringCount > 0;
  }

  return {
    group, setSource, update,
    burst(now) {
      bursts[nextBurst].time = now;
      bursts[nextBurst].seed = serial++;
      nextBurst = 1 - nextBurst;
    },
    hide() {
      group.visible = false;
      time = gain = regularCount = burstCount = dustCount = heartCount = ringCount = 0;
      for (const burst of bursts) burst.time = -Infinity;
    },
    inspect: () => ({ notes: regularCount, burstNotes: burstCount, dust: dustCount,
      hearts: heartCount, rings: ringCount, trail: { from: flight.v0.toArray(), to: flight.v3.toArray() } }),
  };
}
