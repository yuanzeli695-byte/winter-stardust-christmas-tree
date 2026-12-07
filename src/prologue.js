import * as THREE from 'three';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { createIntroCover } from './intro-cover.js';
import { createIntroBouquet } from './intro-petals.js';
import { createIntroLetter } from './intro-letter.js';
import { createIntroLanding } from './intro-landing.js';
import { CARDS_DURATION, COVER_DISSOLVE, HEART, LANDING, LETTER, cinematic, progress, reached } from './intro-timing.js';

// Customize the opening letter here. The letter also accepts Chinese text.
export const INTRO_TITLE = 'A Winter of Starlight';
export const INTRO_BUTTON_TEXT = '♥ Tap to open';
export const INTRO_BLESSINGS = ['Winter wishes', 'Warmest winter', 'Shine bright', 'Make a wish',
  'Peace and joy', 'Starlight', 'Happy holidays', 'All the best'];
export const INTRO_LETTER_LINES = ['Happy holidays,', 'may the quiet snow', 'and the glow of stars',
  'bring you a little peace', 'and a bright new year.'];

const duration = [0, Infinity, COVER_DISSOLVE + HEART.end, CARDS_DURATION, LETTER.end, LANDING.end];
const impact = LANDING.impact;
const timeline = Object.freeze({ dissolveEnd: COVER_DISSOLVE, heartEnd: duration[2],
  cardsEnd: duration[2] + duration[3], letterEnd: duration[2] + duration[3] + duration[4],
  impact: duration[2] + duration[3] + duration[4] + impact,
  end: duration[2] + duration[3] + duration[4] + duration[5] });
const LETTER_BLOOM_STRENGTH = .18;
const ease = THREE.MathUtils.smootherstep;
const origin = new THREE.Vector3(0, 5.8, 25.5);
const straight = new THREE.Quaternion();

