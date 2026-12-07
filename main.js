import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createPrologue } from './src/prologue.js';
import { createTree } from './src/tree.js';
import { createGrounding } from './src/grounding.js';
import { SHOW } from './src/choreography.js';
import { createStarlight } from './src/starlight.js';
import { createClimax } from './src/climax.js';
import { createBalloons } from './src/balloons.js';
import { createWildlife } from './src/wildlife.js';
import { createShowMusic } from './src/show-music.js';
import { createGramophone } from './src/gramophone.js';
import { createWinterTargets } from './src/winter-targets.js';
import { formatTrack } from './src/music-strip.js';
import { createWinter } from './src/winter.js';
import { createEnvironments, ENVIRONMENTS } from './src/environments.js';
import { createFireworks } from './src/fireworks.js';
import { createOverlay } from './src/overlay.js';
import { createGifts } from './src/gifts.js';
import { createMemoryShow } from './src/memory-show.js';
import { createSecretShow } from './src/secret-show.js';
import { createShowHints } from './src/show-hints.js';
import { createDock, createPaletteToast } from './src/dock.js';
import { AURORA_PALETTES, createPalettes, PALETTE_PRESETS, TREE_PALETTES } from './src/palettes.js';

const GREETING_LINE_1 = 'Merry Christmas';
const GREETING_LINE_2 = 'Warm Winter Wishes';

const canvas = document.querySelector('#scene');
const notice = document.querySelector('#error');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.94;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 160);
const composer = new EffectComposer(renderer);
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.62, 0.57, 0.56);
const worldPass = new RenderPass(scene, camera);
composer.addPass(worldPass);
composer.addPass(bloom);
const outputPass = new OutputPass();
composer.addPass(outputPass);

const palettes = createPalettes();
const { uniforms } = palettes;
const environments = createEnvironments();
const winter = createWinter({ THREE, renderer, scene, camera, uniforms, environments, bloomThreshold: bloom.threshold });
const reflectedTree = new THREE.Group();
reflectedTree.name = 'Living tree, roots and optical starlight';
scene.add(reflectedTree);
const grounding = createGrounding(reflectedTree, uniforms);
const tree = createTree(reflectedTree, uniforms);
const gifts = createGifts({ THREE, scene, uniforms, anchors: tree.giftAnchors });
const starlight = createStarlight(reflectedTree, uniforms);
const climax = createClimax({ THREE, scene, uniforms });
const balloons = createBalloons({ THREE, scene, camera, uniforms: winter.uniforms, groundHeight: winter.groundHeight });
const wildlife = createWildlife({ THREE, scene, camera, uniforms: winter.uniforms, groundHeight: winter.groundHeight });
winter.bindReflection(reflectedTree, balloons.reflection);
const music = createShowMusic();
const gramophone = createGramophone({ THREE, scene, camera, uniforms: winter.uniforms, groundHeight: winter.groundHeight });
const fireworks = createFireworks({ THREE, scene, camera, onBurst: side => music.effect('firework', side * .68),
  getMoon: out => winter.landmark('moon', out), moonRadius: winter.landmarkRadius('moon'),
});
const root = document.querySelector('#interface');
const winterTargets = createWinterTargets({ THREE, root, canvas, camera, gramophone, wildlife,
  stag: winter.stagInteraction, musicLabel: () => formatTrack(music.state) });
const overlay = createOverlay({
  root,
  greetingLines: [GREETING_LINE_1, GREETING_LINE_2],
  palettes: { tree: palettes.tree.entry, aurora: palettes.aurora.entry },
});
// Cache the live editor footprint outside the render loop, including responsive layout changes.
const editorPanel = root.querySelector('.editor-panel');
function updateCodeBounds() {
  const screen = canvas.getBoundingClientRect();
  const box = editorPanel.getBoundingClientRect();
  if (!box.width || !box.height || !screen.width || !screen.height) return;
  winter.setCodeBounds((box.left - screen.left) / screen.width, (box.top - screen.top) / screen.height,
    (box.right - screen.left) / screen.width, (box.bottom - screen.top) / screen.height);
}
const layoutObserver = new ResizeObserver(updateCodeBounds);
layoutObserver.observe(canvas);
layoutObserver.observe(editorPanel);
updateCodeBounds();
const target = new THREE.Vector3();
const projected = new THREE.Vector3();
const greetingPosition = { x: 0.56, y: 0.86 };
const query = new URLSearchParams(window.location.search);
const qualityNames = ['high', 'medium', 'low'];
const fixedQuality = qualityNames.indexOf(query.get('quality'));
const acts = [0, SHOW.spiral, SHOW.ornaments, SHOW.ribbon, SHOW.aurora];
const orbitRadius = 26.85;
const view = { yaw: 0, pitch: 0, zoom: 0, wantYaw: 0, wantPitch: 0, wantZoom: 0 };
let prologue;
let drag = null;
let hoverPoint = null;
let nextHoverCheck = 0;
let lastTrack = -1;
let time = 0;
let paused = false;
let interfaceHidden = false;
let giftsVisible = true;
let codeVisible = true;
let contextLost = false;
let dpr = 1;
let quality = fixedQuality < 0 ? 0 : fixedQuality;
let lastFrame = 0;
let sampleStart = 0;
let frameTimes = [];
let frameMs = 0;
let lastQualityChange = -Infinity;

