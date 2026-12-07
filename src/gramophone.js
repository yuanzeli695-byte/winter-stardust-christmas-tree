import { makeGramophoneHardware, RECORD_RADIUS, RECORD_TOP, REST_YAW } from './gramophone-geometry.js';
import { createGramophoneEffects } from './gramophone-effects.js';
import { createGramophonePlacement } from './gramophone-placement.js';
import { createVinylTexture } from './gramophone-vinyl.js';

const TAU = 2 * Math.PI;
const PLAY_RPM = 100 / 3;
const PLAY_SPEED = PLAY_RPM * TAU / 60;
const OUTER_TRACK = RECORD_RADIUS - 0.043;
const INNER_TRACK = 0.207;
const PAUSE_LIFT = 0.133;
const CUE_LIFT = 0.194;

const surfaceVertex = /* glsl */ `
  attribute float aFinish;
  varying float vFinish, vDepth;
  varying vec2 vSurface;
  varying vec3 vModel, vWorld, vNormal;
  void main() {
    vFinish = aFinish;
    vSurface = uv;
    vModel = position;
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 eye = modelViewMatrix * vec4(position, 1.0);
    vDepth = -eye.z;
    gl_Position = projectionMatrix * eye;
  }
`;

const winterLight = /* glsl */ `
  uniform vec3 uMoonDirection, uAuroraMid, uFogColor, uSceneWeights;
  uniform float uFogDensity, uAurora, uBellGlow, uHover, uGramTime;
  varying float vFinish, vDepth;
  varying vec2 vSurface;
  varying vec3 vModel, vWorld, vNormal;
  const float tau = 6.28318530718;

  float grain(float phase) {
    return sin(phase) * (1.0 - smoothstep(1.2, 4.3, fwidth(phase)));
  }

  vec3 winterFog(vec3 colors) {
    float fog = max(0.0, vDepth) * uFogDensity;
    return mix(colors, uFogColor, 1.0 - exp(-fog * fog));
  }
`;

