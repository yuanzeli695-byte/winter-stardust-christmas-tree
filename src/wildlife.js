import { anatomy, bones } from './wildlife-anatomy.js';
import { makeGestureParticles, makeWildlifeBatch, makeWildlifeEffects, wildlifeLighting } from './wildlife-render.js';
import { angleDifference, createGesture, createWildlifePicker, createWildlifeTarget, cueTime, inspectGesture, pickOpacity,
  resetGesture, resumeDistance, sampleGesture, startGesture } from './wildlife-gestures.js';
import { clamp, followTrack, herds, lerp, makeTracks, movementAt, sampleStride, sceneNames,
  smooth, wildlifeEntry, wildlifePeriod } from './wildlife-routes.js';

const TAU = Math.PI * 2;
const proxyHeadHeight = { fox: 0.04, hare: 0.16, reindeer: 0.39 };
const upload = (dest, offset, id, transform) => transform.toArray(dest, offset + id * 16);

function prepareAnimal(THREE, herd, data, ordinal) {
  const spec = anatomy[herd.kind], kind = herd.kind;
  return {
    ...data, ordinal, tracks: makeTracks(THREE, data.paths, data.lanes, spec, herd.gait, herd.beats, data.scale),
    path: {}, position: new THREE.Vector3(), screen: new THREE.Vector3(),
    target: createWildlifeTarget(THREE, data.id, kind), gesture: createGesture(THREE, kind),
    heldPhase: null, resumePhase: null, routeBlend: 1,
    feet: Array.from({ length: 4 }, () => ({ position: new THREE.Vector3(), knee: new THREE.Vector3(),
      ankle: new THREE.Vector3(), rotation: new THREE.Quaternion(), plant: {} })),
  };
}