const paletteEntries = { tree: TREE_PALETTES, aurora: AURORA_PALETTES };
const paletteToast = createPaletteToast(root);
let nextPreset = 0;
const dock = createDock({
  root, treePalettes: TREE_PALETTES, auroraPalettes: AURORA_PALETTES, environments: ENVIRONMENTS, music,
  actions: {
    chooseTree: (index) => choosePalette('tree', index),
    chooseAurora: (index) => choosePalette('aurora', index),
    cyclePreset, chooseScene,
    toggleGifts,
    toggleCode() {
      codeVisible = !codeVisible;
      overlay.setCodeVisible(codeVisible);
      syncDock();
    },
    launchFirework: () => fireworks.launch(time),
    releaseBalloons: () => runAction('balloons'),
    music: (action, value) => { if (runAction(action, value)) hints.flash(action); },
    replay, fullReplay: () => prologue?.replayFull(), fullscreen,
  },
});

const hints = createShowHints({ root, onAction: runAction });
const secrets = createSecretShow({ THREE, scene, camera, canvas, uniforms, winter, fireworks, overlay, dock, hints });
const memory = createMemoryShow({
  THREE, stage: canvas.parentElement, interfaceRoot: root, canvas, camera, gifts, composer, outputPass, uniforms,
  onViewed: secrets.remember, onReturn: secrets.returnToTree, wasCollected: secrets.collected,
  onEnter() {
    music.effect('gift');
    clearWinterHover();
    finishSparkler();
    canvas.classList.remove('over-landmark');
    dock.close();
    hints.close();
    paletteToast.dismiss();
  },
});
let hintReady;

function applyPalette(kind, index, now) {
  const bank = palettes[kind];
  if (!bank.select(index, now)) return false;
  overlay.setPalette(kind, bank.entry);
  return true;
}

function choosePalette(kind, index) {
  const entry = paletteEntries[kind][index];
  if (!entry) return false;
  if (applyPalette(kind, index, performance.now())) syncDock();
  if (!interfaceHidden) {
    const label = kind === 'tree' ? '树色' : '极光';
    paletteToast.show(`${label} · ${entry.label}`, entry.colors.mid);
  }
  return true;
}

function chooseScene(selection) {
  const index = typeof selection === 'string' ? ENVIRONMENTS.findIndex(entry => entry.id === selection) : selection;
  if (!Number.isInteger(index) || !ENVIRONMENTS[index]) return false;
  const entry = ENVIRONMENTS[index];
  if (environments.select(index, performance.now())) {
    overlay.setScene(entry.id);
    syncDock();
  }
  if (!interfaceHidden && !memory.active) paletteToast.show(`✦ 场景 · ${entry.label}`, entry.accent);
  return true;
}

function cyclePalette(kind) {
  choosePalette(kind, (palettes[kind].index + 1) % paletteEntries[kind].length);
}

function cyclePreset() {
  const preset = PALETTE_PRESETS[nextPreset];
  nextPreset = (nextPreset + 1) % PALETTE_PRESETS.length;
  const now = performance.now();
  const treeIndex = TREE_PALETTES.findIndex(({ id }) => id === preset.tree);
  const auroraIndex = AURORA_PALETTES.findIndex(({ id }) => id === preset.aurora);
  const treeChanged = applyPalette('tree', treeIndex, now);
  const auroraChanged = applyPalette('aurora', auroraIndex, now);
  if (treeChanged || auroraChanged) syncDock();
  if (!interfaceHidden) paletteToast.show(`套装 · ${preset.label}`, palettes.tree.entry.colors.mid);
}