const surfaceFragment = /* glsl */ `
  ${winterLight}
  uniform sampler2D uVinyl;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 eye = normalize(cameraPosition - vWorld);
    vec3 moon = normalize(uMoonDirection + vec3(-0.17, 0.56, 0.055));
    vec3 fill = normalize(vec3(-0.32, 0.83, 0.53));
    float moonLight = max(0.0, dot(n, moon));
    float fillLight = max(0.0, dot(n, fill));
    float edge = pow(1.0 - max(0.0, dot(n, eye)), 2.7);
    vec3 reflected = reflect(-eye, n);
    float horizon = (reflected.y - 0.29) * 2.8;
    float skyBand = exp(-horizon * horizon);
    vec3 diffuse = vec3(0.47, 0.48, 0.57) + fillLight * vec3(0.60, 0.54, 0.48)
      + moonLight * vec3(0.25, 0.35, 0.48) + uAuroraMid * uAurora * (0.27 + 0.44 * fillLight);
    vec3 base, emission = vec3(0.0);
    float shiny = 0.27, gloss = 23.0, cool = 0.40;

    if (vFinish < 1.5) {
      float figure = vModel.y * 122.0 + vModel.z * 32.0 + 3.4 * sin(vModel.x * 5.6 + vModel.z * 4.1)
        + 2.0 * sin(vModel.x * 13.6 - vModel.z * 8.7);
      float growth = 0.57 * grain(figure) + 0.28 * grain(figure * 2.48) + 0.15 * grain(figure * 5.7);
      base = mix(vec3(0.016, 0.009, 0.031), vec3(0.100, 0.034, 0.071), 0.43 + 0.42 * growth);
      if (vFinish > 0.5) {
        float score = exp(-65.0 * abs(abs(vSurface.y - 0.50) - (0.03 + 0.24 * abs(sin(3.0 * tau * vSurface.x)))));
        float rails = exp(-66.0 * abs(abs(vSurface.y - 0.5) - 0.35));
        base *= 1.0 - 0.47 * score - 0.27 * rails;
      }
      shiny = 0.085;
      gloss = 17.0;
      cool = 0.72;
    } else if (vFinish < 2.5 || (vFinish > 3.5 && vFinish < 4.5)) {
      float brush = grain(vSurface.x * 293.0 + 24.0 * vModel.x + 2.0 * sin(vModel.y * 31.0));
      base = mix(vec3(0.29, 0.137, 0.072), vec3(0.46, 0.245, 0.192), step(3.5, vFinish));
      base *= 0.95 + 0.05 * brush;
      shiny = 0.38 + 0.04 * brush;
      gloss = 26.0;
    } else if (vFinish < 3.5) {
      float radius = length(vModel.xz);
      float angle = atan(vModel.z, vModel.x);
      float lobe = pow(abs(dot(normalize(vModel.xz + vec2(0.00001)), normalize(reflected.xz + vec2(0.0001)))), 10.0);
      float groove = grain(radius * 2744.0 + angle) * smoothstep(0.177, 0.184, radius);
      base = texture2D(uVinyl, vSurface).rgb * (0.92 + 0.15 * groove + 0.41 * lobe);
      emission = vec3(0.028, 0.012, 0.035) * lobe * smoothstep(0.179, 0.190, radius);
      shiny = 0.10;
      cool = 0.83;
    } else if (vFinish < 5.5) {
      float channel = 0.42 + 0.58 * abs(sin(6.0 * tau * vSurface.x));
      base = vec3(0.046, 0.017, 0.027) + channel * vec3(0.053, 0.018, 0.013);
      emission = (vec3(0.125, 0.026, 0.026) + channel * vec3(0.095, 0.033, 0.008)) * (0.27 + uBellGlow * 1.55);
      shiny = 0.14;
    } else if (vFinish < 6.5) {
      float frost = grain(vModel.x * 133.0 + vModel.z * 147.0 + 3.0 * sin(vModel.y * 85.0))
        * grain(vModel.x * 83.0 - vModel.z * 123.0);
      float chip = 0.5 + 0.5 * sin(35.0 * vModel.x + 27.0 * vModel.z + 4.1 * sin(44.0 * vModel.y));
      float carving = exp(-37.0 * abs(0.022 * sin(34.0 * tau * vSurface.x) - (vModel.y - 0.029)));
      base = mix(vec3(0.037, 0.052, 0.088), vec3(0.22, 0.28, 0.40),
        smoothstep(0.005, 0.125, vModel.y) * (0.68 + 0.27 * chip) + 0.09 * frost);
      base *= 1.0 - 0.33 * carving;
      shiny = 0.095;
      cool = 1.0;
    } else if (vFinish < 7.5) {
      base = vec3(0.17, 0.30, 0.43);
      emission = vec3(0.034, 0.068, 0.086) * (0.50 + 0.50 * skyBand);
      shiny = 0.48;
      gloss = 38.0;
      cool = 1.17;
    } else if (vFinish < 8.5) {
      base = vec3(0.033, 0.026, 0.049);
      shiny = 0.14;
    } else {
      base = vec3(0.32, 0.17, 0.13);
      float flicker = 0.93 + 0.07 * sin(uGramTime * 6.7 + vWorld.x * 11.0 + vWorld.z * 17.0);
      emission = vec3(0.45, 0.21, 0.13) * flicker * (0.74 + 0.40 * uBellGlow);
      shiny = 0.21;
    }

    float lunarSpec = pow(max(0.0, dot(n, normalize(eye + moon))), gloss);
    float softSpec = pow(max(0.0, dot(n, normalize(eye + fill))), gloss * 0.44);
    vec3 colors = base * diffuse + emission;
    colors += shiny * (lunarSpec * vec3(0.62, 0.74, 0.86) + softSpec * vec3(0.56, 0.38, 0.31));
    colors += edge * cool * ((0.020 + 0.080 * skyBand) * vec3(0.55, 0.73, 1.0) + 0.19 * uAuroraMid * uAurora);
    colors += uHover * (0.017 + 0.040 * edge) * vec3(1.0, 0.70, 0.53);
    gl_FragColor = vec4(winterFog(colors), 1.0);
  }
`;

