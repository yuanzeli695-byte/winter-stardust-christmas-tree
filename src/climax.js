import { PALETTE, SHOW, TAU, TREE, randomGenerator } from './choreography.js';

const ROOT_Y = 0.035;
const STAR_Y = TREE.height + 0.11;
const SKY_Y = 23.25;
const END = SHOW.star + 1.60;
const BEAM_BASE = 1.56;
const BEAM_TIP = 0.68;
const HELIX_COUNTS = [1024, 640, 352];
const GLITTER_COUNTS = [3200, 2080, 1120];

const beamBounds = /* glsl */`
  const float ROOT_Y = ${ROOT_Y};
  uniform float uBeamTop;
`;

const beamVertex = /* glsl */`
  ${beamBounds}
  varying vec3 vPosition;
  varying vec3 vRay;

  void main() {
    vec3 p = vec3(position.x, mix(ROOT_Y, uBeamTop, position.y + 0.5), position.z);
    vec3 worldRay = (modelMatrix * vec4(p, 1.0)).xyz - cameraPosition;
    vec3 x = modelMatrix[0].xyz;
    vec3 y = modelMatrix[1].xyz;
    vec3 z = modelMatrix[2].xyz;
    vRay = vec3(dot(worldRay, x) / dot(x, x), dot(worldRay, y) / dot(y, y), dot(worldRay, z) / dot(z, z));
    vPosition = p;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const beamFragment = /* glsl */`
  ${beamBounds}
  uniform float uAge;
  uniform float uStrength;
  varying vec3 vPosition;
  varying vec3 vRay;

  void main() {
    // Integrate the radial Gaussians along the view ray at its closest height to the axis.
    vec3 ray = normalize(vRay);
    float crossSpeed2 = max(0.035, dot(ray.xz, ray.xz));
    vec3 closest = vPosition - ray * (dot(vPosition.xz, ray.xz) / crossSpeed2);
    float height = uBeamTop - ROOT_Y;
    float h = clamp((closest.y - ROOT_Y) / height, 0.0, 1.0);
    float taper = mix(${BEAM_BASE}, ${BEAM_TIP}, h);
    float r2 = dot(closest.xz, closest.xz) / (taper * taper);
    float foot = smoothstep(ROOT_Y, ROOT_Y + 0.62, closest.y);
    float cap = 1.0 - smoothstep(uBeamTop - min(2.8, height * 0.32), uBeamTop, closest.y);
    float support = 1.0 - smoothstep(0.64, 0.96, r2);
    float opticalDepth = taper * min(1.24, inversesqrt(crossSpeed2)) * support * foot * cap;

    float ribbon = 0.91 + 0.09 * sin(closest.y * 3.4 - uAge * 17.0);
    float sky = smoothstep(${(STAR_Y - 1.8).toFixed(2)}, ${(STAR_Y + 5.0).toFixed(2)}, closest.y);
    float core = exp(-r2 * 118.0) * 1.44 * ribbon;
    float sheath = exp(-r2 * 30.0) * 0.36;
    float haze = exp(-r2 * 5.9) * 0.22;
    vec3 light = vec3(1.0, 0.81, 0.57) * core + vec3(1.0, 0.55, 0.22) * sheath
      + mix(vec3(0.86, 0.43, 0.21), vec3(0.42, 0.65, 1.0), sky) * haze;
    gl_FragColor = vec4(light, opticalDepth * uStrength);
  }
`;

const billboard = /* glsl */`
  const float TAU = ${TAU.toFixed(11)};
  attribute vec4 aSeed;
  uniform float uAge;
  uniform float uStrength;
  uniform float uPixelScale;
  varying vec2 vUv;
  varying float vLight;
  varying float vIvory;

  void placeSpark(vec3 p, float radius, float aspect) {
    vec4 center = modelViewMatrix * vec4(p, 1.0);
    center.xy += position.xy * vec2(radius, radius * aspect) * uPixelScale;
    gl_Position = projectionMatrix * center;
    vUv = uv;
  }
`;

const helixVertex = /* glsl */`
  ${billboard}
  ${beamBounds}

  void main() {
    float strand = step(0.5, aSeed.y);
    float jitter = fract(aSeed.y * 2.0) - 0.5;
    float rise = fract(aSeed.x + uAge * (0.36 + 0.17 * aSeed.w));
    float y = mix(ROOT_Y, uBeamTop, rise);
    float angle = (y - ROOT_Y) * 0.91 - uAge * 5.4 + strand * TAU * 0.5 + 0.40 * jitter;
    float radius = mix(1.07, 0.40, rise) + (aSeed.z - 0.5) * 0.39;
    vec3 p = vec3(cos(angle) * radius, y, sin(angle) * radius);
    float flicker = pow(0.5 + 0.5 * sin(aSeed.x * 79.0 + uAge * (5.0 + 11.0 * aSeed.z)), 4.0);
    float ends = smoothstep(0.0, 0.12, rise) * (1.0 - smoothstep(0.77, 1.0, rise));
    vLight = uStrength * ends * (0.18 + 0.82 * flicker);
    vIvory = 0.20 + 0.59 * flicker;
    placeSpark(p, 0.014 + 0.021 * aSeed.w * aSeed.w, 1.26 + 0.63 * aSeed.z);
  }
