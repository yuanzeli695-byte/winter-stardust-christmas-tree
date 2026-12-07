import { createMusicAmbience } from './music-ambience.js';

const AAC_MIME = 'audio/mp4; codecs="mp4a.40.2"';
const TRACK_GAIN = 0.3;
const ENTRY_FADE = 2.8;
const SWITCH_FADE = 0.32;
const FADE_FLOOR = 0.001;
const VOLUME_SMOOTHING = 0.12;
const SAMPLE_INTERVAL = 1000 / 30;
const SOURCE_TIMEOUT = 9000;
const MUSIC_MANIFEST = './assets/music/manifest.json';
const MUSIC_API = './api/music';
const DECK_SIZE = 6;
const PLAY_MODES = ['order', 'shuffle', 'repeat-one'];
const AAC_FILE = /\.(?:m4a|m4b|mp4|aac)$/i;

const MIME_BY_EXTENSION = {
  aac: 'audio/aac', flac: 'audio/flac', m4a: 'audio/mp4', m4b: 'audio/mp4',
  mp3: 'audio/mpeg', mp4: 'audio/mp4', oga: 'audio/ogg', ogg: 'audio/ogg',
  opus: 'audio/ogg', wav: 'audio/wav', webm: 'audio/webm',
};

function clamp(value, low = 0, high = 1) {
  return Math.min(high, Math.max(low, value));
}

function audioMime(file) {
  const extension = file.split('.').pop().toLowerCase();
  return Object.hasOwn(MIME_BY_EXTENSION, extension) ? MIME_BY_EXTENSION[extension] : null;
}

function encodedFilename(file) {
  if (!file.trim() || file === '.' || file === '..' || /[/\\\u0000-\u001f\u007f]/.test(file)) return null;
  try {
    return encodeURIComponent(file);
  } catch {
    return null;
  }
}

function localUrl(value, page, injected = false) {
  if (typeof value !== 'string' && !(value instanceof URL)) return null;
  try {
    const url = new URL(value, page);
    if (injected && url.protocol === 'blob:' && url.origin === page?.origin) return url;
    if (url.protocol === page?.protocol && /^https?:$/.test(url.protocol)
        && url.origin === page.origin && !url.username && !url.password) return url;
  } catch {
    return null;
  }
  return null;
}

function normalizeRows(input, injected, page, supportsAac) {
  if (!Array.isArray(input)) return null;
  const rows = [];
  for (const [index, row] of input.entries()) {
    if (!row || typeof row !== 'object') continue;
    const file = typeof row.file === 'string' ? row.file : '';
    const sourceFile = typeof row.sourceFile === 'string' ? row.sourceFile : file;
    const number = Number(row.track);
    const duration = Number(row.duration_sec);
    const metadata = {
      title: (typeof row.title === 'string' && row.title.trim()) || file.replace(/\.[^.]+$/, '') || `Track ${index + 1}`,
      artist: typeof row.artist === 'string' ? row.artist.trim() : '',
      file,
      track: Number.isFinite(number) && number > 0 ? number : index + 1,
      duration_sec: Number.isFinite(duration) && duration > 0 ? duration : 0,
    };
    const candidates = [];
    if (row.available !== false) {
      if (injected) {
        const source = {
          file: sourceFile,
          mime: typeof row.mime === 'string' ? row.mime : null,
          sidecar: row.sidecar === true || (sourceFile !== file && /\.mp3$/i.test(sourceFile) && AAC_FILE.test(file)),
        };
        if (typeof row.resolveSource === 'function') {
          candidates.push({ value: () => row.resolveSource(metadata), source });
        }
        if (row.url) candidates.push({ value: row.url, source });
      }
      const encoded = encodedFilename(sourceFile);
      const aac = AAC_FILE.test(sourceFile);
      if (encoded && /^https?:$/.test(page?.protocol)) {
        if ((!aac || supportsAac) && audioMime(sourceFile)) {
          candidates.push({
            value: `./assets/music/${encoded}`,
            source: { file: sourceFile, mime: audioMime(sourceFile), sidecar: false },
          });
        }
        if (aac && row.compatAvailable === true) {
          const compatible = sourceFile.replace(AAC_FILE, '.mp3');
          candidates.push({
            value: `./assets/music/compat/${encodeURIComponent(compatible)}`,
            source: { file: compatible, mime: 'audio/mpeg', sidecar: true },
          });
        }
      }
    }
    metadata.available = candidates.length > 0;
    metadata.compatAvailable = row.compatAvailable === true;
    if (typeof row.sourceFile === 'string') metadata.sourceFile = sourceFile;
    rows.push({ metadata: Object.freeze(metadata), candidates, injected });
  }
  return rows.sort((a, b) => a.metadata.track - b.metadata.track);
}

