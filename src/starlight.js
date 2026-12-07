import * as THREE from 'three';
import { PALETTE, SHOW, TAU, TREE, orbPath, pathGLSL, randomGenerator, soloPath } from './choreography.js';

const streakVertex = /* glsl */`
  ${pathGLSL}
  uniform float uAge;
  uniform float uDuration;
  uniform int uMode;
  attribute vec4 aSeed;
  attribute vec2 aShape;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vWhite;

  void main() {
    float angle = aSeed.x * TAU;
    float width, extent, alpha, white;
    vec3 p, direction;

    bool solo = uMode == 1;
    float age = 0.019 + pow(aSeed.y, 1.6) * (solo ? 1.39 : 1.52);
    float launch = uAge - age;
    float u = clamp(launch / uDuration, 0.0, 1.0);
    float next = min(1.0, u + 0.003);
    float previous = max(0.0, u - 0.003);
    float k = floor(aSeed.z * 3.0);
    p = solo ? soloPath(u) : orbPath(k, u);
    direction = solo ? soloPath(next) - soloPath(previous) : orbPath(k, next) - orbPath(k, previous);
    float drift = step(0.79, aSeed.w);
    float spread = pow(aSeed.w, 1.8) * (0.043 + age * (0.18 + 0.22 * drift));
    float sway = angle + uAge * (0.36 + 0.42 * aShape.x);
    p += spread * vec3(cos(sway), sin(2.0 * sway), sin(sway));
    p.y -= age * age * (0.025 + 0.11 * aShape.x);
    width = 0.012 + 0.026 * aShape.y;
    extent = width * (1.1 + (1.0 - drift * 0.62) * 5.0 * pow(aShape.x, 1.7));
    float twinkle = pow(0.5 + 0.5 * sin(uAge * (2.9 + aSeed.w * 4.1) + angle * 41.0), 4.0);
    alpha = smoothstep(0.0, 0.18, launch) * (1.0 - smoothstep(uDuration - 0.025, uDuration + 0.05, launch))
      * exp(-age * (solo ? 1.52 : 1.39)) * (0.13 + 0.38 * aSeed.w + 0.16 * twinkle);
    white = 0.34 + 0.43 * (1.0 - aSeed.y) + 0.22 * twinkle;

    vec4 center = modelViewMatrix * vec4(p, 1.0);
    vec2 axis = (modelViewMatrix * vec4(direction, 0.0)).xy;
    axis = dot(axis, axis) > 0.000001 ? normalize(axis) : vec2(0.0, 1.0);
    vec2 crossAxis = vec2(-axis.y, axis.x);
    center.xy += position.x * width * crossAxis + position.y * extent * axis;
    gl_Position = projectionMatrix * center;
    vUv = uv;
    vAlpha = alpha;
    vWhite = white;
  }
`;

const streakFragment = /* glsl */`
  uniform vec3 uGold;
  uniform vec3 uIvory;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vWhite;

  void main() {
    if (vAlpha < 0.003) discard;
    vec2 q = vUv * 2.0 - 1.0;
    float filament = exp(-q.x * q.x * 5.9) * (1.0 - smoothstep(0.14, 1.0, abs(q.y)));
    vec2 tip = q - vec2(0.0, 0.26);
    float spark = 0.60 + 0.40 * exp(-dot(tip, tip) * 3.0);
    vec3 light = mix(uGold, uIvory, vWhite) * (1.12 + 1.26 * vWhite);
    gl_FragColor = vec4(light, filament * spark * vAlpha);
  }
`;

const flareVertex = /* glsl */`
  uniform float uScale;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 center = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    center.xy += position.xy * uScale;
    gl_Position = projectionMatrix * center;
  }
`;

