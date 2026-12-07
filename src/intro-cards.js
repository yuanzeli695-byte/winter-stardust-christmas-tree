import { CARDS_DURATION, cinematic, progress } from './intro-timing.js';

// The stage faces a 38° camera at local z=12 before its portrait scale is applied.
const CARD_COUNT = 48;
const CARD_ASPECT = 2.45;
const STAGE_HEIGHT = 8.26;
const TILE_W = 512, TILE_H = 208;
const PALETTE = ['#efa8ba', '#edcb98', '#b4cfdf', '#c6b1da'];
const DEFAULT_BLESSINGS = ['Always loved', 'Warmest winter', 'Shine bright', 'Make a wish',
  'Stay wonderful', 'Starlight', 'Forever yours', 'All the best'];
const FONT = '"Great Vibes", "Kaiti SC", KaiTi, "Songti SC", "Noto Serif CJK SC", Georgia, serif';
const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;

function smooth(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function messagesFor(blessings) {
  const source = Array.isArray(blessings) ? blessings : [blessings];
  const entries = source.map(item => {
    const value = item?.text ?? item?.message ?? item;
    if (Array.isArray(value)) return value.filter(line => typeof line === 'string').join('\n').trim();
    return typeof value === 'string' ? value.trim() : '';
  }).filter(Boolean);
  return (entries.length ? entries : DEFAULT_BLESSINGS).slice(0, CARD_COUNT);
}

// Preserve word boundaries, explicit line breaks and complete graphemes in long unbroken words.
function wrapMessage(ctx, text, maxWidth, graphemes) {
  const lines = [];
  for (const paragraph of text.split(/\r?\n/u)) {
    let line = '';
    for (const token of paragraph.match(/\s+|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|[^\s\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+/gu) ?? []) {
      if (/^\s+$/u.test(token)) { if (line) line += ' '; continue; }
      if (line && ctx.measureText(line + token).width > maxWidth) {
        lines.push(line.trimEnd()); line = '';
      }
      if (ctx.measureText(token).width <= maxWidth) { line += token; continue; }
      for (const glyph of graphemes(token)) {
        if (line && ctx.measureText(line + glyph).width > maxWidth) { lines.push(line); line = ''; }
        line += glyph;
      }
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

function createAtlas(THREE, messages) {
  const cols = Math.ceil(Math.sqrt(messages.length * TILE_H / TILE_W));
  const rows = Math.ceil(messages.length / cols);
  const doc = globalThis.document;
  const canvas = doc?.createElement?.('canvas');
  let ctx;
  try { ctx = canvas?.getContext?.('2d'); } catch { /* DOM emulators may omit Canvas2D. */ }
  if (!ctx) {
    const texture = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat);
    texture.name = 'Blessing ink (headless)'; texture.needsUpdate = true;
    return { texture, cols, rows, width: 1, height: 1, getFontState: () => 'headless', dispose: () => texture.dispose() };
  }

  canvas.width = cols * TILE_W; canvas.height = rows * TILE_H;
  const texture = new THREE.CanvasTexture(canvas);
  texture.name = 'Great Vibes · blessing ink atlas';
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  const graphemes = text => segmenter ? Array.from(segmenter.segment(text), part => part.segment) : Array.from(text);
  let fontState = 'fallback';
  let redraw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = 'white';
    messages.forEach((text, index) => {
      const x = (index % cols) * TILE_W, y = Math.floor(index / cols) * TILE_H;
      ctx.save(); ctx.beginPath(); ctx.rect(x + 6, y + 7, TILE_W - 12, TILE_H - 14); ctx.clip();
      const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(text);
      const maxWidth = TILE_W - 82;
      let size = cjk ? 51 : 76;
      let lines, leading, above, below;
      // Fit ink bounds, including script ascenders and descenders, in the glass's clear center.
      for (;;) {
        ctx.font = `${size}px ${FONT}`;
        lines = wrapMessage(ctx, text, maxWidth, graphemes);
        leading = size * (cjk ? 1.21 : 1.04);
        const first = ctx.measureText(lines[0] || 'M'), last = ctx.measureText(lines.at(-1) || 'g');
        above = first.actualBoundingBoxAscent ?? size * .8;
        below = last.actualBoundingBoxDescent ?? size * .24;
        if (above + below + (lines.length - 1) * leading <= TILE_H - 61 || size <= 24) break;
        size -= 2;
      }
      const maxLines = Math.max(1, 1 + Math.floor((TILE_H - 61 - above - below) / leading));
      if (lines.length > maxLines) {
        lines = lines.slice(0, maxLines);
        const last = graphemes(lines.at(-1));
        while (last.length && ctx.measureText(last.join('') + '…').width > maxWidth) last.pop();
        lines[maxLines - 1] = last.join('') + '…';
      }
      const baseline = y + TILE_H * .55 + (above - below - leading * (lines.length - 1)) * .5;
      lines.forEach((line, row) => ctx.fillText(line, x + TILE_W * .5, baseline + row * leading, maxWidth));
      ctx.restore();
    });
    texture.needsUpdate = true;
  };
  redraw();
  // The project @font-face resolves its own local TTF. Redraw once its actual glyphs are available.
  if (doc.fonts?.load) {
    fontState = 'loading';
    doc.fonts.load('76px "Great Vibes"', 'Warmest winter').then(faces => {
      if (!redraw) return;
      fontState = faces?.length ? 'loaded' : 'fallback';
      if (faces?.length) redraw();
    }).catch(() => { if (redraw) fontState = 'fallback'; });
  }
  return { texture, cols, rows, width: canvas.width, height: canvas.height, getFontState: () => fontState,
    dispose() { redraw = null; texture.dispose(); canvas.width = canvas.height = 1; } };
}

const vertexShader = `
  varying vec2 vUv;
  varying vec3 vEye, vNormal;
  void main() {
    vUv = uv;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vEye = -view.xyz; vNormal = normalMatrix * normal;
    gl_Position = projectionMatrix * view;
  }`;

const fragmentShader = `
  uniform sampler2D uAtlas;
  uniform vec4 uTile;
  uniform vec3 uTint;
  uniform float uAlpha, uSheen;
  varying vec2 vUv;
  varying vec3 vEye, vNormal;
  float dotMask(vec2 p) {
    float d = length(p) - .012;
    return 1. - smoothstep(-fwidth(d), fwidth(d), d);
  }
  void main() {
    vec2 p = (vUv - .5) * vec2(2.45, 1.);
    vec2 q = abs(p) - vec2(1.225 - .082, .5 - .082);
    float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .082;
    float px = max(fwidth(d), .00018);
    float silhouette = 1. - smoothstep(-px * .75, px * .25, d);
    if (silhouette * uAlpha < .003) discard;
    float rim = smoothstep(-1.75 * px, -.35 * px, d);
    float insideEdge = exp(-abs(d + px * 2.) / max(px * .8, .001));
    float fresnel = pow(1. - abs(dot(normalize(vEye), normalize(vNormal))), 2.0);
    float diagonal = vUv.x * .68 + vUv.y * .45;
    float light = exp(-abs(diagonal - uSheen) * 9.);
    vec3 film = mix(vec3(.018, .021, .040), uTint * .39, .25 + .45 * vUv.y + .13 * light);
    film += uTint * (.028 * light + .15 * fresnel);
    float filmAlpha = .39 + .13 * vUv.y + .11 * light + .12 * fresnel;
    vec3 chrome = mix(uTint * .56, vec3(1.24, 1.13, 1.01), clamp(.23 + light * .69 + vUv.y * .20, 0., 1.));
    float border = max(rim * .92, insideEdge * (.12 + .18 * light));
    vec2 fromDot = p - vec2(-1.065, .345);
    float dots = max(dotMask(fromDot), max(dotMask(fromDot - vec2(.057, 0.)) * .78,
                                           dotMask(fromDot - vec2(.114, 0.)) * .58));
    vec2 glyphUV = uTile.xy + vUv * uTile.zw;
    float ink = texture2D(uAtlas, glyphUV).a;
    float shadow = texture2D(uAtlas, glyphUV + vec2(0., .009) * uTile.zw).a;
    vec3 lettering = mix(mix(uTint, vec3(1.0, .85, .74), .56), vec3(1.26, 1.19, 1.09), smoothstep(.18, .82, vUv.y));
    film = mix(film, vec3(.012, .010, .025), shadow * .40);
    float alpha = filmAlpha;
    vec3 rgb = film * alpha;
    rgb = mix(rgb, chrome, border); alpha = mix(alpha, 1., border);
    rgb = mix(rgb, mix(uTint, vec3(1.1), .57), dots); alpha = mix(alpha, 1., dots);
    rgb = mix(rgb, lettering, ink); alpha = mix(alpha, 1., ink);
    gl_FragColor = vec4(rgb / max(alpha, .001), alpha * silhouette * uAlpha);
  }`;

function makeFlight(index) {
  let state = (index + 7) * 0x9e3779b1 >>> 0;
  const rand = () => { state = (Math.imul(1664525, state) + 1013904223) >>> 0; return state / 4294967296; };
  const hero = index % 16 === 0;
  const beat = Math.floor(index / 16);
  const angle = (index * .61803398875 + .11 + .04 * rand()) * TAU;
  const sx = Math.sin(angle);
  const sourceX = 1.82 * sx ** 3, sourceY = .11 * (13 * Math.cos(angle) - 5 * Math.cos(2 * angle) - 2 * Math.cos(3 * angle));
  const laneX = hero ? [-.10, .11, -.04][beat] : Math.cos(angle) * (.63 + .32 * rand());
  const laneY = hero ? [.08, -.19, .16][beat] : Math.sin(angle) * (.65 + .33 * rand());
  const start = hero ? [.04, 1.06, 2.00][beat] : .03 + (index + rand() * .8) / CARD_COUNT * 2.62;
  const duration = hero ? [2.42, 2.61, 2.78][beat] : Math.min(1.70 + rand() * .69, CARDS_DURATION - start - .02);
  const spreadX = sourceX * (.64 + .34 * rand()), spreadY = sourceY * (.67 + .28 * rand());
  const initialDepth = rand();
  return { hero, sourceX: spreadX, sourceY: spreadY,
    startZ: hero ? -2.40 - beat * .82 : -2.30 - initialDepth * 5.20, laneX, laneY, start, duration,
    side: hero ? [-1, 1, -1][beat] : (laneX < 0 ? -1 : 1), reach: .50 + .49 * rand(),
    width: hero ? 2.16 + beat * .09 : .77 + rand() ** 1.4 * .78,
    phase: rand() * TAU, spin: (rand() - .5) * 1.1, bank: (rand() - .5) * .47,
    alpha: hero ? 1 : .58 + .28 * rand(), tint: (index + beat) % PALETTE.length };
}

/** Age is act-three time in seconds. A negative age hides the group. Aspect is local width / 8.26. */
export function createIntroCards({ THREE, stage, blessings }) {
  const messages = messagesFor(blessings);
  const atlas = createAtlas(THREE, messages);
  const group = new THREE.Group(); group.name = 'Glass blessing cards'; group.visible = false;
  const geometry = new THREE.PlaneGeometry(1, 1 / CARD_ASPECT);
  geometry.name = 'Rounded glass card carrier';
  const flights = Array.from({ length: CARD_COUNT }, (_, index) => {
    const flight = makeFlight(index);
    // Cast the first three supplied dedications as leads while keeping all 48 slots available.
    const messageIndex = flight.hero ? index / 16 : index < 3 ? index * 16 : index;
    const tile = messageIndex % messages.length;
    const uniforms = {
      uAtlas: { value: atlas.texture }, uTint: { value: new THREE.Color(PALETTE[flight.tint]) },
      uTile: { value: new THREE.Vector4((tile % atlas.cols) / atlas.cols,
        1 - (1 + Math.floor(tile / atlas.cols)) / atlas.rows, 1 / atlas.cols, 1 / atlas.rows) },
      uAlpha: { value: 0 }, uSheen: { value: .5 },
    };
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader,
      transparent: true, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `Blessing ${index + 1} · ${messages[tile]}`; mesh.visible = false;
    mesh.userData.hero = flight.hero; mesh.userData.tint = PALETTE[flight.tint];
    group.add(mesh);
    return { ...flight, mesh, uniforms };
  });
  stage.add(group);
  let disposed = false, currentAge = -1;

  function update(age, clock = age, aspect = 1, localHeight = STAGE_HEIGHT, lens = 12) {
    if (disposed) return;
    currentAge = age;
    group.visible = age >= 0 && age < CARDS_DURATION;
    if (!group.visible) return;
    const halfW = Math.max(.895, aspect) * STAGE_HEIGHT * .5;
    const halfH = localHeight * .5;
    for (const f of flights) {
      const t = (age - f.start) / f.duration;
      f.mesh.visible = t >= 0 && t < 1;
      if (!f.mesh.visible) continue;
      // Work in the projected frame for the initial outward arc, then release into an actual
      // world-space fly-by. The final lateral offset clears the lens before the glass crosses it.
      const arc = cinematic(progress(0, f.hero ? .49 : .60, t));
      const escape = smooth(f.hero ? .64 : .51, .99, t);
      const depth = lens * (.43 * t + .83 * t ** 4.3) + f.startZ * (1 - t);
      const perspective = Math.max(0, 1 - depth / lens);
      const sway = Math.sin(Math.PI * t) * Math.sin(f.phase + t * 3.6);
      const x = mix(f.sourceX, f.laneX * halfW, arc) * perspective + f.side * f.reach * halfW * escape;
      const y = mix(f.sourceY, f.laneY * halfH, arc) * perspective + (f.laneY * halfH * .28 + sway * .37) * escape;
      f.mesh.position.set(x + sway * (f.hero ? .045 : .15) * perspective, y, depth);
      const settle = Math.sin(Math.PI * arc);
      const tilt = f.hero ? .26 : 1;
      f.mesh.rotation.set(tilt * (.13 * Math.sin(f.phase + t * 3) + f.spin * settle * .65),
        tilt * (f.bank + f.spin * (1 - arc)) + f.side * escape * .67,
        tilt * (f.bank * .51 + sway * .14) + f.side * escape * .33);
      f.mesh.scale.setScalar(f.width * mix(.44, 1, cinematic(progress(0, .48, t))));
      f.uniforms.uAlpha.value = f.alpha * smooth(0, f.hero ? .18 : .28, t) * (1 - smooth(.87, 1, t));
      f.uniforms.uSheen.value = .56 + .36 * Math.sin(clock * .91 + f.phase + .73 * t);
    }
  }

  const widths = flights.map(f => f.width);
  const widthRange = [Math.min(...widths), Math.max(...widths)];
  const heroes = flights.filter(f => f.hero);
  const heroWidths = heroes.map(f => f.width);
  const startDepths = flights.map(f => f.startZ);
  return { group, update,
    inspect() {
      return { cardCount: CARD_COUNT, heroCount: 3, tintCount: PALETTE.length, messageCount: messages.length,
        cardAspect: CARD_ASPECT, widthRange: [...widthRange], heroWidths: [...heroWidths],
        atlasWidth: atlas.width, atlasHeight: atlas.height, fontState: atlas.getFontState(),
        age: currentAge, duration: CARDS_DURATION,
        startDepthRange: [Math.min(...startDepths), Math.max(...startDepths)],
        heroes: heroes.map(f => ({ start: f.start, end: f.start + f.duration,
          depth: group.visible && f.mesh.visible ? f.mesh.position.z : null })),
        visibleCards: group.visible ? flights.filter(f => f.mesh.visible).length : 0, disposed };
    },
    dispose() {
      if (disposed) return;
      disposed = true; group.visible = false; group.removeFromParent(); group.clear();
      flights.forEach(f => f.mesh.material.dispose()); flights.length = 0;
      geometry.dispose(); atlas.dispose();
    },
  };
}