async function readPlaylist(page, endpoint, supportsAac) {
  const url = localUrl(endpoint, page);
  if (!url || typeof globalThis.fetch !== 'function') return null;
  const controller = new AbortController();
  // The first WebGL frame can block JS long enough to delay a local response.
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url.href, {
      mode: 'same-origin', redirect: 'error', cache: 'no-store', signal: controller.signal,
    });
    return response.ok ? normalizeRows(await response.json(), false, page, supportsAac) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function createSilentSource() {
  const rate = 8000;
  const dataBytes = rate / 2;
  const view = new DataView(new ArrayBuffer(44 + dataBytes));
  view.setUint32(0, 0x52494646); // RIFF
  view.setUint32(4, 36 + dataBytes, true);
  view.setUint32(8, 0x57415645); // WAVE
  view.setUint32(12, 0x666d7420); // fmt
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(36, 0x64617461); // data
  view.setUint32(40, dataBytes, true);
  return URL.createObjectURL(new Blob([view], { type: 'audio/wav' }));
}

/**
 * Call unlock() synchronously in the first trusted gesture and again if playback
 * is blocked. Call enter() at the main scene and leave() on full prologue replay.
 * next(), previous(), select(index), toggle(), seek(0..1), and effect(kind, pan)
 * report acceptance. Indices refer to the full deck, including unavailable rows.
 * Set the playback policy with setMode(mode) and output level with setVolume(0..1),
 * stepVolume(delta), or toggleMute(). refreshPlaylist() rechecks the server deck.
 * update() takes a requestAnimationFrame timestamp in milliseconds. state and its
 * low/mid/high bands keep their identity; revision changes with playback/selection.
 * inspect() returns a JSON snapshot with media timing, gain, active source, and
 * cumulative counts of accepted effects.
 * For portable pages, inject tracks with a same-origin url or resolveSource(row)
 * returning a same-document Blob URL (synchronously or as a promise). The caller
 * owns its Blob URLs. Mark missing rows with available: false.
 */
