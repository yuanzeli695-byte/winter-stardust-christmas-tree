import { clamp, lerp, smooth } from './wildlife-routes.js';

const foxLandings = [1.81], hareLandings = [0.92, 1.64];
const timings = {
  fox: { stop: 0.28, release: 2.22, resume: 0.38, end: 2.94, landings: foxLandings },
  hare: { stop: 0.23, release: 1.83, resume: 0.31, end: 2.63, landings: hareLandings },
  reindeer: { stop: 0.33, release: 2.15, resume: 0.47, end: 2.97, landings: [] },
  stag: { stop: 0, release: 2.15, resume: 0, end: 2.97, landings: [] },
};

export const cueTime = now => Number.isFinite(now) ? now : performance.now();
export const angleDifference = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const envelope = (start, full, fade, end, age) => smooth(start, full, age) * (1 - smooth(fade, end, age));

export function createGesture(THREE, kind) {
  const gesture = { kind, timing: timings[kind], origin: new THREE.Vector3() };
  resetGesture(gesture);
  return gesture;
}

export function resetGesture(gesture) {
  gesture.startedAt = null;
  gesture.active = gesture.emitted = false;
  gesture.age = gesture.brake = gesture.look = gesture.lookTree = gesture.tail = gesture.ear = 0;
  gesture.jump = gesture.jumpPitch = gesture.compress = gesture.hop = gesture.landings = gesture.bow = gesture.glow = 0;
  gesture.stage = 'idle';
}

export function startGesture(gesture, now) {
  if (gesture.active) return false;
  resetGesture(gesture);
  gesture.startedAt = now;
  gesture.active = true;
  gesture.stage = gesture.timing.stop ? 'braking' : 'ready';
  return true;
}

function hop(gesture, takeoff, landing, height, index) {
  const age = gesture.age;
  if (age >= landing) gesture.landings++;
  if (age < takeoff - 0.15 || age >= landing + 0.14) return;
  const phase = clamp((age - takeoff) / (landing - takeoff));
  const arc = phase > 0 && phase < 1 ? Math.sin(Math.PI * phase) ** 1.17 : 0;
  gesture.hop = index;
  gesture.jump += height * arc;
  gesture.jumpPitch += 0.19 * Math.sin(2 * Math.PI * phase) * arc;
  gesture.compress += 0.084 * envelope(takeoff - 0.15, takeoff - 0.065, takeoff - 0.045, takeoff + 0.045, age)
    + 0.053 * envelope(landing - 0.04, landing + 0.035, landing + 0.06, landing + 0.14, age);
}

export function sampleGesture(gesture, now) {
  if (!gesture.active) return;
  const age = gesture.age = Math.max(0, (now - gesture.startedAt) / 1000);
  const { kind, timing } = gesture;
  gesture.active = age < timing.end;
  gesture.brake = timing.stop ? smooth(0, timing.stop, age) : 1;
  gesture.look = gesture.lookTree = gesture.tail = gesture.ear = 0;
  gesture.jump = gesture.jumpPitch = gesture.compress = gesture.hop = gesture.landings = gesture.bow = gesture.glow = 0;
  if (kind === 'fox') {
    gesture.look = envelope(0.15, 0.47, 1.46, 2.08, age);
    gesture.lookTree = smooth(0.83, 1.25, age);
    gesture.tail = envelope(0.32, 0.55, 1.89, 2.14, age);
    hop(gesture, 1.25, foxLandings[0], 0.31, 1);
  } else if (kind === 'hare') {
    gesture.ear = envelope(0.16, 0.34, 1.60, 1.82, age);
    hop(gesture, 0.46, hareLandings[0], 0.34, 1);
    hop(gesture, 1.14, hareLandings[1], 0.42, 2);
  } else {
    gesture.bow = envelope(0.31, 0.98, 1.32, 2.06, age);
    gesture.glow = envelope(0.52, 0.91, 1.52, 2.21, age) * (0.41 + 0.59 * gesture.bow);
  }
  if (!gesture.active) gesture.stage = 'idle';
  else if (age < timing.stop) gesture.stage = 'braking';
  else if (gesture.hop) gesture.stage = 'hop';
  else if (gesture.bow > 0) gesture.stage = 'bow';
  else if (gesture.look > 0) gesture.stage = 'look';
  else if (age >= timing.release) gesture.stage = 'drifting';
  else gesture.stage = 'planted';
}

export function inspectGesture(gesture) {
  return { active: gesture.active, stage: gesture.stage, age: gesture.age, brake: gesture.brake,
    look: gesture.look, lookTree: gesture.lookTree, tail: gesture.tail, ear: gesture.ear, lift: gesture.jump,
    hop: gesture.hop, landings: gesture.landings, bow: gesture.bow, antlerGlow: gesture.glow };
}

// Integrate the smoothstep speed ramp so position and velocity agree at release.
export function resumeDistance(time, duration) {
  if (time >= duration) return time - duration * 0.5;
  const u = time / duration;
  return duration * u ** 3 * (1 - u * 0.5);
}