`;

const ringPlacement = /* glsl */`
  uniform float uRadius;
  uniform float uCenterY;
  uniform float uTravel;
`;

const glitterVertex = /* glsl */`
  ${billboard}
  ${ringPlacement}

  void main() {
    float angle = aSeed.x * TAU + uTravel * (0.33 + 0.31 * aSeed.z);
    float radius = uRadius + (aSeed.y - 0.5) * (0.27 + 0.64 * uTravel);
    radius += 0.08 * uTravel * sin(5.0 * angle - uAge * 3.2);
    float y = uCenterY + 0.10 * sin(3.0 * angle + uAge * 2.1) + (aSeed.z - 0.5) * (0.27 + 0.22 * uTravel);
    vec3 p = vec3(cos(angle) * radius, y, sin(angle) * radius);
    float flicker = pow(0.5 + 0.5 * sin(aSeed.x * 123.0 + uAge * (6.0 + 13.0 * aSeed.w)), 5.0);
    vLight = uStrength * (0.15 + 0.32 * aSeed.y + 0.70 * flicker);
    vIvory = 0.34 + 0.62 * flicker;
    placeSpark(p, 0.012 + 0.027 * aSeed.w * aSeed.w, 0.91 + 0.71 * aSeed.z);
  }
`;

const sparkFragment = /* glsl */`
  uniform vec3 uGold;
  uniform vec3 uIvory;
  varying vec2 vUv;
  varying float vLight;
  varying float vIvory;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r2 = dot(p, p);
    if (r2 >= 1.0 || vLight < 0.002) discard;
    float soft = exp(-r2 * 3.7) * (1.0 - smoothstep(0.48, 1.0, r2));
    vec3 light = mix(uGold, uIvory, vIvory) * (1.0 + 1.48 * exp(-r2 * 14.0));
    gl_FragColor = vec4(light, soft * vLight);
  }
`;

const auroraVertex = /* glsl */`
  ${ringPlacement}
  uniform float uAge;
  uniform float uHalfWidth;
  varying float vBand;
  varying float vAngle;

  void main() {
    float angle = uv.y * ${TAU.toFixed(11)};
    float band = uv.x * 2.0 - 1.0;
    float ripple = (0.06 + 0.11 * uTravel) * sin(angle * 5.0 - uAge * 2.6);
    float r = uRadius + band * uHalfWidth + ripple;
    float y = uCenterY + (0.10 + 0.11 * uTravel) * sin(angle * 3.0 + 0.62 - uAge * 1.9);
    y += band * (0.10 + 0.10 * sin(angle + 0.52));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(cos(angle) * r, y, sin(angle) * r, 1.0);
    vAngle = angle;
    vBand = band;
  }
`;

const auroraFragment = /* glsl */`
  uniform float uAge;
  uniform float uStrength;
  uniform vec3 uAuroraBase;
  uniform vec3 uAuroraMid;
  uniform vec3 uAuroraTip;
  varying float vBand;
  varying float vAngle;

  float gaussian(float offset, float width) {
    float q = offset / width;
    return exp(-q * q);
  }

  void main() {
    float fold = sin(vAngle * 7.0 + uAge * 2.2);
    float emerald = gaussian(vBand + 0.33 - 0.08 * fold, 0.20 + 0.036 * fold);
    float violet = gaussian(vBand - 0.34 + 0.06 * fold, 0.24 - 0.044 * fold);
    float mist = gaussian(vBand - 0.04 * fold, 0.59);
    float shimmer = 0.75 + 0.25 * sin(vAngle * 4.0 - uAge * 4.3 + 0.5 * fold);
    vec3 light = mix(uAuroraBase, uAuroraMid, 0.23 * shimmer) * emerald * 0.63
      + mix(uAuroraMid, uAuroraTip, 0.55 + 0.29 * fold) * violet * 0.50
      + mix(uAuroraBase, uAuroraTip, 0.43) * mist * 0.19;
    float rim = 1.0 - smoothstep(0.72, 1.0, abs(vBand));
    gl_FragColor = vec4(light, rim * uStrength * shimmer);
  }