const flareFragment = /* glsl */`
  uniform float uTime;
  uniform float uEnergy;
  uniform float uIgnition;
  uniform float uBurst;
  uniform int uStyle;
  uniform vec3 uTreeRibbon;
  varying vec2 vUv;

  float ray(vec2 p, float width, float extent) {
    float along = abs(p.y);
    float tapered = width * (0.48 + 0.57 * exp(-along * 3.4));
    float filtered = max(tapered, fwidth(p.x) * 0.62);
    return exp(-abs(p.x) / filtered) * sqrt(tapered / filtered)
      * exp(-along * (1.26 / extent)) * (1.0 - smoothstep(extent * 0.21, extent, along));
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float d = dot(p, p);
    float pulse = 0.967 + 0.033 * sin(uTime * 6.3);
    float nucleus, halo, spikes, anamorphic;

    if (uStyle == 3) {
      vec2 diagonal = mat2(0.7071, -0.7071, 0.7071, 0.7071) * p;
      float spread = mix(0.24, 1.0, uIgnition);
      nucleus = 1.68 * exp(-d * 820.0);
      halo = 0.24 * exp(-sqrt(d) * 16.0);
      spikes = (1.48 * ray(p, 0.0048, 0.98 * spread) + 1.13 * ray(p.yx, 0.0059, 0.88 * spread)) * uIgnition;
      spikes += (0.58 * ray(diagonal, 0.0036, 0.51 * spread) + 0.47 * ray(diagonal.yx, 0.0034, 0.47 * spread)) * uIgnition;
      anamorphic = uIgnition * 0.29 * exp(-abs(p.x) * 3.4 - p.y * p.y * 720.0)
        * (1.0 - smoothstep(0.60, 1.0, abs(p.x)));
      if (uBurst > 0.0) {
        float width = max(0.006, fwidth(p.y) * 0.70);
        float across = p.y / width;
        anamorphic += 0.87 * uBurst * exp(-abs(p.x) * 1.55 - across * across)
          * sqrt(0.006 / width) * (1.0 - smoothstep(0.62, 1.0, abs(p.x)));
      }
    } else if (uStyle == 2) {
      nucleus = 0.97 * exp(-d * 126.0);
      halo = 0.45 * exp(-sqrt(d) * 6.6);
      spikes = 0.0;
      anamorphic = 0.0;
    } else {
      nucleus = (uStyle == 1 ? 2.65 : 2.20) * exp(-d * 261.0);
      halo = 0.48 * exp(-sqrt(d) * 9.3);
      spikes = 0.46 * ray(p, 0.010, 0.51) + 0.35 * ray(p.yx, 0.009, 0.47);
      anamorphic = 0.0;
    }

    float tint = uStyle == 3 ? 0.38 : 0.0;
    vec3 haloColor = mix(vec3(1.0, 0.54, 0.26), uTreeRibbon, tint);
    vec3 streakColor = mix(vec3(1.0, 0.88, 0.67), uTreeRibbon, tint * 0.58);
    vec3 light = haloColor * halo + mix(vec3(1.0, 0.67, 0.39), uTreeRibbon, tint) * anamorphic
      + streakColor * spikes + vec3(1.0, 0.96, 0.84) * nucleus;
    gl_FragColor = vec4(light * uEnergy * pulse, 1.0 - smoothstep(0.82, 1.0, d));
  }
`;

const trailVertex = /* glsl */`
  ${pathGLSL}
  uniform float uHead;
  uniform float uOrb;
  varying float vSide;
  varying float vProgress;
  varying float vDepth;

  vec3 trailPath(float u) {
    return uOrb < 0.0 ? soloPath(u) : orbPath(uOrb, u);
  }

  void main() {
    float u = uv.y;
    vec3 p = trailPath(u);
    vec4 center = modelViewMatrix * vec4(p, 1.0);
    vec3 tangent = trailPath(min(1.0, u + 0.002)) - trailPath(max(0.0, u - 0.002));
    vec2 forward = (modelViewMatrix * vec4(tangent, 0.0)).xy;
    vec2 normal = normalize(vec2(-forward.y, forward.x) + vec2(0.000001, 0.0));
    float side = uv.x * 2.0 - 1.0;
    float behind = max(0.0, uHead - u);
    float width = uOrb < 0.0 ? mix(0.105, 0.187, smoothstep(0.0, 0.31, behind))
      : mix(0.061, 0.101, smoothstep(0.0, 0.24, behind));
    center.xy += normal * side * width;
    gl_Position = projectionMatrix * center;
    vSide = side;
    vProgress = u;
    vDepth = (modelViewMatrix * vec4(p.x, 0.0, p.z, 0.0)).z;
  }
`;

