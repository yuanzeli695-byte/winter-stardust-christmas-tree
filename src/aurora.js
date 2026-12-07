import { randomGenerator, SHOW, soloPath } from './choreography.js';

// Four independent, seamless fBm fields. Baking the octaves once keeps the sky march
// inexpensive. Quintic interpolation and mipmaps band-limit the smallest details.
function makeNoiseTexture(THREE) {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  const random = randomGenerator(0x5d0a7e);
  const octaves = [4, 8, 16, 32, 64].map((cells, octave) => ({
    cells, weight: 0.53 ** octave,
    lattice: Float32Array.from({ length: cells * cells * 4 }, random),
  }));
  const totalWeight = octaves.reduce((sum, field) => sum + field.weight, 0);
  const fade = t => t * t * t * (t * (6 * t - 15) + 10);
  const value = new Float64Array(4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      value.fill(0);
      for (const { cells, weight, lattice } of octaves) {
        const u = (x + 0.5) * cells / size, v = (y + 0.5) * cells / size;
        const ix = Math.floor(u), iy = Math.floor(v);
        const nx = (ix + 1) % cells, ny = (iy + 1) % cells;
        const fx = fade(u - ix), fy = fade(v - iy);
        const a = (iy * cells + ix) * 4, b = (iy * cells + nx) * 4;
        const c = (ny * cells + ix) * 4, d = (ny * cells + nx) * 4;
        for (let k = 0; k < 4; k++) {
          const below = lattice[a + k] + fx * (lattice[b + k] - lattice[a + k]);
          const above = lattice[c + k] + fx * (lattice[d + k] - lattice[c + k]);
          value[k] += weight * (below + fy * (above - below));
        }
      }
      const offset = (y * size + x) * 4;
      for (let k = 0; k < 4; k++) pixels[offset + k] = Math.round(255 * value[k] / totalWeight);
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.name = 'Auroral air density (periodic fBm)';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const volumeVertex = /* glsl */`
  varying vec3 vDirection;
  void main() {
    vDirection = (modelMatrix * vec4(position, 0.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const volumeFragment = /* glsl */`
  uniform sampler2D uAuroraNoise;
  uniform float uAirTime;
  uniform float uQuality;
  varying vec3 vDirection;

  // Integrate one folded volume in world space, sampling uniformly in altitude.
  // The near/far limits trim empty space and keep a grazing ray well sampled.
  vec3 integrateAir(vec3 ray) {
    if (ray.y <= 0.034 || ray.z >= -0.22) return vec3(0.0);
    vec3 eye = cameraPosition;
    float nearT = max((10.0 - eye.y) / ray.y, (-42.0 - eye.z) / ray.z);
    float farT  = min((53.0 - eye.y) / ray.y, (-135.0 - eye.z) / ray.z);
    if (farT <= nearT) return vec3(0.0);
    int layers = uQuality < 0.5 ? 24 : (uQuality < 1.5 ? 21 : 18);
    float stepLength = (farT - nearT) / float(layers);
    float jitter = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
    vec3 p = eye + ray * (nearT + stepLength * (0.24 + 0.52 * jitter));
    vec3 advance = ray * stepLength;

    float t = max(0.0, uAirTime - ${SHOW.aurora.toFixed(1)});
    vec2 breeze = texture2D(uAuroraNoise, vec2(0.391, 0.273) + t * vec2(0.00081, -0.00053)).rg - 0.5;
    vec2 wind = t * vec2(0.00115, -0.00069) + breeze * 0.13;
    float transmission = 1.0;
    vec3 weights = vec3(0.0);
    for (int i = 0; i < 24; i++) {
      if (i >= layers) break;
      // Two domain warps of broad fBm move the sheet and its magnetic field lines together.
      vec2 sheetUV = vec2(p.x * 0.0027, p.y * 0.0018) + wind + vec2(0.371, 0.462);
      vec2 warp = texture2D(uAuroraNoise, sheetUV).rg - 0.5;
      vec4 fold = texture2D(uAuroraNoise, sheetUV * 1.84 + warp * 0.195 + vec2(0.22, 0.37));
      float sweep = smoothstep(-65.0, 4.0, p.x);
      float curl = smoothstep(-10.0, 67.0, p.x);
      float spine = -81.0 - 20.0 * sweep + 26.0 * curl + 22.0 * warp.y + 12.0 * (fold.g - 0.5);
      spine += (p.y - 19.0) * (0.13 + 0.29 * warp.x);
      float thickness = 8.0 + 7.0 * fold.r;
      float side = (p.z - spine) / thickness;
      float columnDepth = exp2(-1.75 * side * side);

      float hem = 13.2 + 7.4 * smoothstep(-59.0, -15.0, p.x) - 5.1 * smoothstep(-18.0, 17.0, p.x)
        + 7.3 * smoothstep(7.0, 70.0, p.x) + 6.6 * warp.y + 3.9 * (fold.b - 0.5);
      float h = p.y - hem;
      float taper = smoothstep(-4.9, 3.2, h);
      float rise = max(h - 1.8, 0.0);
      float mist = exp2(-rise / (2.85 + 1.95 * fold.r));
      vec2 silkUV = vec2(p.x * 0.043 + p.z * 0.0012, p.y * 0.0023) + 0.20 * warp
        + 0.17 * (fold.gr - 0.5) + wind * vec2(1.6, 0.63);
      vec3 silk = texture2D(uAuroraNoise, silkUV).rgb;
      float filaments = smoothstep(0.31, 0.76, dot(silk, vec3(0.70, 0.21, 0.09)) + 0.36 * (fold.g - 0.5));
      float wisps = exp2(-rise / (3.0 + 7.0 * filaments));
      wisps *= 1.0 - smoothstep(7.0, 16.5 + 14.5 * filaments, h);
      float openSky = 0.12 + 0.88 * smoothstep(0.26, 0.73, fold.b + 0.35 * warp.x);
      float density = 0.066 * columnDepth * taper * openSky
        * (0.32 * mist + (0.085 + 0.97 * filaments) * wisps);
      float absorption = 1.0 - exp(-density * stepLength);
      float chromaHeight = h + 2.8 * (silk.b - 0.5);
      float mid = smoothstep(1.3, 11.8, chromaHeight);
      float high = smoothstep(8.5, 22.0, chromaHeight);
      vec3 emission = vec3((1.0 - mid) * (1.0 - high), mid * (1.0 - high), high);
      weights += transmission * absorption * emission * (0.70 + 0.43 * filaments);
      transmission *= 1.0 - absorption;
      p += advance;
    }
    return weights * smoothstep(0.034, 0.095, ray.y);
  }

  void main() {
    gl_FragColor = vec4(integrateAir(normalize(vDirection)), 1.0);
  }
`;

export const auroraGLSL = /* glsl */`
  uniform sampler2D uAirWeights;
  uniform float uAurora;
  uniform vec3 uAuroraBase;
  uniform vec3 uAuroraMid;
  uniform vec3 uAuroraTip;
  uniform vec2 uCrownScreen;
  uniform vec4 uCodeBounds;
  uniform float uCodeWeight;
  uniform float uSkyAspect;
  uniform float uAirCeiling;
  uniform float uTide;
  uniform float uFestival;

  float auroraFocus(vec2 screen) {
    vec2 aspect = vec2(uSkyAspect, 1.0);
    float crownDistance = length((screen - uCrownScreen) * aspect);
    float crown = 0.42 * (1.0 - smoothstep(0.026, 0.157, crownDistance));
    vec2 outside = max(max(uCodeBounds.xy - screen, screen - uCodeBounds.zw), vec2(0.0));
    float code = 0.37 * uCodeWeight * (1.0 - smoothstep(0.0, 0.105, length(outside * aspect)));
    return 1.0 - max(crown, code);
  }

  vec3 auroraRadiance(vec3 ray, vec2 screen, vec3 background, out float skyTransmission) {
    skyTransmission = 1.0;
    if (uAurora <= 0.0 || ray.y <= 0.034) return vec3(0.0);
    vec3 weights = texture2D(uAirWeights, vec2(screen.x, 1.0 - screen.y)).rgb;
    skyTransmission = 1.0 - uAurora * clamp(dot(weights, vec3(1.0)), 0.0, 0.95);
    // The live palette remains authoritative during and after the celebration.
    vec3 base = mix(uAuroraBase, vec3(1.00, 0.19, 0.43), uFestival);
    vec3 mid = mix(uAuroraMid, vec3(1.00, 0.43, 0.19), uFestival);
    vec3 tip = mix(uAuroraTip, vec3(1.00, 0.79, 0.38), uFestival);
    vec3 radiance = (weights.r * base + weights.g * mid + weights.b * tip) * (1.0 + 0.82 * uTide + 0.28 * uFestival);
    float airlight = dot(radiance, vec3(0.2126, 0.7152, 0.0722));
    radiance = mix(radiance, airlight * vec3(0.78, 0.88, 1.0), 0.075);
    // Reserve linear HDR headroom before the dome and stars enter the bloom pass.
    float available = max(0.0, uAirCeiling * (1.0 + 0.32 * uTide + 0.15 * uFestival) - max(max(background.r, background.g), background.b));
    float peak = max(max(radiance.r, radiance.g), radiance.b);
    float mapped = available * (1.0 - exp(-peak / max(available, 0.0001)));
    return radiance * (mapped / max(peak, 0.0001)) * auroraFocus(screen) * uAurora;
  }
`;

const volumeScales = [0.5, 0.43, 0.36];

export function createAuroraVolume(THREE, renderer, domeGeometry, bloomThreshold) {
  // Accumulate the three emission weights of the same dome at half linear resolution.
  // The full-resolution sky can then blend colors, mask the crown, and draw sharp stars.
  const target = new THREE.WebGLRenderTarget(2, 2, {
    type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, stencilBuffer: false,
  });
  target.texture.name = 'Integrated auroral emission weights';
  const noise = { value: makeNoiseTexture(THREE) };
  const volumeMaterial = new THREE.ShaderMaterial({
    vertexShader: volumeVertex, fragmentShader: volumeFragment,
    uniforms: { uAirTime: { value: 0 }, uQuality: { value: 0 }, uAuroraNoise: noise },
    side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const dome = new THREE.Mesh(domeGeometry, volumeMaterial);
  dome.name = 'Upper atmosphere volume integration';
  dome.frustumCulled = false;
  const volumeScene = new THREE.Scene();
  volumeScene.add(dome);
  const star = soloPath(1, new THREE.Vector3());
  const projected = new THREE.Vector3();
  const bufferSize = new THREE.Vector2();
  const lastView = new THREE.Matrix4(), lastProjection = new THREE.Matrix4();
  const uniforms = {
    uAirWeights: { value: target.texture }, uRockNoise: noise,
    uTide: { value: 0 }, uFestival: { value: 0 },
    uCrownScreen: { value: new THREE.Vector2() },
    uCodeBounds: { value: new THREE.Vector4() },
    uCodeWeight: { value: 1 }, uSkyAspect: { value: 1 },
    uAirCeiling: { value: bloomThreshold * 0.72 },
  };
  let lastTime = NaN, lastSampleClock = NaN, lastQuality = -1;
  renderer.domElement.addEventListener('webglcontextrestored', () => { lastTime = NaN; });

  function update(camera, elapsed, quality, presence, codeVisible, delta, clock = elapsed) {
    projected.copy(star).project(camera);
    uniforms.uCrownScreen.value.set(projected.x * 0.5 + 0.5, 0.5 - 0.5 * projected.y);
    uniforms.uSkyAspect.value = camera.aspect;
    uniforms.uCodeWeight.value = THREE.MathUtils.damp(uniforms.uCodeWeight.value, Number(codeVisible), 13, delta);
    // Warm up the marcher before the show clock starts. Darkness needs no further sampling.
    if (!presence && Number.isFinite(lastTime)) return;
    renderer.getDrawingBufferSize(bufferSize);
    const scale = Math.min(volumeScales[quality], 1056 / bufferSize.x, 660 / bufferSize.y);
    const width = presence ? Math.max(2, Math.round(bufferSize.x * scale)) : 2;
    const height = presence ? Math.max(2, Math.round(bufferSize.y * scale)) : 2;
    const resized = width !== target.width || height !== target.height;
    const since = elapsed - lastTime;
    const age = clock - lastSampleClock;
    const reusablePhase = since === 0 || (since >= 0 && since < 0.30 && age >= 0 && age < 1 / 30 - 0.0001);
    if (!resized && lastQuality === quality && lastProjection.equals(camera.projectionMatrix) && reusablePhase) {
      // The full-resolution dome and palette still render every frame. Reuse only
      // subpixel movements of the slow volume; a drag or zoom invalidates it now.
      const old = lastView.elements, view = camera.matrixWorld.elements;
      const anglePixel = 2 / (height * camera.projectionMatrix.elements[5]);
      const bearing = (view[8]-old[8])**2 + (view[9]-old[9])**2 + (view[10]-old[10])**2;
      const translation = (view[12]-old[12])**2 + (view[13]-old[13])**2 + (view[14]-old[14])**2;
      if (bearing + translation / (75 * 75) < (anglePixel * 0.72)**2) return;
    }
    if (resized) target.setSize(width, height);
    dome.position.copy(camera.position);
    dome.scale.setScalar(camera.far * 0.72);
    volumeMaterial.uniforms.uAirTime.value = elapsed;
    volumeMaterial.uniforms.uQuality.value = quality;
    const previousTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    try {
      renderer.render(volumeScene, camera);
    } finally {
      renderer.setRenderTarget(previousTarget);
    }
    lastView.copy(camera.matrixWorld);
    lastProjection.copy(camera.projectionMatrix);
    lastTime = elapsed;
    lastSampleClock = clock;
    lastQuality = quality;
    return true;
  }
  return {
    uniforms, update,
    setCodeBounds(left, top, right, bottom) { uniforms.uCodeBounds.value.set(left, top, right, bottom); },
  };
}
