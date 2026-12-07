import { AUTO_START, COUNTS, GROUND_GRID, WAVE_DURATION, WAVE_SLOTS, ease, makeField, makeHeart, sampleFlight } from './balloon-geometry.js';
import { bodyVertex, heartVertex, lightFragment, lightVertex, pearlFragment, threadFragment, threadVertex } from './balloon-shaders.js';

const LAYERS = ['mid', 'near', 'far'];
const THREAD_COUNTS = COUNTS.mid.map((count, tier) => count + COUNTS.near[tier]);
const MANUAL_SLOTS = WAVE_SLOTS - 1;
const RECYCLE_FADE = 0.24;
const ALPHA_THRESHOLD = 0.002;

function newManualWave() {
  return { start: -Infinity, phase: 0, next: Infinity, nextPhase: 0, sequence: -1 };
}

function settle(wave, clock) {
  if (clock >= wave.next) {
    wave.start = wave.next;
    wave.phase = wave.nextPhase;
    wave.next = Infinity;
  }
  if (clock - wave.start >= WAVE_DURATION) wave.start = -Infinity;
}

export function createBalloons({ THREE, scene, camera, uniforms = {}, groundHeight = () => -0.34 }) {
  const group = new THREE.Group();
  group.name = 'Pearl balloon shower';
  scene.add(group);

  const { x, z, dx, dz, size } = GROUND_GRID;
  const floor = new Float32Array(size * size).fill(-0.34);
  const ages = new THREE.Vector3(-1, -1, -1);
  const gains = new THREE.Vector3(1, 0, 0);
  const phases = new THREE.Vector3();
  const detail = { value: 2 };
  const pixelRatio = { value: 1 };
  const heartAlpha = { value: 0 }, heartGlow = { value: 0.70 };
  const lighting = {
    uSceneWeights: uniforms.uSceneWeights ?? { value: new THREE.Vector3(1, 0, 0) },
    uFogColor: uniforms.uFogColor ?? { value: new THREE.Color('#172133') },
    uFogDensity: uniforms.uFogDensity ?? { value: 0.0145 },
    uTreeMid: uniforms.uTreeMid ?? { value: new THREE.Color('#FFC98A') },
    uAurora: uniforms.uAurora ?? { value: 0 },
    uAuroraMid: uniforms.uAuroraMid ?? { value: new THREE.Color('#9DEBE0') },
  };
  const formation = {
    ...lighting,
    uBalloonAges: { value: ages }, uBalloonGain: { value: gains }, uBalloonPhase: { value: phases },
    uBalloonDetail: detail, uBalloonGround: { value: floor }, uBalloonDpr: pixelRatio,
  };
  const field = makeField(THREE);
  const material = (name, vertexShader, fragmentShader, shared, depthWrite) => new THREE.ShaderMaterial({
    name, vertexShader, fragmentShader, uniforms: shared, transparent: true, depthWrite, toneMapped: false,
  });
  const inFocus = { value: 0 };
  const pearl = material('Pearlescent balloon shell', bodyVertex, pearlFragment, { ...formation, uBokeh: inFocus }, true);
  const softPearl = material('Defocused foreground pearl', bodyVertex, pearlFragment, { ...formation, uBokeh: { value: 1 } }, false);
  const silver = material('Wind-curled silver and gold thread', threadVertex, threadFragment, formation, false);
  silver.side = THREE.DoubleSide;
  silver.forceSinglePass = true;
  const lights = material('Distant warm balloon lights', lightVertex, lightFragment, formation, false);
  const heartMaterial = material('Pearlescent heart and gold stem', heartVertex, pearlFragment, {
    ...lighting, uBokeh: inFocus, uBalloonHeartAlpha: heartAlpha, uBalloonHeartGlow: heartGlow,
    uBalloonHeartTint: { value: new THREE.Color('#FFB5D2').lerp(new THREE.Color('#FFF8F0'), 0.18) },
  }, true);

  function addMesh(name, geometry, shader, order, parent = group, instanced = false) {
    const mesh = instanced
      ? new THREE.InstancedMesh(geometry, shader, geometry.attributes.aOrigin.count)
      : new THREE.Mesh(geometry, shader);
    mesh.name = name;
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    mesh.visible = false;
    parent.add(mesh);
    return mesh;
  }
  const far = addMesh('Balloon warm distant lights', field.far, lights, -8);
  const mid = addMesh('Balloon midground pearl bodies', field.mid, pearl, -7, group, true);
  const near = addMesh('Balloon foreground pearl bodies', field.near, softPearl, -6, group, true);
  const heart = new THREE.Group();
  heart.name = 'Pearl heart above the star';
  group.add(heart);
  const heartGeometry = makeHeart(THREE);
  const heartLive = addMesh('Balloon pearl heart and curved stem', heartGeometry, heartMaterial, -5, heart);
  const heartAmbient = addMesh('Ambient pearl heart and curved stem', heartGeometry, heartMaterial, -5, heart);
  const threads = addMesh('Balloon wind-curled threads', field.threads, silver, -4);
  const reflection = [mid, far, heartLive];
  const batches = [[mid, COUNTS.mid], [near, COUNTS.near], [far, COUNTS.far], [threads, THREAD_COUNTS]];
  const manuals = Array.from({ length: MANUAL_SLOTS }, newManualWave);
  const point = new THREE.Vector3();
  let manualPulses = 0, recycled = 0, lastRelease = null, lastClock = null;
  let showTime = 0, presentationTime = 0, qualityLevel = 0;

  function setBatches(lastSlot) {
    const tier = Math.ceil(detail.value);
    for (const [mesh, counts] of batches) {
      mesh.visible = lastSlot >= 0;
      // Keep the instance attributes fixed and budget the live per-wave prefixes.
      const count = lastSlot < 0 ? 0 : lastSlot * counts[2] + counts[tier];
      mesh.geometry.instanceCount = count;
      if (mesh.isInstancedMesh) mesh.count = count;
    }
  }

  function trackHeart() {
    const autoAge = showTime - AUTO_START;
    const ambient = ease(1.92, 3.12, autoAge);
    let pulse = 0, weight = 0, moveX = 0, moveY = 0, moveZ = 0, yaw = 0, roll = 0;
    for (let slot = 0; slot < WAVE_SLOTS; slot++) {
      const age = slot === 0 ? autoAge : ages.getComponent(slot);
      const peak = ease(1.92, 3.12, age) * (1 - ease(11.72, 14.18, age)) * gains.getComponent(slot);
      pulse = Math.max(pulse, peak);
      const amount = slot === 0 ? ambient : peak * (1 - ambient);
      if (amount === 0) continue;
      const phase = age - 1.92;
      weight += amount;
      moveX += amount * 0.104 * Math.sin(phase * 0.86);
      moveY += amount * (0.16 * ease(0, 6.2, phase) + 0.065 * Math.sin(phase * 1.33));
      moveZ += amount * 0.11 * Math.sin(phase * 0.69);
      yaw += amount * 0.26 * Math.sin(phase * 0.72);
      roll += amount * 0.13 * Math.sin(phase * 0.89);
    }
    const opacity = Math.max(ambient, pulse);
    heart.visible = opacity > ALPHA_THRESHOLD;
    heartAlpha.value = opacity;
    heartGlow.value = 0.70 + 0.30 * pulse;
    // The wave-phase heart is a mirror source. Its ambient continuation uses the
    // same pose and surface in the scene, so the wave capture can go dormant.
    heartLive.visible = heart.visible && pulse > ALPHA_THRESHOLD;
    heartAmbient.visible = heart.visible && !heartLive.visible;
    if (!heart.visible) return;
    heart.position.set(moveX / weight, 12.67 + moveY / weight, -1.95 + moveZ / weight);
    heart.rotation.set(0.09, yaw / weight, roll / weight);
    heart.scale.setScalar(0.46 * (0.76 + 0.24 * ease(0, 0.95, opacity)));
  }

  function update(time, quality = 0, dpr = 1, eventClock = time) {
    showTime = Number.isFinite(time) ? time : 0;
    presentationTime = Number.isFinite(eventClock) ? eventClock : showTime;
    qualityLevel = Number.isFinite(quality) ? Math.min(2, Math.max(0, Math.round(quality))) : 0;
    pixelRatio.value = Number.isFinite(dpr) ? Math.max(0.5, dpr) : 1;
    const elapsed = presentationTime - lastClock;
    const target = 2 - qualityLevel;
    if (lastClock === null || elapsed < 0 || elapsed > 0.60) detail.value = target;
    else {
      const delta = target - detail.value;
      detail.value += Math.sign(delta) * Math.min(Math.abs(delta), elapsed / 0.32);
    }
    lastClock = presentationTime;

    const autoAge = showTime - AUTO_START;
    ages.x = autoAge >= 0 && autoAge < WAVE_DURATION ? autoAge : -1;
    let lastSlot = ages.x >= 0 ? 0 : -1;
    for (let i = 0; i < MANUAL_SLOTS; i++) {
      const wave = manuals[i], slot = i + 1;
      settle(wave, presentationTime);
      const age = presentationTime - wave.start;
      const active = age >= 0 && age < WAVE_DURATION;
      ages.setComponent(slot, active ? age : -1);
      gains.setComponent(slot, active ? ease(0, RECYCLE_FADE, wave.next - presentationTime) : 0);
      phases.setComponent(slot, wave.phase);
      if (active) lastSlot = slot;
    }
    if (lastSlot >= 0) {
      for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
        const height = groundHeight(x + col * dx, z + row * dz);
        floor[row * size + col] = Number.isFinite(height) ? height : -0.34;
      }
    }
    setBatches(lastSlot);
    trackHeart();
  }

  function release(eventClock) {
    if (!Number.isFinite(eventClock)) return false;
    for (const wave of manuals) settle(wave, eventClock);
    const free = manuals.find(wave => wave.start === -Infinity && wave.next === Infinity);
    const phase = (++manualPulses * 0.61803398875) % 1;
    const wave = free ?? manuals.reduce((oldest, other) => other.sequence < oldest.sequence ? other : oldest);
    if (free || (wave.next === Infinity && eventClock - wave.start < 0.18)) {
      wave.start = eventClock;
      wave.phase = phase;
    } else {
      if (wave.next === Infinity) wave.next = eventClock + RECYCLE_FADE;
      wave.nextPhase = phase;
    }
    if (!free) recycled++;
    wave.sequence = manualPulses;
    lastRelease = eventClock;
    return true;
  }

  function reset() {
    for (const wave of manuals) Object.assign(wave, newManualWave());
    ages.set(-1, -1, -1);
    gains.set(1, 0, 0);
    phases.set(0, 0, 0);
    lastClock = lastRelease = null;
    showTime = presentationTime = manualPulses = recycled = qualityLevel = 0;
    detail.value = 2;
    setBatches(-1);
    trackHeart();
  }

  function inspect() {
    const waves = [];
    const counts = { mid: 0, near: 0, far: 0, heart: Number(heart.visible) };
    const inFrustum = { mid: 0, near: 0, far: 0 };
    const sourcePositions = { mid: [], near: [], far: [], lake: [], heart: heart.visible ? heart.getWorldPosition(point).toArray() : null };
    const woods = lighting.uSceneWeights.value.z;
    group.updateWorldMatrix(true, false);
    if (camera) camera.updateWorldMatrix(true, false);
    for (let slot = 0; slot < WAVE_SLOTS; slot++) {
      const age = ages.getComponent(slot);
      if (age < 0) continue;
      const gain = gains.getComponent(slot), phase = phases.getComponent(slot);
      const wave = { slot, kind: slot === 0 ? 'automatic' : 'manual', age, gain,
        startedAt: slot === 0 ? AUTO_START : manuals[slot - 1].start, counts: { mid: 0, near: 0, far: 0 } };
      waves.push(wave);
      for (const layer of LAYERS) for (const seed of field.waves[slot][layer]) {
        const sample = sampleFlight(seed, age, detail.value, woods, floor, gain, phase);
        if (sample.alpha <= ALPHA_THRESHOLD) continue;
        wave.counts[layer]++;
        counts[layer]++;
        point.fromArray(sample.position).applyMatrix4(group.matrixWorld);
        if (sourcePositions[layer].length < 6 || seed.shore) {
          const item = { slot, ...sample, position: point.toArray() };
          if (sourcePositions[layer].length < 6) sourcePositions[layer].push(item);
          if (seed.shore) sourcePositions.lake.push(item);
        }
        if (camera) {
          point.project(camera);
          if (Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1 && Math.abs(point.z) <= 1) inFrustum[layer]++;
        }
      }
    }
    return {
      autoStart: AUTO_START, duration: WAVE_DURATION, showTime, eventClock: presentationTime, quality: qualityLevel,
      activeWaves: waves.length, waves, counts, inFrustum, sourcePositions,
      heart: { visible: heart.visible, opacity: heartAlpha.value, glow: heartGlow.value,
        reflected: heartLive.visible, position: sourcePositions.heart },
      manual: { capacity: MANUAL_SLOTS, pulses: manualPulses, recycled, lastRelease,
        active: waves.filter(wave => wave.slot !== 0).length, pending: manuals.filter(wave => wave.next < Infinity).length },
      submitted: { mid: field.mid.instanceCount, near: field.near.instanceCount, far: field.far.instanceCount, threads: field.threads.instanceCount },
    };
  }

  reset();
  return { group, reflection, update, release, reset, inspect };
}
