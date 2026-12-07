import { createWinterGroundSampler, createWinterLanterns } from './winter-lanterns.js';
import { createValleyStag } from './valley-stag.js';
import { createGesture, createWildlifePicker, createWildlifeTarget, cueTime, inspectGesture, pickOpacity,
  resetGesture, sampleGesture, startGesture } from './wildlife-gestures.js';
import { makeGestureParticles, wildlifeLighting } from './wildlife-render.js';

// Depth increases behind the tree. The first bend clears the tarn's eastern shore
// even when the panorama rotates. Only the return bend follows the cabin shoulder.
const startDepth = -0.85, bankDepth = 19.8, startX = 7.24, bankX = 18.15, returnBend = 3.85;
const lampStops = [
  { depth: 2.15, side: -1, scale: 1.02, yaw: 0.27 },
  { depth: 8.70, side: 1, scale: 0.89, yaw: -0.18 },
  { depth: 17.35, side: -1, scale: 0.77, yaw: 0.41 },
  { fraction: 0.46, side: -1, scale: 0.66, yaw: 0.13 },
];
const unit = t => Math.min(1, Math.max(0, t));
const ease = t => t * t * (3 - 2 * t);
function width(depth) { return 0.88 - 0.28 * ease(unit((depth - 1) / 30)); }
function route(depth, cabin, out) {
  const first = unit((depth - startDepth) / (bankDepth - startDepth));
  const span = Math.max(1, -cabin.z - bankDepth), last = unit((depth - bankDepth) / span);
  const arch = 4 * last * (1 - last);
  out.x = startX + (bankX - startX) * ease(first) + (cabin.x - bankX) * ease(last) - returnBend * arch * arch;
  out.slope = (bankX - startX) * 6 * first * (1 - first) / (bankDepth - startDepth)
    + ((cabin.x - bankX) * 6 * last * (1 - last) - 8 * returnBend * arch * (1 - 2 * last)) / span;
  return out;
}
function placeLamp(stop, cabin, point, out) {
  const depth = stop.depth ?? bankDepth + stop.fraction * (-cabin.z - bankDepth);
  route(depth, cabin, point);
  const offset = stop.side * (width(depth) + 0.34) / Math.hypot(1, point.slope);
  out.x = point.x + offset; out.z = -depth + offset * point.slope;
  out.scale = stop.scale; out.yaw = stop.yaw;
  return out;
}

const routeGLSL = /* glsl */`
  uniform vec3 uCabinGround;
  const float valleyTrailStart = ${startDepth}, valleyTrailBank = ${bankDepth};
  const float valleyTrailNearX = ${startX}, valleyTrailBankX = ${bankX}, valleyTrailBend = ${returnBend};
  vec2 valleyTrailRoute(float depth) {
    float first = clamp((depth - valleyTrailStart) / (valleyTrailBank - valleyTrailStart), 0.0, 1.0);
    float span = max(1.0, -uCabinGround.z - valleyTrailBank);
    float last = clamp((depth - valleyTrailBank) / span, 0.0, 1.0);
    float arch = 4.0 * last * (1.0 - last);
    float dx = valleyTrailBankX - valleyTrailNearX, tail = uCabinGround.x - valleyTrailBankX;
    float x = valleyTrailNearX + dx * first * first * (3.0 - 2.0 * first)
      + tail * last * last * (3.0 - 2.0 * last) - valleyTrailBend * arch * arch;
    float slope = dx * 6.0 * first * (1.0 - first) / (valleyTrailBank - valleyTrailStart)
      + (tail * 6.0 * last * (1.0 - last) - 8.0 * valleyTrailBend * arch * (1.0 - 2.0 * last)) / span;
    return vec2(x, slope);
  }
  float valleyTrailWidth(float depth) { return 0.88 - 0.28 * smoothstep(1.0, 31.0, depth); }
  vec2 valleyTrailSection(vec2 xz) {
    float depth = -xz.y;
    vec2 line = valleyTrailRoute(depth);
    float across = (xz.x - line.x) * inversesqrt(1.0 + line.y * line.y) / valleyTrailWidth(depth);
    float ends = smoothstep(valleyTrailStart, valleyTrailStart + 1.85, depth)
      * (1.0 - smoothstep(-uCabinGround.z - 0.74, -uCabinGround.z + 0.38, depth));
    return vec2(across, ends);
  }
`;