function toggleGifts() {
  giftsVisible = !giftsVisible;
  gifts.setVisible(giftsVisible, performance.now());
  if (!giftsVisible) {
    memory.clearPointer();
    memory.close();
  }
  syncDock();
}

function syncDock() {
  dock.sync({
    treeIndex: palettes.tree.index, auroraIndex: palettes.aurora.index, giftsVisible, codeVisible,
    sceneIndex: environments.index, fullscreen: window.christmasDesktop?.fullscreen ?? Boolean(document.fullscreenElement),
  });
}

document.addEventListener('fullscreenchange', syncDock);
window.addEventListener('christmasfullscreenchange', syncDock);
syncDock();

function resize() {
  const width = Math.max(1, canvas.clientWidth || window.innerWidth);
  const height = Math.max(1, canvas.clientHeight || window.innerHeight);
  const maximum = Math.min(window.devicePixelRatio || 1, 2);
  dpr = Math.min(maximum, [2, 1.30, 0.90][quality]);
  camera.aspect = width / height;
  camera.fov = 35 + 17 * (1 - THREE.MathUtils.smoothstep(camera.aspect, 0.48, 1.02));
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height, false);
  composer.setPixelRatio(dpr);
  composer.setSize(width, height);
  bloom.strength = [0.62, 0.59, 0.55][quality];
  prologue?.resize();
}

function positionCamera(delta) {
  const damping = 1 - Math.exp(-delta * 7.2);
  view.yaw = THREE.MathUtils.lerp(view.yaw, view.wantYaw, damping);
  view.pitch = THREE.MathUtils.lerp(view.pitch, view.wantPitch, damping);
  view.zoom = THREE.MathUtils.lerp(view.zoom, view.wantZoom, damping);
  const horizontalOffset = -3.0 * THREE.MathUtils.smoothstep(camera.aspect, 0.72, 1.50);
  const radius = orbitRadius + view.zoom;
  const yaw = view.yaw + 0.016 * Math.sin(time * 0.29);
  camera.position.set(Math.sin(yaw) * radius, 5.33 + view.pitch, Math.cos(yaw) * radius);
  target.set(horizontalOffset, 5.05, 0);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  projected.set(0, 0, 0).project(camera);
  greetingPosition.x = (projected.x + 1) * 0.5;
  greetingPosition.y = THREE.MathUtils.clamp((1 - projected.y) * 0.5 + 0.052, 0.75, 0.88);
}

function draw(delta, now = performance.now(), present = true) {
  positionCamera(delta);
  environments.update(now);
  if (palettes.tree.update(now)) overlay.setGreetingTint(`#${uniforms.uTreeGreeting.value.getHexString()}`);
  palettes.aurora.update(now);
  secrets.update(now, time, quality, dpr, memory.active);
  const atmosphere = secrets.events;
  winter.update(time, quality, dpr, codeVisible && !interfaceHidden, delta, atmosphere, now);
  grounding.update(time, quality, dpr);
  tree.update(time, quality, dpr, atmosphere.wishAge);
  gifts.update(time, quality, now);
  starlight.update(time, quality, atmosphere.starPulse);
  climax.update(time, quality, dpr);
  balloons.update(time, quality, dpr, atmosphere.clock);
  wildlife.update(time, quality, dpr, now);
  const sound = music.state;
  if (sound.index !== lastTrack) {
    if (lastTrack >= 0 && sound.index >= 0) gramophone.burst(now);
    lastTrack = sound.index;
  }
  gramophone.update({ now, active: true, playing: sound.playing, level: sound.level, progress: sound.progress, quality, dpr });
  if (hoverPoint && !drag && !memory.active && !prologue?.active && now >= nextHoverCheck) {
    nextHoverCheck = now + 40;
    updateWinterHover(hoverPoint);
  }
  winterTargets.update(!interfaceHidden && !memory.active && !prologue?.active);
  dock.syncMusic(now);
  winter.updateReflection(now, quality, dpr);
  fireworks.update(time, quality, atmosphere.clock);
  overlay.update(time, paused, greetingPosition);
  memory.update(now, dpr);
  const ready = giftsVisible && memory.canOpen();
  if (ready !== hintReady) {
    hints.setGiftReady(ready);
    hintReady = ready;
  }
  if (present) composer.render(delta);
}

