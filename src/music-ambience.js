const BOX_BEAT = 0.72;
const BOX_DURATION = BOX_BEAT * 28;
const BOX_NOTES = [
  [0, 64, 1], [1.5, 71, 0.8], [3, 73, 0.8], [4.5, 68, 0.9],
  [6, 76, 0.7], [8, 73, 0.9], [9.5, 71, 0.8], [11, 66, 0.9],
  [14, 64, 1], [15.5, 71, 0.8], [17, 76, 0.8], [19, 75, 0.7],
  [21, 68, 0.9], [23, 66, 0.8], [24.5, 64, 1],
  [0, 52, 0.4], [7.5, 57, 0.4], [14, 52, 0.4], [21, 59, 0.35],
];

const COOLDOWN = {
  firework: 0.34,
  gift: 0.48,
  fox: 0.85,
  hare: 0.7,
  stag: 1.1,
  reindeer: 1.1,
};

function renderMusicBox(context) {
  const sampleRate = 16000;
  const buffer = context.createBuffer(1, Math.round(BOX_DURATION * sampleRate), sampleRate);
  const samples = buffer.getChannelData(0);
  const noteFrames = Math.round(1.65 * sampleRate);
  for (const [beat, note, strength] of BOX_NOTES) {
    const offset = Math.round(beat * BOX_BEAT * sampleRate);
    const radiansPerFrame = 2 * Math.PI * 440 * 2 ** ((note - 69) / 12) / sampleRate;
    for (let frame = 0; frame < noteFrames; frame++) {
      const time = frame / sampleRate;
      const phase = frame * radiansPerFrame;
      const taper = Math.min(1, time / 0.018, (1.65 - time) / 0.16);
      const fundamental = Math.sin(phase) * Math.exp(-3.1 * time);
      const overtones = (0.19 * Math.sin(2.008 * phase) + 0.07 * Math.sin(3.986 * phase)) * Math.exp(-7 * time);
      samples[offset + frame] += (fundamental + overtones) * taper * 0.145 * strength;
    }
  }
  return buffer;
}