const crystalFragment = /* glsl */ `
  ${winterLight}
  void main() {
    vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 eye = normalize(cameraPosition - vWorld);
    vec3 moon = normalize(uMoonDirection + vec3(-0.19, 0.64, 0.02));
    float fresnel = pow(1.0 - max(0.0, dot(n, eye)), 2.45);
    float shine = pow(max(0.0, dot(n, normalize(eye + moon))), 18.0);
    float frost = 0.49 + 0.25 * grain(102.0 * vSurface.x + 24.0 * sin(12.0 * vSurface.y))
      + 0.18 * grain(256.0 * vSurface.y - 77.0 * vSurface.x);
    float lip = smoothstep(0.77, 1.0, vSurface.y);
    float rim = smoothstep(0.30, 0.50, abs(vSurface.x - 0.5));
    vec3 cold = mix(vec3(0.22, 0.35, 0.57), vec3(0.43, 0.53, 0.76), uSceneWeights.y);
    vec3 colors;
    float alpha;
    if (vFinish < 10.5) {
      float vein = exp(-29.0 * abs(0.5 - vSurface.x + 0.10 * sin(11.0 * vSurface.y)));
      float crossVein = max(0.0, grain(145.0 * vSurface.x - 29.0 * vSurface.y + 8.0 * sin(13.0 * vSurface.y)));
      float wash = (0.21 + uBellGlow * 1.08) * (1.0 - 0.47 * lip) * (gl_FrontFacing ? 0.65 : 1.0);
      vec3 amber = mix(vec3(0.78, 0.22, 0.24), vec3(0.92, 0.41, 0.18), 1.0 - vSurface.y);
      colors = cold * (0.38 + 0.40 * frost + 0.35 * lip + 0.66 * fresnel) + wash * amber;
      colors += (0.44 * shine + 0.11 * vein + 0.045 * crossVein) * vec3(1.0, 0.75, 0.67);
      alpha = 0.26 + 0.20 * frost + 0.29 * fresnel + 0.13 * rim + 0.07 * lip;
    } else {
      bool lantern = vFinish > 11.5;
      float glow = lantern ? 0.35 : 0.16 + 0.24 * uBellGlow;
      float center = exp(-4.2 * dot(vSurface - 0.5, vSurface - 0.5));
      colors = cold * (0.19 + 0.24 * frost + 0.36 * fresnel)
        + vec3(0.84, 0.38, 0.23) * (glow * center + 0.10 * shine);
      alpha = (lantern ? 0.25 : 0.33) + 0.10 * frost + 0.28 * fresnel;
    }
    colors += uAuroraMid * uAurora * (0.12 + 0.37 * fresnel);
    colors += uHover * 0.047 * vec3(1.0, 0.58, 0.50);
    gl_FragColor = vec4(winterFog(colors), alpha);
  }
`;

const contactVertex = /* glsl */ `
  varying vec2 vGround;
  void main() {
    vGround = 2.0 * uv - 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const contactFragment = /* glsl */ `
  uniform vec3 uFogColor, uAuroraMid;
  uniform float uAurora, uBellGlow;
  varying vec2 vGround;
  void main() {
    vec2 p = vGround;
    float r = length(p);
    float feather = 1.0 - smoothstep(0.70, 1.0, r);
    float shadow = (1.0 - smoothstep(0.68, 0.94, r)) * 0.52 * feather;
    vec2 d = (p - vec2(0.0, -0.61)) * vec2(1.19, 1.55);
    float grain = 0.90 + 0.10 * sin(139.0 * p.x + 121.0 * p.y) * cos(93.0 * p.x - 126.0 * p.y);
    float bounce = exp(-dot(d, d) * 1.72) * feather * grain * (1.0 - 0.96 * shadow) * (0.12 + 0.049 * uBellGlow);
    vec3 shade = vec3(0.006, 0.008, 0.015) + uFogColor * 0.35;
    vec3 light = vec3(0.20, 0.117, 0.109) + 0.20 * uAurora * uAuroraMid;
    gl_FragColor = vec4((shadow * shade + bounce * light) / max(0.001, shadow + bounce), shadow + bounce);
  }
