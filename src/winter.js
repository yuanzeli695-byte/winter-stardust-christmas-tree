import { SHOW } from './choreography.js';
import { auroraGLSL, createAuroraVolume } from './aurora.js';
import { createSkyLandmarks, moonGLSL } from './sky-landmarks.js';
import { createSnowValley, TARN_ICE_Y } from './snow-valley.js';
import { createDepthSnow } from './depth-snow.js';
import { createLakeReflection } from './frozen-lake.js';
import { createReflectionPass } from './lake-reflection.js';
import { createValleyTrail } from './valley-trail.js';

const noiseGLSL = /* glsl */ `
  float hash21(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float noise2(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(cell), hash21(cell + vec2(1.0, 0.0)), f.x),
      mix(hash21(cell + vec2(0.0, 1.0)), hash21(cell + vec2(1.0)), f.x),
      f.y
    );
  }
`;

const skyVertex = /* glsl */ `
  uniform mat4 uSkyViewProjection;
  varying vec3 vDirection;
  varying vec4 vClip;

  void main() {
    vDirection = (modelMatrix * vec4(position, 0.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    // Sample the live aurora by its direction even when this dome is seen in the ice.
    vClip = uSkyViewProjection * vec4(vDirection, 0.0);
  }
`;

const skyFragment = /* glsl */ `
  uniform float uTime;
  uniform vec3 uFogColor;
  varying vec3 vDirection;
  varying vec4 vClip;
  ${noiseGLSL}
  ${auroraGLSL}
  ${moonGLSL}

  vec3 stars(vec2 place, vec2 grid, float minimum, float intensity, float seed) {
    vec2 pos = place * grid;
    vec2 cell = floor(pos);
    vec2 offset = vec2(hash21(cell + seed), hash21(cell - seed));
    float magnitude = hash21(cell + vec2(seed, -seed));
    vec2 delta = fract(pos) - (0.18 + offset * 0.64);
    float distance = length(delta * vec2(1.17, 1.0));
    float radius = mix(0.025, 0.063, magnitude * magnitude);
    float pixel = clamp(length(fwidth(pos)) * 0.38, 0.008, 0.11);
    float core = 1.0 - smoothstep(radius - pixel * 0.35, radius + pixel, distance);
    float glow = 1.0 - smoothstep(radius * 0.95, radius * 2.6 + pixel, distance);
    float twinkle = 0.84 + 0.16 * sin(uTime * (0.65 + offset.x) + offset.y * 20.0);
    vec3 light = mix(vec3(0.58, 0.74, 1.0), vec3(0.90, 0.86, 0.75), offset.y);
    return light * intensity * step(minimum, magnitude) * twinkle * (core + 0.08 * glow);
  }

  void main() {
    vec3 direction = normalize(vDirection);
    float altitude = atan(direction.y, length(direction.xz));
    float azimuth = atan(direction.x, -direction.z);
    vec2 place = vec2(azimuth * 2.8, altitude);
    float air = (altitude + 0.002) / 0.118;
    vec3 zenith = vec3(0.0030, 0.0061, 0.0178);
    vec3 overhead = mix(vec3(0.0061, 0.0108, 0.0234), zenith, smoothstep(0.10, 0.61, altitude));
    vec3 horizon = uFogColor + vec3(0.0024, 0.0036, 0.0050);
    vec3 sky = mix(overhead, horizon, exp(-air * air));
    if (abs(altitude - 0.018) < 0.085) {
      float hazeHeight = (altitude - 0.018) / 0.032;
      float haze = noise2(vec2(place.x * 2.5, altitude * 29.0 + 9.0));
      sky += vec3(0.0010, 0.0020, 0.0037) * exp(-hazeHeight * hazeHeight) * (0.4 + 0.6 * haze);
    }
    vec3 starlight = stars(place, vec2(64.0, 91.0), 0.89, 0.074, 34.44);
    starlight += stars(place, vec2(34.0, 46.0), 0.92, 0.22, 12.91);
    sky += starlight * smoothstep(0.038, 0.154, altitude);
    vec2 screen = 0.5 + (vClip.xy / max(0.0001, vClip.w)) * vec2(0.5, -0.5);
    vec2 inside = min(screen, 1.0 - screen);
    float coverage = smoothstep(-0.055, 0.0, min(inside.x, inside.y));
    float transmission;
    vec3 airLight = coverage * auroraRadiance(direction, clamp(screen, 0.0, 1.0), sky, transmission);
    transmission = mix(1.0, transmission, coverage);
    sky = mix(sky, lunarSky(sky, direction), transmission) + airLight;
    sky = mix(uFogColor, sky, smoothstep(-0.037, -0.002, altitude));
    sky += (hash21(gl_FragCoord.xy) - 0.5) * 0.00024;
    gl_FragColor = vec4(sky, 1.0);
  }
`;

const noEvents = Object.freeze({});