function makeRig(THREE, groundHeight) {
  const rotation = new THREE.Quaternion(), bodyRotation = new THREE.Quaternion(), bodyInverse = new THREE.Quaternion();
  const pawRotation = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const matrix = new THREE.Matrix4(), inverse = new THREE.Matrix4(), joint = new THREE.Matrix4();
  const identity = new THREE.Matrix4(), head = new THREE.Matrix4(), tail = new THREE.Matrix4(), jointTurn = new THREE.Matrix4();
  const origin = new THREE.Vector3(), size = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const hip = new THREE.Vector3(), knee = new THREE.Vector3(), ankle = new THREE.Vector3();
  const foot = new THREE.Vector3(), aim = new THREE.Vector3(), bend = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
  const local = new THREE.Vector3();
  const stride = {}, next = {};

  function jointMatrix(pivot, roll, yaw, pitch, out) {
    rotation.setFromEuler(euler.set(roll, yaw, pitch));
    return out.compose(local.fromArray(pivot), rotation, one);
  }

  function segment(a, b, extension) {
    rotation.setFromUnitVectors(down, aim.subVectors(b, a).normalize());
    return joint.compose(a, rotation, size.set(1, extension, 1));
  }

  function pose(animal, kind, track, movement, dest, slot) {
    const spec = anatomy[kind], path = animal.path, { x, z, tx, tz } = path;
    const offset = slot * bones.count * 16, scale = animal.scale;
    const { gesture, routeBlend, target } = animal;
    const walk = path.distance / track.stride, phase = walk - Math.floor(walk);
    const cycle = phase * TAU, time = animal.phase;
    const breath = Math.sin(time * 4.24 + animal.ordinal * 2.1) * (1 - movement);
    const yaw = Math.atan2(-tz, tx);
    const ahead = spec.pivot * scale;
    const grade = Math.atan2(groundHeight(x + tx * ahead, z + tz * ahead) - groundHeight(x - tx * ahead, z - tz * ahead), 2 * ahead);
    let pitch, leap = 0, rise, headPitch, headYaw;
    const glance = kind === 'fox' ? smooth(2.37, 2.92, time) * (1 - smooth(3.83, 4.46, time)) : 0;
    let facing = yaw + glance * 0.41;
    animal.glance = glance;
    if (kind === 'hare') {
      const flight = clamp((phase - 0.704) / 0.296);
      leap = movement * Math.sin(Math.PI * flight) ** 1.30 * 0.29;
      const crouch = (1 - movement) * 0.072 + movement * 0.055 * Math.max(0, Math.cos(cycle - 0.86));
      rise = leap - crouch + 0.007 * breath;
      pitch = movement * (0.245 * Math.sin(TAU * flight) - 0.058 * Math.sin(cycle));
      headPitch = -0.39 * pitch - 0.13 * movement + 0.018 * breath;
      headYaw = 0.12 * Math.sin(2.4 * time + animal.ordinal) * (1 - movement);
    } else if (kind === 'fox') {
      leap = movement * 0.045 * (0.5 + 0.5 * Math.cos(cycle + 0.94));
      rise = leap - 0.015 * movement + 0.008 * breath;
      pitch = movement * 0.086 * Math.sin(cycle + 1.25);
      headPitch = -0.60 * pitch + glance * 0.31 + 0.016 * breath;
      headYaw = clamp(angleDifference(Math.atan2(z, -x), facing), -1.08, 1.08) * glance;
      if (gesture.look > 0) {
        const aimYaw = lerp(animal.viewerYaw, animal.treeYaw, gesture.lookTree);
        const shoulder = clamp(aimYaw, -0.55, 0.55) * gesture.look;
        facing += shoulder;
        headYaw = lerp(headYaw, clamp(aimYaw - shoulder - glance * 0.41, -1.55, 1.55), gesture.look);
        headPitch += 0.17 * gesture.look * (1 - gesture.lookTree * 0.48);
      }
    } else {
      rise = movement * 0.026 * Math.cos(2 * cycle + 1.8) + 0.005 * breath;
      pitch = movement * 0.041 * Math.sin(2 * cycle + 0.5);
      headPitch = -0.58 * pitch + 0.033 * Math.sin(cycle + 0.32);
      headYaw = 0.047 * Math.sin(1.27 * time + animal.ordinal * 1.9);
    }
    if (gesture.active) {
      rise += gesture.jump - gesture.compress - 0.16 * gesture.bow;
      pitch += gesture.jumpPitch - 0.23 * gesture.bow;
      headPitch -= 0.31 * gesture.jumpPitch + 0.71 * gesture.bow;
      headYaw += 0.09 * gesture.bow;
    }
    animal.heading = facing;
    animal.headYaw = headYaw;
    animal.headPitch = headPitch;
    animal.position.set(x, animal.ground + scale * rise, z);
    bodyRotation.setFromEuler(euler.set(0, facing, pitch + clamp(grade, -0.31, 0.31)));
    bodyInverse.copy(bodyRotation).invert();
    origin.set(0, -spec.pivot * scale, 0).applyQuaternion(bodyRotation).add(animal.position);
    origin.y += spec.pivot * scale;
    matrix.compose(origin, bodyRotation, size.setScalar(scale));

    let settle = 0;
    for (let i = 0; i < 4; i++) {
      const fore = i < 2, leg = fore ? spec.fore : spec.hind, mark = animal.feet[i];
      sampleStride(track, path, movement, i, stride, next);
      let { x: px, z: pz, tx: fx, tz: fz, swing } = stride;
      let footPhase = stride.phase;
      let lift = swing ** 1.17 * (track.lift[fore ? 0 : 1] + leap * 0.71) * scale;
      if (routeBlend < 1) {
        // The last contact sites stay fixed through the stop and bow. The
        // paws rise and tuck over those same sites during each hop.
        const { plant } = mark;
        const tuck = gesture.jump * scale * (fore ? -0.29 : 0.32);
        px = lerp(plant.x + tx * tuck, px, routeBlend);
        pz = lerp(plant.z + tz * tuck, pz, routeBlend);
        fx = lerp(plant.tx, fx, routeBlend);
        fz = lerp(plant.tz, fz, routeBlend);
        lift = lerp(plant.lift * (1 - gesture.brake) + gesture.jump * scale * (fore ? 0.98 : 0.88), lift, routeBlend);
        swing = lerp(plant.swing * (1 - gesture.brake), swing, routeBlend);
        if (routeBlend === 0) footPhase = plant.phase;
      }
      const floor = groundHeight(px, pz), probe = spec.pad * scale;
      const incline = Math.atan2(groundHeight(px + fx * probe, pz + fz * probe) - floor, probe);
      mark.position.set(px, floor + lift + 0.010 * scale, pz);
      mark.clearance = lift;
      mark.grounded = routeBlend < 1 ? lift === 0 : swing === 0;
      mark.phase = footPhase;
      mark.tx = fx;
      mark.tz = fz;
      mark.swing = swing;
      const footPitch = clamp(incline, -0.38, 0.38) - 0.35 * swing * Math.cos(footPhase * Math.PI);
      mark.rotation.setFromEuler(euler.set(0, Math.atan2(-fz, fx), footPitch));
      mark.ankle.set(0, leg.ankle, 0).applyQuaternion(mark.rotation).add(mark.position);
      hip.set(leg.hip[0], leg.hip[1], leg.hip[2] * (i % 2 === 0 ? 1 : -1)).applyMatrix4(matrix);
      const reach = (leg.upper + leg.lower) * scale * 0.98;
      const horizontal = (hip.x - mark.ankle.x) ** 2 + (hip.z - mark.ankle.z) ** 2;
      const vertical = Math.sqrt(Math.max(0, reach * reach - horizontal));
      settle = Math.max(settle, hip.y - mark.ankle.y - vertical);
    }
    // A longer step downhill folds the body over its support before solving each
    // knee. In a leap the ankles rise with the body and leave the spring intact.
    settle = Math.min(settle, scale * (spec.pivot * 0.25 + Math.max(0, rise) * 0.55));
    animal.position.y -= settle;
    animal.rise = rise - settle / scale;
    matrix.elements[13] -= settle;
    inverse.copy(matrix).invert();
    upload(dest, offset, bones.body, identity);
    upload(dest, offset, bones.head, jointMatrix(spec.head, 0, headYaw, headPitch, head));
    target.body.set(0, spec.pivot, 0).applyMatrix4(matrix);
    target.head.set(kind === 'fox' ? 0.15 : 0.05, proxyHeadHeight[kind], 0).applyMatrix4(head).applyMatrix4(matrix);

    if (spec.ears) for (let i = 0; i < 2; i++) {
      const twitch = (0.035 + 0.04 * (1 - movement)) * Math.sin(6.7 * time + animal.ordinal + i * 2.6);
      const fold = kind === 'hare' ? 0.11 + movement * (0.46 + 0.17 * Math.sin(cycle - i * 0.57)) : 0.03 + 0.13 * movement;
      const flick = gesture.ear ? gesture.ear * Math.sin(17.0 * gesture.age - i * 1.37) : 0;
      jointMatrix(spec.ears[i], (i === 0 ? -1 : 1) * (0.09 + 0.07 * movement + flick * 0.16),
        twitch + flick * 0.26, fold + twitch + flick * 0.24 + gesture.jump * 0.33, joint);
      upload(dest, offset, bones.ears + i, joint.premultiply(head));
    }
    if (spec.tail) {
      const swing = time * 3.7 + animal.ordinal;
      const wag = gesture.tail ? 9.7 * gesture.age : 0;
      jointMatrix(spec.tail, 0.05, 0.13 * Math.sin(swing) + gesture.tail * Math.sin(wag) * 0.50,
        -0.025 + 0.13 * movement * Math.sin(cycle - 1.2) + 0.27 * gesture.tail, tail);
      upload(dest, offset, bones.tail, tail);
      for (let i = 0; i < 2; i++) {
        const t = spec.tailJoints[i];
        jointMatrix(t, 0, (0.09 + 0.09 * movement) * Math.sin(swing - (i + 1) * 0.77)
          + 0.26 * gesture.tail * Math.sin(wag - (i + 1) * 0.76),
        0.075 * Math.sin(cycle - (i + 1) * 0.88) * movement - 0.043 * glance + 0.13 * gesture.tail, jointTurn);
        jointTurn.multiply(joint.makeTranslation(-t[0], -t[1], -t[2]));
        tail.multiply(jointTurn);
        upload(dest, offset, bones.tail + 1 + i, tail);
      }
    }

    for (let i = 0; i < 4; i++) {
      const fore = i < 2, leg = fore ? spec.fore : spec.hind, side = i % 2 === 0 ? 1 : -1;
      const bone = bones.legs + i * 3, mark = animal.feet[i];
      foot.copy(mark.position).applyMatrix4(inverse);
      pawRotation.copy(mark.rotation).premultiply(bodyInverse);
      ankle.copy(mark.ankle).applyMatrix4(inverse);
      hip.fromArray(leg.hip);
      hip.z *= side;

      // Two-link IK finds a genuine knee. Its bend direction is projected into
      // the plane perpendicular to the hip-to-ankle line, including across slopes.
      aim.subVectors(ankle, hip);
      const reach = Math.max(0.0001, aim.length());
      aim.multiplyScalar(1 / reach);
      const extension = Math.max(1, reach / ((leg.upper + leg.lower) * 0.995));
      bend.set(leg.bend, 0, 0).addScaledVector(aim, -leg.bend * aim.x).normalize();
      const upper = leg.upper * extension, lower = leg.lower * extension;
      const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
      const flex = Math.sqrt(Math.max(0, upper * upper - along * along));
      knee.copy(hip).addScaledVector(aim, along).addScaledVector(bend, flex);
      mark.knee.copy(knee).applyMatrix4(matrix);
      mark.extension = extension;
      upload(dest, offset, bone, segment(hip, knee, extension));
      upload(dest, offset, bone + 1, segment(knee, ankle, extension));
      upload(dest, offset, bone + 2, joint.compose(foot, pawRotation, one));
    }
    return matrix;
  }
  return pose;
}