export function createMusicAmbience(context, musicInput) {
  const effectsBus = context.createGain();
  effectsBus.gain.value = 0.48;
  effectsBus.connect(context.destination);

  const lastByKind = new Map();
  const activeEffects = new Set();
  let lastEffect = -Infinity;
  let lastAnimal = -Infinity;
  let noise;
  let boxBuffer;
  let box = null;
  let boxOffset = 0;
  let boxStartedAt = 0;

  function boxPosition() {
    const elapsed = box ? Math.max(0, context.currentTime - boxStartedAt) : 0;
    return (boxOffset + elapsed) % BOX_DURATION;
  }

  function startBox() {
    if (box) return;
    boxBuffer ??= renderMusicBox(context);
    const source = context.createBufferSource();
    source.buffer = boxBuffer;
    source.loop = true;
    source.connect(musicInput);
    boxStartedAt = context.currentTime;
    source.start(boxStartedAt, boxOffset);
    box = source;
  }

  function stopBox(reset = false) {
    boxOffset = reset ? 0 : boxPosition();
    if (!box) return;
    box.stop();
    box.disconnect();
    box = null;
  }

  function seekBox(fraction) {
    const wasPlaying = Boolean(box);
    stopBox();
    boxOffset = Math.min(fraction * BOX_DURATION, BOX_DURATION - 0.001);
    if (wasPlaying) startBox();
  }

  function getNoise() {
    if (noise) return noise;
    noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.8), context.sampleRate);
    const samples = noise.getChannelData(0);
    let seed = 5827;
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      samples[i] = seed / 2147483648 - 1;
    }
    return noise;
  }

  function effect(kind, pan) {
    if (!Object.hasOwn(COOLDOWN, kind) || context.state !== 'running') return false;

    const now = context.currentTime;
    const animal = kind !== 'gift' && kind !== 'firework';
    if (now - (lastByKind.get(kind) ?? -Infinity) < COOLDOWN[kind]
        || now - lastEffect < 0.075 || (animal && now - lastAnimal < 0.38)
        || activeEffects.size >= 5) return false;

    const voice = context.createGain();
    const panner = context.createStereoPanner?.();
    if (panner) {
      panner.pan.value = Number.isFinite(pan) ? Math.max(-1, Math.min(1, pan)) * 0.82 : 0;
      voice.connect(panner);
      panner.connect(effectsBus);
    } else {
      voice.connect(effectsBus);
    }

    let sourceCount = 0;
    const release = () => {
      if (!activeEffects.delete(release)) return;
      voice.disconnect();
      panner?.disconnect();
    };
    activeEffects.add(release);
    lastByKind.set(kind, now);
    lastEffect = now;
    if (animal) lastAnimal = now;

    function play(source, input, delay, duration, volume, attack) {
      const start = now + 0.008 + delay;
      const end = start + duration;
      const envelope = context.createGain();
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.linearRampToValueAtTime(volume, start + attack);
      envelope.gain.exponentialRampToValueAtTime(0.0001, end);
      input.connect(envelope);
      envelope.connect(voice);
      sourceCount++;
      source.onended = () => {
        source.disconnect();
        if (input !== source) input.disconnect();
        envelope.disconnect();
        if (--sourceCount === 0) release();
      };
      source.start(start);
      source.stop(end);
    }

    function tone(delay, duration, from, to, volume) {
      const source = context.createOscillator();
      const start = now + 0.008 + delay;
      source.frequency.setValueAtTime(from, start);
      source.frequency.exponentialRampToValueAtTime(to, start + duration * 0.83);
      play(source, source, delay, duration, volume, 0.014);
    }

    function snow(delay, duration, frequency, volume) {
      const source = context.createBufferSource();
      source.buffer = getNoise();
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = 0.55;
      source.connect(filter);
      play(source, filter, delay, duration, volume, 0.029);
    }

    switch (kind) {
      case 'firework':
        tone(0, 0.46, 106, 48, 0.15);
        snow(0.018, 0.65, 1150, 0.27);
        snow(0.1, 0.32, 2550, 0.11);
        break;
      case 'gift':
        tone(0, 0.44, 659, 659, 0.085);
        tone(0.075, 0.58, 988, 988, 0.062);
        tone(0.16, 0.68, 1319, 1319, 0.046);
        break;
      case 'fox':
        // The chime acknowledges the click. Snow follows the animated landings.
        tone(0, 0.44, 1047, 1047, 0.031);
        tone(0.042, 0.49, 1573, 1559, 0.018);
        snow(1.81, 0.29, 920, 0.135);
        break;
      case 'hare':
        tone(0, 0.27, 1370, 1210, 0.025);
        snow(0.92, 0.14, 1640, 0.092);
        snow(1.64, 0.17, 1360, 0.085);
        break;
      case 'stag':
        snow(0, 0.23, 580, 0.19);
        tone(0, 0.19, 106, 67, 0.07);
        tone(0.03, 0.4, 1245, 1245, 0.04);
        snow(0.22, 0.25, 660, 0.145);
        tone(0.22, 0.5, 1837, 1837, 0.027);
        break;
      case 'reindeer':
        snow(0, 0.23, 650, 0.15);
        snow(0.16, 0.22, 810, 0.12);
        tone(0.016, 0.39, 1397, 1397, 0.045);
        tone(0.16, 0.42, 1976, 1976, 0.031);
        tone(0.22, 0.57, 2219, 2219, 0.018);
        break;
    }
    return true;
  }

  function stopEffects() {
    for (const release of activeEffects) release();
    lastByKind.clear();
    lastEffect = -Infinity;
    lastAnimal = -Infinity;
  }

  return { effect, startBox, stopBox, seekBox, stopEffects, boxPosition, boxDuration: BOX_DURATION };
}