// Composite the real linear-HDR winter plate BEFORE the shared bloom/output passes.
// Using an owned triangle avoids touching the postprocessor's shared fullscreen geometry.
function makeWinterPlate() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const uniforms = { uWinter: { value: null }, uAmount: { value: 0 } };
  const material = new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, depthTest: false,
    toneMapped: false, vertexShader: `varying vec2 st;
      void main(){st=.5+.5*position.xy; gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `uniform sampler2D uWinter; uniform float uAmount; varying vec2 st;
      void main(){gl_FragColor=vec4(texture2D(uWinter,st).rgb,uAmount);}`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Winter horizon dissolve'; mesh.renderOrder = 10000; mesh.frustumCulled = false; mesh.visible = false;
  return { mesh, uniforms, dispose() { geometry.dispose(); material.dispose(); } };
}

export function createPrologue({ renderer, composer, bloom, worldPass, world, worldCamera, stageElement, interfaceRoot,
  prepareWorld, ignite, renderTree, closeGallery, galleryActive, restoreInterface }) {
  const bufferSize = new THREE.Vector2();
  let run = null, state = 'MAIN_TREE', mode = '', act = 0, age = 0, clock = 0;
  let fadeAge = 0, skipFrom = 0, startedTree = false, prepared = false, fastLanding = 1;
  let veil = null, generations = 0, released = 0;
  let openingClock = null, contact = null;
  let bloomMix = 0, transitionBloomMix = 0;

  function showInterface(visible) {
    stageElement.dataset.performance = visible ? 'main' : 'intro';
    interfaceRoot.inert = !visible || galleryActive();
  }

  function resize() {
    if (!run) return;
    const aspect = worldCamera.aspect;
    run.camera.aspect = aspect;
    run.camera.updateProjectionMatrix();
    // Keep the fly-through depth in lens space while fitting the paper width on phones.
    const fit = Math.min(1, aspect / .90);
    run.stage.scale.set(fit, fit, 1);
    run.stage.updateWorldMatrix(true, true);
    run.cover.resize();
    run.petals.resize(aspect, 24 * Math.tan(THREE.MathUtils.degToRad(19)) * aspect / run.stage.scale.x);
    if (run.target && !startedTree) {
      run.needsPlate = true;
      prepared = false;
    }
  }

  function mount() {
    const scene = new THREE.Scene(), foreground = new THREE.Scene(), stage = new THREE.Group();
    stage.name = 'Letter stage'; stage.position.set(0, 5.8, 13.5); scene.add(stage);
    const camera = new THREE.PerspectiveCamera(38, worldCamera.aspect, .1, 160);
    camera.position.copy(origin); camera.updateMatrixWorld();
    const host = document.createElement('div'); host.id = 'intro-ui';
    stageElement.append(host);
    const overlayPass = new RenderPass(foreground, camera);
    overlayPass.clear = false; overlayPass.clearDepth = true; overlayPass.enabled = false;
    composer.insertPass(overlayPass, composer.passes.indexOf(worldPass) + 1);
    const plate = makeWinterPlate(); scene.add(plate.mesh);
    run = { scene, foreground, stage, camera, host, overlayPass, plate, target: null, needsPlate: true,
      cover: createIntroCover({ THREE, scene, stage, host, title: INTRO_TITLE, buttonText: INTRO_BUTTON_TEXT,
        onOpen: open, onSkip: skip, onContinue: proceed }),
      petals: createIntroBouquet({ THREE, stage, blessings: INTRO_BLESSINGS }),
      letter: createIntroLetter({ THREE, stage, lines: INTRO_LETTER_LINES }),
      landing: createIntroLanding({ THREE, scene: foreground, stage, rootPosition: new THREE.Vector3(0, 0.035, 0) }),
    };
    generations++; state = 'PROLOGUE'; mode = ''; act = 1; age = clock = 0;
    fadeAge = skipFrom = 0; prepared = startedTree = false; fastLanding = 1;
    openingClock = contact = null;
    bloomMix = transitionBloomMix = 0;
    worldPass.scene = scene; worldPass.camera = camera;
    showInterface(false); resize();
    captureWinter(performance.now());
    run.plate.mesh.visible = true;
    prewarmArt();
    run.plate.mesh.visible = false;
    updateArt();
  }

  function prewarmArt() {
    // Draw each material once behind the opening screen. compile() alone does
    // not upload the canvas textures or initialize the first framebuffer draw.
    const previous = renderer.getRenderTarget();
    const warmup = new THREE.WebGLRenderTarget(96, 64, { type: THREE.HalfFloatType });
    try {
      renderer.setRenderTarget(warmup);
      run.petals.update(2, HEART.assembly, 0);
      renderer.render(run.scene, run.camera);
      run.petals.update(3, 1.8, 0);
      renderer.render(run.scene, run.camera);
      run.petals.update(1, 0, 0);
      for (const moment of [.86, 1.12, 2.48, 4.9]) {
        run.letter.update(4, moment, 0);
        renderer.render(run.scene, run.camera);
      }
      run.letter.update(5, .28, 0);
      renderer.render(run.scene, run.camera);
      run.landing.update(5, 1.62, 0);
      renderer.render(run.foreground, run.camera);
    } finally {
      renderer.setRenderTarget(previous);
      warmup.dispose();
    }
  }

  function release() {
    if (!run) return;
    worldPass.scene = world; worldPass.camera = worldCamera;
    composer.removePass(run.overlayPass);
    for (const part of [run.cover, run.petals, run.letter, run.landing, run.plate]) part.dispose();
    run.target?.dispose(); run.host.remove(); run.foreground.clear(); run.scene.clear(); run = null; released++;
  }

  function prepare(now) {
    if (prepared) return;
    prepareWorld(now); prepared = true;
  }

  function captureWinter(now) {
    prepare(now);
    renderer.getDrawingBufferSize(bufferSize);
    if (!run.target) {
      run.target = new THREE.WebGLRenderTarget(bufferSize.x, bufferSize.y, { type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
      run.target.texture.name = 'Prologue winter horizon';
    }
    run.target.setSize(bufferSize.x, bufferSize.y);
    const previous = renderer.getRenderTarget();
    try { renderer.setRenderTarget(run.target); renderer.render(world, worldCamera); }
    finally { renderer.setRenderTarget(previous); }
    run.plate.uniforms.uWinter.value = run.target.texture; run.needsPlate = false;
  }

  function blendWinter(amount, now) {
    if (run.needsPlate) captureWinter(now);
    run.plate.mesh.visible = amount > 0;
    run.plate.uniforms.uAmount.value = amount;
  }

  function updateArt() {
    run.host.dataset.act = String(act);
    run.cover.update(act, age, clock);
    const heartAge = act === 2 ? age - COVER_DISSOLVE : age;
    run.petals.update(act, heartAge, clock);
    run.letter.update(act, age, clock); run.landing.update(act, age, clock, run.letterPose);
  }

  function renderIntro(seconds, dim) {
    const originalStrength = bloom.strength;
    bloomMix = dim;
    bloom.strength = THREE.MathUtils.lerp(originalStrength, LETTER_BLOOM_STRENGTH, dim);
    try { composer.render(seconds); }
    finally { bloom.strength = originalStrength; }
  }

  function enterLanding(carry = 0) {
    transitionBloomMix = bloomMix;
    run.letterPose = run.letter.handoff();
    state = 'TRANSITION'; mode = 'landing'; act = 5; age = carry;
    run.overlayPass.enabled = true;
  }

  function open() {
    if (state !== 'PROLOGUE' || act !== 1) return;
    openingClock = clock;
    act = 2; age = 0; updateArt();
  }

  function proceed() {
    if (state !== 'PROLOGUE' || act !== 4) return;
    enterLanding();
    updateArt();
  }

  function lightTree(now) {
    if (startedTree) return;
    prepare(now); startedTree = true;
    worldPass.scene = world; worldPass.camera = worldCamera;
    showInterface(true); restoreInterface(); ignite(now);
  }

  function finish(now) {
    lightTree(now); release(); state = 'MAIN_TREE'; mode = ''; act = 0; age = 0;
    veil?.remove(); veil = null;
  }

  function skip() {
    if (state === 'MAIN_TREE') return;
    if (mode === 'return') {
      // Let the normal gallery close finish before rebuilding the cover or entering the tree.
      veil.dataset.skip = 'true'; return;
    }
    if (mode === 'landing') { fastLanding = Math.max(1, (duration[5] - age) / .28); return; }
    if (mode === 'skip') return;
    mode = 'skip'; state = 'TRANSITION'; fadeAge = 0; skipFrom = run.plate.uniforms.uAmount.value;
    transitionBloomMix = bloomMix;
    run.host.inert = true;
  }

  function replayFull() {
    if (mode === 'return') return;
    closeGallery();
    state = 'TRANSITION'; mode = 'return'; fadeAge = 0;
    if (run) run.host.inert = true;
    interfaceRoot.inert = true;
    veil?.remove(); veil = document.createElement('div'); veil.className = 'intro-return-veil';
    veil.setAttribute('aria-hidden','true'); stageElement.append(veil);
  }

  function tick(seconds, now) {
    if (state === 'MAIN_TREE') return false;
    if (mode === 'return') {
      fadeAge += seconds;
      veil.style.opacity = String(ease(fadeAge, 0, .42));
      if (!run || startedTree) renderTree(seconds, now);
      else renderIntro(seconds, bloomMix);
      if (fadeAge >= .42 && !galleryActive()) {
        const skipRequested = veil.dataset.skip === 'true';
        release(); mount();
        veil.classList.add('intro-return-reveal'); veil.style.opacity = '0';
        if (skipRequested) skip();
      }
      return true;
    }
    if (veil && mode !== 'return' && clock > .48) { veil.remove(); veil = null; }
    if (mode === 'skip') {
      clock += seconds; fadeAge += seconds;
      const blend = ease(fadeAge, 0, .38);
      run.host.style.opacity = String(1 - blend);
      blendWinter(THREE.MathUtils.lerp(skipFrom, 1, blend), now);
      if (blend === 1) { finish(now); renderTree(0, now); }
      else renderIntro(seconds, transitionBloomMix * (1 - blend));
      return true;
    }
    if (act === 1 && run.needsPlate) captureWinter(now);
    clock += seconds; age += seconds * fastLanding;
    while (act >= 2 && act < 5 && reached(age, duration[act])) {
      const carry = Math.max(0, age - duration[act]);
      if (act === 4) {
        // Capture the settled sheet even if a frame crosses into landing.
        run.letter.update(4, LETTER.end, clock - carry);
        enterLanding(carry);
      } else { act++; age = carry; }
    }
    if (mode === 'landing') {
      prepare(now);
      const travel = cinematic(progress(LANDING.launch, impact, age));
      run.camera.position.lerpVectors(origin, worldCamera.position, travel);
      run.camera.quaternion.slerpQuaternions(straight, worldCamera.quaternion, travel);
      run.camera.fov = THREE.MathUtils.lerp(38, worldCamera.fov, travel);
      run.camera.updateProjectionMatrix(); run.camera.updateMatrixWorld();
      if (!startedTree) blendWinter(ease(age, LANDING.launch, impact), now);
      run.host.style.opacity = String(1 - cinematic(progress(1.78, impact, age)));
      if (reached(age, impact)) age = Math.max(age, impact);
      updateArt();
      if (reached(age, impact)) {
        const running = startedTree ? seconds : Math.min(seconds, (age - impact) / fastLanding);
        if (!startedTree) contact = { clock: clock - running, now };
        lightTree(now);
        if (reached(age, duration[5])) finish(now);
        renderTree(running, now);
        return true;
      }
    } else updateArt();
    const dim = act === 4 ? ease(age, 0, .48)
      : mode === 'landing' ? transitionBloomMix * (1 - ease(age, 0, LANDING.launch)) : 0;
    renderIntro(seconds, dim);
    return true;
  }

  function key(event, code) {
    if (event.repeat) return state !== 'MAIN_TREE';
    if (code === 'KeyR' && event.shiftKey) { replayFull(); return true; }
    if (state === 'MAIN_TREE') return false;
    if (code === 'Escape') { skip(); return true; }
    if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') {
      if (event.target?.closest?.('[data-intro-skip]')) skip();
      else if (act === 1 && state === 'PROLOGUE') run.host.querySelector('[data-intro-open]')?.click();
      else proceed();
      return true;
    }
    return false;
  }

  return { start: mount, tick, resize, key, skip, replayFull,
    get active() { return state !== 'MAIN_TREE'; },
    enterMain(now = performance.now()) { if (state !== 'MAIN_TREE') finish(now); },
    inspect() { return { state, mode, act, age, clock, generations, released, resident: Boolean(run),
      impactAge: impact, treeIgnited: startedTree, plate: run?.plate.uniforms.uAmount.value ?? 0,
      elapsed: openingClock === null ? null : clock - openingClock, timeline,
      stage: mode === 'return' || mode === 'skip' ? mode
        : ['tree', 'cover', reached(age, COVER_DISSOLVE) ? 'heart' : 'dissolve', 'cards', 'letter', 'landing'][act],
      stageAge: mode === 'return' || mode === 'skip' ? fadeAge
        : act === 2 && reached(age, COVER_DISSOLVE) ? Math.max(0, age - COVER_DISSOLVE) : age,
      contact: contact && { ...contact },
      bloomStrength: run && !startedTree ? THREE.MathUtils.lerp(bloom.strength, LETTER_BLOOM_STRENGTH, bloomMix) : bloom.strength,
      mainBloomStrength: bloom.strength,
      cover: run?.cover.inspect(), bouquet: run?.petals.inspect(), letter: run?.letter.inspect(), landing: run?.landing.inspect() }; },
  };
}
