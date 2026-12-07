import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { randomGenerator, TAU } from './choreography.js';
import { createGiftModel } from './gift-model.js';

const FINISH = 1.25;
const MOTE_COUNT = 96;
const RIBBON_FLECKS = 24;

const screenVertex = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const downsampleFragment = /* glsl */`
  uniform sampler2D tDiffuse;
  uniform vec2 uTexel;
  varying vec2 vUv;
  void main() {
    vec2 d = uTexel;
    vec4 top = texture2D(tDiffuse, vUv + d) + texture2D(tDiffuse, vUv + vec2(-d.x, d.y));
    vec4 bottom = texture2D(tDiffuse, vUv - d) + texture2D(tDiffuse, vUv + vec2(d.x, -d.y));
    gl_FragColor = (top + bottom) * 0.25;
  }
`;

const gaussianFragment = /* glsl */`
  uniform sampler2D tDiffuse;
  uniform vec2 uStep;
  varying vec2 vUv;
  void main() {
    vec4 color = texture2D(tDiffuse, vUv) * 0.227027;
    vec2 nearTap = uStep * 1.384615;
    vec2 farTap = uStep * 3.230769;
    color += (texture2D(tDiffuse, vUv + nearTap) + texture2D(tDiffuse, vUv - nearTap)) * 0.316216;
    color += (texture2D(tDiffuse, vUv + farTap) + texture2D(tDiffuse, vUv - farTap)) * 0.070270;
    gl_FragColor = color;
  }
`;

const focusFragment = /* glsl */`
  uniform sampler2D tDiffuse;
  uniform sampler2D tSoft;
  uniform float uFocus;
  varying vec2 vUv;
  void main() {
    vec4 source = texture2D(tDiffuse, vUv);
    vec3 soft = texture2D(tSoft, vUv).rgb;
    float luma = dot(soft, vec3(0.2126, 0.7152, 0.0722));
    float edge = smoothstep(0.16, 0.72, length(vUv - vec2(0.5, 0.44)));
    vec3 shade = mix(vec3(luma), soft, 0.86) * vec3(0.58, 0.61, 0.66) * (1.0 - 0.19 * edge);
    gl_FragColor = vec4(mix(source.rgb, shade, uFocus), source.a);
  }
`;

function screenMaterial(THREE, name, fragmentShader, uniforms) {
  return new THREE.ShaderMaterial({ name, uniforms, vertexShader: screenVertex, fragmentShader,
    depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
}

// Only the final two-texture composite runs at display resolution.
class BackgroundFocusPass extends ShaderPass {
  constructor(THREE) {
    super(screenMaterial(THREE, 'Gift background focus', focusFragment, {
      tDiffuse: { value: null }, tSoft: { value: null }, uFocus: { value: 0 },
    }));
    this.downsample = new ShaderPass(screenMaterial(THREE, 'Gift focus prefilter', downsampleFragment, {
      tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2(1, 1) },
    }));
    this.gaussian = new ShaderPass(screenMaterial(THREE, 'Gift focus blur', gaussianFragment, {
      tDiffuse: { value: null }, uStep: { value: new THREE.Vector2() },
    }));
    const options = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      depthBuffer: false, stencilBuffer: false, generateMipmaps: false };
    this.soft = new THREE.WebGLRenderTarget(1, 1, options);
    this.scratch = new THREE.WebGLRenderTarget(1, 1, options);
    this.soft.texture.name = 'Gift focus quarter resolution';
    this.scratch.texture.name = 'Gift focus horizontal blur';
    this.uniforms.tSoft.value = this.soft.texture;
    this.dpr = 1;
    this.enabled = false;
  }

  setSize(width, height) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const w = Math.max(1, Math.round(this.width * 0.25));
    const h = Math.max(1, Math.round(this.height * 0.25));
    this.soft.setSize(w, h);
    this.scratch.setSize(w, h);
    this.downsample.uniforms.uTexel.value.set(1 / this.width, 1 / this.height);
  }

  render(renderer, writeBuffer, readBuffer) {
    const shortSide = Math.min(this.width, this.height) / this.dpr;
    const step = Math.max(2.0, Math.min(4.25, shortSide * 0.0049)) * this.dpr;
    this.downsample.render(renderer, this.soft, readBuffer);
    this.gaussian.uniforms.uStep.value.set(step / this.width, 0);
    this.gaussian.render(renderer, this.scratch, this.soft);
    this.gaussian.uniforms.uStep.value.set(0, step / this.height);
    this.gaussian.render(renderer, this.soft, this.scratch);
    super.render(renderer, writeBuffer, readBuffer);
  }
}