function samplePerformance(now, elapsedMs) {
  if (elapsedMs <= 0 || document.hidden || time < 0.6) return;
  if (sampleStart === 0) sampleStart = now;
  frameTimes.push(elapsedMs);
  if (now - sampleStart < 1800) return;
  const ordered = frameTimes.sort((a, b) => a - b);
  frameMs = ordered[Math.floor(ordered.length * 0.70)];
  frameTimes = [];
  sampleStart = now;
  if (fixedQuality >= 0 || paused || now - lastQualityChange < 3100) return;
  if (frameMs > 21.5 && quality < 2) quality++;
  else if (frameMs < 15.0 && quality > 0 && now - lastQualityChange > 12000) quality--;
  else return;
  lastQualityChange = now;
  resize();
}

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = lastFrame ? now - lastFrame : 0;
  lastFrame = now;
  if (contextLost || document.hidden) return;
  music.update(now);
  if (!prologue.active || !prologue.tick(elapsed / 1000, now)) renderTree(elapsed / 1000, now);
}

function renderTree(seconds, now) {
  if (!paused) time += seconds;
  samplePerformance(now, seconds * 1000);
  draw(Math.min(seconds, 0.1), now);
}

function resetAnimalGestures() {
  wildlife.resetInteractions();
  winter.stagInteraction?.resetInteractions();
}

function replay() {
  clearWinterHover();
  resetAnimalGestures();
  memory.clearPointer();
  memory.close();
  time = 0;
  paused = false;
  fireworks.reset();
  balloons.reset();
  secrets.replay();
  lastFrame = 0;
  overlay.update(time, paused, greetingPosition);
}

function fullscreen() {
  if (window.christmasDesktop) window.christmasDesktop.toggleFullscreen();
  else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
}

function shortcutCode({ code, key }) {
  if (code && code !== 'Unidentified') return code;
  if (key === ' ' || key === 'Spacebar') return 'Space';
  if (key === 'Enter') return 'Enter';
  if (key === 'Escape' || key === 'Esc') return 'Escape';
  if (key === 'ArrowLeft' || key === 'ArrowRight') return key;
  if (key === '-' || key === '_') return 'Minus';
  if (key === '=' || key === '+') return 'Equal';
  if (/^[a-z]$/i.test(key)) return `Key${key.toUpperCase()}`;
  if (/^[1-5]$/.test(key)) return `Digit${key}`;
  const shiftedDigit = key?.length === 1 ? '!@#$%'.indexOf(key) + 1 : 0;
  return shiftedDigit ? `Digit${shiftedDigit}` : '';
}

const keyActions = {
  KeyT: 'tree', KeyA: 'aurora', KeyP: 'preset', KeyG: 'gifts', KeyF: 'firework', KeyB: 'balloons',
  KeyR: 'replay', KeyH: 'interface', KeyS: 'scene', KeyM: 'music-mute', KeyN: 'music-next',
  Minus: 'volume-down', NumpadSubtract: 'volume-down', Equal: 'volume-up', NumpadAdd: 'volume-up',
  Space: 'pause', Escape: 'escape',
};

function runAction(action, value) {
  if (prologue?.active) return false;
  switch (action) {
    case 'scene': return chooseScene((environments.index + 1) % ENVIRONMENTS.length);
    case 'tree': cyclePalette('tree'); break;
    case 'aurora': cyclePalette('aurora'); break;
    case 'tree-select': return choosePalette('tree', value);
    case 'aurora-select': return choosePalette('aurora', value);
    case 'preset': cyclePreset(); break;
    case 'gifts': toggleGifts(); break;
    case 'firework': fireworks.launch(time); break;
    case 'balloons': balloons.release(secrets.events.clock); break;
    case 'music-toggle': return music.toggle();
    case 'music-mute': return music.toggleMute();
    case 'music-volume': return dock.focusVolume();
    case 'volume-down': return music.stepVolume(-.05);
    case 'volume-up': return music.stepVolume(.05);
    case 'music-next':
    case 'music-previous':
    case 'music-select': {
      const changed = action === 'music-next' ? music.next()
        : action === 'music-previous' ? music.previous() : music.select(value);
      if (changed) {
        const now = performance.now();
        gramophone.burst(now);
        lastTrack = music.state.index;
        if (!interfaceHidden && !memory.active) paletteToast.show(formatTrack(music.state), '#e8c295');
      }
      return changed;
    }
    case 'replay': replay(); break;
    case 'pause': paused = !paused; break;
    case 'interface':
      interfaceHidden = !interfaceHidden;
      overlay.setHidden(interfaceHidden);
      if (interfaceHidden) {
        clearWinterHover();
        hints.close();
        dock.close();
        paletteToast.dismiss();
        memory.clearPointer();
      }
      break;
    case 'fullscreen': fullscreen(); break;
    case 'escape':
      if (memory.close()) break;
      if (window.christmasDesktop?.exitShow) window.christmasDesktop.exitShow();
      else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      break;
    case 'memory': return memory.openNext();
    case 'encore': return secrets.encore();
    case 'sparkler':
      secrets.previewSparkler();
      if (!interfaceHidden) paletteToast.show('按住 Shift，在夜空轻轻划过', '#e6c49c');
      break;
    default: return false;
  }
  return true;
}