// Both snippets are leaf data. Importing terrain or props first gives the same
// shader text. The terrain owns scene weighting and the protected clearing mask.
export const trailVertexGLSL = /* glsl */`${routeGLSL}
  float trailDepression(vec2 xz) {
    if (-uCabinGround.z <= valleyTrailBank + 1.0 || -xz.y < valleyTrailStart || xz.y < uCabinGround.z - 0.38) return 0.0;
    vec2 s = valleyTrailSection(xz);
    float cut = 1.0 - smoothstep(0.34, 1.30, abs(s.x));
    return 0.115 * s.y * cut;
  }
`;

// Bake the three immobile lamp centres. The last one uses the same route, slope
// and physical shoulder offset as its post, including on a portrait reframe.
const fixedPoolsGLSL = lampStops.slice(0, 3).map(stop => {
  const p = placeLamp(stop, { x: bankX, z: -bankDepth - 1 }, {}, {});
  return `pools += valleyLampPool(world.xz, vec2(${p.x.toFixed(8)}, ${p.z.toFixed(8)}), ${p.scale});`;
}).join('\n    ');
const lastStop = lampStops[3];
export const trailFragmentGLSL = /* glsl */`${routeGLSL}
  float valleyLampPool(vec2 ground, vec2 foot, float scale) {
    vec2 delta = (ground - foot) / (1.76 * scale);
    float r2 = dot(delta, delta);
    if (r2 >= 1.90) return 0.0;
    return exp(-2.20 * r2) * (1.0 - smoothstep(0.80, 1.90, r2));
  }
  vec3 lightValleyTrail(vec3 snow, vec3 world) {
    float depth = -world.z, end = -uCabinGround.z;
    if (end <= valleyTrailBank + 1.0 || depth < valleyTrailStart - 1.0 || depth > end + 1.8) return snow;
    if (world.x < min(valleyTrailNearX - 3.5, uCabinGround.x - 13.0) || world.x > max(valleyTrailBankX + 4.0, uCabinGround.x + 13.0)) return snow;
    vec2 s = valleyTrailSection(world.xz);
    float track = abs(s.x);
    vec3 light = snow;
    if (track < 1.40) {
      float bed = 1.0 - smoothstep(0.40, 1.08, track);
      float lip = smoothstep(0.68, 1.01, track) * (1.0 - smoothstep(1.01, 1.40, track));
      float sift = 0.83 + 0.17 * sin(depth * 1.64 + 0.9 * sin(depth * 0.67) + s.x * 1.7);
      light *= 1.0 - s.y * (0.20 * bed * sift + 0.08 * lip * step(s.x, 0.0));
      light += s.y * (vec3(0.001, 0.003, 0.005) * bed + vec3(0.009, 0.015, 0.022) * lip * smoothstep(-0.5, 0.5, s.x));
    }
    float pools = 0.0;
    ${fixedPoolsGLSL}
    float d = mix(valleyTrailBank, end, ${lastStop.fraction});
    vec2 tail = valleyTrailRoute(d);
    vec2 foot = vec2(tail.x, -d) + (${lastStop.side.toFixed(1)} * (valleyTrailWidth(d) + 0.34)) * normalize(vec2(1.0, tail.y));
    pools += valleyLampPool(world.xz, foot, ${lastStop.scale});
    light += vec3(0.126, 0.054, 0.015) * pools;

    // The window faces downhill, slightly west of the line back to the tree.
    // Carry its paired panes into a broad penumbra on the lower snow apron.
    vec2 delta = world.xz - uCabinGround.xz;
    if (dot(delta, delta) > 185.0) return light;
    vec2 downhill = -normalize(uCabinGround.xz);
    float run = dot(delta, downhill) - 0.80;
    float crossSlope = dot(delta, vec2(downhill.y, -downhill.x)) + 0.068 * run;
    float drop = clamp(uCabinGround.y + 0.58 - world.y, 0.0, 6.8);
    float spread = 0.39 + 0.14 * max(0.0, run) + 0.09 * drop;
    vec2 panes = (crossSlope + vec2(-0.445, 0.445)) / spread;
    float reach = (run - 0.60 - 0.49 * drop) / (1.68 + 0.63 * drop);
    float windowLight = dot(exp(-panes * panes), vec2(0.5)) * exp(-reach * reach)
      * smoothstep(-0.42, 0.45, run) * (1.0 - smoothstep(7.5, 12.2, run)) / (1.0 + 0.14 * drop);
    return light + vec3(0.117, 0.050, 0.014) * windowLight;
  }
`;