export function createWinter({ THREE, renderer, scene, camera, bloomThreshold, uniforms: paletteUniforms, environments }) {
  const domeGeometry = new THREE.SphereGeometry(1, 28, 16);
  const atmosphere = createAuroraVolume(THREE, renderer, domeGeometry, bloomThreshold);
  scene.fog = environments.fog;
  const time = { value: 0 }, aurora = { value: 0 }, storm = { value: 0 }, detail = { value: 0 };
  const shared = { ...paletteUniforms, ...environments.uniforms, ...atmosphere.uniforms,
    uTime: time, uAurora: aurora, uStorm: storm, uQuality: detail,
    uSkyViewProjection: { value: new THREE.Matrix4() }, uCabinGround: { value: new THREE.Vector3() },
  };
  const landmarks = createSkyLandmarks(THREE, scene, camera, shared);
  const skyMaterial = new THREE.ShaderMaterial({
    uniforms: landmarks.uniforms, vertexShader: skyVertex, fragmentShader: skyFragment,
    side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const sky = new THREE.Mesh(domeGeometry, skyMaterial);
  sky.name = 'Lunar sky behind the auroral curtains';
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  scene.add(sky);
  const reflection = createLakeReflection({ THREE, renderer, scene, camera, uniforms: landmarks.uniforms });
  const tarn = createReflectionPass({ THREE, renderer, scene, camera, uniforms: landmarks.uniforms, planeY: TARN_ICE_Y, tarn: true });
  const { uIceReflection, uIceWorldToClip, uIceTexel, uIceReady } = tarn.uniforms;
  const uniforms = { ...landmarks.uniforms, ...reflection.uniforms,
    uTarnLights: uIceReflection, uTarnLightProjection: uIceWorldToClip, uTarnLightTexel: uIceTexel, uTarnLightReady: uIceReady,
  };
  const trail = createValleyTrail({ THREE, scene, camera, uniforms });
  const valley = createSnowValley({ THREE, scene, uniforms });
  const snow = createDepthSnow({ THREE, scene, camera, uniforms });
  const viewport = new THREE.Vector2();
  let lastElapsed = 0, lastClock = 0, lastTide = 0, extraWind = 0, auroraSampled = false;

  function update(elapsed, quality = 0, dpr = globalThis.devicePixelRatio || 1, codeVisible = true, delta = 0, events = noEvents, now = performance.now()) {
    const tide = THREE.MathUtils.clamp(events.tide || 0, 0, 1);
    const festival = THREE.MathUtils.clamp(events.festival || 0, 0, 1);
    const clock = Number.isFinite(events.clock) ? events.clock : elapsed;
    if (elapsed < lastElapsed || clock < lastClock) { extraWind = 0; lastTide = 0; }
    const dt = Math.min(0.15, Math.max(0, clock - lastClock));
    const running = Math.min(dt, Math.max(0, Math.max(0, elapsed - SHOW.aurora) - Math.max(0, lastElapsed - SHOW.aurora)));
    // Integrate excess wind speed so the four-second tide never rewinds the folds.
    extraWind += (dt * 3.8 + dt - running) * (0.5 * (lastTide + tide));
    lastElapsed = elapsed; lastClock = clock; lastTide = tide;
    time.value = elapsed;
    storm.value = THREE.MathUtils.smoothstep(elapsed, SHOW.aurora, SHOW.aurora + 3.5);
    aurora.value = Math.max(storm.value, tide, festival);
    detail.value = quality;
    atmosphere.uniforms.uTide.value = tide;
    atmosphere.uniforms.uFestival.value = festival;
    const airTime = Math.max(SHOW.aurora, elapsed) + extraWind;
    shared.uSkyViewProjection.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    auroraSampled = atmosphere.update(camera, airTime, quality, aurora.value, codeVisible, delta, clock) === true;
    camera.getWorldPosition(sky.position);
    sky.scale.setScalar(Math.min(camera.far * 0.72, 220));
    renderer.getDrawingBufferSize(viewport);
    // The lamps and hooves sample the triangles in the terrain's current quality level.
    valley.update(elapsed, quality, dpr, events);
    landmarks.update(events, viewport.y);
    landmarks.landmark('cabinGround', shared.uCabinGround.value);
    trail.update(elapsed, now, dpr);
    snow.update(quality, dpr, viewport.y);
  }

  // Warm every landscape's shaders, texture uploads and reflection target before starting the show clock.
  function prewarm(quality, dpr) {
    const weights = shared.uSceneWeights.value, saved = weights.clone();
    const previousTarget = renderer.getRenderTarget();
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    try {
      weights.set(0.34, 0.33, 0.33);
      update(0, quality, dpr);
      updateReflection(performance.now(), quality, dpr);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(previousTarget);
      weights.copy(saved);
      target.dispose();
    }
  }

  function updateReflection(now, quality, dpr) {
    const captured = reflection.update(now, quality, dpr, auroraSampled);
    tarn.update(now, quality, dpr, auroraSampled || captured);
  }

  return { update, prewarm, uniforms, setCodeBounds: atmosphere.setCodeBounds, landmark: landmarks.landmark,
    groundHeight: trail.groundHeight, landmarkRadius: landmarks.landmarkRadius, stagInteraction: trail.stagInteraction,
    bindReflection(tree, balloonLights) {
      reflection.bind([sky, tree, balloonLights]);
      tarn.bind(balloonLights);
    },
    updateReflection,
    inspect: () => ({ snow: snow.inspect(), reflection: reflection.inspect(), tarnReflection: tarn.inspect(),
      trail: trail.inspect(), landscape: landmarks.inspect?.() }),
  };
}