function unlockMusic(event) {
  if (event.isTrusted && !event.repeat) music.unlock();
}
window.addEventListener('pointerdown', unlockMusic, { capture: true, passive: true });
window.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') unlockMusic(event); }, { capture: true, passive: true });
window.addEventListener('keydown', unlockMusic, true);
window.addEventListener('click', unlockMusic, true);

window.addEventListener('christmasdesktopescape', event => {
  if (prologue?.active) { music.unlock(); event.preventDefault(); prologue.skip(); return; }
  if (memory.close()) event.preventDefault();
});
window.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  const target = event.target;
  if (target?.isContentEditable || target?.closest?.('input:not([type="range"]), textarea, select, [role="textbox"]')) return;
  const code = shortcutCode(event);
  if (prologue?.key(event, code)) { event.preventDefault(); return; }
  if (!prologue || prologue.active) return;
  if (secrets.type(event.key)) {
    event.preventDefault();
    return;
  }
  if (code === 'Space' && target?.closest?.('button')) return;
  if (memory.active && (code === 'ArrowLeft' || code === 'ArrowRight')) {
    memory.step(code === 'ArrowLeft' ? -1 : 1);
    event.preventDefault();
    return;
  }
  const digit = /^Digit([1-5])$/.exec(code);
  const action = digit ? (event.shiftKey ? 'aurora-select' : 'tree-select') : keyActions[code];
  if (action && runAction(action, digit ? Number(digit[1]) - 1 : undefined)) {
    hints.flash(action === 'volume-down' || action === 'volume-up' ? 'music-volume' : action);
    event.preventDefault();
  }
});

const clickSlop = 6;
function clearWinterHover() {
  hoverPoint = null;
  winterTargets.setHover(null);
}

function updateWinterHover(point) {
  const gift = memory.pickAt(point);
  const landmark = gift < 0 && Boolean(secrets.pick(point));
  canvas.classList.toggle('over-landmark', landmark);
  winterTargets.setHover(gift < 0 && !landmark ? winterTargets.pick(point) : null);
}

function activateWinterTarget(hit, event, button) {
  const action = hit.kind === 'gramophone' ? (button === 2 ? 'music-toggle' : 'music-next') : '';
  if (action) {
    if (runAction(action)) hints.flash(action);
  } else if (hit.actor.react(hit.id, performance.now())) {
    const box = canvas.getBoundingClientRect();
    const pan = ((event.clientX - box.left) / box.width * 2 - 1) * .68;
    music.effect(hit.kind, pan);
  }
}
function finishSparkler() {
  if (canvas.classList.contains('casting-sparks')) {
    secrets.endSpark();
    canvas.classList.remove('casting-sparks');
  }
}
function castSpark(event) {
  clearWinterHover();
  memory.clearPointer();
  canvas.classList.remove('over-landmark', 'dragging');
  canvas.classList.add('casting-sparks');
  secrets.spark(event);
}
window.addEventListener('keyup', event => { if (event.key === 'Shift') finishSparkler(); });
window.addEventListener('blur', () => { clearWinterHover(); finishSparkler(); });

