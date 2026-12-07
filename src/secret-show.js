import { SHOW, soloPath } from './choreography.js';
import { createSkyWishes } from './sky-wishes.js';

const MEMORY_COUNT = 6;
const ALL_LIT = (1 << MEMORY_COUNT) - 1;
const STORAGE_PREFIX = 'winter-keepsakes.lit.';
const ROUND_TIMES = [0.06, 1.85, 3.78];
const LANDMARKS = ['star', 'moon', 'cabin'];
const encounterDelay = () => 51 + Math.random() * 8;

function storedMemories() {
  let mask = 0;
  try {
    for (let i = 0; i < MEMORY_COUNT; i++) if (localStorage.getItem(STORAGE_PREFIX + i) === '1') mask |= 1 << i;
  } catch { /* The current session also works with storage disabled. */ }
  return mask;
}

export function createSecretShow({ THREE, scene, camera, canvas, uniforms, winter, fireworks, overlay, dock, hints }) {
  const sky = createSkyWishes({ THREE, scene, camera, uniforms });
  const star = soloPath(1, new THREE.Vector3());
  const world = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const counts = { wishes: 0, tides: 0, sleighs: 0, automaticSleighs: 0, cabins: 0, hearts: 0, finales: 0, rounds: 0, sparkSamples: 0 };
  const events = { clock: 0, tide: 0, festival: 0, cabinAge: -1, wishAge: -1, starPulse: 0 };
  const taps = [];
  const cabinShells = [];
  let mask = storedMemories();
  let unlocked = mask === ALL_LIT;
  let pending = false;
  let returned = false;
  let clock = 0, lastNow = null, showTime = 0;
  let wishAt = -Infinity, tideAt = -Infinity, cabinAt = -Infinity, finaleAt = -Infinity;
  let nextRound = 0, nextEncounter = encounterDelay();
  let word = '', lastLetter = -Infinity;
  let sparkPreviewAt = -Infinity;

  const { smoothstep, clamp } = THREE.MathUtils;
  const collected = i => i >= 0 && i < MEMORY_COUNT && Boolean(mask & (1 << i));
  const total = () => Array.from({ length: MEMORY_COUNT }, (_, i) => Number(collected(i))).reduce((a, b) => a + b, 0);
  const activeAge = (at, duration) => clock >= at && clock - at < duration ? clock - at : -1;
  const envelope = (age, rise, fade, end) => smoothstep(age, 0, rise) * (1 - smoothstep(age, fade, end));

  function syncProgress() {
    dock.setMemoryProgress(total());
    hints.setUnlocked(unlocked);
  }
  function restore(bits) {
    mask |= (Number(bits) | 0) & ALL_LIT;
    if (mask === ALL_LIT && !pending) unlocked = true;
    syncProgress();
  }
  function syncDesktop() {
    const desktop = window.christmasDesktop;
    desktop?.readMemoryMask?.(previous => {
      restore(previous);
      for (let i = 0; i < MEMORY_COUNT; i++) if (collected(i) && !(previous & (1 << i))) desktop.rememberGift(i);
    });
  }
  window.addEventListener('christmasfullscreenchange', syncDesktop);
  window.addEventListener('storage', event => {
    if (event.key?.startsWith(STORAGE_PREFIX) && event.newValue === '1') restore(storedMemories());
  });
  syncProgress();
  syncDesktop();

  function remember(index) {
    if (index < 0 || index >= MEMORY_COUNT || collected(index)) return;
    mask |= 1 << index;
    try { localStorage.setItem(STORAGE_PREFIX + index, '1'); } catch { /* Session state is sufficient for the finale. */ }
    window.christmasDesktop?.rememberGift?.(index);
    if (mask === ALL_LIT && !unlocked) { pending = true; returned = false; }
    syncProgress();
  }

  function startFinale() {
    if (!unlocked && !(pending && returned)) return false;
    pending = returned = false;
    unlocked = true;
    finaleAt = clock;
    nextRound = 0;
    counts.finales++;
    sky.finale(clock, true);
    syncProgress();
    return true;
  }

  function sleigh(automatic) {
    if (!sky.sleigh(clock)) return false;
    nextEncounter = showTime + encounterDelay();
    counts.sleighs++;
    if (automatic) counts.automaticSleighs++;
    return true;
  }

  function trigger(name) {
    if (name === 'star') {
      if (showTime < SHOW.star + .10) return false;
      sky.wish(clock);
      counts.wishes++;
      wishAt = clock;
      while (taps.length && clock - taps[0] > 1.8) taps.shift();
      taps.push(clock);
      if (taps.length >= 3) {
        if (clock - tideAt >= 4) { tideAt = clock; counts.tides++; }
        taps.length = 0;
      }
    } else if (name === 'moon') {
      return sleigh(false);
    } else if (name === 'cabin') {
      winter.landmark('cabin', anchor);
      cabinAt = clock;
      if (cabinShells.length === 8) cabinShells.shift();
      cabinShells.push({ at: clock + .48, from: anchor.clone() });
      counts.cabins++;
    } else return false;
    return true;
  }

  function projection(name) {
    if (name === 'star') world.copy(star);
    else winter.landmark(name, world);
    projected.copy(world).applyMatrix4(camera.matrixWorldInverse);
    const depth = -projected.z;
    projected.applyMatrix4(camera.projectionMatrix);
    const worldRadius = name === 'star' ? .29 : winter.landmarkRadius(name);
    const radius = clamp(worldRadius * camera.projectionMatrix.elements[5] * canvas.clientHeight / (2 * Math.max(.1, depth)), 11, 31);
    return { x: (projected.x + 1) / 2, y: (1 - projected.y) / 2, radius, visible: depth > 0 && projected.z <= 1 && (name !== 'star' || showTime >= SHOW.star + .10) };
  }
  function pick(event) {
    const box = canvas.getBoundingClientRect();
    const x = event.clientX - box.left, y = event.clientY - box.top;
    let best = '', nearest = 1;
    for (const name of LANDMARKS) {
      const p = projection(name);
      if (!p.visible) continue;
      const distance = Math.hypot(x - p.x * box.width, y - p.y * box.height) / p.radius;
      if (distance < nearest) { nearest = distance; best = name; }
    }
    return best;
  }

  function type(key) {
    if (!/^[a-z]$/i.test(key)) { if (key !== 'Shift') word = ''; return false; }
    if (clock - lastLetter > 4) word = '';
    lastLetter = clock;
    word = (word + key.toLowerCase()).slice(-4);
    // The S in a typed wish belongs to the word. A standalone S changes the landscape immediately.
    if (word.endsWith('wis')) return true;
    if (word !== 'love' && word !== 'wish') return false;
    word = '';
    fireworks.launchHeart(clock);
    counts.hearts++;
    return true;
  }

  function spark(event) {
    if (Number.isFinite(sparkPreviewAt)) { sky.endSpark(); sparkPreviewAt = -Infinity; }
    const box = canvas.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) { sky.endSpark(); return; }
    sky.spark(x, y, clock);
    counts.sparkSamples++;
  }

  function update(now, time, quality, dpr, galleryActive) {
    if (lastNow !== null) clock += Math.max(0, (now - lastNow) * .001);
    lastNow = lastNow === null ? now : Math.max(lastNow, now);
    if (time < showTime) nextEncounter = time + encounterDelay();
    showTime = time;
    if (pending && returned && !galleryActive && time >= SHOW.ornaments) startFinale();
    if (!galleryActive && activeAge(finaleAt, 6) < 0 && time >= SHOW.aurora && time >= nextEncounter) sleigh(true);
    while (cabinShells.length && cabinShells[0].at <= clock) {
      const { at, from } = cabinShells.shift();
      fireworks.launchCabin(from, at);
    }
    const finaleAge = clock - finaleAt;
    if (Number.isFinite(finaleAt)) {
      while (nextRound < ROUND_TIMES.length && finaleAge >= ROUND_TIMES[nextRound]) {
        fireworks.launchFinaleRound(nextRound, finaleAt + ROUND_TIMES[nextRound]);
        nextRound++;
        counts.rounds++;
      }
    }
    events.clock = clock;
    events.wishAge = activeAge(wishAt, 1.9);
    events.starPulse = envelope(events.wishAge, .11, .18, 1.05);
    events.cabinAge = activeAge(cabinAt, 3.5);
    events.tide = envelope(activeAge(tideAt, 4), .67, 2.55, 4);
    events.festival = envelope(activeAge(finaleAt, 6), .85, 4.10, 6);
    const handwriting = Number.isFinite(finaleAt) ? clamp((finaleAge - 1.55) / 3.75, 0, 1) : -1;
    overlay.setSecretProgress(handwriting);
    if (Number.isFinite(sparkPreviewAt)) {
      const t = (clock - sparkPreviewAt) / .65;
      if (t < 1 && !galleryActive) {
        sky.spark(.67 + .14 * t, .36 - .055 * Math.sin(t * Math.PI) - .045 * t, clock);
        counts.sparkSamples++;
      } else { sky.endSpark(); sparkPreviewAt = -Infinity; }
    }
    sky.update(clock, quality, dpr);
  }

  function replay() {
    wishAt = tideAt = cabinAt = finaleAt = -Infinity;
    cabinShells.length = 0;
    nextRound = 0;
    nextEncounter = encounterDelay();
    showTime = 0;
    taps.length = 0;
    sparkPreviewAt = -Infinity;
    word = '';
    sky.reset();
  }

  function status() {
    return {
      clock, progress: total(), unlocked, pending, nextEncounter, counts: { ...counts },
      tideAge: activeAge(tideAt, 4), finaleAge: activeAge(finaleAt, 6), cabinAge: events.cabinAge,
      tide: events.tide, festival: events.festival, wishAge: events.wishAge,
      landmarks: Object.fromEntries(LANDMARKS.map(name => [name, projection(name)])),
      effects: sky.inspect(), fireworks: fireworks.inspect(),
    };
  }
  return { events, update, replay, pick, trigger, type, spark, endSpark: () => sky.endSpark(),
    remember, collected, returnToTree: () => { if (pending) returned = true; }, encore: startFinale,
    previewSparkler: () => { sky.endSpark(); sparkPreviewAt = clock; },
    resetClock: () => { lastNow = null; sky.endSpark(); }, status };
}