const trailFragment = /* glsl */`
  uniform float uHead;
  uniform float uOrb;
  uniform float uTime;
  uniform float uEnergy;
  uniform vec3 uTreeRibbon;
  uniform vec3 uTreeTip;
  varying float vSide;
  varying float vProgress;
  varying float vDepth;

  void main() {
    bool solo = uOrb < 0.0;
    float behind = uHead - vProgress;
    if (behind < 0.0 || behind > (solo ? 0.46 : 0.38)) discard;
    float fade = exp(-behind * (solo ? 6.6 : 8.5));
    fade *= 1.0 - smoothstep(solo ? 0.23 : 0.19, solo ? 0.46 : 0.38, behind);
    fade *= smoothstep(0.0, 0.034, vProgress);
    float tip = exp(-behind * 33.0);
    float warmEdge = exp(-abs(vSide) * 3.5) * (1.0 - smoothstep(0.56, 1.0, abs(vSide)));
    float fold = (solo ? 0.22 : 0.11) * sin(vProgress * 65.0 - uTime * 1.8);
    float silkOffset = vSide - fold;
    float seamOffset = vSide + fold * 1.2;
    float silk = exp(-silkOffset * silkOffset * 30.0);
    float seam = exp(-seamOffset * seamOffset * 13.0);
    float facing = mix(0.49, 1.0, smoothstep(-3.7, 2.0, vDepth));
    float shimmer = 0.91 + 0.09 * sin(vProgress * 110.0 - uTime * 4.0 + uOrb);
    vec3 edgeTint = solo ? uTreeRibbon : vec3(1.0, 0.64, 0.34);
    vec3 silkTint = solo ? mix(uTreeRibbon, uTreeTip, 0.48) : vec3(1.0, 0.87, 0.65);
    vec3 light = silkTint * silk * (0.94 + 0.66 * tip)
      + edgeTint * (warmEdge * 0.38 + seam * 0.23);
    gl_FragColor = vec4(light, fade * facing * shimmer * uEnergy);
  }
`;

const additive = {
  blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false,
};

function lightMesh(scene, geometry, vertexShader, fragmentShader, uniforms) {
  const material = new THREE.ShaderMaterial({
    ...additive, side: THREE.DoubleSide, forceSinglePass: true, vertexShader, fragmentShader, uniforms,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
}

function createStreaks(scene, plane, count, mode, start, duration, tail, rng, { uTreeRibbon, uTreeTip }) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(plane.index);
  geometry.setAttribute('position', plane.attributes.position);
  geometry.setAttribute('uv', plane.attributes.uv);
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, rng), 4));
  geometry.setAttribute('aShape', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 2 }, rng), 2));
  const mesh = lightMesh(scene, geometry, streakVertex, streakFragment, {
    uAge: { value: 0 }, uDuration: { value: duration }, uMode: { value: mode },
    uGold: mode === 1 ? uTreeRibbon : { value: new THREE.Color(PALETTE.champagne) },
    uIvory: mode === 1 ? uTreeTip : { value: new THREE.Color(PALETTE.ivory) },
  });
  return { mesh, count, start, end: start + duration + tail };
}

function createFlare(scene, plane, style, { uTreeRibbon }) {
  return lightMesh(scene, plane, flareVertex, flareFragment, {
    uTime: { value: 0 }, uScale: { value: 1 }, uEnergy: { value: 0 },
    uIgnition: { value: 0 }, uBurst: { value: 0 }, uStyle: { value: style }, uTreeRibbon,
  });
}

function createTrail(scene, strip, orb, { uTreeRibbon, uTreeTip }) {
  return lightMesh(scene, strip, trailVertex, trailFragment, {
    uTime: { value: 0 }, uHead: { value: 0 }, uOrb: { value: orb }, uEnergy: { value: 0 }, uTreeRibbon, uTreeTip,
  });
}

function setFlare(mesh, time, size, energy, ignition = 0) {
  mesh.visible = energy > 0;
  if (!mesh.visible) return;
  const { uTime, uScale, uEnergy, uIgnition } = mesh.material.uniforms;
  uTime.value = time;
  uScale.value = size;
  uEnergy.value = energy;
  uIgnition.value = ignition;
}

function setTrail(mesh, time, progress, energy) {
  mesh.visible = energy > 0;
  if (!mesh.visible) return;
  const { uTime, uHead, uEnergy } = mesh.material.uniforms;
  uTime.value = time;
  uHead.value = progress;
  uEnergy.value = energy;
}