`;

export function createClimax({ THREE, scene, uniforms = {} }) {
  const { clamp, smoothstep } = THREE.MathUtils;
  const group = new THREE.Group();
  group.name = 'Star culmination';
  group.visible = false;
  scene.add(group);

  const uAge = { value: 0 };
  const uBeamTop = { value: ROOT_Y };
  const uPixelScale = { value: 1 };
  const uIvory = { value: new THREE.Color(PALETTE.ivory) };
  const plane = new THREE.PlaneGeometry(2, 2);

  function light(name, geometry, vertexShader, fragmentShader, lightUniforms, side = THREE.FrontSide) {
    const material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, side, forceSinglePass: true,
      uniforms: { uAge, uStrength: { value: 0 }, ...lightUniforms },
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.frustumCulled = false; // Positions and bounds are generated in the vertex shader.
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  }

  function sparks(name, count, seed, gold, vertexShader, sparkUniforms) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(plane.index);
    geometry.setAttribute('position', plane.attributes.position);
    geometry.setAttribute('uv', plane.attributes.uv);
    const seeds = Float32Array.from({ length: count * 4 }, randomGenerator(seed));
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    geometry.instanceCount = 0;
    return light(name, geometry, vertexShader, sparkFragment, {
      uGold: { value: new THREE.Color(gold) }, uIvory, uPixelScale, ...sparkUniforms,
    });
  }

  const ringUniforms = () => ({
    uRadius: { value: 0 }, uCenterY: { value: STAR_Y }, uTravel: { value: 0 },
  });
  const innerPlacement = ringUniforms();
  const outerPlacement = ringUniforms();
  const uHalfWidth = { value: 0 };
  const beam = light('Ascending light column', new THREE.CylinderGeometry(BEAM_TIP, BEAM_BASE, 1, 24),
    beamVertex, beamFragment, { uBeamTop });
  const helix = sparks('Twin gold spark helix', HELIX_COUNTS[0], 171942, '#ffb75f', helixVertex, { uBeamTop });
  const glitter = sparks('Champagne glitter ring', GLITTER_COUNTS[0], 137424, PALETTE.champagne, glitterVertex, innerPlacement);
  const aurora = light('Layered aurora ring', new THREE.PlaneGeometry(1, 1, 1, 144), auroraVertex, auroraFragment, {
    ...outerPlacement, uHalfWidth,
    uAuroraBase: uniforms.uAuroraBase ?? { value: new THREE.Color(PALETTE.aurora) },
    uAuroraMid: uniforms.uAuroraMid ?? { value: new THREE.Color('#29b8e8') },
    uAuroraTip: uniforms.uAuroraTip ?? { value: new THREE.Color('#5e48c8') },
  }, THREE.DoubleSide);

  let age = null;
  let tier = 0;
  let pixelRatio = 1;

  function setStrength(mesh, strength) {
    mesh.material.uniforms.uStrength.value = strength;
    mesh.visible = strength > 0.002;
  }

  function setRing(placement, travel, radius, descent) {
    placement.uTravel.value = travel;
    placement.uRadius.value = radius;
    placement.uCenterY.value = STAR_Y - descent * travel;
  }

  function expansion(age, delay, duration, curve) {
    return 1 - (1 - clamp((age - delay) / duration, 0, 1)) ** curve;
  }

  function update(time, quality = 0, dpr = 1) {
    tier = Number.isFinite(quality) ? clamp(Math.trunc(quality), 0, 2) : 0;
    pixelRatio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
    if (!Number.isFinite(time) || time <= SHOW.star || time >= END) {
      age = null;
      if (group.visible) {
        group.visible = false;
        for (const mesh of group.children) mesh.visible = false;
      }
      return;
    }

    age = time - SHOW.star;
    uAge.value = age;
    uBeamTop.value = ROOT_Y + (SKY_Y - ROOT_Y) * expansion(age, 0, 0.48, 2.65);
    setStrength(beam, smoothstep(age, 0.005, 0.16) * (1 - smoothstep(age, 0.30, 1.60)));

    uPixelScale.value = clamp(1 / Math.sqrt(pixelRatio), 1, 1.28);
    helix.geometry.instanceCount = HELIX_COUNTS[tier];
    setStrength(helix, smoothstep(age, 0.027, 0.25) * (1 - smoothstep(age, 0.37, 1.46)));

    const inner = expansion(age, 0.028, 1.30, 2.0);
    setRing(innerPlacement, inner, 0.42 + 5.40 * inner, 0.31);
    glitter.geometry.instanceCount = GLITTER_COUNTS[tier];
    setStrength(glitter, smoothstep(age, 0.028, 0.22) * (1 - smoothstep(age, 0.48, 1.33)));

    const outer = expansion(age, 0.22, 1.34, 2.35);
    setRing(outerPlacement, outer, 2.88 + 4.96 * outer, 0.84);
    uHalfWidth.value = 0.29 + 0.52 * outer;
    setStrength(aurora, smoothstep(age, 0.22, 0.51) * (1 - smoothstep(age, 0.64, 1.58)));

    group.visible = beam.visible || helix.visible || glitter.visible || aurora.visible;
  }

  function inspect() {
    const innerRing = glitter.visible ? {
      count: glitter.geometry.instanceCount, radius: innerPlacement.uRadius.value, y: innerPlacement.uCenterY.value,
    } : null;
    const outerRing = aurora.visible ? {
      radius: outerPlacement.uRadius.value, y: outerPlacement.uCenterY.value, halfWidth: uHalfWidth.value,
    } : null;
    return {
      active: group.visible, age, quality: tier, dpr: pixelRatio,
      draws: Number(beam.visible) + Number(helix.visible) + Number(glitter.visible) + Number(aurora.visible),
      beam: beam.visible ? { rootY: ROOT_Y, topY: uBeamTop.value } : null,
      helixCount: helix.visible ? helix.geometry.instanceCount : 0,
      innerRing, outerRing,
    };
  }

  return { group, update, inspect };
}