`;

export function createGramophone({ THREE, scene, camera, uniforms = {}, groundHeight }) {
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  const texture = createVinylTexture(THREE);
  const light = {
    uMoonDirection: uniforms.uMoonDirection ?? { value: new THREE.Vector3(0.37, 0.45, -0.81) },
    uAuroraMid: uniforms.uAuroraMid ?? { value: new THREE.Color(0x67bba9) },
    uFogColor: uniforms.uFogColor ?? { value: new THREE.Color(0x172133) },
    uFogDensity: uniforms.uFogDensity ?? { value: 0.0145 },
    uAurora: uniforms.uAurora ?? { value: 0 },
    uSceneWeights: uniforms.uSceneWeights ?? { value: new THREE.Vector3(1, 0, 0) },
    uBellGlow: { value: 0 }, uHover: { value: 0 }, uGramTime: { value: 0 },
    uVinyl: { value: texture.map },
  };
  const material = new THREE.ShaderMaterial({
    uniforms: light, vertexShader: surfaceVertex, fragmentShader: surfaceFragment, toneMapped: false,
  });
  const glass = new THREE.ShaderMaterial({
    uniforms: light, vertexShader: surfaceVertex, fragmentShader: crystalFragment, toneMapped: false,
    side: THREE.DoubleSide, transparent: true, forceSinglePass: true, depthWrite: false,
  });
  const hardware = makeGramophoneHardware(THREE, material, glass);
  const { meshes, bell, record, arm, crank, gears } = hardware;
  const root = new THREE.Group();
  root.name = 'Winter rose gramophone';
  root.visible = false;
  root.rotation.y = -0.075;
  arm.rotation.set(-PAUSE_LIFT, REST_YAW, 0);

  const patchGeometry = new THREE.PlaneGeometry(2.19, 2.19, 12, 12).rotateX(-Math.PI / 2);
  const patch = new THREE.Mesh(patchGeometry, new THREE.ShaderMaterial({
    uniforms: light, vertexShader: contactVertex, fragmentShader: contactFragment,
    transparent: true, depthWrite: false, toneMapped: false,
  }));
  patch.name = 'Terrain-fitted stone contact shadow and lantern bounce';
  patch.renderOrder = 1;
  root.add(...meshes, patch);
  const effects = createGramophoneEffects(THREE, light, camera);
  scene.add(root, effects.group);

  const point = new THREE.Vector3(), source = new THREE.Vector3(), direction = new THREE.Vector3();
  const terrainWeights = new THREE.Vector3(NaN, 0, 0);
  const rootInverse = new THREE.Matrix4(), localRay = new THREE.Ray(), cast = new THREE.Raycaster(), intersections = [];
  const mouthPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(bell.direction, bell.mouth);
  const worldBounds = new THREE.Box3(), screenBounds = new THREE.Box2();
  let lastNow = null, wasActive = false, wasPlaying = false, cueAt = -Infinity, skipAt = -Infinity;
  let hovered = false, speed = 0, angle = 0, levelFilter = 0, hoverAmount = 0, hasTrack = false;
  let trackRadius = OUTER_TRACK, progressValue = 0, contactMin = 0, contactMax = 0;

  const sampleGround = (x, z) => {
    const y = groundHeight?.(x, z);
    return Number.isFinite(y) ? y : -0.069;
  };

  const fitPlacement = createGramophonePlacement(THREE, scene, camera, uniforms, root.rotation.y, sampleGround);

  function place() {
    const { x, y, z, w: size } = fitPlacement();
    const moved = x !== root.position.x || y !== root.position.y || z !== root.position.z || size !== root.scale.x;
    const weights = light.uSceneWeights.value;
    if (!moved && terrainWeights.equals(weights)) return;
    terrainWeights.copy(weights);
    root.position.set(x, y, z);
    root.scale.setScalar(size);
    root.updateWorldMatrix(true, false);
    source.copy(bell.mouth).applyMatrix4(root.matrixWorld);
    direction.copy(bell.direction).transformDirection(root.matrixWorld);
    effects.setSource(source, direction, size);
    const positions = patchGeometry.attributes.position;
    contactMin = Infinity;
    contactMax = -Infinity;
    for (let i = 0; i < positions.count; i++) {
      const px = positions.getX(i), pz = positions.getZ(i);
      point.set(px, 0, pz).applyMatrix4(root.matrixWorld);
      const height = sampleGround(point.x, point.z) - point.y;
      if (px * px + pz * pz < 0.84 ** 2) {
        contactMin = Math.min(contactMin, height);
        contactMax = Math.max(contactMax, height);
      }
      positions.setY(i, (height + 0.009) / size);
    }
    positions.needsUpdate = true;
    patchGeometry.computeBoundingSphere();
  }

  function update({ now, active = true, playing = false, level = 0, progress = 0, quality = 0, dpr = 1 }) {
    if (!Number.isFinite(now)) return;
    root.visible = Boolean(active);
    const delta = lastNow === null || !wasActive ? 0 : Math.max(0, (now - lastNow) * 0.001);
    lastNow = now;
    wasActive = root.visible;
    if (!root.visible) {
      hovered = wasPlaying = false;
      effects.hide();
      return;
    }
    const tier = clamp(Math.round(quality) || 0, 0, 2);
    place();

    if (playing && !wasPlaying) cueAt = now;
    wasPlaying = playing;
    const targetSpeed = playing ? PLAY_SPEED : 0;
    const rate = playing ? 4.35 : 3.30;
    const momentum = Math.exp(-delta * rate);
    angle = (angle + targetSpeed * delta + (speed - targetSpeed) * (1 - momentum) / rate) % TAU;
    speed = targetSpeed + (speed - targetSpeed) * momentum;
    record.rotation.y = angle;
    crank.rotation.x = -angle;
    for (let i = 0; i < gears.length; i++) gears[i].rotation.z = (i % 2 ? -3 : 2) * angle;

    progressValue = clamp(progress || 0, 0, 1);
    trackRadius = lerp(OUTER_TRACK, INNER_TRACK, progressValue);
    hasTrack ||= playing;
    const skipAge = (now - skipAt) * 0.001;
    const cueAge = (now - Math.max(cueAt, skipAt)) * 0.001;
    const cue = 1 - smoothstep(cueAge, 0.36, 0.68);
    const lift = playing ? CUE_LIFT * cue : lerp(PAUSE_LIFT, CUE_LIFT, 1 - smoothstep(skipAge, 0.22, 0.62));
    arm.rotation.x = lerp(arm.rotation.x, -lift, 1 - Math.exp(-delta * (lift > -arm.rotation.x ? 19 : 13)));
    const yawTarget = hasTrack ? hardware.trackYaw(trackRadius, arm.rotation.x) : REST_YAW;
    // Lift clear of the vinyl before a skip sweeps the stylus to the new groove.
    if (!(skipAge >= 0 && skipAge < 0.095) && !(playing && cueAge < 0.075)) {
      arm.rotation.y = lerp(arm.rotation.y, yawTarget, 1 - Math.exp(-delta * (cue > 0 ? 15 : 23)));
    }

    const energy = playing ? clamp(level || 0, 0, 1) : 0;
    levelFilter = lerp(levelFilter, energy, 1 - Math.exp(-delta * (energy > levelFilter ? 9.2 : 4.8)));
    const breath = playing ? 0.10 + 0.033 * Math.sin(now * 0.0025) : 0.029;
    light.uBellGlow.value = breath + 0.57 * levelFilter;
    hoverAmount = lerp(hoverAmount, hovered ? 1 : 0, 1 - Math.exp(-delta * 10.5));
    light.uHover.value = hoverAmount;
    light.uGramTime.value = now * 0.001;
    effects.update(delta, now, playing, levelFilter, tier, clamp(dpr || 1, 0.65, 2.4));
  }

  function pick(ray, viewportHeight = 840) {
    const worldRay = ray?.ray ?? ray;
    if (!root.visible || !worldRay?.origin || !worldRay.direction) return null;
    const near = ray?.near ?? 0, far = ray?.far ?? Infinity;
    cast.ray.copy(worldRay);
    cast.near = near;
    cast.far = far;
    root.updateWorldMatrix(true, true);
    intersections.length = 0;
    cast.intersectObjects(meshes, false, intersections);
    const surfaceHit = intersections.find(hit => root.worldToLocal(point.copy(hit.point)).y >= contactMin - 0.025);
    if (surfaceHit) return surfaceHit.distance;

    // A tight disc fills the open acoustic mouth for touch and mouse input.
    rootInverse.copy(root.matrixWorld).invert();
    localRay.copy(worldRay).applyMatrix4(rootInverse);
    if (!localRay.intersectPlane(mouthPlane, point)) return null;
    const radius = 0.43 + clamp(23 / Math.max(1, viewportHeight), 0, 0.045);
    if (point.distanceToSquared(bell.mouth) > radius * radius) return null;
    const distance = point.applyMatrix4(root.matrixWorld).distanceTo(worldRay.origin);
    return distance >= near && distance <= far ? distance : null;
  }

  function inspect() {
    root.updateWorldMatrix(true, true);
    camera.updateWorldMatrix(true, false);
    worldBounds.makeEmpty();
    screenBounds.makeEmpty();
    for (const mesh of meshes) {
      const vertex = mesh.geometry.attributes.position;
      for (let i = 0; i < vertex.count; i++) {
        point.fromBufferAttribute(vertex, i).applyMatrix4(mesh.matrixWorld);
        worldBounds.expandByPoint(point);
        point.project(camera);
        screenBounds.expandByPoint(point);
      }
    }
    const stylus = arm.localToWorld(point.copy(hardware.stylus)).toArray();
    const localTip = root.worldToLocal(point).toArray();
    return {
      visible: root.visible, playing: wasPlaying, hovered, position: root.position.toArray(), scale: root.scale.x, yaw: root.rotation.y,
      bounds: { min: worldBounds.min.toArray(), max: worldBounds.max.toArray() },
      screenBounds: { min: screenBounds.min.toArray(), max: screenBounds.max.toArray() },
      record: { position: record.getWorldPosition(point).toArray(), angle, rpm: speed * 60 / TAU, targetRpm: PLAY_RPM,
        progress: progressValue, texture: { size: texture.size, source: texture.source } },
      arm: { yaw: arm.rotation.y, pitch: arm.rotation.x, stylus, lift: localTip[1] - RECORD_TOP,
        trackRadius: Math.hypot(localTip[0] - record.position.x, localTip[2] - record.position.z), targetRadius: trackRadius },
      bell: { mouth: source.toArray(), direction: direction.toArray(), glow: light.uBellGlow.value, petals: bell.petals },
      pedestal: { terrainMin: contactMin, terrainMax: contactMax, lanterns: 2 },
      machinery: { crankAngle: crank.rotation.x, gearAngles: gears.map(gear => gear.rotation.z), windows: 2 },
      parts: { hardwareMeshes: meshes.length, hardwareTriangles: hardware.triangles, noteShapes: 3, groundPatches: 1 },
      ...effects.inspect(),
    };
  }

  return {
    update, pick, inspect,
    setHover(value) { hovered = Boolean(value); },
    burst(now) {
      if (!Number.isFinite(now)) return;
      skipAt = now;
      effects.burst(now);
    },
    anchor(out = new THREE.Vector3()) {
      return root.visible ? root.localToWorld(out.copy(hardware.label)) : null;
    },
  };
}