export function createShowMusic({ tracks } = {}) {
  const page = globalThis.location ? new URL(globalThis.location.href) : null;
  const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
  const media = typeof globalThis.Audio === 'function' ? new Audio() : null;
  if (media) media.preload = 'metadata';
  const supportsAac = Boolean(media?.canPlayType(AAC_MIME));
  const state = {
    track: null, tracks: Object.freeze([]), index: -1, count: DECK_SIZE, availableCount: 0,
    ready: false, refreshing: false, playing: false, desired: false,
    level: 0, bands: { low: 0, mid: 0, high: 0 }, revision: 0,
    mode: 'loading', playMode: 'order', volume: 0.7, muted: false,
    blocked: false, duration: 0, currentTime: 0, progress: 0,
  };
  const effects = { total: 0, firework: 0, gift: 0, fox: 0, hare: 0, stag: 0, reindeer: 0 };

  let rows = [];
  const failed = new Set();
  let selection = null;
  let mounted = null;
  let playJob = null;
  let playlistJob = null;
  let active = false;
  let armed = false;
  let entryFade = true;
  let silentUrl = null;
  let silencePrimed = false;
  let mediaStarted = false;
  let mediaDenied = false;
  let contextDenied = false;

  let graph = null;
  let contextTried = false;
  let resumeRequest = 0;
  let contextTimer = 0;
  let directTimer = 0;
  let ramp = null;
  let sampledAt = -Infinity;
  let rememberedVolume = state.volume;
  let directVolume = { from: state.volume ** 2, target: state.volume ** 2, start: 0 };

  function patch(changes) {
    let changed = false;
    for (const [key, value] of Object.entries(changes)) {
      if (state[key] === value) continue;
      state[key] = value;
      changed = true;
    }
    if (changed) state.revision++;
  }

  function directUserGain(now = performance.now() / 1000) {
    const { from, target, start } = directVolume;
    return target + (from - target) * Math.exp(-(now - start) / VOLUME_SMOOTHING);
  }

  function setVolume(fraction) {
    if (!Number.isFinite(fraction)) return false;
    const volume = clamp(fraction);
    if (volume === state.volume) return false;
    if (volume > 0) rememberedVolume = volume;
    patch({ volume, muted: volume === 0 });
    const target = volume ** 2;
    const now = performance.now() / 1000;
    directVolume = { from: directUserGain(now), target, start: now };
    if (graph) {
      const time = graph.context.currentTime;
      const param = graph.volume.gain;
      param.cancelScheduledValues(time);
      param.setTargetAtTime(target, time, VOLUME_SMOOTHING);
    }
    if (ramp && !ramp.native) updateDirectVolume();
    return true;
  }

  function stepVolume(increment) {
    if (!Number.isFinite(increment) || increment === 0) return false;
    return setVolume(Math.round((state.volume + increment) * 10000) / 10000);
  }

  function toggleMute() {
    return setVolume(state.muted ? rememberedVolume : 0);
  }

  function setMode(mode) {
    if (!PLAY_MODES.includes(mode) || state.playMode === mode) return false;
    patch({ playMode: mode });
    return true;
  }

  function publishBlocked() {
    patch({ blocked: mediaDenied || contextDenied });
  }

  function clearSignal() {
    state.level = state.bands.low = state.bands.mid = state.bands.high = 0;
  }

  function syncPosition() {
    let duration = state.track?.duration_sec ?? 0;
    let currentTime = 0;
    if (mounted?.kind === 'track') {
      if (Number.isFinite(media.duration) && media.duration > 0) duration = media.duration;
      if (active && Number.isFinite(media.currentTime)) currentTime = media.currentTime;
    } else if (state.mode === 'music-box' && graph?.ambience) {
      duration = graph.ambience.boxDuration;
      if (active) currentTime = graph.ambience.boxPosition();
    }
    state.duration = duration;
    state.currentTime = currentTime;
    state.progress = duration > 0 ? clamp(currentTime / duration) : 0;
  }

  function usesContext() {
    return state.mode === 'music-box' || (mounted?.kind === 'track' && graph?.routed);
  }

  function watchContext() {
    if (contextTimer || !graph || graph.context.state === 'running'
        || !active || !state.desired || !usesContext()) return;
    contextTimer = setTimeout(() => {
      contextTimer = 0;
      if (!active || !state.desired || !usesContext() || graph.context.state === 'running') return;
      contextDenied = true;
      if (mounted?.kind === 'track') {
        // Keep the track at its audible position while its output is blocked.
        pauseMedia(entryFade);
        syncPosition();
      }
      publishBlocked();
    }, 650);
  }

  function contextChanged() {
    if (graph.context.state === 'running') {
      clearTimeout(contextTimer);
      contextTimer = 0;
      contextDenied = false;
      publishBlocked();
      drive();
      syncMediaPlaying();
    } else if (usesContext()) {
      patch({ playing: false });
      watchContext();
    }
  }

  function activateOutput() {
    if (!contextTried) {
      contextTried = true;
      if (AudioContext) {
        try {
          const context = new AudioContext();
          const gain = context.createGain();
          gain.gain.value = 0;
          const volume = context.createGain();
          volume.gain.value = state.volume ** 2;
          const analyser = context.createAnalyser();
          analyser.fftSize = 1024;
          analyser.minDecibels = -90;
          analyser.maxDecibels = -24;
          analyser.smoothingTimeConstant = 0.66;
          gain.connect(analyser);
          analyser.connect(volume);
          volume.connect(context.destination);
          const ambience = createMusicAmbience(context, gain);
          let routed = false;
          if (media) {
            try {
              context.createMediaElementSource(media).connect(gain);
              routed = true;
              media.muted = false;
              media.volume = 1;
            } catch {
              // Native media still works when it cannot attach to Web Audio.
            }
          }
          const binHz = context.sampleRate / analyser.fftSize;
          const ranges = [['low', 30, 240], ['mid', 240, 2400], ['high', 2400, 12000]];
          const bandBins = ranges.map(([key, low, high]) => [
            key, Math.max(1, Math.ceil(low / binHz)), Math.min(analyser.frequencyBinCount, Math.ceil(high / binHz)),
          ]);
          graph = {
            context, gain, volume, analyser, routed, ambience, bandBins,
            wave: new Float32Array(analyser.fftSize), spectrum: new Uint8Array(analyser.frequencyBinCount),
          };
          context.addEventListener('statechange', contextChanged);
        } catch {
          // A machine without Web Audio can still use the element's own volume.
        }
      }
      if (!graph && state.mode === 'music-box') patch({ mode: 'silent' });
    }
    if (graph && graph.context.state !== 'running') {
      const request = ++resumeRequest;
      graph.context.resume().then(() => {
        if (request === resumeRequest) contextChanged();
      }).catch(() => {
        if (request === resumeRequest) watchContext();
      });
    }
  }

  function clock() {
    return ramp?.native ? graph.context.currentTime : performance.now() / 1000;
  }

  function currentGain() {
    if (!ramp) return 0;
    const fraction = clamp((clock() - ramp.start) / ramp.duration);
    return FADE_FLOOR * (TRACK_GAIN / FADE_FLOOR) ** fraction;
  }

  function updateDirectVolume() {
    clearTimeout(directTimer);
    const now = performance.now() / 1000;
    const gain = directUserGain(now);
    media.volume = clamp(currentGain() * gain);
    if (now - ramp.start < ramp.duration || Math.abs(directVolume.target - gain) > 0.0001) {
      directTimer = setTimeout(updateDirectVolume, 33);
    } else {
      media.volume = clamp(currentGain() * directVolume.target);
    }
  }

  function silence() {
    ramp = null;
    clearTimeout(directTimer);
    if (graph) {
      const now = graph.context.currentTime;
      graph.gain.gain.cancelScheduledValues(now);
      graph.gain.gain.setValueAtTime(0, now);
    }
    if (media && !graph?.routed) {
      media.volume = 0;
      media.muted = true;
    }
  }

  function didStart() {
    if (!ramp) {
      const native = state.mode === 'music-box' || Boolean(graph?.routed);
      const duration = entryFade ? ENTRY_FADE : SWITCH_FADE;
      const start = native ? graph.context.currentTime : performance.now() / 1000;
      ramp = { native, start, duration };
      entryFade = false;
      if (native) {
        const param = graph.gain.gain;
        param.cancelScheduledValues(start);
        param.setValueAtTime(FADE_FLOOR, start);
        param.exponentialRampToValueAtTime(TRACK_GAIN, start + duration);
      } else {
        media.muted = false;
        updateDirectVolume();
      }
    }
    patch({ playing: true });
  }

  function syncMediaPlaying() {
    if (mounted?.kind !== 'track' || !active || !state.desired) return;
    if (mediaStarted && !media.paused && !media.ended && (!graph?.routed || graph.context.state === 'running')) {
      didStart();
    } else {
      patch({ playing: false });
      watchContext();
    }
  }

  function cancelPlay() {
    if (playJob) clearTimeout(playJob.timer);
    playJob = null;
  }

  function pauseMedia(reset = false) {
    cancelPlay();
    mediaStarted = false;
    silence();
    if (media) {
      media.pause();
      if (reset && media.currentTime > 0) {
        try { media.currentTime = 0; } catch { /* Source is being replaced. */ }
      }
    }
    patch({ playing: false });
  }

  function clearMedia() {
    pauseMedia(true);
    if (!mounted) return;
    mounted = null;
    media.removeAttribute('src');
    media.load();
  }

  function mount(candidate, kind, choice = null) {
    pauseMedia(true);
    mounted = { ...candidate, kind, choice, primed: false };
    media.src = candidate.url;
    media.load();
    syncPosition();
  }

  function finishPlay(job, error) {
    if (job !== playJob || job.mounted !== mounted) return;
    cancelPlay();
    if (error?.name === 'NotAllowedError') {
      mediaDenied = true;
      publishBlocked();
      if (job.purpose === 'warmup' && selection?.candidate) drive();
      return;
    }
    if (job.purpose === 'warmup') {
      silencePrimed = !error;
      pauseMedia(true);
      drive();
      return;
    }
    if (error) {
      if (error.name !== 'AbortError') failSource();
      return;
    }
    mediaDenied = false;
    publishBlocked();
    if (job.purpose === 'prime') {
      mounted.primed = true;
      pauseMedia(true);
      syncPosition();
    } else {
      mediaStarted = true;
      syncMediaPlaying();
    }
  }

  function beginPlay(purpose) {
    if (playJob || (purpose === 'show' && !media.paused && !media.ended)) return;
    const job = { purpose, mounted, timer: 0 };
    playJob = job;
    job.timer = setTimeout(() => {
      if (purpose === 'warmup' || media.readyState < 2) finishPlay(job, { name: 'TimeoutError' });
    }, purpose === 'warmup' ? 1200 : SOURCE_TIMEOUT);
    if (purpose === 'show' && !graph?.routed) media.muted = false;
    try {
      const result = media.play();
      result?.then(() => finishPlay(job), (error) => finishPlay(job, error));
    } catch (error) {
      finishPlay(job, error);
    }
  }

  function drive(retry = false, allowWarmup = false) {
    if (state.mode === 'music-box') {
      if (active && state.desired) {
        if (graph?.context.state === 'running') {
          graph.ambience.startBox();
          didStart();
        } else {
          watchContext();
        }
      }
      return;
    }
    if (!media || state.mode === 'silent' || playJob?.purpose === 'warmup') return;
    if (selection?.candidate) {
      if (mounted?.choice !== selection) mount(selection.candidate, 'track', selection);
      if (active && state.desired && (retry || (!mediaDenied && !contextDenied))) {
        beginPlay('show');
        watchContext();
      } else if (!active && armed && !mounted.primed && (!mediaDenied || retry)) {
        beginPlay('prime');
      }
    } else if (allowWarmup && !silencePrimed && (!active || state.desired)) {
      try {
        silentUrl ??= createSilentSource();
        if (mounted?.kind !== 'warmup') mount({ url: silentUrl }, 'warmup');
        beginPlay('warmup');
      } catch {
        // The next trusted gesture can still start the actual first source.
      }
    }
  }

  function isAvailable(row) {
    return row?.metadata.available && !failed.has(row);
  }

  function findTrack(start, direction, omit = -1) {
    for (let step = 0; step < rows.length; step++) {
      const index = (start + step * direction + rows.length * 2) % rows.length;
      if (index !== omit && isAvailable(rows[index])) return index;
    }
    return -1;
  }

  function publishPlaylist() {
    const tracks = rows.map(row => failed.has(row) ? Object.freeze({ ...row.metadata, available: false }) : row.metadata);
    patch({ tracks: Object.freeze(tracks), count: tracks.length, availableCount: tracks.filter(row => row.available).length });
  }

  function clearSelection() {
    if (selection) clearTimeout(selection.timer);
    selection = null;
  }

  function fallBack() {
    clearSelection();
    clearMedia();
    mediaDenied = false;
    clearSignal();
    patch({ track: null, index: -1, mode: graph || (!contextTried && AudioContext) ? 'music-box' : 'silent' });
    publishBlocked();
    syncPosition();
    drive();
  }

  function useCandidate(choice, rawUrl, annotation) {
    const url = localUrl(rawUrl, page, choice.row.injected);
    if (!url || (url.protocol !== 'blob:' && AAC_FILE.test(url.pathname) && !supportsAac)
        || choice.urls.has(url.href)) return false;
    choice.urls.add(url.href);
    const mime = annotation.mime ?? (url.protocol === 'blob:' ? null : audioMime(url.pathname));
    choice.candidate = { url: url.href, source: { ...annotation, mime } };
    drive();
    return true;
  }

  function pickSource(choice) {
    while (choice.cursor < choice.row.candidates.length) {
      const { value, source } = choice.row.candidates[choice.cursor++];
      let url;
      try {
        url = typeof value === 'function' ? value() : value;
      } catch {
        continue;
      }
      if (typeof url?.then === 'function') {
        const finish = (resolved) => {
          if (selection !== choice || choice.timer !== timer) return;
          clearTimeout(timer);
          choice.timer = 0;
          if (!useCandidate(choice, resolved, source)) pickSource(choice);
        };
        const timer = setTimeout(() => finish(null), SOURCE_TIMEOUT);
        choice.timer = timer;
        Promise.resolve(url).then(finish, () => finish(null));
        return;
      }
      if (useCandidate(choice, url, source)) return;
    }
    failed.add(choice.row);
    publishPlaylist();
    queueMicrotask(() => {
      if (selection === choice) startTrack(findTrack(choice.index + choice.direction, choice.direction), choice.direction);
    });
  }

  function startTrack(index, direction = 1) {
    const row = rows[index];
    if (!media || !isAvailable(row)) {
      fallBack();
      return;
    }
    if (state.mode === 'music-box') graph?.ambience.stopBox(true);
    clearSelection();
    if (mounted?.kind !== 'warmup') clearMedia();
    mediaDenied = false;
    if (!graph?.routed) contextDenied = false;
    clearSignal();
    selection = { row, index, direction, cursor: 0, urls: new Set(), candidate: null, timer: 0 };
    patch({ track: row.metadata, index, mode: 'tracks' });
    publishBlocked();
    syncPosition();
    pickSource(selection);
  }

  function restartTrack() {
    pauseMedia(true);
    clearSignal();
    syncPosition();
    drive(true);
  }

  function failSource() {
    if (mounted?.kind !== 'track' || mounted.choice !== selection) return;
    const choice = selection;
    clearMedia();
    choice.candidate = null;
    mediaDenied = false;
    publishBlocked();
    syncPosition();
    pickSource(choice);
  }

  function setPlaylist(loaded, playlistSource) {
    rows = loaded;
    failed.clear();
    publishPlaylist();
    patch({ ready: true, playlistSource });
    const current = selection?.row.metadata;
    const index = current ? rows.findIndex(({ metadata }) => metadata.track === current.track && metadata.file === current.file) : -1;
    const row = rows[index];
    if (isAvailable(row)) {
      const previous = selection.row.candidates;
      if (previous.length === row.candidates.length && previous.every(({ value }, i) => value === row.candidates[i].value)) {
        selection.row = row;
        selection.index = index;
        patch({ track: row.metadata, index });
      } else {
        startTrack(index);
      }
    } else {
      const next = findTrack(Math.max(0, index), 1);
      if (next >= 0) startTrack(next);
      else if (state.mode !== 'music-box' && state.mode !== 'silent') fallBack();
    }
  }

  function refreshPlaylist() {
    if (tracks !== undefined) return Promise.resolve(false);
    if (playlistJob) return playlistJob;
    patch({ refreshing: true });
    playlistJob = (async () => {
      try {
        const local = await readPlaylist(page, MUSIC_API, supportsAac);
        if (local) {
          setPlaylist(local, 'api');
          return true;
        }
        if (state.playlistSource === 'api') return false;
        const hosted = await readPlaylist(page, MUSIC_MANIFEST, supportsAac);
        if (hosted) {
          setPlaylist(hosted, 'manifest');
          return true;
        }
        if (state.mode === 'loading') fallBack();
        return false;
      } finally {
        playlistJob = null;
        patch({ refreshing: false });
      }
    })();
    return playlistJob;
  }

  media?.addEventListener('playing', () => {
    if (!mounted || media.paused || media.ended || media.readyState < 2) return;
    if (playJob) {
      finishPlay(playJob);
    } else if (active && mounted.kind === 'track' && state.desired) {
      mediaStarted = true;
      syncMediaPlaying();
    }
  });
  media?.addEventListener('pause', () => {
    if (mounted?.kind === 'track' && active && media.paused) {
      mediaStarted = false;
      patch({ playing: false });
    }
  });
  media?.addEventListener('waiting', () => {
    if (mounted?.kind === 'track' && active && media.readyState < 3) {
      mediaStarted = false;
      patch({ playing: false });
    }
  });
  media?.addEventListener('ended', () => {
    if (mounted?.kind !== 'track' || !active || !state.desired || !media.ended || !selection) return;
    const current = selection.index;
    let next = current;
    if (state.playMode === 'order') {
      next = findTrack(current + 1, 1);
    } else if (state.playMode === 'shuffle') {
      const choices = state.tracks.flatMap((row, index) => row.available && index !== current ? [index] : []);
      if (choices.length) next = choices[Math.floor(Math.random() * choices.length)];
    }
    if (next === current) restartTrack();
    else startTrack(next);
  });
  media?.addEventListener('error', () => {
    if (!mounted || media.src !== mounted.url || !media.error || media.error.code === 1) return;
    if (mounted.kind === 'warmup') {
      if (playJob) finishPlay(playJob, { name: 'NotSupportedError' });
    } else {
      failSource();
    }
  });
  media?.addEventListener('loadedmetadata', syncPosition);
  media?.addEventListener('durationchange', syncPosition);

  function unlock() {
    armed = true;
    activateOutput();
    drive(true, true);
  }

  function enter() {
    if (active) return;
    active = true;
    entryFade = true;
    if (mounted?.kind === 'track') pauseMedia(true);
    patch({ desired: true });
    activateOutput();
    drive(true);
  }

  function leave() {
    if (!active) return;
    active = false;
    patch({ desired: false });
    clearTimeout(contextTimer);
    contextTimer = 0;
    contextDenied = mediaDenied = false;
    publishBlocked();
    graph?.ambience.stopBox(true);
    graph?.ambience.stopEffects();
    if (failed.size) {
      failed.clear();
      publishPlaylist();
    }
    clearMedia();
    clearSelection();
    clearSignal();
    if (state.ready) startTrack(findTrack(0, 1));
    syncPosition();
  }

  function step(direction) {
    if (!active || !selection) return false;
    const index = findTrack(selection.index + direction, direction, selection.index);
    if (index < 0) return false;
    if (state.desired) activateOutput();
    startTrack(index, direction);
    return true;
  }

  function select(index) {
    if (!active || !media || !Number.isInteger(index) || !isAvailable(rows[index])) return false;
    patch({ desired: true });
    activateOutput();
    if (index === selection?.index) restartTrack();
    else startTrack(index);
    return true;
  }

  function toggle() {
    if (!active || state.mode === 'silent') return false;
    const stopped = mounted?.kind === 'track' && media.paused && !playJob;
    if (state.desired && !state.blocked && !stopped) {
      patch({ desired: false });
      clearTimeout(contextTimer);
      contextTimer = 0;
      graph?.ambience.stopBox();
      pauseMedia();
      syncPosition();
    } else {
      patch({ desired: true });
      activateOutput();
      drive(true, true);
    }
    return true;
  }

  function seek(fraction) {
    if (!active || !Number.isFinite(fraction)) return false;
    const position = clamp(fraction);
    if (state.mode === 'music-box' && graph?.ambience) {
      graph.ambience.seekBox(position);
    } else if (mounted?.kind === 'track' && Number.isFinite(media.duration) && media.duration > 0) {
      try { media.currentTime = position * media.duration; } catch { return false; }
    } else {
      return false;
    }
    syncPosition();
    return true;
  }

  function update(now = performance.now()) {
    if (now >= sampledAt && now - sampledAt < SAMPLE_INTERVAL) return;
    sampledAt = now;
    syncPosition();
    if (!state.playing || !graph || !usesContext() || graph.context.state !== 'running') {
      state.level = state.level < 0.0001 ? 0 : state.level * 0.75;
      for (const key of ['low', 'mid', 'high']) {
        state.bands[key] = state.bands[key] < 0.0001 ? 0 : state.bands[key] * 0.75;
      }
      return;
    }
    const { analyser, wave, spectrum, bandBins } = graph;
    analyser.getFloatTimeDomainData(wave);
    analyser.getByteFrequencyData(spectrum);
    let energy = 0;
    for (const sample of wave) energy += sample * sample;
    const level = clamp(Math.sqrt(energy / wave.length) * 6.5);
    state.level += (level - state.level) * (level > state.level ? 0.56 : 0.27);
    for (const [key, first, end] of bandBins) {
      let power = 0;
      for (let bin = first; bin < end; bin++) power += (spectrum[bin] / 255) ** 2;
      const target = end > first ? clamp(Math.sqrt(power / (end - first)) * 1.15) : 0;
      state.bands[key] += (target - state.bands[key]) * (target > state.bands[key] ? 0.5 : 0.26);
    }
  }

  function inspect() {
    syncPosition();
    return {
      ...state,
      bands: { ...state.bands },
      active,
      priming: Boolean(playJob && playJob.purpose !== 'show'),
      source: mounted?.source ? { ...mounted.source } : null,
      mediaReady: mounted?.kind === 'track' && media.readyState >= 2,
      readyState: mounted?.kind === 'track' ? media.readyState : 0,
      gain: currentGain(),
      targetGain: TRACK_GAIN,
      userGain: graph && usesContext() ? graph.volume.gain.value : directUserGain(),
      targetUserGain: state.volume ** 2,
      volumeTimeConstant: VOLUME_SMOOTHING,
      fadeDuration: ramp?.duration ?? 0,
      context: graph?.context.state ?? 'unavailable',
      effects: { ...effects },
    };
  }

  function effect(kind, pan = 0) {
    if (kind === 'fireworks') kind = 'firework';
    if (kind === 'gift-chime') kind = 'gift';
    if (typeof kind !== 'string' || !active || !graph?.ambience.effect(kind, pan)) return false;
    effects.total++;
    effects[kind]++;
    return true;
  }

  if (tracks !== undefined) {
    setPlaylist(normalizeRows(tracks, true, page, supportsAac) ?? [], 'injected');
  } else {
    refreshPlaylist();
  }

  return {
    unlock, enter, leave, next: () => step(1), previous: () => step(-1), toggle, seek, update, state, inspect, effect,
    select, setMode, setVolume, stepVolume, toggleMute, mute: toggleMute, refreshPlaylist,
  };
}