/** Create one time-driven wildlife group in the scene. groundHeight samples the live terrain. */
export function createWildlife({ THREE, scene, camera, uniforms, groundHeight }) {
  const group = new THREE.Group();
  group.name = 'Winter wildlife';
  const lighting = wildlifeLighting(THREE, uniforms);
  let ordinal = 0;
  const herdsInScene = herds.map(herd => ({
    ...herd, ...makeWildlifeBatch(THREE, group, herd, lighting),
    individuals: herd.animals.map(data => prepareAnimal(THREE, herd, data, ordinal++)),
  }));
  const animals = herdsInScene.flatMap(herd => herd.individuals);
  const byId = new Map(animals.map(animal => [animal.id, animal]));
  const picker = createWildlifePicker(THREE, camera, animals.map(animal => animal.target), groundHeight);
  const effects = makeWildlifeEffects(THREE, group, lighting, groundHeight, ordinal);
  const particles = makeGestureParticles(THREE, group, lighting, groundHeight);
  const pose = makeRig(THREE, groundHeight);
  const frustum = new THREE.Frustum(), clip = new THREE.Matrix4();
  const bounds = new THREE.Sphere(), viewCenter = new THREE.Vector3();
  let time = 0, environment = 0, cycle = 0, sceneGain = 1;
  let lastClock, lastPassage;
  scene.add(group);

  function resetInteractions() {
    for (const animal of animals) {
      resetGesture(animal.gesture);
      animal.heldPhase = animal.resumePhase = null;
      animal.routeBlend = 1;
    }
    particles.reset();
  }

  function pick(ray, width, height) {
    return group.visible ? picker.pick(ray, width, height) : null;
  }

  function react(id, now) {
    const animal = byId.get(id);
    if (!animal || !group.visible || !picker.visiblePoint(animal.target) || !startGesture(animal.gesture, cueTime(now))) return false;
    animal.heldPhase = animal.phase;
    animal.resumePhase = null;
    animal.brakeMovement = animal.movement;
    const { x, z, tx, tz } = animal.path;
    animal.gesture.origin.set(x, animal.ground, z);
    if (animal.target.kind === 'fox') {
      const yaw = Math.atan2(-tz, tx);
      const eye = camera.matrixWorld.elements;
      animal.viewerYaw = angleDifference(Math.atan2(z - eye[14], eye[12] - x), yaw);
      const treeYaw = Math.atan2(z, -x) - yaw;
      animal.treeYaw = animal.viewerYaw + angleDifference(treeYaw, animal.viewerYaw);
    }
    for (const { position, tx, tz, clearance, swing, phase, plant } of animal.feet) {
      plant.x = position.x;
      plant.z = position.z;
      plant.tx = tx;
      plant.tz = tz;
      plant.lift = clearance;
      plant.swing = swing;
      plant.phase = phase;
    }
    return true;
  }

  function anchor(id, out) {
    const animal = byId.get(id), point = animal && group.visible && picker.visiblePoint(animal.target);
    return point ? (out ?? new THREE.Vector3()).copy(point) : null;
  }

  function update(seconds, quality = 0, dpr = 1, now) {
    const clock = cueTime(now), nextTime = Number.isFinite(seconds) ? seconds : 0;
    const q = clamp(Math.trunc(quality) || 0, 0, 2);
    const { x, y, z } = lighting.uSceneWeights.value;
    const nextEnvironment = y > x && y >= z ? 1 : z > x && z > y ? 2 : 0;
    const elapsed = nextTime - wildlifeEntry;
    const nextCycle = Math.max(0, Math.floor(elapsed / wildlifePeriod));
    const skip = nextTime - time > 0.35 && (nextTime - time) * 1000 > clock - lastClock + 120;
    if (nextTime < time || skip || nextCycle !== cycle || nextEnvironment !== environment) resetInteractions();
    time = nextTime;
    environment = nextEnvironment;
    cycle = nextCycle;
    // Each landscape has its own clearing. The route changes under the veil.
    sceneGain = smooth(0.51, 0.89, Math.max(x, y, z));
    const passage = elapsed - cycle * wildlifePeriod;
    const cycleGain = 1 - smooth(wildlifePeriod - 1.35, wildlifePeriod, passage);
    camera.updateWorldMatrix(true, false);
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    effects.start(dpr);
    particles.start(dpr);
    const cabin = uniforms.uCabinGround?.value;
    for (const herd of herdsInScene) {
      let slot = 0, reactionChanged = false;
      const spec = anatomy[herd.kind];
      const [fadeIn, fadeOut, end] = herd.fade;
      // The foxes return on the opposite side of the valley on every other pass.
      const corridor = herd.kind === 'fox' && environment === 0 && cycle % 2 === 1 ? 3 : environment;
      for (const animal of herd.individuals) {
        const track = animal.tracks[corridor], nominal = passage - animal.delay;
        const { gesture, heldPhase, target } = animal;
        let phase = nominal;
        if (heldPhase !== null) {
          sampleGesture(gesture, clock);
          const { release, resume } = gesture.timing;
          if (animal.resumePhase === null && gesture.age >= release) {
            const at = gesture.startedAt + release * 1000;
            const fraction = clock > lastClock ? clamp((at - lastClock) / (clock - lastClock)) : 1;
            animal.resumePhase = lerp(lastPassage ?? passage, passage, fraction) - animal.delay;
          }
          // Wall time plays the gesture even while paused. Only advancement of
          // the show clock moves the paws down the track again.
          const travel = animal.resumePhase === null ? 0 : Math.max(0, nominal - animal.resumePhase);
          animal.routeBlend = smooth(0, resume, travel);
          phase = heldPhase + resumeDistance(travel, resume);
        }
        followTrack(track, phase, animal.path);
        const { x: px, z: pz, tx, tz, speed } = animal.path;
        const activity = smooth(0, fadeIn, phase) * (1 - smooth(fadeOut, end, phase));
        const cabinSpace = cabin ? smooth(3.4, 5.4, Math.hypot(px - cabin.x, pz - cabin.z)) : 1;
        animal.phase = phase;
        animal.nominal = nominal;
        animal.speed = speed * animal.routeBlend;
        animal.ground = groundHeight(px, pz);
        animal.heading = Math.atan2(-tz, tx);
        animal.glance = animal.rise = animal.headYaw = animal.headPitch = 0;
        animal.position.set(px, animal.ground, pz);
        const worldHeight = spec.top * animal.scale;
        viewCenter.set(px, animal.ground + worldHeight * 0.54, pz);
        bounds.set(viewCenter, spec.radius * animal.scale);
        animal.inFrustum = frustum.intersectsSphere(bounds);
        animal.screen.copy(viewCenter).project(camera);
        animal.screen.set(0.5 + 0.5 * animal.screen.x, 0.5 - 0.5 * animal.screen.y, animal.screen.z);
        const edge = 1 - smooth(0.976, 1.049, Math.max(animal.screen.x, 1 - animal.screen.x));
        animal.opacity = activity * sceneGain * cabinSpace * edge * cycleGain;
        animal.visible = group.visible && animal.inFrustum && animal.opacity > 0.007;
        target.live = animal.visible && animal.opacity >= pickOpacity;
        if (!animal.visible) continue;
        target.scale = animal.scale;
        animal.movement = heldPhase !== null && animal.resumePhase === null ? animal.brakeMovement * (1 - gesture.brake)
          : movementAt(track, speed) * animal.routeBlend;
        const body = pose(animal, herd.kind, track, animal.movement, herd.pose, slot);
        herd.mesh.setMatrixAt(slot, body);
        if (herd.reaction && (gesture.glow || herd.reaction.getX(slot))) {
          herd.reaction.setXY(slot, gesture.glow, gesture.glow ? gesture.age : 0);
          reactionChanged = true;
        }
        herd.attributes.setXY(slot++, animal.opacity, animal.tint);
        effects.shade(animal, herd.kind, sceneGain);
        const powderGain = heldPhase === null ? 1 : animal.resumePhase === null ? 1 - gesture.brake : animal.routeBlend;
        effects.kick(animal, herd.kind, track, q, powderGain);
        if (gesture.active) particles.draw(gesture, animal.ordinal, animal.opacity, animal.scale, target.head, q);
      }
      herd.mesh.count = slot;
      herd.mesh.visible = slot > 0;
      if (slot) {
        herd.mesh.instanceMatrix.needsUpdate = herd.attributes.needsUpdate = true;
        if (reactionChanged) herd.reaction.needsUpdate = true;
        herd.mesh.computeBoundingSphere();
      }
    }
    effects.finish();
    particles.finish();
    lastClock = clock;
    lastPassage = passage;
  }

  function inspect() {
    const species = Object.fromEntries(herdsInScene.map(herd => [herd.key, herd.individuals.map(animal => ({
      id: animal.id, visible: animal.visible, opacity: animal.opacity, position: animal.position.toArray(),
      groundY: animal.ground, screen: [animal.screen.x, animal.screen.y], inFrustum: animal.inFrustum,
      time, passageTime: animal.phase, speed: animal.speed, heading: animal.heading, glance: animal.glance,
      feet: animal.visible ? animal.feet.map(foot => ({ position: foot.position.toArray(), knee: foot.knee.toArray(),
        phase: foot.phase, grounded: foot.grounded, clearance: foot.clearance, extension: foot.extension })) : [],
      pickable: group.visible && !!picker.visiblePoint(animal.target), timelinePassageTime: animal.nominal,
      reaction: { ...inspectGesture(animal.gesture), phaseLocked: animal.heldPhase !== null && animal.resumePhase === null,
        resume: animal.routeBlend, headYaw: animal.headYaw, headPitch: animal.headPitch },
    }))]));
    const weights = lighting.uSceneWeights.value;
    return { time, cycle, period: wildlifePeriod, environment: sceneNames[environment], weights: [weights.x, weights.y, weights.z],
      ...species, snow: effects.inspect(), reactions: { particles: particles.inspect() } };
  }

  update(0);
  return { group, update, inspect, pick, react, anchor, resetInteractions };
}