export function createStarlight(scene, palette) {
  const rng = randomGenerator(24122026);
  const plane = new THREE.PlaneGeometry(1, 1);
  const strip = new THREE.PlaneGeometry(1, 1, 1, 520);
  const trio = Array.from({ length: 3 }, (_, index) => ({
    head: createFlare(scene, plane, 0, palette), trail: createTrail(scene, strip, index, palette),
  }));
  const solo = createFlare(scene, plane, 1, palette);
  const ribbon = createTrail(scene, strip, -1, palette);
  const crown = createFlare(scene, plane, 2, palette);
  const star = createFlare(scene, plane, 3, palette);
  orbPath(0, 1, crown.position);
  soloPath(1, star.position);
  const spiralDuration = SHOW.ornaments - SHOW.spiral;
  const ribbonDuration = SHOW.star - SHOW.ribbon;
  const streaks = [
    createStreaks(scene, plane, 11_400, 0, SHOW.spiral, spiralDuration, 1.62, rng, palette),
    createStreaks(scene, plane, 4_800, 1, SHOW.ribbon, ribbonDuration, 1.48, rng, palette),
  ];
  const qualityScale = [1, 0.83, 0.60];
  const { clamp, smoothstep } = THREE.MathUtils;

  return {
    update(time, quality, wishPulse = 0) {
      for (const { mesh, count, start, end } of streaks) {
        mesh.visible = time >= start && time < end;
        if (!mesh.visible) continue;
        mesh.geometry.instanceCount = Math.round(count * qualityScale[quality]);
        mesh.material.uniforms.uAge.value = time - start;
      }

      const spiralU = clamp((time - SHOW.spiral) / spiralDuration, 0, 1);
      const spiralIn = smoothstep(time, SHOW.spiral, SHOW.spiral + 0.37);
      const spiralOut = 1 - smoothstep(time, SHOW.ornaments - 0.19, SHOW.ornaments + 0.08);
      const tailOut = 1 - smoothstep(time, SHOW.ornaments - 0.04, SHOW.ornaments + 0.54);
      const starAge = time - SHOW.star;
      const callbackU = clamp(1 + starAge / 0.55, 0, 1);
      const callback = smoothstep(starAge, -0.55, -0.44) * (1 - smoothstep(starAge, -0.10, 0));
      const callbackRadius = 1.95 * (1 - callbackU ** 1.35);
      for (let k = 0; k < trio.length; k++) {
        const { head, trail } = trio[k];
        if (callback > 0) {
          const angle = (TAU / 3) * k + 0.47 + 0.47 * callbackU;
          const remaining = (2.42 + 0.30 * Math.sin(angle + 0.68)) * (1 - callbackU);
          head.position.set(callbackRadius * Math.cos(angle), TREE.height + 0.11 - remaining,
            0.80 * callbackRadius * Math.sin(angle));
          setFlare(head, time + 0.73 * k, 0.75 + 0.08 * (1 - callbackU), 1.23 * callback);
        } else {
          setFlare(head, time + 0.73 * k, 1.37, spiralIn * spiralOut * 1.17);
          if (head.visible) orbPath(k, spiralU, head.position);
        }
        setTrail(trail, time, spiralU, 0.73 * spiralIn * tailOut);
      }
      const pulseAge = time - SHOW.ornaments;
      const pulse = smoothstep(pulseAge, -0.09, 0.09) * (1 - smoothstep(pulseAge, 0.10, 0.55));
      setFlare(crown, time, 1.20 + 0.59 * smoothstep(pulseAge, -0.08, 0.49), 1.22 * pulse);

      const ribbonU = clamp((time - SHOW.ribbon) / ribbonDuration, 0, 1);
      const ribbonIn = smoothstep(time, SHOW.ribbon, SHOW.ribbon + 0.21);
      const emberOut = 1 - smoothstep(time, SHOW.star - 0.035, SHOW.star + 0.075);
      setFlare(solo, time, 1.59, 1.54 * ribbonIn * emberOut);
      if (solo.visible) soloPath(ribbonU, solo.position);
      const ribbonOut = 1 - smoothstep(time, SHOW.star + 0.05, SHOW.star + 1.05);
      setTrail(ribbon, time, ribbonU, 0.90 * ribbonIn * ribbonOut);

      const seed = smoothstep(starAge, 0, 0.145);
      const rays = smoothstep(starAge, 0.065, 0.54);
      const burst = smoothstep(starAge, 0, 0.105) * (1 - smoothstep(starAge, 0.13, 0.72));
      star.material.uniforms.uBurst.value = burst;
      setFlare(star, time, 3.94 * (1 + 0.15 * wishPulse) * (1 + 0.51 * burst),
        seed * (0.95 + 0.15 * rays + 0.45 * wishPulse) + 0.86 * burst, Math.max(rays, burst));
    },
  };
}