const moteVertex = /* glsl */`
  uniform float uAge;
  uniform float uFade;
  uniform float uPixels;
  uniform float uDpr;
  attribute vec4 aFlight;
  attribute vec4 aGrain;
  varying float vAlpha;
  varying float vBokeh;
  varying vec3 vGold;
  void main() {
    // Flight stores displacement and birth time. Grain stores lifetime, phase, width and softness.
    float t = clamp((uAge - aFlight.w) / aGrain.x, 0.0, 1.0);
    float ease = t * (2.0 - t);
    float arch = sin(3.141593 * t);
    float phase = aGrain.y;
    vec3 p = position + aFlight.xyz * vec3(ease, t * (1.48 - 0.48 * t), ease);
    p.x += arch * (0.043 * sin(phase + t * 5.8) + 0.023 * sin(phase * 2.0 - t * 3.1));
    p.y += 0.037 * arch * sin(phase + t * 2.0);
    p.z += 0.067 * arch * cos(phase + t * 4.4);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    float shimmer = 0.78 + 0.22 * sin(phase + t * (6.0 + phase));
    vAlpha = uFade * shimmer * smoothstep(0.0, 0.075, t) * (1.0 - smoothstep(0.62, 1.0, t));
    vBokeh = aGrain.w;
    vGold = mix(vec3(1.44, 0.64, 0.23), vec3(1.78, 1.37, 0.84), 0.5 + 0.5 * sin(phase));
    gl_PointSize = clamp(aGrain.z * uPixels * (0.90 + 0.22 * arch), 1.25 * uDpr, 24.0 * uDpr);
  }
`;

const moteFragment = /* glsl */`
  varying float vAlpha;
  varying float vBokeh;
  varying vec3 vGold;
  void main() {
    vec2 uv = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(uv, uv);
    if (r2 >= 1.0 || vAlpha < 0.001) discard;
    float edge = 1.0 - smoothstep(0.50, 1.0, r2);
    float spark = exp(-12.0 * r2) + 0.29 * exp(-3.3 * r2);
    float lens = 0.20 * exp(-1.9 * r2) + 0.09 * exp(-23.0 * abs(r2 - 0.39));
    gl_FragColor = vec4(vGold, min(1.0, vAlpha * edge * mix(spark, lens, vBokeh)));
  }
`;