canvas.addEventListener('pointerdown', event => {
  if (prologue?.active || memory.active || (event.button !== 0 && event.button !== 2)) return;
  if (drag) {
    if (drag.id !== event.pointerId) drag.moved = true;
    return;
  }
  const right = event.button === 2;
  const spark = !right && event.shiftKey && event.pointerType !== 'touch';
  const gift = spark ? -1 : memory.pickAt(event);
  const landmark = gift < 0 && !spark ? secrets.pick(event) : '';
  const performer = gift < 0 && !landmark && !spark ? winterTargets.pick(event, right) : null;
  if (right && !performer) return;
  drag = {
    id: event.pointerId, button: event.button, startX: event.clientX, startY: event.clientY,
    x: event.clientX, y: event.clientY, moved: false, gift, spark, landmark, performer,
  };
  if (spark) castSpark(event);
  if (event.isTrusted) canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', event => {
  if (prologue?.active || memory.active || (drag && drag.id !== event.pointerId)) return;
  if (event.shiftKey && event.pointerType !== 'touch' && drag?.button !== 2) {
    if (drag) drag.spark = true;
    castSpark(event);
    return;
  }
  finishSparkler();
  if (!drag) {
    memory.track(event);
    if (event.pointerType === 'touch') clearWinterHover();
    else {
      hoverPoint = { clientX: event.clientX, clientY: event.clientY };
      updateWinterHover(hoverPoint);
    }
    return;
  }
  if (drag.spark) return;
  if (!drag.moved) {
    const beyondClick = point => Math.hypot(point.clientX - drag.startX, point.clientY - drag.startY) >= clickSlop;
    if (!beyondClick(event) && !event.getCoalescedEvents?.().some(beyondClick)) return;
    drag.moved = true;
  }
  clearWinterHover();
  if (drag.button === 2) return;
  memory.clearPointer();
  canvas.classList.remove('over-landmark');
  canvas.classList.add('dragging');
  const clamp = THREE.MathUtils.clamp;
  view.wantYaw = clamp(view.wantYaw + (event.clientX - drag.x) * 0.0027, -0.33, 0.33);
  view.wantPitch = clamp(view.wantPitch + (event.clientY - drag.y) * 0.012, -1.55, 1.55);
  drag.x = event.clientX;
  drag.y = event.clientY;
});
function releasePointer(event) {
  if (drag?.id !== event.pointerId) return;
  const gesture = drag;
  drag = null;
  canvas.classList.remove('dragging');
  if (gesture.spark) { finishSparkler(); return; }
  if (gesture.moved) {
    if (gesture.button === 0) {
      view.wantYaw *= 0.83;
      view.wantPitch *= 0.79;
    }
  } else if (event.type === 'pointerup' &&
      Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) < clickSlop) {
    if (gesture.gift >= 0 && memory.pickAt(event) === gesture.gift) memory.open(gesture.gift);
    else if (gesture.landmark && secrets.pick(event) === gesture.landmark) secrets.trigger(gesture.landmark);
    else if (gesture.performer && memory.pickAt(event) < 0 && !secrets.pick(event)) {
      const hit = winterTargets.pick(event, gesture.button === 2);
      if (hit?.id === gesture.performer.id) activateWinterTarget(hit, event, gesture.button);
    }
  }
  if (event.type === 'pointerup') memory.track(event);
  else memory.clearPointer();
}
canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);
canvas.addEventListener('lostpointercapture', releasePointer);
canvas.addEventListener('contextmenu', event => {
  if (!prologue?.active && !memory.active && (drag?.button === 2 || winterTargets.pick(event, true))) event.preventDefault();
});
canvas.addEventListener('pointerleave', () => {
  clearWinterHover();
  memory.clearPointer();
  canvas.classList.remove('over-landmark');
  finishSparkler();
});
canvas.addEventListener('wheel', event => {
  event.preventDefault();
  if (prologue?.active || memory.active) return;
  const movement = event.deltaY * (event.deltaMode === 1 ? 17 : 1);
  view.wantZoom = THREE.MathUtils.clamp(view.wantZoom + movement * 0.0065, -2.5, 4.6);
}, { passive: false });
canvas.addEventListener('dblclick', event => {
  if (!prologue?.active && !memory.active && !event.shiftKey && memory.pickAt(event) < 0 && !secrets.pick(event) && !winterTargets.pick(event)) fullscreen();
});
window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  clearWinterHover();
  finishSparkler();
  secrets.resetClock();
  lastFrame = 0;
  frameTimes = [];
  sampleStart = 0;
});
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  contextLost = true;
  notice.textContent = '图形设备连接中断，正在等待恢复。';
  notice.hidden = false;
});
canvas.addEventListener('webglcontextrestored', () => {
  lastFrame = 0;
  contextLost = false;
  notice.hidden = true;
  resize();
});

