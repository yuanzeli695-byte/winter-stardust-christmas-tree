import { GROUND_GRID } from './balloon-geometry.js';

const { x, z, dx, dz, size } = GROUND_GRID;
const flight = /* glsl */`
  attribute vec4 aOrigin, aRoute;
  attribute vec3 aFlight, aTint;
  uniform vec3 uBalloonAges, uBalloonGain, uBalloonPhase, uSceneWeights;
  uniform float uBalloonDetail, uBalloonGround[${size * size}];
  const float TAU = 6.28318530718;

  struct BalloonFlight {
    vec3 center;
    float radius;
    float age;
    float phase;
    float alpha;
  };

  float groundAt(vec2 xz) {
    vec2 uv = clamp((xz - vec2(${x.toFixed(2)}, ${z.toFixed(2)})) / vec2(${dx.toFixed(2)}, ${dz.toFixed(2)}),
      vec2(0.0), vec2(${(size - 1).toFixed(1)}));
    ivec2 cell = ivec2(min(floor(uv), vec2(${(size - 2).toFixed(1)})));
    vec2 weight = uv - vec2(cell);
    int i = cell.x + cell.y * ${size};
    return mix(mix(uBalloonGround[i], uBalloonGround[i + 1], weight.x),
      mix(uBalloonGround[i + ${size}], uBalloonGround[i + ${size + 1}], weight.x), weight.y);
  }

  float waveValue(vec3 values, int slot) {
    if (slot == 0) return values.x;
    return slot == 1 ? values.y : values.z;
  }

  BalloonFlight balloonFlight() {
    int slot = int(aRoute.x);
    float waveAge = waveValue(uBalloonAges, slot);
    float t = max(0.0, waveAge - aFlight.x);
    float phase = (aFlight.z + waveValue(uBalloonPhase, slot)) * TAU;
    float fade = waveAge - 0.44 * aFlight.x - 0.30 * aFlight.z;
    float alpha = smoothstep(0.0, 0.67, t) * (1.0 - smoothstep(11.02, 13.49, fade));
    alpha *= waveValue(uBalloonGain, slot) * smoothstep(0.0, 1.0, uBalloonDetail - aRoute.w + 1.0);
    float radius = aOrigin.w * mix(0.68, 1.0, smoothstep(0.0, 1.4, t));
    vec3 p = aOrigin.xyz;
    if (alpha > 0.002) {
      p.x += (0.06 + 0.08 * aFlight.z) * t + 0.29 * (sin(0.61 * t + phase) - sin(phase));
      p.z += -(0.05 + 0.075 * aFlight.z) * t + 0.22 * (cos(0.52 * t + phase) - cos(phase));
      if (aRoute.z < 0.5) p.y = mix(0.48 + 0.94 * aFlight.z, p.y, smoothstep(0.0, 4.65 + 1.22 * aFlight.z, t));
      if (aRoute.z > 2.5) p.y = mix(-2.25 - 2.08 * aFlight.z, p.y, smoothstep(0.0, 2.35 + 1.48 * aFlight.z, t));
      p.y += aFlight.y * t + 0.19 * sin(t * 1.03 + phase) - 0.25 * (1.0 - smoothstep(0.0, 1.55, t));
      if (aRoute.z == 1.0) p.y = max(p.y, groundAt(p.xz) + 0.12 + 4.20 * radius);
      p.y += aRoute.y * uSceneWeights.z;
    }
    return BalloonFlight(p, radius, t, phase, alpha);
  }

  mat3 sway(BalloonFlight state) {
    float roll = 0.125 * sin(state.age * 1.37 + state.phase) + 0.043 * sin(state.age * 0.63 + 0.6 * state.phase);
    float pitch = 0.093 * cos(state.age * 0.95 + state.phase);
    float s = sin(roll), c = cos(roll), p = sin(pitch), q = cos(pitch);
    return mat3(c, s, 0.0, -s * q, c * q, p, s * p, -c * p, q);
  }
`;

const surface = /* glsl */`
  varying vec3 vWorld, vNormal, vTint;
  varying float vDepth, vAlpha, vMetal, vGlow;
`;