function makeMotes(THREE, material, ribbon) {
  const count = ribbon ? RIBBON_FLECKS : MOTE_COUNT;
  const random = randomGenerator(ribbon ? 320473 : 17729);
  const positions = new Float32Array(count * 3);
  const flights = new Float32Array(count * 4);
  const grains = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const angle = random() * TAU;
    const side = i % 2 ? 1 : -1;
    const seed = random();
    const radius = Math.sqrt(random());
    if (ribbon) {
      // Trace the two bow loops and the wrapping across the lid before the flecks lift away.
      const along = (Math.floor(i / 2) + 0.5) / (count / 2);
      positions.set([side * along * 0.43, 0.34 + 0.18 * Math.sin(along * Math.PI),
        0.08 * Math.sin(along * TAU + side)], i * 3);
      flights.set([side * (0.34 + 0.66 * seed), 0.3 + 0.72 * random(), 0.24 * Math.sin(angle),
        0.421 + along * 0.095 + 0.036 * random()], i * 4);
    } else {
      positions.set([Math.cos(angle) * radius * 0.28, -0.02 + 0.035 * random(),
        Math.sin(angle) * radius * 0.20], i * 3);
      flights.set([Math.cos(angle) * (0.10 + 0.65 * seed), 0.35 + 1.20 * random(),
        Math.sin(angle) * (0.10 + 0.52 * seed), 0.455 + 0.27 * random()], i * 4);
    }
    const bokeh = !ribbon && i % 6 === 0;
    const size = bokeh ? 0.046 + 0.046 * random() : 0.012 + 0.019 * random();
    grains.set([0.34 + 0.37 * random(), TAU * random(), size, bokeh ? 1 : 0], i * 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aFlight', new THREE.BufferAttribute(flights, 4));
  geometry.setAttribute('aGrain', new THREE.BufferAttribute(grains, 4));
  const cloud = new THREE.Points(geometry, material);
  cloud.name = ribbon ? 'Escaping flecks of gold ribbon' : 'Champagne motes from the open parcel';
  cloud.frustumCulled = false;
  cloud.renderOrder = 30;
  return cloud;
}

const shaftFragment = /* glsl */`
  uniform float uStrength;
  uniform float uAge;
  varying vec2 vUv;
  void main() {
    float y = vUv.y;
    float x = (vUv.x - 0.5) * 2.0;
    float drift = 0.055 * y * sin(3.2 * y + 0.8 * uAge);
    float width = 0.17 + 0.28 * y;
    float across = (x - drift) / width;
    float envelope = smoothstep(0.0, 0.07, y) * (1.0 - smoothstep(0.42, 0.99, y));
    float veil = exp(-1.75 * across * across - 2.15 * y);
    float wisp = (x - 0.044 + 0.082 * y) / (0.055 + 0.14 * y);
    float silk = exp(-1.3 * wisp * wisp - 3.8 * y);
    float foot = exp(-18.0 * x * x - 52.0 * (y - 0.075) * (y - 0.075));
    float light = envelope * (0.30 * veil + 0.095 * silk + 0.18 * foot);
    vec3 champagne = mix(vec3(1.06, 0.59, 0.27), vec3(1.43, 1.12, 0.72), exp(-3.0 * y));
    gl_FragColor = vec4(champagne, light * uStrength);
  }
`;

function makeShaft(THREE) {
  const material = new THREE.ShaderMaterial({
    name: 'Champagne light in the opened gift', uniforms: { uStrength: { value: 0 }, uAge: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`, fragmentShader: shaftFragment,
    transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
  });
  const geometry = new THREE.PlaneGeometry(2.55, 1.96);
  geometry.translate(0, 0.91, -0.04);
  const shaft = new THREE.Mesh(geometry, material);
  shaft.name = 'Feathered shaft of champagne light';
  shaft.renderOrder = 1;
  return shaft;
}

// Use the same closed silhouette that supplies the picked gift's screen-space bounds.
function measureSilhouette(model, result) {
  model.shape.updateWorldMatrix(true, false);
  const m = model.shape.matrixWorld.elements;
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
  for (const point of model.silhouette) {
    const x = m[0] * point.x + m[4] * point.y + m[8] * point.z + m[12];
    const y = m[1] * point.x + m[5] * point.y + m[9] * point.z + m[13];
    left = Math.min(left, x); right = Math.max(right, x);
    bottom = Math.min(bottom, y); top = Math.max(top, y);
  }
  result.set((left + right) * 0.5, (bottom + top) * 0.5, top - bottom);
}

export function createGiftOpening({ THREE, composer, outputPass, uniforms }) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.01, 10);
  camera.position.z = 3;
  const focus = new BackgroundFocusPass(THREE);
  const hero = new RenderPass(scene, camera);
  hero.clear = false;
  hero.clearDepth = true;
  hero.enabled = false;
  const outputIndex = composer.passes.indexOf(outputPass);
  composer.insertPass(focus, outputIndex);
  composer.insertPass(hero, outputIndex + 1);

  const stage = new THREE.Group();
  const turn = new THREE.Group();
  const mouth = new THREE.Group();
  const shaft = makeShaft(THREE);
  const particles = new THREE.ShaderMaterial({
    name: 'Champagne motes and ribbon dust', vertexShader: moteVertex, fragmentShader: moteFragment,
    uniforms: { uAge: { value: 0 }, uFade: { value: 0 }, uPixels: { value: 1 }, uDpr: { value: 1 } },
    transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
  });
  const motes = makeMotes(THREE, particles, false);
  const flecks = makeMotes(THREE, particles, true);
  mouth.add(shaft, motes);
  turn.add(flecks);
  stage.add(turn, mouth);
  scene.add(stage);

  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  const models = new Map();
  const start = { x: 0.5, y: 0.59, height: 0.05, pitch: 0, yaw: 0, tilt: 0 };
  const pose = { time: 0, opacity: 0, hover: 0, open: 0, untie: 0, warmth: 0 };
  const mouthCenter = new THREE.Vector3();
  const startBounds = new THREE.Vector3(), endBounds = new THREE.Vector3();
  let active = null;
  let activeIndex = -1;
  let aspect = 0;
  let startScale = 1;
  let yawChange = 0;
  let age = 0;
  let x = start.x;
  let y = start.y;

  function clear() {
    if (active) {
      active.root.visible = false;
      turn.remove(active.root);
    }
    active = null;
    activeIndex = -1;
    age = 0;
    pose.time = pose.opacity = pose.open = pose.untie = pose.warmth = 0;
    particles.uniforms.uFade.value = 0;
    shaft.material.uniforms.uStrength.value = 0;
    focus.uniforms.uFocus.value = 0;
    focus.enabled = hero.enabled = stage.visible = false;
    shaft.visible = motes.visible = flecks.visible = false;
  }

  function update(seconds, weight = 1, viewportAspect = focus.width / focus.height, dpr = 1) {
    if (!active) return;
    age = Math.max(0, seconds);
    weight = clamp(weight, 0, 1);
    if (viewportAspect > 0 && aspect !== viewportAspect) {
      aspect = viewportAspect;
      camera.left = -aspect * 0.5;
      camera.right = aspect * 0.5;
      camera.updateProjectionMatrix();
    }
    focus.dpr = Math.max(0.1, dpr);
    focus.uniforms.uFocus.value = smoothstep(age, 0, 0.47) * weight;
    focus.enabled = focus.uniforms.uFocus.value > 0;
    const fade = smoothstep(age, 0.82, FINISH);
    pose.time = Math.min(age, FINISH);
    pose.opacity = (1 - fade) * weight;
    pose.untie = smoothstep(age, 0.42, 0.69);
    pose.open = smoothstep(age, 0.46, 0.88);
    pose.warmth = smoothstep(age, 0.018, 0.42) * (0.97 + 0.03 * Math.cos(pose.time * 17));
    hero.enabled = stage.visible = pose.opacity > 0;
    if (!hero.enabled) {
      shaft.visible = motes.visible = flecks.visible = false;
      return;
    }

    const flight = smoothstep(age, 0, 0.425);
    const settle = Math.sin(Math.PI * smoothstep(age, 0.26, 0.55));
    const lift = Math.sin(Math.PI * flight);
    const progress = flight + 0.038 * settle;
    const tremor = Math.sin(age * 76) * Math.sin(Math.PI * smoothstep(age, 0.14, 0.44)) ** 2;
    x = lerp(start.x, 0.5, progress);
    y = lerp(start.y, 0.59, progress) - 0.025 * lift + 0.021 * fade;
    const height = Math.min(0.255, aspect * 0.49);
    const scale = lerp(startScale, height / endBounds.z, progress);
    stage.scale.setScalar(scale);
    stage.position.set((x - 0.5) * aspect - scale * lerp(startBounds.x, endBounds.x, flight) + 0.0015 * tremor,
      0.5 - y - scale * lerp(startBounds.y, endBounds.y, flight), 0);
    turn.rotation.set(lerp(start.pitch, 0.27, flight), start.yaw + yawChange * flight + 0.009 * tremor,
      lerp(start.tilt, -0.025, flight) + 0.013 * tremor);
    active.setPixelRatio(focus.dpr);
    active.pose(pose);

    // Keep the plume upright while its source follows the rotated mouth of the box.
    mouth.position.copy(mouthCenter).applyQuaternion(turn.quaternion);
    const rise = smoothstep(age, 0.465, 0.86);
    shaft.scale.y = 0.26 + 0.74 * rise;
    shaft.material.uniforms.uAge.value = age;
    shaft.material.uniforms.uStrength.value = rise * (1 - smoothstep(age, 0.87, 1.23)) * weight;
    shaft.visible = shaft.material.uniforms.uStrength.value > 0;
    motes.visible = age > 0.455;
    flecks.visible = age > 0.42;
    particles.uniforms.uAge.value = age;
    particles.uniforms.uFade.value = (1 - smoothstep(age, 0.87, FINISH)) * weight;
    particles.uniforms.uPixels.value = scale * focus.height;
    particles.uniforms.uDpr.value = focus.dpr;
  }

  function begin(index, origin) {
    clear();
    active = models.get(index);
    if (!active) {
      active = createGiftModel(THREE, uniforms, index);
      models.set(index, active);
    }
    activeIndex = index;
    start.x = origin.x;
    start.y = origin.y;
    start.height = origin.height;
    start.yaw = origin.yaw ?? 0;
    start.tilt = origin.tilt ?? 0;
    start.pitch = origin.pitch ?? 0;
    const facing = Math.atan2(Math.sin(start.yaw), Math.cos(start.yaw));
    yawChange = (facing < 0 ? -0.38 : 0.38) - facing;
    stage.position.set(0, 0, 0);
    stage.scale.setScalar(1);
    active.root.visible = true;
    turn.add(active.root);
    flecks.scale.copy(active.shape.scale);
    mouthCenter.set(0, 0.172 * active.shape.scale.y, 0);
    pose.opacity = 1;
    active.pose(pose);
    turn.rotation.set(start.pitch, start.yaw, start.tilt);
    measureSilhouette(active, startBounds);
    startScale = start.height / startBounds.z;
    turn.rotation.set(0.27, start.yaw + yawChange, -0.025);
    measureSilhouette(active, endBounds);
    update(0, 1, focus.width / focus.height, composer.renderer.getPixelRatio());
  }

  function inspect() {
    return { index: activeIndex, age, x: active ? x : null, y: active ? y : null,
      opacity: pose.opacity, open: pose.open, untie: pose.untie, warmth: pose.warmth,
      focus: focus.uniforms.uFocus.value, light: shaft.visible ? shaft.material.uniforms.uStrength.value : 0,
      moteCount: motes.visible ? MOTE_COUNT : 0, ribbonFlecks: flecks.visible ? RIBBON_FLECKS : 0,
      heroVisible: hero.enabled };
  }

  clear();
  return { begin, update, clear, inspect };
}
