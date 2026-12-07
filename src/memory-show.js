import { createGiftOpening } from './gift-opening.js';
import { createMemoryFrame } from './memory-frame.js';
import { createMemoryEntries } from './memories.js';

const OPEN_SECONDS = 1.25;
const CLOSE_MS = 380;

export function createMemoryShow({ THREE, stage, interfaceRoot, canvas, camera, gifts, composer, outputPass, uniforms, onEnter, onViewed, onReturn, wasCollected }) {
  const hero = createGiftOpening({ THREE, composer, outputPass, uniforms });
  const frame = createMemoryFrame({ root: stage, onClose: close, onStep: step });
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const sample = new THREE.Vector2();
  const opened = new Set();
  const tooltip = document.createElement('div');
  tooltip.className = 'gift-hover-label';
  tooltip.setAttribute('role', 'tooltip');
  tooltip.dataset.visible = 'false';
  interfaceRoot.append(tooltip);

  let entries = createMemoryEntries();
  const allSlots = entries.map((_, index) => index);
  let photoSlots = [];
  let session = null;
  let tracking = false;
  let hovered = -1;

  async function loadPhotos() {
    let manifest;
    try {
      const response = await fetch('./api/photos', { cache: 'no-store' });
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return;
      manifest = await response.json();
    } catch {
      // A static/offline preview can still display all eight generated winter cards.
      return;
    }
    if (!Array.isArray(manifest?.photos) || !manifest.photos.length) return;
    entries = createMemoryEntries(manifest.photos);
    photoSlots = allSlots.filter(index => !entries[index].placeholder);
    if (session && session.closingAt === null) {
      frame.change(entries[session.index], session.index, 0);
      syncNavigation();
    }
  }
  loadPhotos();

  function syncNavigation() {
    frame.setCanStep(photoSlots.length !== 1 || session.index !== photoSlots[0]);
  }

  function hit(point) {
    ray.setFromCamera(point, camera);
    return gifts.pick(ray);
  }

  function coordinates(event, out) {
    const rect = canvas.getBoundingClientRect();
    out.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    return Math.abs(out.x) <= 1 && Math.abs(out.y) <= 1;
  }

  function pickAt(event) {
    return !session && coordinates(event, sample) ? hit(sample) : -1;
  }

  function track(event) {
    tracking = !session && event.pointerType !== 'touch' && coordinates(event, pointer);
  }

  function setHovered(index) {
    if (hovered === index) return;
    hovered = index;
    gifts.setHovered(index);
    canvas.classList.toggle('over-gift', index >= 0);
    tooltip.dataset.visible = String(index >= 0);
    if (index < 0) return;
    const lit = index < 6 ? wasCollected(index) : opened.has(index);
    tooltip.dataset.lit = String(lit);
    tooltip.textContent = `✦ ${lit ? '已点亮' : '拆开冬日礼盒'} · ${String(index + 1).padStart(2, '0')}`;
  }

  function clearPointer() {
    tracking = false;
    setHovered(-1);
  }

  function open(index) {
    if (session || !gifts.isAvailable(index)) return false;
    const origin = gifts.screenPose(index, camera);
    clearPointer();
    onEnter();
    hero.begin(index, origin);
    frame.begin(entries[index], index);
    gifts.setFeatured(index);
    stage.classList.add('has-memory');
    interfaceRoot.inert = true;
    session = { index, source: index, counted: false, started: performance.now(), closingAt: null };
    syncNavigation();
    return true;
  }

  function nextAvailable() {
    const available = entries.findIndex((_, i) => !(i < 6 ? wasCollected(i) : opened.has(i)) && gifts.isAvailable(i));
    return available >= 0 ? available : entries.findIndex((_, i) => gifts.isAvailable(i));
  }

  function recordViewing(now) {
    if (session.counted || session.closingAt !== null || age(now) < OPEN_SECONDS || session.index !== session.source) return;
    const { shownIndex, image } = frame.element.dataset;
    if (Number(shownIndex) !== session.source || (image !== 'ready' && image !== 'fallback')) return;
    session.counted = true;
    opened.add(session.source);
    onViewed(session.source);
  }

  function close() {
    if (!session) return false;
    if (session.closingAt === null) {
      const now = performance.now();
      recordViewing(now);
      session.closingAt = now;
      stage.classList.add('memory-returning');
      gifts.setFeatured(-1);
    }
    return true;
  }

  function step(direction) {
    if (!session || session.closingAt !== null || performance.now() - session.started < OPEN_SECONDS * 1000) return;
    recordViewing(performance.now());
    const pages = photoSlots.length ? photoSlots : allSlots;
    const current = pages.indexOf(session.index);
    const start = current < 0 && direction < 0 ? 0 : current;
    const next = pages[(start + direction + pages.length) % pages.length];
    if (session.index === next) return;
    session.index = next;
    frame.change(entries[next], next, direction);
    opened.add(next);
    syncNavigation();
  }

  function age(now) {
    return Math.max(0, ((session.closingAt ?? now) - session.started) / 1000);
  }

  function update(now, dpr) {
    if (!session) {
      if (!tracking) return;
      setHovered(hit(pointer));
      if (hovered >= 0 && !interfaceRoot.hidden) {
        const { x, y, height } = gifts.screenPose(hovered, camera);
        tooltip.style.left = `${THREE.MathUtils.clamp(x * canvas.clientWidth, 76, canvas.clientWidth - 76)}px`;
        tooltip.style.top = `${Math.max(33, (y - height / 2) * canvas.clientHeight - 7)}px`;
      }
      return;
    }
    const elapsed = age(now);
    const weight = session.closingAt === null ? 1 : 1 - THREE.MathUtils.smoothstep(now - session.closingAt, 0, CLOSE_MS);
    if (weight <= 0) {
      hero.clear();
      stage.classList.remove('has-memory', 'memory-returning');
      interfaceRoot.inert = false;
      frame.end();
      session = null;
      onReturn();
      return;
    }
    if (elapsed >= OPEN_SECONDS && session.closingAt === null) opened.add(session.index);
    hero.update(elapsed, weight, camera.aspect, dpr);
    frame.update(elapsed, weight);
    recordViewing(now);
  }

  function status() {
    const elapsed = session ? age(performance.now()) : 0;
    const phase = !session ? 'idle' : session.closingAt !== null ? 'closing' : elapsed < OPEN_SECONDS ? 'opening' : 'viewing';
    return {
      phase, index: session?.index ?? -1, hovered, opened: [...opened], realCount: photoSlots.length, age: elapsed,
      slots: entries.map((_, i) => gifts.screenPose(i, camera)), hero: hero.inspect?.(),
    };
  }

  return {
    update, close, step, open, pickAt, track, clearPointer, status,
    get active() { return session !== null; },
    canOpen: () => nextAvailable() >= 0,
    openNext: () => { const index = nextAvailable(); return index >= 0 && open(index); },
  };
}
