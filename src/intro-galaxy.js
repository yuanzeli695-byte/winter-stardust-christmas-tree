// Both materials write linear light into the prologue's shared composer.
const STAR_COUNT = 10240;
const DUST_COUNT = 62;
const HISTORY_LENGTH = 10;
const HISTORY_STEP = .080;
const WAKE_LIFETIME = 1.45;
const WAKE_WIDTH = 128;
const WAKE_HEIGHT = 96;
const WAKE_RADIUS = .155;
const BAND_COS = .921061;
const BAND_SIN = .389418;

function randomStream(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function smoothstep(low, high, value) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

// Pack independently seeded, periodic fBm into two warp and two density channels.
// Mipmaps preserve the fine structure at small viewport sizes.
function makeCloudField(THREE) {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  const sum = new Float32Array(size * size);
  const latticeIndex = new Uint8Array(size);
  const ease = new Float32Array(size);
  const seeds = [0x91d417, 0xa63b22, 0x822ce5, 0x375a19];
  for (let channel = 0; channel < seeds.length; channel++) {
    const random = randomStream(seeds[channel]);
    sum.fill(0);
    let weight = 1, total = 0;
    for (let cells = 4; cells <= size / 2; cells *= 2) {
      const lattice = Uint8Array.from({ length: cells * cells }, () => random() * 256);
      const mask = cells - 1;
      for (let i = 0; i < size; i++) {
        const u = i * cells / size;
        latticeIndex[i] = Math.floor(u);
        const f = u - latticeIndex[i];
        ease[i] = f * f * f * (f * (f * 6 - 15) + 10);
      }
      for (let y = 0; y < size; y++) {
        const row = latticeIndex[y] * cells;
        const next = ((latticeIndex[y] + 1) & mask) * cells;
        for (let x = 0; x < size; x++) {
          const a = latticeIndex[x], b = (a + 1) & mask;
          const lo = lattice[row + a] + ease[x] * (lattice[row + b] - lattice[row + a]);
          const hi = lattice[next + a] + ease[x] * (lattice[next + b] - lattice[next + a]);
          sum[y * size + x] += weight * (lo + ease[y] * (hi - lo));
        }
      }
      total += weight;
      weight *= channel < 2 ? .50 : .61;
    }
    for (let i = 0; i < sum.length; i++) pixels[i * 4 + channel] = Math.round(sum[i] / total);
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.name = 'Intro galaxy • packed fBm';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

// These coordinates are measured in half-heights of the opening camera's lens.
// A change in aspect exposes more of the same star volume and its central knot.
function bandHeight(x) {
  return .055 + .10 * Math.sin(1.22 * x + .20) + .020 * Math.cos(2.7 * x - .30);
}

function makeStars(THREE) {
  const count = STAR_COUNT + DUST_COUNT;
  const positions = new Float32Array(count * 3);
  const stars = new Float32Array(count * 4);
  const random = randomStream(0x139b4af);
  const spread = () => (random() + random() + random() - 1.5) * 2;
  // Along the disc, distance from its midline, and the two angular dispersions.
  const knots = [[.34, .124, .24, .082], [-.38, -.12, .23, .079], [.85, -.117, .22, .076],
    [-.99, .14, .28, .090], [1.54, .09, .30, .116], [-1.73, -.115, .25, .102]];
  for (let i = 0; i < count; i++) {
    const dust = i >= STAR_COUNT;
    const belt = i >= 5670 && !dust;
    let x = (2 * random() - 1) * 2.83;
    let y = (2 * random() - 1) * 1.30;
    if (belt) {
      let cross = spread() * .195;
      if (i >= 9090) {
        const choice = random();
        const knot = knots[choice < .39 ? 0 : 1 + Math.floor((choice - .39) / .61 * 5)];
        x = knot[0] + spread() * knot[2];
        cross = knot[1] + spread() * knot[3];
      }
      // Let the brightest groups trace the edges of the obscuring dust lane.
      const dustAxis = -.024 - .039 * Math.sin(3.6 * x + .43);
      if (Math.abs(cross - dustAxis) < .046 && random() < .74) {
        cross += cross < dustAxis ? -.077 : .077;
      }
      y = cross + bandHeight(x);
      const along = x;
      x = BAND_COS * along - BAND_SIN * y;
      y = BAND_SIN * along + BAND_COS * y;
    }
    const depth = dust ? 20 + 39 * random() : 23 + 105 * random() ** (belt ? .71 : 1.06);
    const brilliance = random();
    const glint = smoothstep(.989, .9995, brilliance);
    const size = .86 + 1.94 * brilliance ** 4 + 1.62 * glint;
    const light = (belt ? .155 : .106) + .39 * brilliance ** 2.35 + 1.34 * glint;
    const seed = random();
    positions.set([x * depth, y * depth, -depth], i * 3);
    stars.set(dust ? [1.8 + .9 * brilliance, .15 + .12 * brilliance, random(), -1 - seed]
      : [size, light, random(), seed], i * 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aStar', new THREE.BufferAttribute(stars, 4));
  return geometry;
}

function createWake(THREE, host, uniforms) {
  const pixels = new Uint8Array(WAKE_WIDTH * WAKE_HEIGHT * 4);
  const neutral = new Uint8Array(pixels.length);
  for (let i = 0; i < neutral.length; i += 4) neutral[i] = neutral[i + 1] = 128;
  pixels.set(neutral);
  const accum = new Float32Array(pixels.length);
  const texture = new THREE.DataTexture(pixels, WAKE_WIDTH, WAKE_HEIGHT, THREE.RGBAFormat);
  texture.name = 'Intro galaxy • pointer wake';
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  uniforms.uWake.value = texture;

  const win = host.ownerDocument.defaultView;
  const events = new win.AbortController();
  const listeners = { capture: true, passive: true, signal: events.signal };
  const mouse = uniforms.uMouse.value, velocity = uniforms.uMouseVel.value;
  const target = new THREE.Vector2();
  const instantaneous = new THREE.Vector2();
  const nodes = Array.from({ length: HISTORY_LENGTH }, () => ({
    x: 0, y: 0, vx: 0, vy: 0, time: -Infinity, strength: 0, alpha: 0, heat: 0, stroke: 0,
  }));
  let clientX = NaN, clientY = NaN, pending = false, inside = false;
  let newest = -1, stroke = 0, emitting = false, sampledAt = 0;
  let clock = 0, lastMotion = -Infinity, activeHistory = 0;
  let width = 0, height = 0;
  let minX, minY, maxX, maxY;

  function pointer(event) {
    if (event.isPrimary === false) return;
    clientX = event.clientX;
    clientY = event.clientY;
    pending = true;
  }
  function leave(event) {
    if (event.isPrimary === false) return;
    clientX = clientY = NaN;
    pending = true;
  }
  win.addEventListener('pointermove', pointer, listeners);
  win.addEventListener('pointerdown', pointer, listeners);
  win.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') leave(event); }, listeners);
  win.addEventListener('pointerout', event => { if (!event.relatedTarget) leave(event); }, listeners);
  win.addEventListener('pointercancel', leave, listeners);
  win.addEventListener('blur', leave, listeners);

  function clear() {
    mouse.set(0, 0);
    velocity.set(0, 0);
    target.set(0, 0);
    inside = emitting = false;
    newest = -1;
    lastMotion = -Infinity;
    activeHistory = 0;
    for (const node of nodes) node.time = -Infinity;
    uniforms.uHeadActivity.value = uniforms.uTrailActivity.value = 0;
  }

  function resize(viewport) {
    if (viewport.width === width && viewport.height === height) return;
    width = viewport.width;
    height = viewport.height;
    uniforms.uAspect.value = width / height;
    clear();
    pending = Number.isFinite(clientX);
  }

  function readPointer(aspect) {
    pending = false;
    const box = host.getBoundingClientRect();
    const x = 2 * (clientX - box.left) / box.width - 1;
    const y = 1 - 2 * (clientY - box.top) / box.height;
    if (!(Math.abs(x) <= 1 && Math.abs(y) <= 1)) {
      inside = false;
      target.copy(mouse);
      return;
    }
    if (!inside) {
      mouse.set(x, y);
      target.copy(mouse);
      velocity.set(0, 0);
      emitting = false;
    } else if (Math.hypot((x - target.x) * aspect, y - target.y) >= .0015) {
      target.set(x, y);
      lastMotion = clock;
    }
    inside = true;
  }

  function nextNode(x, y, time, strength, speed) {
    newest = (newest + 1) % HISTORY_LENGTH;
    return writeNode(x, y, time, strength, speed);
  }

  function writeNode(x, y, time, strength, speed) {
    const node = nodes[newest];
    node.x = x;
    node.y = y;
    node.vx = velocity.x / speed;
    node.vy = velocity.y / speed;
    node.time = time;
    node.strength = strength;
    node.stroke = stroke;
  }

  // Rasterize a soft capsule between temporal samples. Curl accumulates across
  // overlaps, then fades to a neutral texel outside the moving path.
  function stamp(a, b, aspect) {
    const ax = a.x * aspect, ay = a.y;
    const bx = b.x * aspect, by = b.y;
    const dx = bx - ax, dy = by - ay;
    const invLengthSq = 1 / Math.max(.000001, dx * dx + dy * dy);
    const stepX = 2 * aspect / WAKE_WIDTH, stepY = 2 / WAKE_HEIGHT;
    const left = Math.max(0, Math.floor((Math.min(ax, bx) + aspect - WAKE_RADIUS) / stepX));
    const right = Math.min(WAKE_WIDTH - 1, Math.ceil((Math.max(ax, bx) + aspect + WAKE_RADIUS) / stepX));
    const bottom = Math.max(0, Math.floor((Math.min(ay, by) + 1 - WAKE_RADIUS) / stepY));
    const top = Math.min(WAKE_HEIGHT - 1, Math.ceil((Math.max(ay, by) + 1 + WAKE_RADIUS) / stepY));
    minX = Math.min(minX, left); minY = Math.min(minY, bottom);
    maxX = Math.max(maxX, right); maxY = Math.max(maxY, top);
    for (let y = bottom; y <= top; y++) {
      const py = (y + .5) * stepY - 1 - ay;
      for (let x = left; x <= right; x++) {
        const px = (x + .5) * stepX - aspect - ax;
        const t = Math.max(0, Math.min(1, (px * dx + py * dy) * invLengthSq));
        const ox = (px - t * dx) / WAKE_RADIUS, oy = (py - t * dy) / WAKE_RADIUS;
        const falloff = 1 - ox * ox - oy * oy;
        if (falloff <= 0) continue;
        const energy = falloff ** 3 * (a.alpha + t * (b.alpha - a.alpha));
        const vx = a.vx + t * (b.vx - a.vx), vy = a.vy + t * (b.vy - a.vy);
        const i = (y * WAKE_WIDTH + x) * 4;
        accum[i] += energy * (.37 * vx - .83 * oy);
        accum[i + 1] += energy * (.37 * vy + .83 * ox);
        accum[i + 2] += energy;
        accum[i + 3] += energy * (a.heat + t * (b.heat - a.heat));
      }
    }
  }

  function rasterize(aspect) {
    activeHistory = 0;
    for (const node of nodes) {
      const age = Math.max(0, clock - node.time);
      const life = Math.max(0, 1 - age / WAKE_LIFETIME);
      node.alpha = life * life * node.strength;
      node.heat = life * node.alpha;
      if (node.alpha < 1 / 255) node.alpha = 0;
      if (node.alpha > 0) activeHistory++;
    }
    uniforms.uTrailActivity.value = 0;
    if (!activeHistory) return;

    accum.fill(0);
    pixels.set(neutral);
    minX = WAKE_WIDTH; maxX = -1;
    minY = WAKE_HEIGHT; maxY = -1;
    let joined = false;
    for (let i = 0; i < HISTORY_LENGTH; i++) {
      const node = nodes[(newest - i + HISTORY_LENGTH) % HISTORY_LENGTH];
      const older = i + 1 < HISTORY_LENGTH ? nodes[(newest - i - 1 + HISTORY_LENGTH) % HISTORY_LENGTH] : null;
      const connects = Boolean(node.alpha && older?.alpha && node.stroke === older.stroke);
      if (connects) stamp(node, older, aspect);
      else if (node.alpha && !joined) stamp(node, node, aspect);
      joined = connects;
    }
    let peak = 0;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const i = (y * WAKE_WIDTH + x) * 4;
        const mass = accum[i + 2];
        if (mass < 1 / 255) continue;
        const norm = 1 / Math.max(1, mass);
        pixels[i] = 128 + Math.round(127 * Math.max(-1, Math.min(1, accum[i] * norm)));
        pixels[i + 1] = 128 + Math.round(127 * Math.max(-1, Math.min(1, accum[i + 1] * norm)));
        pixels[i + 2] = Math.round(Math.min(1, mass) * 255);
        pixels[i + 3] = Math.round(Math.min(1, accum[i + 3] * norm) * 255);
        peak = Math.max(peak, pixels[i + 2]);
      }
    }
    uniforms.uWakeBounds.value.set(2 * (minX - 1) / WAKE_WIDTH - 1, 2 * (minY - 1) / WAKE_HEIGHT - 1,
      2 * (maxX + 2) / WAKE_WIDTH - 1, 2 * (maxY + 2) / WAKE_HEIGHT - 1);
    uniforms.uTrailActivity.value = peak / 255;
    if (peak) texture.needsUpdate = true;
  }

  function update(time) {
    const dt = Math.min(.066, time - clock);
    clock = time;
    if (dt < 0) clear();
    if (dt <= 0) return;
    const aspect = uniforms.uAspect.value;
    if (pending) readPointer(aspect);
    const x = mouse.x, y = mouse.y;
    mouse.lerp(target, 1 - Math.exp(-19 * dt));
    instantaneous.set((mouse.x - x) * aspect / dt, (mouse.y - y) / dt).clampLength(0, 3.4);
    velocity.lerp(instantaneous, 1 - Math.exp(-12 * dt));
    const speed = velocity.length();
    if (speed < .002) velocity.set(0, 0);
    const live = Number(inside) * smoothstep(.04, 1.20, speed)
      * (1 - smoothstep(.064, .26, clock - lastMotion));
    uniforms.uHeadActivity.value = live;
    if (live > .028) {
      if (!emitting) {
        stroke++;
        nextNode(x, y, clock - dt, live, speed);
        nextNode(mouse.x, mouse.y, clock, live, speed);
        sampledAt = clock;
      } else if (clock - sampledAt >= HISTORY_STEP) {
        nextNode(mouse.x, mouse.y, clock, live, speed);
        sampledAt = clock;
      } else {
        writeNode(mouse.x, mouse.y, clock, live, speed);
      }
      emitting = true;
    } else {
      emitting = false;
    }
    rasterize(aspect);
  }

  return { resize, update, dispose() { events.abort(); clear(); texture.dispose(); }, inspect() {
    const stillFor = Number.isFinite(lastMotion) ? clock - lastMotion : null;
    const wakeVelocity = velocity.length();
    return {
      trailActivity: Math.max(uniforms.uTrailActivity.value, uniforms.uHeadActivity.value),
      activeHistory, wakeVelocity, inputStillFor: stillFor,
      inputSettled: wakeVelocity === 0 && activeHistory === 0 && uniforms.uHeadActivity.value === 0,
      pointerNdc: inside ? target.toArray() : null,
      mouseNdc: inside || activeHistory ? mouse.toArray() : null,
    };
  } };
}

const wakeShader = `
  uniform sampler2D uWake;
  uniform vec2 uMouse, uMouseVel;
  uniform vec4 uWakeBounds;
  uniform float uAspect, uTrailActivity, uHeadActivity;
  vec4 sampleWake(vec2 ndc) {
    vec4 wake = vec4(0.);
    if (uTrailActivity > 0. && all(greaterThan(ndc, uWakeBounds.xy)) && all(lessThan(ndc, uWakeBounds.zw))) {
      vec4 packedWake = texture2D(uWake, .5 + .5 * ndc);
      wake = vec4((packedWake.rg * 255. - 128.) / 127., packedWake.ba);
    }
    if (uHeadActivity > 0.) {
      vec2 delta = (ndc - uMouse) * vec2(uAspect, 1.) * 9.1;
      float edge = max(0., 1. - dot(delta, delta));
      float head = uHeadActivity * edge * edge * edge;
      wake.xy += head * (.59 * vec2(-delta.y, delta.x) + .12 * uMouseVel);
      wake.z = min(1., wake.z + .48 * head);
      wake.w = max(wake.w, .72 * head);
    }
    return wake;
  }`;

const skyVertex = `
  uniform mat3 uSkyFromView;
  uniform vec4 uLens;
  varying vec2 vNdc;
  varying vec3 vRay;
  void main() {
    vNdc = position.xy;
    vRay = uSkyFromView * vec3((vNdc + uLens.zw) * uLens.xy, -1.);
    gl_Position = vec4(vNdc, 1., 1.);
  }`;

const skyFragment = `
  uniform sampler2D uCloud;
  uniform vec3 uNight, uNavy, uIndigo, uBlue, uViolet, uRose;
  uniform vec4 uFarMotion, uNearMotion, uMeteor;
  uniform vec3 uEye;
  uniform float uReferenceTan;
  varying vec2 vNdc;
  varying vec3 vRay;
  ${wakeShader}

  float taper(float x, float shoulder, float edge) {
    return 1. - smoothstep(shoulder, edge, abs(x));
  }
  vec2 disc(vec2 p, vec4 motion) {
    p = mat2(motion.x, motion.y, -motion.y, motion.x) * p + motion.zw;
    vec2 q = vec2(dot(p, vec2(${BAND_COS}, ${BAND_SIN})), dot(p, vec2(-${BAND_SIN}, ${BAND_COS})));
    q.y -= .055 + .10 * sin(1.22 * q.x + .20) + .020 * cos(2.7 * q.x - .30);
    return q;
  }
  void main() {
    vec4 wake = sampleWake(vNdc);
    vec2 angular = vRay.xy / (max(.15, -vRay.z) * uReferenceTan);
    vec2 parallax = uEye.xy / uReferenceTan + angular * uEye.z;
    vec2 farFilm = angular + parallax / 119.;
    vec2 farDisc = disc(farFilm + .026 * wake.xy, uFarMotion);
    vec2 nearDisc = disc(angular + parallax / 67. + .082 * wake.xy, uNearMotion);

    vec2 farWarp = texture2D(uCloud, farDisc * vec2(.20, .34) + vec2(.34, .58)).rg - .5;
    vec2 farFlow = farDisc + vec2(.38, .24) * farWarp;
    vec2 farDensity = texture2D(uCloud, farFlow * vec2(.42, .81) + vec2(.43, .39)).ba;
    float veil = taper(farFlow.y, .035, .52);
    float farKnots = smoothstep(.34, .69, dot(farDensity, vec2(.67, .33)));
    vec3 farTint = mix(uIndigo, uBlue, farKnots * .71);

    vec2 nearWarp = texture2D(uCloud, nearDisc * vec2(.29, .53) + vec2(.71, .18)).gr - .5;
    vec2 nearFlow = nearDisc + vec2(.49, .38) * nearWarp;
    vec2 nearDensity = texture2D(uCloud, nearFlow * vec2(.68, 1.62) + vec2(.05, .16)).ab;
    float lane = nearDisc.y + .022 + .039 * sin(3.6 * nearDisc.x + .43)
      + .25 * nearWarp.x + .085 * (nearDensity.x - .5);
    float forkR = smoothstep(-.21, .30, nearDisc.x) * taper(nearDisc.x - .58, .48, 1.04);
    float forkL = (1. - smoothstep(-.72, -.17, nearDisc.x)) * taper(nearDisc.x + .91, .64, 1.52);
    float rightRift = taper(lane - forkR * (.084 + .034 * sin(6.1 * nearFlow.x)), .004, .039) * forkR;
    float leftRift = taper(lane + forkL * (.092 + .045 * cos(5.4 * nearFlow.x)), .008, .048) * forkL;
    float dust = max(taper(lane, .015, .069), max(rightRift, leftRift) * .95);
    float crest = taper(nearFlow.y, .010, .284);
    float subject = taper(nearDisc.x - .34, .095, .63) * taper(nearDisc.y - .112, .022, .21);
    float knots = smoothstep(.365, .68, dot(nearDensity, vec2(.57, .43)));
    float wisps = crest * knots * (.47 + .53 * subject);
    vec3 nearTint = mix(uBlue, uViolet, .23 + .66 * smoothstep(.30, .69, nearDensity.y));
    nearTint = mix(nearTint, uRose, .23 * subject * smoothstep(.42, .71, nearDensity.x));

    vec3 color = mix(uNight, uNavy, .13 + .75 * veil * (.28 + .72 * farKnots));
    color += farTint * (.46 * veil * (.12 + .88 * farKnots) * (1. - .83 * dust));
    color += nearTint * (.67 * wisps * (1. - .97 * dust));
    color += mix(uBlue, uViolet, wake.w) * (.021 * wake.z * veil * (1. - dust));

    if (uMeteor.z > 0.) {
      vec2 delta = farFilm - uMeteor.xy;
      const vec2 reverse = vec2(.868, .496);
      float tail = dot(delta, reverse);
      float cross = abs(dot(delta, vec2(-reverse.y, reverse.x)));
      float streak = (1. - smoothstep(.00055, .0027, cross)) * smoothstep(-.0035, .001, tail)
        * (1. - smoothstep(.005, .205, tail));
      float tip = taper(tail, .0005, .009) * (1. - smoothstep(.0008, .0036, cross));
      color += vec3(.73, .85, 1.) * uMeteor.z * (.40 * streak + 1.17 * tip);
    }
    gl_FragColor = vec4(color, 1.);
  }`;

const starVertex = `
  uniform mat4 uWorldFromSky;
  uniform float uReferenceTan, uClock, uDensity;
  attribute vec4 aStar;
  varying vec3 vLight;
  varying float vGlint, vSmall;
  ${wakeShader}

  void main() {
    bool dust = aStar.w < 0.;
    float seed = dust ? -1. - aStar.w : aStar.w;
    vec3 p = vec3(position.xy * uReferenceTan, position.z);
    if (dust) {
      p += vec3(.62 * sin(.12 * uClock + seed * 38.), .45 * cos(.10 * uClock + seed * 57.),
        .28 * sin(.16 * uClock + seed * 29.));
    }
    vec4 eye = viewMatrix * uWorldFromSky * vec4(p, 1.);
    vec4 clip = projectionMatrix * eye;
    float distanceFit = clamp(65. / max(1., -eye.z), .50, 2.30);
    vec4 wake = vec4(0.);
    if (clip.w > 0. && (uTrailActivity > 0. || uHeadActivity > 0.)) {
      vec2 projected = clip.xy / clip.w;
      if (all(lessThan(abs(projected), vec2(1.03)))) wake = sampleWake(projected);
      if (fract(seed * 19.37) < .092 && !dust) {
        clip.xy += clip.w * .047 * wake.xy * vec2(1. / uAspect, 1.) * mix(.44, 1.27, distanceFit / 2.30);
      }
    }
    gl_Position = clip;
    vGlint = smoothstep(.58, 1.65, aStar.y);
    float lensFit = projectionMatrix[1][1] * uReferenceTan;
    float diameter = aStar.x * lensFit * (.61 + .39 * distanceFit) * (1. + .065 * wake.z);
    vSmall = 1. - smoothstep(1.1, 2.25, diameter * uDensity);
    gl_PointSize = clamp(diameter * uDensity, 1., 8. * uDensity);
    float twinkle = 1. + mix(.09, .25, vGlint) * sin(uClock * (.46 + seed * .98) + seed * 126.7);
    vec3 spectral = mix(vec3(.63, .77, 1.), vec3(1., .80, .71), aStar.z);
    vec3 glimmer = mix(vec3(.14, .36, .65), vec3(.61, .19, .37), clamp(.70 * aStar.z + .30 * wake.w, 0., 1.));
    float pulse = wake.z * (.23 + .14 * sin(17. * seed + 2.1 * uClock));
    vLight = spectral * aStar.y * twinkle * (1. + .46 * wake.z) + glimmer * pulse;
  }`;

const starFragment = `
  varying vec3 vLight;
  varying float vGlint, vSmall;
  void main() {
    vec2 p = abs(gl_PointCoord * 2. - 1.);
    float r2 = dot(p, p);
    float peak = max(0., 1. - r2);
    float core = mix(peak * peak, 1. - smoothstep(.22, 1.15, r2), vSmall);
    float ray = max(0., 1. - 16. * min(p.x, p.y)) * (1. - smoothstep(.09, 1., max(p.x, p.y)));
    gl_FragColor = vec4(vLight, min(1., core + .16 * vGlint * ray));
  }`;

function setMotion(motion, angle, x, y) {
  motion.set(Math.cos(angle), Math.sin(angle), x, y);
}

function setMeteor(meteor, clock) {
  const cycle = Math.floor(clock / 34);
  const variant = ((cycle * 19 + 7) % 31) / 31;
  const age = clock - cycle * 34 - 7.7 - variant * 3.4;
  const strength = smoothstep(0, .18, age) * (1 - smoothstep(.60, .93, age));
  meteor.set(.59 + .23 * variant - .91 * age, .74 - .13 * variant - .52 * age, strength, 0);
}

export function createIntroGalaxy({ THREE, scene, host }) {
  const cloud = makeCloudField(THREE);
  const color = hex => new THREE.Color().setHex(hex, THREE.SRGBColorSpace);
  const uniforms = {
    uCloud: { value: cloud }, uClock: { value: 0 }, uDensity: { value: 1 }, uAspect: { value: 1 },
    uNight: { value: color(0x02040c) }, uNavy: { value: color(0x060d24) }, uIndigo: { value: color(0x142f73) },
    uBlue: { value: color(0x3a82d9) }, uViolet: { value: color(0x9d4edd) }, uRose: { value: color(0xf078b8) },
    uFarMotion: { value: new THREE.Vector4(1, 0, 0, 0) }, uNearMotion: { value: new THREE.Vector4(1, 0, 0, 0) },
    uMeteor: { value: new THREE.Vector4() }, uWorldFromSky: { value: new THREE.Matrix4() },
    uSkyFromView: { value: new THREE.Matrix3() }, uEye: { value: new THREE.Vector3() },
    uLens: { value: new THREE.Vector4(1, 1, 0, 0) }, uReferenceTan: { value: .3443 },
    uMouse: { value: new THREE.Vector2() }, uMouseVel: { value: new THREE.Vector2() },
    uWake: { value: null }, uWakeBounds: { value: new THREE.Vector4() },
    uTrailActivity: { value: 0 }, uHeadActivity: { value: 0 },
  };
  const wake = createWake(THREE, host, uniforms);
  const galaxy = new THREE.Group();
  galaxy.name = 'Prologue • galactic band';
  galaxy.renderOrder = -1000;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const backdrop = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms, vertexShader: skyVertex, fragmentShader: skyFragment, depthTest: false, depthWrite: false, toneMapped: false,
  }));
  backdrop.name = 'Prologue • galactic dust lanes';
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -1000;
  const stars = new THREE.Points(makeStars(THREE), new THREE.ShaderMaterial({
    uniforms, vertexShader: starVertex, fragmentShader: starFragment, depthWrite: false,
    transparent: true, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  stars.name = 'Prologue • stars and drifting dust';
  stars.frustumCulled = false;
  stars.renderOrder = -999;
  galaxy.add(backdrop, stars);
  scene.add(galaxy);

  const skyFromWorld = new THREE.Matrix4(), skyFromView = new THREE.Matrix4();
  let anchored = false, disposed = false;
  // The shared winter dissolve draws later. Before it covers the galaxy, both
  // passes follow the live intro camera in the same frame of reference.
  backdrop.onBeforeRender = (renderer, scene, camera) => {
    const p = camera.projectionMatrix.elements;
    if (!anchored) {
      uniforms.uWorldFromSky.value.copy(camera.matrixWorld);
      skyFromWorld.copy(camera.matrixWorld).invert();
      uniforms.uReferenceTan.value = 1 / p[5];
      anchored = true;
    }
    skyFromView.multiplyMatrices(skyFromWorld, camera.matrixWorld);
    uniforms.uSkyFromView.value.setFromMatrix4(skyFromView);
    uniforms.uEye.value.setFromMatrixPosition(skyFromView);
    uniforms.uLens.value.set(1 / p[0], 1 / p[5], p[8], p[9]);
    uniforms.uDensity.value = renderer.getPixelRatio();
  };

  return {
    update(clock) {
      if (disposed || !Number.isFinite(clock)) return;
      uniforms.uClock.value = clock;
      setMotion(uniforms.uFarMotion.value, .020 * Math.sin(.038 * clock), -.037 * Math.sin(.023 * clock), .019 * Math.sin(.034 * clock));
      setMotion(uniforms.uNearMotion.value, -.034 * Math.sin(.049 * clock), .072 * Math.sin(.037 * clock), -.028 * Math.sin(.046 * clock));
      setMeteor(uniforms.uMeteor.value, clock);
      wake.update(clock);
    },
    resize(viewport) {
      if (!disposed && viewport.width > 0 && viewport.height > 0) wake.resize(viewport);
    },
    inspect: () => ({
      stars: disposed ? 0 : STAR_COUNT, driftingDust: disposed ? 0 : DUST_COUNT,
      starDrawCalls: disposed ? 0 : 1, meteorActive: !disposed && uniforms.uMeteor.value.z > 0,
      ...wake.inspect(),
    }),
    dispose() {
      if (disposed) return;
      disposed = true;
      wake.dispose();
      galaxy.removeFromParent();
      for (const layer of [backdrop, stars]) {
        layer.geometry.dispose();
        layer.material.dispose();
      }
      cloud.dispose();
    },
  };
}