export const bodyVertex = /* glsl */`
  ${flight}
  ${surface}
  void main() {
    BalloonFlight state = balloonFlight();
    vAlpha = state.alpha;
    if (vAlpha <= 0.002) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    mat3 turn = sway(state);
    vec3 p = state.center + turn * (position * state.radius);
    vec4 eye = modelViewMatrix * vec4(p, 1.0);
    vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
    vNormal = mat3(modelMatrix) * (turn * normal);
    vDepth = -eye.z;
    vTint = aTint;
    vMetal = 0.0;
    vGlow = 1.0;
    gl_Position = projectionMatrix * eye;
  }
`;

export const heartVertex = /* glsl */`
  attribute float aMetal;
  uniform float uBalloonHeartAlpha, uBalloonHeartGlow;
  uniform vec3 uBalloonHeartTint;
  ${surface}
  void main() {
    vec4 local = vec4(position, 1.0);
    vec4 eye = modelViewMatrix * local;
    vWorld = (modelMatrix * local).xyz;
    vNormal = mat3(modelMatrix) * normal;
    vTint = uBalloonHeartTint;
    vDepth = -eye.z;
    vAlpha = uBalloonHeartAlpha;
    vMetal = aMetal;
    vGlow = uBalloonHeartGlow;
    gl_Position = projectionMatrix * eye;
  }
`;

export const pearlFragment = /* glsl */`
  uniform vec3 uFogColor, uTreeMid, uAuroraMid, uSceneWeights;
  uniform float uFogDensity, uAurora, uBokeh;
  ${surface}
  void main() {
    if (vAlpha <= 0.002) discard;
    vec3 n = normalize(vNormal);
    vec3 eye = normalize(cameraPosition - vWorld);
    vec3 key = vec3(-0.451, 0.734, 0.507);
    float incidence = dot(n, key);
    float facing = clamp(dot(n, eye), 0.0, 1.0);
    float diffuse = smoothstep(-0.40, 0.97, incidence);
    float warmBounce = smoothstep(-0.21, 0.84, dot(n, vec3(0.76, -0.49, 0.43)));
    float fresnel = pow(1.0 - facing, 2.65);
    float gloss = pow(max(0.0, dot(n, normalize(key + eye))), 29.0) * (1.0 - 0.57 * uBokeh);
    // The nearest layer uses a broad optical falloff across its curved shell.
    float alpha = vAlpha * mix(1.0, 0.67 * smoothstep(0.035, 0.74, facing), uBokeh);
    if (alpha <= 0.002) discard;
    // Estimate the shell's optical path from the view chord. Light wraps around
    // the far side and warms the body instead of outlining it with an emissive halo.
    float opticalPath = facing * (0.65 + 0.35 * facing);
    float scatter = (1.0 - exp(-2.1 * opticalPath)) * (0.118 + 0.16 * smoothstep(-0.40, 0.83, -incidence));
    vec3 skyTint = mat3(vec3(1.00, 0.97, 0.95), vec3(0.92, 0.98, 1.05), vec3(0.95, 1.01, 0.98)) * uSceneWeights;
    vec3 pearl = mix(vTint, vec3(1.0, 0.925, 0.885), 0.087 + 0.13 * scatter);
    vec3 rimColor = mix(vec3(0.91, 0.96, 1.06), uAuroraMid, 0.22 * uAurora);
    vec3 light = pearl * skyTint * (0.215 + 0.285 * diffuse + 0.094 * warmBounce + scatter);
    light += uTreeMid * (0.026 + 0.035 * warmBounce) + rimColor * (0.11 * fresnel + 0.205 * gloss);
    if (vMetal > 0.5) {
      light = mix(vec3(0.36, 0.23, 0.115), vec3(0.80, 0.67, 0.45), 0.22 + 0.48 * diffuse);
      light += vec3(0.14, 0.15, 0.18) * (fresnel + 0.45 * gloss);
    }
    float depth = max(vDepth, 0.0) * uFogDensity * 0.75;
    light = mix(uFogColor, min(light * vGlow, vec3(0.98)), exp(-depth * depth));
    gl_FragColor = vec4(light, alpha);
    #include <colorspace_fragment>
  }
`;