resize();
positionCamera(0);
// Upload the short-lived effects and both mirrors before exposing the opening screen.
climax.update(SHOW.star + .48, quality, dpr);
balloons.update(SHOW.star + 5.4, quality, dpr, 0);
wildlife.update(23.2, quality, dpr);
fireworks.update(SHOW.star + .68, quality, 0);
gramophone.update({ now: performance.now(), active: true, playing: false, level: 0, progress: 0, quality, dpr });
renderer.compile(scene, camera);
winter.prewarm(quality, dpr);
fireworks.reset();
balloons.reset();
draw(0, performance.now(), false);
await document.fonts.load('32px "Great Vibes"').catch(() => []);
prologue = createPrologue({ renderer, composer, bloom, worldPass, world: scene, worldCamera: camera,
  stageElement: canvas.parentElement, interfaceRoot: root, renderTree,
  galleryActive: () => memory.active,
  closeGallery() {
    music.leave();
    clearWinterHover();
    memory.clearPointer(); memory.close(); hints.close(); dock.close(); paletteToast.dismiss();
    finishSparkler();
    if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
    drag = null; canvas.classList.remove('dragging', 'over-landmark');
  },
  prepareWorld(now) {
    replay();
    view.yaw = view.wantYaw = view.pitch = view.wantPitch = view.zoom = view.wantZoom = 0;
    // The landing plate and the live world must agree even if full replay
    // started during a scene or palette crossfade.
    environments.update(Infinity);
    if (palettes.tree.update(Infinity)) overlay.setGreetingTint(`#${uniforms.uTreeGreeting.value.getHexString()}`);
    palettes.aurora.update(Infinity);
    secrets.resetClock(); draw(0, now, false);
  },
  ignite(now) {
    time = 0; paused = false; lastFrame = now;
    frameTimes = []; sampleStart = 0; secrets.resetClock();
    music.enter();
  },
  restoreInterface() { overlay.setHidden(interfaceHidden); syncDock(); updateCodeBounds(); },
});
prologue.start();
requestAnimationFrame(frame);

if (query.get('inspect') === '1') {
  window.christmasShow = {
    scene: chooseScene,
    seek(seconds) {
      if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('Expected a non-negative time');
      prologue.enterMain();
      resetAnimalGestures();
      clearWinterHover();
      if (seconds < time) {
        fireworks.reset();
        balloons.reset();
      }
      time = seconds;
      paused = true;
      draw(0);
    },
    status() {
      const instrument = gramophone.inspect();
      const [x, y, z] = instrument.position;
      projected.set(x, y + .31 * instrument.scale, z + .38 * instrument.scale).project(camera);
      instrument.screen = [(1 + projected.x) / 2, (1 - projected.y) / 2];
      return {
        prologue: prologue.inspect(), time, act: acts.reduce((act, start) => act + Number(time >= start), 0), paused, interfaceHidden,
        contextLost, quality: qualityNames[quality], dpr, frameMs, particles: tree.count(),
        branches: tree.branchCount, roots: grounding.rootCount, environment: environments.inspect(), winter: winter.inspect(),
        giftsVisible, codeVisible, branchGifts: gifts.branchCount, groundGifts: gifts.groundCount,
        giftOpacity: gifts.visibility?.(), memory: memory.status(), secrets: secrets.status(),
        climax: climax.inspect(), balloons: balloons.inspect(), wildlife: wildlife.inspect(),
        music: music.inspect(), gramophone: instrument, hoveredPerformer: winterTargets.hovered,
        theme: {
          tree: palettes.tree.entry.id, treeProgress: palettes.tree.progress,
          treeMid: `#${uniforms.uTreeMid.value.getHexString()}`,
          aurora: palettes.aurora.entry.id, auroraProgress: palettes.aurora.progress,
          auroraBase: `#${uniforms.uAuroraBase.value.getHexString()}`,
        },
        geometries: renderer.info.memory.geometries,
        webgl2: renderer.getContext() instanceof WebGL2RenderingContext,
        programs: renderer.info.programs.length, manualFireworks: fireworks.manualActive(),
        camera: { yaw: view.yaw, pitch: view.pitch, distance: orbitRadius + view.zoom },
      };
    },
  };
}