export function createValleyTrail({ THREE, scene, camera, uniforms }) {
  const cabin = () => uniforms.uCabinGround.value;
  const point = { x: 0, slope: 0 }, stops = lampStops.map(() => ({ x: 0, y: 0, z: 0, scale: 1, yaw: 0 }));
  const empty = [], previousCabin = new THREE.Vector3(NaN, 0, 0), previousWeights = new THREE.Vector3(NaN, 0, 0);
  function vertexDrop(x, z) {
    const anchor = cabin(), depth = -z;
    if (depth < startDepth || depth > -anchor.z + 0.38 || -anchor.z <= bankDepth + 1) return 0;
    route(depth, anchor, point);
    const across = Math.abs(x - point.x) / (Math.hypot(1, point.slope) * width(depth));
    if (across >= 1.30) return 0;
    const smooth = THREE.MathUtils.smoothstep;
    const ends = smooth(depth, startDepth, startDepth + 1.85) * (1 - smooth(depth, -anchor.z - 0.74, -anchor.z + 0.38));
    return 0.115 * ends * (1 - smooth(across, 0.34, 1.30)) * smooth(Math.hypot(x, z), 6.65, 7.60);
  }
  const ground = createWinterGroundSampler(scene, uniforms, vertexDrop);
  const lanterns = createWinterLanterns({ THREE, scene, uniforms, placements: empty, weight: 'x', groundPools: false });
  const stag = createValleyStag(THREE, uniforms), ray = new THREE.Vector3();
  const target = createWildlifeTarget(THREE, 'valley-stag', 'stag');
  const gesture = createGesture(THREE, target.kind);
  const picker = createWildlifePicker(THREE, camera, [target], ground.height);
  const particles = makeGestureParticles(THREE, scene, wildlifeLighting(THREE, uniforms), ground.height, 12);
  scene.add(stag.group);
  let active = false, lastTime = 0, lastClock;

  function resetInteractions() {
    resetGesture(gesture);
    particles.reset();
    stag.pose(lastTime);
  }

  const stagInteraction = {
    pick: picker.pick,
    react(id, now) {
      return id === target.id && !!picker.visiblePoint(target) && startGesture(gesture, cueTime(now));
    },
    anchor(id, out) {
      const point = id === target.id && picker.visiblePoint(target);
      return point ? (out ?? new THREE.Vector3()).copy(point) : null;
    },
    resetInteractions,
    inspect() {
      return { id: target.id, kind: target.kind, name: target.name, pickable: !!picker.visiblePoint(target),
        ...inspectGesture(gesture), particles: particles.inspect() };
    },
  };

  function update(time, now, dpr = globalThis.devicePixelRatio || 1) {
    const clock = cueTime(now);
    const skip = time - lastTime > 0.35 && (time - lastTime) * 1000 > clock - lastClock + 120;
    if (time < lastTime || skip) resetInteractions();
    lastTime = time;
    lastClock = clock;
    const anchor = cabin(), weights = uniforms.uSceneWeights.value;
    const show = weights.x > 0 && -anchor.z > bankDepth + 1;
    stag.group.visible = show;
    target.live = show && weights.x >= pickOpacity;
    if (!show) {
      if (active) { lanterns.update(empty); resetInteractions(); }
      active = false;
      return;
    }
    const surfaceChanged = ground.sync();
    const moved = !active || !previousCabin.equals(anchor);
    if (moved || surfaceChanged || !previousWeights.equals(weights)) {
      for (let i = 0; i < stops.length; i++) {
        const p = stops[i];
        if (moved) placeLamp(lampStops[i], anchor, point, p);
        p.y = ground.height(p.x, p.z);
      }
      lanterns.update(stops); previousCabin.copy(anchor); previousWeights.copy(weights);
    }
    // Frame the stag along the diagonal snow ridge beyond the tarn. Projecting
    // the right hem gives it breathing room on a wide lens and a margin on phones.
    const wide = THREE.MathUtils.smoothstep(camera.aspect, 0.80, 1.62);
    const size = 0.80 + 0.25 * wide, radius = Math.hypot(camera.position.x, camera.position.z);
    const orbit = Math.atan2(camera.position.x, camera.position.z), tanHalfWidth = 1 / camera.projectionMatrix.elements[0];
    const hem = ray.set(5.55 * Math.cos(orbit), 1.72, -5.55 * Math.sin(orbit)).project(camera).x;
    const rightEdge = 0.95 - 1.05 * size / ((radius + 22) * tanHalfWidth);
    ray.set(Math.min(rightEdge, hem + 0.082 / tanHalfWidth), 0, 0.5).unproject(camera).sub(camera.position);
    const ridgeZ = -24.0 - 3.2 * (1 - wide), slope = -0.21;
    const t = (ridgeZ + slope * (camera.position.x - 14.0) - camera.position.z) / Math.min(-0.001, ray.z - slope * ray.x);
    const x = radius > 1 ? camera.position.x + t * ray.x : 14.0;
    const z = ridgeZ + slope * (x - 14.0);
    stag.seat(x, z, -0.29 + 0.43 * orbit, size, ground.height);
    sampleGesture(gesture, clock);
    stag.pose(time, gesture.bow, gesture.glow, gesture.age);
    stag.group.updateWorldMatrix(true, false);
    stag.head.updateWorldMatrix(false, false);
    target.scale = size;
    target.body.set(0, 1.30, 0).applyMatrix4(stag.group.matrixWorld);
    target.head.set(0.03, 0.36, 0).applyMatrix4(stag.head.matrixWorld);
    particles.start(dpr);
    if (gesture.active) particles.draw(gesture, 7, weights.x, size, target.head);
    particles.finish();
    active = true;
  }
  function inspect() {
    const center = ray.copy(target.body).project(camera);
    return { weight: uniforms.uSceneWeights.value.x, lanternCount: lampStops.length,
      cabinGround: cabin().toArray(), lanterns: active ? stops.map(p => ({ ...p })) : [],
      stagCount: 1, stag: { visible: stag.group.visible, position: stag.group.position.toArray(),
        scale: stag.group.scale.x, headYaw: stag.head.rotation.y, headPitch: stag.head.rotation.z,
        screen: active ? [0.5 + 0.5 * center.x, 0.5 - 0.5 * center.y] : null,
        hoofOffsets: stag.hoofLift.value.toArray(), reaction: stagInteraction.inspect() } };
  }
  function groundHeight(x, z) {
    ground.sync();
    return ground.height(x, z);
  }
  update(0);
  return { update, groundHeight, inspect, stagInteraction };
}