export const threadVertex = /* glsl */`
  ${flight}
  uniform float uBalloonDpr;
  varying vec2 vStrip;
  varying vec3 vTint;
  varying float vDepth, vAlpha, vCoverage;

  vec3 thread(float t, BalloonFlight state) {
    float wind = state.age * 1.37;
    float phase = state.phase;
    float curl = t * (0.56 + 0.44 * t);
    return vec3(curl * (0.38 * sin(7.5 * t - wind + phase) + 0.21 * sin(3.4 * t + phase)),
      -1.225 - t * (2.38 + 0.51 * aFlight.z),
      curl * 0.33 * sin(6.5 * t - 0.83 * wind + phase + 1.52));
  }

  void main() {
    BalloonFlight state = balloonFlight();
    vAlpha = state.alpha;
    if (vAlpha <= 0.002) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    float t = 0.5 - position.y;
    mat3 turn = sway(state);
    vec3 line = thread(t, state);
    vec4 eye = modelViewMatrix * vec4(state.center + turn * line * state.radius, 1.0);
    vec3 tangent = mat3(modelViewMatrix) * (turn * (thread(t + 0.018, state) - thread(t - 0.018, state)));
    vec2 axis = tangent.xy * -eye.z + eye.xy * tangent.z;
    vec2 side = vec2(-axis.y, axis.x) * inversesqrt(max(1e-7, dot(axis, axis)));
    float radius = state.radius * mix(0.038, 0.021, t);
    float padding = max(0.001, -eye.z * 0.00034 / sqrt(uBalloonDpr));
    eye.xy += position.x * side * (radius + padding);
    vCoverage = radius / (radius + padding);
    vStrip = vec2(position.x, t);
    vDepth = -eye.z;
    vTint = mix(vec3(0.69, 0.46, 0.21), vec3(0.63, 0.71, 0.82), smoothstep(0.23, 0.79, aFlight.z));
    gl_Position = projectionMatrix * eye;
  }
`;

export const threadFragment = /* glsl */`
  uniform float uFogDensity;
  uniform vec3 uFogColor;
  varying vec2 vStrip;
  varying vec3 vTint;
  varying float vDepth, vAlpha, vCoverage;
  void main() {
    float ribbon = 1.0 - smoothstep(0.06, 1.0, abs(vStrip.x));
    float fade = 1.0 - 0.66 * smoothstep(0.61, 1.0, vStrip.y);
    float depth = max(vDepth, 0.0) * uFogDensity * 0.80;
    vec3 metal = vTint * (0.76 + 0.24 * cos(11.3 * vStrip.y + 2.9 * vStrip.x));
    gl_FragColor = vec4(mix(uFogColor, metal, exp(-depth * depth)), ribbon * fade * sqrt(vCoverage) * vAlpha * 0.83);
    #include <colorspace_fragment>
  }
`;

export const lightVertex = /* glsl */`
  ${flight}
  varying vec2 vDisc;
  varying vec3 vTint;
  varying float vAlpha, vDepth, vSpark;
  void main() {
    BalloonFlight state = balloonFlight();
    vAlpha = state.alpha;
    if (vAlpha <= 0.002) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vec4 eye = modelViewMatrix * vec4(state.center, 1.0);
    eye.xy += position.xy * state.radius;
    vDisc = position.xy;
    vTint = aTint;
    vDepth = -eye.z;
    vSpark = (0.82 + 0.18 * sin(state.age * (1.58 + aFlight.z) + state.phase)) * (0.74 + 0.26 * aFlight.z);
    gl_Position = projectionMatrix * eye;
  }
`;

export const lightFragment = /* glsl */`
  uniform float uFogDensity;
  varying vec2 vDisc;
  varying vec3 vTint;
  varying float vAlpha, vDepth, vSpark;
  void main() {
    float d = length(vDisc);
    float core = 1.0 - smoothstep(0.16, 0.60, d);
    float halo = 1.0 - smoothstep(0.28, 1.0, d);
    float air = exp(-max(vDepth, 0.0) * uFogDensity * 0.36);
    vec3 light = vTint * ((0.47 + 0.73 * core) * air * vSpark);
    gl_FragColor = vec4(light, vAlpha * (0.87 * core + 0.12 * halo));
    #include <colorspace_fragment>
  }
`;