const animalNames = { fox: '雪狐', hare: '雪兔', reindeer: '驯鹿', stag: '月光麋鹿' };
const proxyRadii = { fox: [0.43, 0.22], hare: [0.28, 0.21], reindeer: [0.66, 0.51], stag: [0.72, 0.62] };
export const pickOpacity = 0.12;

export function createWildlifeTarget(THREE, id, kind) {
  const [bodyRadius, headRadius] = proxyRadii[kind];
  return { id, kind, name: animalNames[kind], body: new THREE.Vector3(), head: new THREE.Vector3(),
    bodyRadius, headRadius, scale: 1, live: false };
}

export function createWildlifePicker(THREE, camera, targets, groundHeight) {
  const eye = new THREE.Vector3(), projected = new THREE.Vector3(), pointer = new THREE.Vector3();
  const delta = new THREE.Vector3(), cameraOrigin = new THREE.Vector3();

  function inView(point) {
    eye.copy(point).applyMatrix4(camera.matrixWorldInverse);
    if (eye.z > -camera.near || eye.z < -camera.far) return false;
    projected.copy(eye).applyMatrix4(camera.projectionMatrix);
    return Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1;
  }

  function clearGround(point) {
    if (!groundHeight) return true;
    cameraOrigin.setFromMatrixPosition(camera.matrixWorld);
    const dx = point.x - cameraOrigin.x, dy = point.y - cameraOrigin.y, dz = point.z - cameraOrigin.z;
    const steps = Math.min(90, Math.ceil(Math.hypot(dx, dz) / 0.65));
    for (let i = 1; i < steps; i++) {
      const u = i / steps, x = cameraOrigin.x + dx * u, z = cameraOrigin.z + dz * u;
      if (cameraOrigin.y + dy * u < groundHeight(x, z) - 0.025) return false;
    }
    return true;
  }

  function visiblePoint(target) {
    if (!target.live) return null;
    if (inView(target.body) && clearGround(target.body)) return target.body;
    if (inView(target.head) && clearGround(target.head)) return target.head;
    return null;
  }

  function pick(ray, width, height) {
    if (!ray || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
    ray.at(1, pointer).project(camera);
    if (Math.abs(pointer.x) > 1 || Math.abs(pointer.y) > 1) return null;
    const pixels = clamp(22 * height / 1080, 18, 24);
    const projection = camera.projectionMatrix.elements;
    const units = pixels * Math.max(2 / (width * projection[0]), 2 / (height * projection[5]));
    let best = null, bestDistance = Infinity, bestOffset = Infinity, bestPhysical = false;
    for (const target of targets) {
      if (!target.live) continue;
      for (let i = 0; i < 2; i++) {
        const center = i ? target.head : target.body;
        if (!inView(center)) continue;
        const physicalRadius = (i ? target.headRadius : target.bodyRadius) * target.scale;
        const radius = Math.max(physicalRadius, units * (camera.isOrthographicCamera ? 1 : -eye.z));
        delta.subVectors(center, ray.origin);
        const along = delta.dot(ray.direction);
        if (along <= 0) continue;
        const miss = Math.max(0, delta.lengthSq() - along * along);
        if (miss > radius * radius) continue;
        const physical = miss <= physicalRadius * physicalRadius;
        const distance = Math.max(0, along - Math.sqrt((physical ? physicalRadius : radius) ** 2 - miss));
        const offset = Math.hypot((pointer.x - projected.x) * width, (pointer.y - projected.y) * height) * 0.5;
        // Nearby padded silhouettes rank by proximity to the pointer. Where real
        // silhouettes share the ray, the frontmost animal owns the click.
        const better = physical === bestPhysical ?
          (physical || Math.abs(offset - bestOffset) < 2 ? distance < bestDistance : offset < bestOffset) : physical;
        if ((!best || better) && clearGround(center)) {
          best = target;
          bestDistance = distance;
          bestOffset = offset;
          bestPhysical = physical;
        }
      }
    }
    return best ? { id: best.id, kind: best.kind, name: best.name, distance: bestDistance } : null;
  }

  return { pick, visiblePoint };
}

export const antlerGlowGLSL = /* glsl */`
  vec3 antlerGlow(float edge, vec3 place, vec2 reaction) {
    float along = place.y * 0.93 + abs(place.z) * 0.71 + place.x * 0.08;
    float flow = 0.5 + 0.5 * cos(6.283185 * (along - reaction.y * 0.78));
    float hue = 0.5 + 0.5 * sin(6.283185 * (along * 0.68 - reaction.y * 0.37) + sign(place.z));
    vec3 color = mix(vec3(0.13, 0.59, 0.36), vec3(0.61, 0.18, 0.35), hue);
    return color * reaction.x * edge * (0.15 + 0.85 * smoothstep(0.53, 1.0, flow));
  }
`;
