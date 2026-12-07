import { SHOW, TREE } from './choreography.js';

export const SECRET_SUBTITLE = 'May your winter shine bright';

const CODE_CUES = [
  { start: 0, end: SHOW.spiral, lines: [
    '// Gather energy at the roots',
    'const TREE = {',
    `  height: ${TREE.height}, baseRadius: ${TREE.baseRadius},`,
    `  tiers: ${TREE.tiers}, skirt: ${TREE.skirt},`,
    '};',
    'goldStreams.convergeAtRoots(3);',
  ] },
  { start: SHOW.spiral, end: SHOW.ornaments, lines: [
    '',
    '// An organic wave climbs the boughs',
    'spiral.releaseInto(TREE);',
    'const awakeTime = yNorm * 3.8',
    '  + radialNorm * 1.15',
    '  + fbmNoise(pos) * 0.75;',
    'iceDust.awakenAt(awakeTime);',
  ] },
  { start: SHOW.ornaments, end: SHOW.ribbon, lines: [
    '',
    '// Warm lights gather in clusters',
    'lights.clusterAlongBoughs(3264);',
    'ornaments.glint(100);',
  ] },
  { start: SHOW.ribbon, end: SHOW.aurora, lines: [
    '',
    '// A folded ribbon follows the boughs',
    'const fold = 1',
    '  + 0.063 * sin(4 * a + 2.6 * u)',
    '  + 0.049 * sin(7 * a - 8 * u);',
    'ribbon.wrap(canopyRadius(u) * fold);',
  ] },
  { start: SHOW.aurora, end: SHOW.star, lines: [
    '',
    '// Aurora and the crown of light',
    'aurora.unfurl();',
    'fireworks.bloom();',
  ] },
  { start: SHOW.star, end: SHOW.greeting, lines: [
    'star.igniteAtTip();',
    'ring.expand({ count: 7000 });',
  ] },
  { start: SHOW.greeting, end: SHOW.greeting + 1.1, lines: [
    'handwrite(greeting);',
  ] },
];

const SVG_NS = 'http://www.w3.org/2000/svg';
const DUST_LIFETIME = 0.56;
const BOUNDS = { left: -25, top: -16, pad: 48, height: 91 };

// Advance, then centerlines in pen order. Lowercase exit strokes meet the next entry
// on y = 50. Detached strokes, such as the dot of an i, have their own centerline.
const GLYPHS = {
  A: [39, 'M-8 50 C3 56 16 35 21 23 C29 4 42 1 37 12 C31 27 22 53 39 50', 'M9 39 C17 33 29 40 40 32'],
  B: [37, 'M-5 46 C2 54 14 45 20 27 C27 8 18 3 10 13 C2 24 15 29 26 23 C47 10 30 2 20 15', 'M20 26 C47 19 42 48 22 51 C8 53 9 44 17 43 C23 42 25 52 37 50'],
  C: [39, 'M32 26 C52 11 36 1 20 12 C6 21 1 40 9 48 C16 56 31 48 39 50'],
  D: [40, 'M-4 46 C0 55 12 51 19 35 C25 21 24 13 20 11 C12 4 3 17 12 19 C21 20 28 8 37 11 C52 18 35 51 20 52 C10 53 14 45 21 46 C27 47 31 52 40 50'],
  E: [36, 'M30 23 C48 9 33 0 21 11 C13 18 15 31 26 27 C17 24 4 34 7 45 C10 56 27 49 36 50'],
  F: [36, 'M0 45 C-3 55 12 55 18 42 C23 30 24 16 31 11', 'M7 17 C3 6 16 7 28 11 C39 14 47 12 48 5', 'M10 32 C16 29 29 34 36 29'],
  G: [41, 'M35 25 C51 9 34 2 21 12 C6 22 2 42 12 49 C21 54 37 42 39 32 C41 23 27 30 23 35', 'M39 34 C33 46 28 61 18 62 C11 61 20 55 29 51 C33 49 37 49 41 50'],
  H: [43, 'M-3 46 C-8 54 7 57 15 41 C25 22 28 5 21 9 C17 12 17 23 22 28 C30 35 47 24 51 15 C56 3 47 4 41 17 C36 29 30 46 36 50 Q39 52 43 50'],
  I: [26, 'M-4 45 C-8 53 5 56 12 49 C24 38 23 15 32 10', 'M6 15 C9 6 23 9 32 10 C43 12 46 6 45 4'],
  J: [28, 'M7 13 C11 7 26 9 31 11 C43 14 48 10 48 5', 'M32 11 C21 26 23 54 11 62 C-1 70 -5 54 5 51 C13 48 20 52 28 50'],
  K: [42, 'M-5 47 C-9 56 7 56 14 43 C23 29 28 7 22 8 C16 8 15 24 24 31 C32 38 49 18 49 10 C49 5 43 7 39 13', 'M25 32 C29 42 29 54 42 50'],
  L: [35, 'M-8 46 C-13 39 -2 34 5 36 C13 37 21 27 24 17 C31 -1 17 3 14 15 C9 30 10 53 -1 52 C-8 51 -9 46 -4 45 C5 40 12 56 35 50'],
  M: [49, 'M-8 48 C-2 56 11 46 14 34 C18 18 21 7 27 9 C34 10 22 32 21 45 C28 32 37 8 45 9 C51 11 39 28 37 42 C36 51 41 54 49 50'],
  N: [42, 'M-5 47 C-10 54 4 55 13 42 C21 30 23 11 28 9 C35 5 27 28 29 43 C30 54 36 55 42 50 C40 43 46 24 50 17 C53 11 57 9 60 10'],
  O: [40, 'M35 14 C27 4 12 9 6 29 C0 50 13 57 26 47 C38 38 47 13 36 12 C31 12 28 18 31 21 C34 24 39 21 43 19', 'M26 47 C31 50 35 51 40 50'],
  P: [37, 'M-4 46 C-7 53 5 55 13 45 C20 35 21 16 29 10 C38 3 49 9 42 21 C37 29 24 32 21 28 C17 24 22 21 26 23', 'M19 39 Q21 54 37 50'],
  Q: [41, 'M34 15 C28 5 15 9 7 26 C-1 45 10 57 25 48 C39 39 46 15 36 11 C32 10 28 15 29 20 C30 24 35 25 39 22', 'M13 43 C24 39 27 56 41 50'],
  R: [42, 'M-5 47 C-8 54 7 55 14 42 C21 30 22 15 30 10 C38 5 49 9 43 20 C35 32 21 32 22 27 C22 23 28 22 31 26', 'M25 31 C28 37 28 55 42 50'],
  S: [36, 'M33 21 C46 13 35 3 22 11 C9 20 16 28 26 32 C41 38 21 54 8 52 C-3 51 2 40 10 42 C18 43 23 53 36 50'],
  T: [40, 'M1 17 C1 7 13 7 26 10 C40 14 49 13 52 7', 'M29 12 C20 26 22 39 12 47 C1 56 -7 46 2 44 C10 41 17 54 40 50'],
  U: [42, 'M-4 29 C6 27 14 10 20 9 C26 7 14 30 13 41 C12 56 24 57 32 41 C38 29 46 9 46 12 C43 24 32 55 42 50'],
  V: [38, 'M-3 25 C2 15 13 6 20 9 C26 12 16 38 17 48 C17 59 28 44 35 33 C43 21 46 10 41 8 C38 7 36 12 39 15', 'M17 49 C22 56 30 49 38 50'],
  W: [55, 'M-4 24 C4 12 14 7 21 10 C25 13 11 41 15 49 C21 59 32 35 35 28 C37 24 37 25 35 31 C31 42 34 55 42 49 C52 42 66 12 60 9 C56 7 54 12 57 15', 'M42 49 Q48 53 55 50'],
  X: [39, 'M-3 19 C5 10 14 5 19 12 C25 20 15 39 22 48 C26 52 32 53 39 50', 'M46 9 C31 6 21 21 14 32 C8 42 4 53 -5 50'],
  Y: [38, 'M-1 20 C7 10 15 6 21 10 C25 14 13 29 15 37 C18 49 29 39 38 25 C46 12 47 7 43 9 C39 11 37 26 32 41 C25 63 12 71 5 66 C-1 61 12 53 24 50 Q33 48 38 50'],
  Z: [37, 'M1 18 C4 7 15 10 25 12 C35 14 43 10 44 8 C40 18 23 32 13 41 C8 45 1 51 1 52 C12 46 22 55 37 50', 'M12 32 C20 28 31 36 40 30'],
  a: [24, 'M0 50 C6 47 5 36 13 30 C17 27 21 30 20 34 C19 41 13 51 9 50 C3 49 7 37 13 32', 'M21 30 C18 38 15 53 24 50'],
  b: [24, 'M0 50 C8 46 17 30 21 16 C26 -1 19 -1 13 13 C9 21 0 47 6 50 C13 54 22 43 21 35 C20 29 14 31 13 36 C12 42 19 49 24 50'],
  c: [20, 'M0 50 C5 48 3 36 12 31 C17 28 20 31 17 36 C15 38 13 36 14 34 C9 36 4 47 11 50 Q15 52 20 50'],
  d: [24, 'M0 50 C4 47 6 34 13 31 C19 28 23 32 20 36 C16 46 10 53 7 49 C4 45 9 35 13 31', 'M20 34 C36 -4 27 1 23 14 C18 29 12 53 24 50'],
  e: [21, 'M0 50 C5 47 16 40 16 33 C15 29 8 33 6 40 C2 51 10 54 21 50'],
  f: [22, 'M0 50 C9 42 20 19 22 10 C25 -4 16 3 12 15 C6 30 7 56 1 66 C-6 77 -12 66 -4 60 C1 56 10 50 22 50', 'M3 35 Q11 32 18 33'],
  g: [24, 'M0 50 C4 46 5 34 13 31 C19 28 22 31 20 36 C17 45 10 52 7 48 C4 44 9 35 13 31', 'M21 30 C17 44 13 66 4 72 C-4 77 -8 70 -2 64 C5 57 16 50 24 50'],
  h: [25, 'M0 50 C10 44 21 20 22 10 C24 -1 17 2 12 16 C8 28 5 40 5 50 C12 40 16 30 21 31 C28 32 14 52 25 50'],
  i: [13, 'M0 50 C4 47 7 36 9 31 C10 38 1 53 13 50', 'M11 23 Q12 21 13 22'],
  j: [14, 'M0 50 C7 45 9 35 11 31 C10 49 4 66 -3 72 C-11 78 -15 70 -10 64 C-4 57 6 52 14 50', 'M13 23 Q14 21 15 22'],
  k: [23, 'M0 50 C10 44 21 20 22 10 C23 -1 17 2 12 15 C7 28 5 42 5 50', 'M6 44 C11 35 17 27 21 30 C26 34 16 41 11 41 C14 45 15 53 23 50'],
  l: [16, 'M0 50 C9 44 20 19 21 10 C22 -1 15 2 10 17 C5 32 0 53 16 50'],
  m: [40, 'M0 50 C5 47 7 36 9 31 C12 27 14 31 11 37 L7 50 C13 39 20 29 23 31 C28 34 18 46 19 50 C24 39 31 29 35 31 C40 34 29 53 40 50'],
  n: [27, 'M0 50 C5 47 7 36 9 31 C12 27 14 31 11 37 L7 50 C13 39 19 29 24 31 C29 34 17 53 27 50'],
  o: [24, 'M0 50 C5 47 5 35 13 31 C23 27 25 42 15 49 C10 53 5 50 6 44 C6 38 10 32 15 31 C10 38 16 47 24 50'],
  p: [25, 'M0 50 C7 43 8 35 11 31 C11 40 5 61 2 70', 'M7 52 C13 36 21 28 24 32 C28 37 21 49 15 50 C13 51 11 49 12 47 Q16 50 25 50'],
  q: [25, 'M0 50 C5 46 7 35 14 31 C20 27 24 31 20 38 C16 47 10 52 7 48 C4 44 9 35 14 31', 'M21 31 C20 43 8 65 13 70 C19 73 29 58 25 50'],
  r: [21, 'M0 50 C5 46 8 36 10 31 C12 26 16 25 16 29 C16 32 12 33 10 31 C13 31 19 32 18 36 C17 40 10 52 21 50'],
  s: [22, 'M0 50 C6 46 13 36 15 30 C9 34 21 39 17 46 C13 54 5 51 7 47 C9 44 14 52 22 50'],
  t: [19, 'M0 50 C5 47 11 32 16 19 C11 25 4 45 11 50 Q15 52 19 50', 'M5 33 Q12 30 20 32'],
  u: [26, 'M0 50 C5 47 8 37 11 31 C10 37 4 47 9 50 C14 53 22 39 23 31 C21 36 14 53 26 50'],
  v: [25, 'M0 50 C4 47 9 34 11 31 C10 38 7 49 12 50 C18 52 24 41 24 34 C24 28 20 29 20 33 C20 38 24 40 28 38', 'M16 49 Q19 51 25 50'],
  w: [36, 'M0 50 C5 47 8 36 11 31 C10 37 7 46 10 50 C15 55 22 40 23 33 C20 38 17 49 22 50 C29 52 35 41 35 34 C35 28 31 29 31 33 C31 38 35 40 39 38', 'M27 49 Q31 52 36 50'],
  x: [25, 'M0 50 C6 47 9 33 13 31 C18 30 12 44 15 48 Q18 53 25 50', 'M24 30 C15 29 12 43 3 50'],
  y: [25, 'M0 50 C5 47 8 35 11 31 C10 37 4 48 9 50 C15 53 22 39 23 31 C18 46 14 67 4 72 C-4 76 -10 71 -3 64 C4 57 16 50 25 50'],
  z: [23, 'M0 50 C6 46 5 35 13 31 C18 29 23 34 19 38 C15 42 12 41 9 40 C15 41 17 47 14 53 C10 63 5 73 -2 72 C-8 70 -2 63 4 59 C11 54 15 50 23 50'],
  '0': [26, 'M22 18 C16 13 6 20 3 34 C-1 51 8 56 17 47 C25 39 31 21 22 18'],
  '1': [18, 'M0 29 Q11 25 18 17 L8 50'],
  '2': [25, 'M6 25 C7 15 29 13 25 26 C22 36 8 39 2 49 Q12 47 22 50'],
  '3': [24, 'M4 22 C10 13 28 16 23 26 C20 32 15 33 9 34 C19 31 25 37 19 46 C14 53 5 54 1 48'],
  '4': [26, 'M22 17 L2 40 L27 38', 'M22 19 L14 51'],
  '5': [24, 'M27 19 Q20 21 11 18 L6 34 C14 28 23 32 21 41 C18 52 3 54 1 47'],
  '6': [25, 'M25 20 C20 14 11 19 6 30 C-1 46 3 55 13 50 C24 46 25 31 15 32 Q9 33 5 38'],
  '7': [24, 'M3 22 C8 15 17 22 27 18 Q14 35 8 50', 'M8 34 Q16 31 23 35'],
  '8': [25, 'M21 18 C8 15 5 27 14 34 C30 45 15 56 5 50 C-5 44 6 36 16 32 C26 27 30 19 21 18'],
  '9': [25, 'M23 34 C13 43 3 36 7 25 C11 14 23 14 26 23 C29 37 17 52 6 51'],
  ' ': [18],
  '\t': [36],
  '.': [9, 'M3 49 Q4 47 5 49'],
  ',': [9, 'M5 48 Q6 53 1 56'],
  '!': [15, 'M14 17 Q8 30 6 42', 'M4 49 Q5 47 6 48'],
  '?': [22, 'M1 23 C6 13 24 15 23 24 C22 32 10 32 8 41', 'M6 49 Q7 47 8 48'],
  '-': [17, 'M2 38 Q8 36 15 38'],
  '–': [21, 'M2 38 Q10 36 19 38'],
  '—': [27, 'M2 38 Q13 36 25 38'],
  '’': [8, 'M7 19 Q9 23 4 27'],
  "'": [8, 'M7 19 Q9 23 4 27'],
  '&': [35, 'M29 29 C19 41 9 56 3 49 C-5 40 4 33 14 28 C27 21 31 11 23 11 C14 10 10 23 12 34 C14 49 25 54 35 50'],
  '♥': [34, 'M17 51 C9 46 -3 37 3 28 C7 22 15 24 17 31 C22 22 31 22 33 29 C37 39 25 47 17 51'],
};

const ACCENTS = {
  '\u0300': ['M-4 -4 Q-2 -1 2 1'],
  '\u0301': ['M-3 1 Q-1 -1 4 -5'],
  '\u0302': ['M-5 1 Q-1 -2 1 -5 Q2 -1 5 1'],
  '\u0303': ['M-6 0 Q-3 -4 0 -1 Q3 2 6 -2'],
  '\u0304': ['M-5 -1 Q0 -3 5 -1'],
  '\u0306': ['M-5 -4 Q-2 5 5 -4'],
  '\u0307': ['M0 0 Q1 -2 2 -1'],
  '\u0308': ['M-4 0 Q-3 -2 -2 -1', 'M3 0 Q4 -2 5 -1'],
  '\u030a': ['M-2 1 C-7 -3 0 -7 3 -5 C7 -1 2 3 -2 1'],
  '\u030b': ['M-6 1 L-1 -4', 'M1 1 L6 -4'],
  '\u030c': ['M-5 -4 Q-1 -2 0 1 Q3 -3 5 -4'],
  '\u0327': ['M1 0 Q-5 3 -1 6 Q4 9 -4 12'],
  '\u0328': ['M2 0 Q-7 7 -1 9 Q2 10 5 7'],
};

function html(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function svg(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}

function clamp(value, min = 0, max = 1) {
  return Math.max(min, Math.min(max, value));
}

function tokenClass(token, rest) {
  if (token.startsWith('//')) return 'comment';
  if (/^(const|function|new|return)$/.test(token)) return 'keyword';
  if (token[0] === '"') return 'string';
  if (/^\d/.test(token)) return 'number';
  if (/^[A-Z]+$/.test(token)) return 'constant';
  if (/^[a-zA-Z]/.test(token) && rest.startsWith('(')) return 'function';
  return '';
}

function typeTokens(tokens, count) {
  for (const { span, offset, value } of tokens) {
    const displayed = value.slice(0, Math.max(0, count - offset));
    if (span.textContent !== displayed) span.textContent = displayed;
  }
}

function createPaletteReadout(palettes) {
  const element = html('div', 'editor-palettes');
  const heading = html('div', 'editor-row');
  const caption = html('code', 'editor-code');
  caption.append(html('span', 'comment', '// PALETTE'));
  heading.append(caption);
  element.append(heading);
  element.hidden = true;

  const rows = {};
  const slots = { tree: ['core', 'mid', 'tip'], aurora: ['base', 'mid', 'tip'] };
  for (const [kind, stops] of Object.entries(slots)) {
    const row = html('div', 'editor-row editor-palette-row');
    const code = html('code', 'editor-code editor-palette-code');
    const tokens = [{ span: html('span', 'constant editor-palette-kind'), offset: 0, value: kind }];
    for (const [index, stop] of stops.entries()) {
      const span = html('span', 'editor-palette-value');
      span.dataset.colorStop = stop;
      tokens.push({ span, offset: 7 + index * 8, value: '' });
    }
    code.append(...tokens.map(({ span }) => span));
    row.append(code);
    row.dataset.paletteKind = kind;
    row.hidden = true;
    element.append(row);
    rows[kind] = { row, tokens, stops, start: kind === 'tree' ? 0.12 : 0.63, count: -1 };
    applyPalette(kind, palettes[kind]);
  }

  const sceneRow = html('div', 'editor-row editor-scene-row');
  const sceneCode = html('code', 'editor-code');
  const sceneComment = html('span', 'comment');
  sceneCode.append(sceneComment);
  sceneRow.append(sceneCode);
  element.append(sceneRow);
  function setScene(id) {
    if (typeof id !== 'string' || !id || sceneRow.dataset.scene === id) return;
    sceneRow.dataset.scene = id;
    sceneComment.textContent = `// scene: ${id}`;
    element.hidden = false;
  }
  setScene('alpineValley');

  function applyPalette(kind, entry, changed = false) {
    const state = rows[kind];
    if (!state || !entry || state.entry === entry) return;
    const { row, tokens, stops } = state;
    state.entry = entry;
    row.dataset.palette = entry.id;
    row.title = entry.label;
    for (const [index, stop] of stops.entries()) {
      const token = tokens[index + 1];
      const value = entry.colors[stop];
      token.value = value.toUpperCase();
      token.span.title = `${stop} ${token.value}`;
      token.span.style.setProperty('--palette-color', value);
    }
    element.hidden = false;
    if (changed) {
      state.selected = true;
      showRow(state, Infinity);
      state.flash?.cancel();
      if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        state.flash = row.animate?.(
          [{ backgroundColor: 'rgb(179 213 242 / 19%)' }, { backgroundColor: 'transparent' }],
          { duration: 720, easing: 'ease-out' },
        );
      }
    }
  }

  function showRow(state, count) {
    state.count = count;
    state.row.hidden = count < 0;
    typeTokens(state.tokens, count);
  }

  return {
    element,
    update(time) {
      for (const state of Object.values(rows)) {
        if (!state.entry || state.selected) continue;
        const count = clamp(Math.floor((time - state.start) * 66), -1, 30);
        if (count !== state.count) showRow(state, count);
      }
    },
    setPalette(kind, entry) { applyPalette(kind, entry, true); },
    setScene,
  };
}

function createEditor(root, palettes) {
  const panel = html('aside', 'editor-panel');
  panel.setAttribute('aria-label', '演出代码');
  const frame = html('div', 'editor-window');
  const scroller = html('div', 'editor-scroll');
  scroller.tabIndex = 0;
  const cursor = html('span', 'editor-cursor');
  cursor.setAttribute('aria-hidden', 'true');
  const palette = createPaletteReadout(palettes);
  frame.append(scroller);
  panel.append(frame, palette.element);
  root.append(panel);

  let lineNumber = 0;
  const cues = CODE_CUES.map(({ start, end, lines }) => {
    let totalWeight = 0;
    const rows = lines.map((text) => {
      lineNumber++;
      const row = html('div', 'editor-row');
      row.hidden = true;
      const code = html('code', 'editor-code');
      row.append(code);
      scroller.append(row);
      const tokens = Array.from(text.matchAll(/\/\/.*|"[^"]*"|\d+(?:\.\d+)?|[\w]+|[^\w"\d]+/g), (match) => {
        const [value] = match;
        const offset = match.index;
        const span = html('span', tokenClass(value, text.slice(offset + value.length)));
        code.append(span);
        return { span, offset, value };
      });
      const begins = totalWeight;
      const thresholds = Array.from(text, (character, index) => {
        const variation = ((index * 17 + lineNumber * 13) % 11) / 30;
        totalWeight += character === ' ' ? 0.28 : 0.86 + variation;
        return totalWeight;
      });
      totalWeight += text ? 2.0 : 1.1;
      return { row, code, tokens, begins, thresholds, visibleCount: -1 };
    });
    return { start, end, totalWeight, rows };
  });

  let activeRow;
  let layoutDirty = true;
  let previousTime = 0;
  let followedTop = 0;
  let followAfter = 0;
  let tailHeight = 0;
  const observer = new ResizeObserver(() => { layoutDirty = true; });
  observer.observe(scroller);

  function followRow(row) {
    const view = scroller.getBoundingClientRect();
    if (!view.height) return;
    const active = row.getBoundingClientRect();
    const earliestTop = active.bottom - view.height;
    let top = active.top;
    if (active.height > view.height + 0.1) {
      // A single wrapped row can be taller than a very short landscape viewport.
      const leading = parseFloat(getComputedStyle(row).lineHeight);
      top += Math.ceil((earliestTop - top) / leading) * leading;
    } else {
      for (let prior = row.previousElementSibling; prior; prior = prior.previousElementSibling) {
        const priorTop = prior.getBoundingClientRect().top;
        if (priorTop < earliestTop - 0.1) break;
        top = priorTop;
      }
    }
    const scroll = scroller.scrollTop;
    const dpr = window.devicePixelRatio || 1;
    const target = Math.max(0, Math.floor((scroll + top - view.top) * dpr + 0.01) / dpr);
    // The browser would otherwise clamp a whole-row target to a partial last line.
    const tail = target > 0 ? Math.max(0, Math.ceil(view.height - (active.bottom - top))) : 0;
    if (tail !== tailHeight) {
      tailHeight = tail;
      scroller.style.setProperty('--editor-tail', `${tail}px`);
    }
    if (Math.abs(scroll - target) > 0.1) scroller.scrollTop = target;
    followedTop = scroller.scrollTop;
  }
  scroller.addEventListener('scroll', () => {
    if (!root.hidden && !panel.hidden && Math.abs(scroller.scrollTop - followedTop) > 0.5) {
      followAfter = performance.now() + 3200;
    }
  });
  function update(time, paused) {
    palette.update(time);
    if (time < previousTime) {
      followAfter = 0;
      layoutDirty = true;
      followedTop = 0;
      scroller.scrollTop = 0;
      tailHeight = 0;
      scroller.style.removeProperty('--editor-tail');
    }
    previousTime = time;
    let nextActiveRow;
    for (const { start, end, totalWeight, rows } of cues) {
      const weight = time < start ? -1 : clamp((time - start) / (end - start)) * totalWeight;
      for (const state of rows) {
        const { row, tokens, begins, thresholds } = state;
        const visible = weight >= begins;
        if (visible) nextActiveRow = state;
        let count = -1;
        if (visible) {
          count = thresholds.findIndex((threshold) => threshold > weight);
          if (count < 0) count = thresholds.length;
        }
        if (count === state.visibleCount) continue;
        state.visibleCount = count;
        row.hidden = !visible;
        layoutDirty = true;
        typeTokens(tokens, count);
      }
    }
    if (nextActiveRow && activeRow !== nextActiveRow) {
      activeRow = nextActiveRow;
      activeRow.code.append(cursor);
    }
    if (root.hidden || panel.hidden) layoutDirty = true;
    else if (activeRow && layoutDirty && performance.now() >= followAfter) {
      followRow(activeRow.row);
      layoutDirty = false;
    }
    const blink = paused || Math.floor(time * 2.7) % 2 === 0 ? 'visible' : 'hidden';
    if (cursor.style.visibility !== blink) cursor.style.visibility = blink;
  }

  return {
    update,
    setPalette: palette.setPalette,
    setScene: palette.setScene,
    setCodeVisible(visible) {
      panel.hidden = !visible;
      layoutDirty = true;
    },
  };
}

function letterStrokes(text) {
  let advance = 0;
  const shapes = [];
  const normalized = text.replaceAll('\u00a0', ' ').normalize('NFD');
  for (const [cluster] of normalized.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
    const [letter, ...marks] = cluster;
    const glyph = GLYPHS[letter];
    if (!glyph || marks.some((mark) => !ACCENTS[mark])) return null;
    const [width, ...paths] = glyph;
    if ((letter === 'i' || letter === 'j') && marks.some((mark) => !/[\u0327\u0328]/u.test(mark))) paths.pop();
    for (const d of paths) shapes.push({ d, x: advance, y: 0 });
    for (const [index, mark] of marks.entries()) {
      const y = /[\u0327\u0328]/u.test(mark) ? 50 : (/[A-Zbdfhkl]/.test(letter) ? 3 : 23) - index * 6;
      for (const d of ACCENTS[mark]) shapes.push({ d, x: advance + width * 0.54, y });
    }
    advance += width;
  }
  return { shapes, advance };
}

function pointOnLine(points, fraction) {
  const index = clamp(fraction) * (points.length - 1);
  const first = points[Math.floor(index)];
  const second = points[Math.ceil(index)];
  const mix = index % 1;
  return {
    x: first.x + (second.x - first.x) * mix,
    y: first.y + (second.y - first.y) * mix,
    nx: first.nx + (second.nx - first.nx) * mix,
    ny: first.ny + (second.ny - first.ny) * mix,
    width: first.width + (second.width - first.width) * mix,
  };
}

function brushShape(points, fraction) {
  const pointCount = Math.floor(fraction * (points.length - 1));
  const tip = pointOnLine(points, fraction);
  const visible = [...points.slice(0, pointCount + 1), tip];
  const edge = (point, side) => `${(point.x + point.nx * point.width * side).toFixed(2)} ${(point.y + point.ny * point.width * side).toFixed(2)}`;
  const left = visible.map((point) => edge(point, 1));
  const right = visible.reverse().map((point) => edge(point, -1));
  return `M${left.join('L')} L${right.join('L')}Z`;
}

function sampleStroke(path, { x, y }, length) {
  const steps = Math.max(3, Math.ceil(length / 1.6));
  const coordinates = Array.from({ length: steps + 1 }, (_, index) => path.getPointAtLength(index / steps * length));
  return coordinates.map((point, index) => {
    const before = coordinates[Math.max(0, index - 1)];
    const after = coordinates[Math.min(steps, index + 1)];
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    const tangentLength = Math.hypot(dx, dy) || 1;
    const pressure = 0.66 + Math.max(0, (dy - dx * 0.22) / tangentLength) * 1.03;
    const taper = clamp(Math.min(index, steps - index) / 2.5, 0.31, 1);
    return { x: point.x + x, y: point.y + y, nx: -dy / tangentLength, ny: dx / tangentLength, width: pressure * taper };
  });
}

function createStrokeLine(parent, text, letters, colors) {
  const { shapes, advance } = letters;
  const width = Math.max(80, advance + BOUNDS.pad);
  const height = BOUNDS.height;
  const element = svg('svg', {
    class: 'greeting-line', viewBox: `${BOUNDS.left} ${BOUNDS.top} ${width} ${height}`,
    width, height, role: 'presentation',
  });
  const penGroup = svg('g', { transform: 'skewX(-12)' });
  const ink = svg('g', { class: 'greeting-ink' });
  const dustGroup = svg('g', { class: 'greeting-dust' });
  const pen = svg('circle', { class: 'greeting-pen', r: 0, cx: 0, cy: 0 });
  const sample = svg('path', { opacity: 0 });
  penGroup.append(ink, dustGroup, sample);
  element.append(penGroup);
  parent.append(element);

  if (typeof sample.getTotalLength !== 'function') {
    element.remove();
    return createCanvasLine(parent, text, colors);
  }

  let length = 0;
  const strokes = shapes.map((shape) => {
    sample.setAttribute('d', shape.d);
    const distance = sample.getTotalLength();
    const points = sampleStroke(sample, shape, distance);
    const path = svg('path');
    const start = length;
    const end = start + distance;
    length = end + 3.3;
    ink.append(path);
    return { path, points, start, end, fullShape: brushShape(points, 1), progress: 0 };
  });
  length = strokes.at(-1)?.end ?? 0;
  sample.remove();

  const dust = Array.from({ length: 16 }, (_, index) => {
    const dot = svg('circle', { r: 0 });
    const angle = index * 2.39996323;
    dustGroup.append(dot);
    return { dot, delay: 0.024 + index * 0.034, dx: Math.cos(angle) * 19, dy: Math.sin(angle) * 17, size: 0.43 + (index % 4) * 0.17 };
  });
  dustGroup.append(pen);

  function penPosition(progress) {
    const distance = progress * length;
    const stroke = strokes.find(({ end }) => end >= distance) ?? strokes.at(-1);
    if (!stroke) return null;
    return pointOnLine(stroke.points, (distance - stroke.start) / (stroke.end - stroke.start));
  }

  let lastElapsed;
  return {
    element, width, height,
    update(elapsed, duration) {
      const localTime = clamp(elapsed, 0, duration + DUST_LIFETIME);
      if (localTime === lastElapsed) return;
      lastElapsed = localTime;
      const progress = clamp(localTime / duration);
      const distance = progress * length;
      for (const stroke of strokes) {
        const fraction = clamp((distance - stroke.start) / (stroke.end - stroke.start));
        if (fraction === stroke.progress) continue;
        stroke.progress = fraction;
        if (!fraction) stroke.path.removeAttribute('d');
        else stroke.path.setAttribute('d', fraction === 1 ? stroke.fullShape : brushShape(stroke.points, fraction));
      }
      const tip = progress > 0 && progress < 1 && penPosition(progress);
      pen.setAttribute('r', tip ? 1.65 + 0.24 * Math.sin(localTime * 29) : 0);
      if (tip) {
        pen.setAttribute('cx', tip.x);
        pen.setAttribute('cy', tip.y);
      }
      for (const { dot, delay, dx, dy, size } of dust) {
        const previous = (localTime - delay) / duration;
        const point = previous > 0 && previous < 1 && penPosition(previous);
        dot.setAttribute('r', point ? size : 0);
        if (!point) continue;
        dot.setAttribute('cx', point.x + delay * dx);
        dot.setAttribute('cy', point.y + delay * dy - delay * 6);
        dot.setAttribute('opacity', 0.76 * (1 - delay / DUST_LIFETIME));
      }
    },
  };
}

function createCanvasLine(parent, text, colors) {
  const element = html('canvas', 'greeting-line');
  element.setAttribute('aria-hidden', 'true');
  const context = element.getContext('2d');
  const font = '63px "Great Vibes", "Segoe Script", "STXingkai", "KaiTi", "Microsoft YaHei", cursive';
  const height = BOUNDS.height;
  const line = { element, height, width: 240, layoutChanged: null, update };
  const padding = 22;
  let elapsed;
  let duration;
  let lastProgress;
  let lastInk;
  let lastGlow;
  let scale = 1;
  parent.append(element);

  function measure() {
    if (!context) return;
    context.font = font;
    line.width = Math.max(80, context.measureText(text).width + padding * 2);
    scale = Math.min(window.devicePixelRatio || 1, 2, 8192 / line.width);
    element.width = Math.ceil(line.width * scale);
    element.height = Math.ceil(height * scale);
    lastProgress = undefined;
    line.layoutChanged?.();
    update(elapsed ?? 0, duration ?? 1);
  }

  function update(time, total) {
    elapsed = time;
    duration = total;
    const progress = clamp(time / total);
    const { ink, glow } = colors;
    const colorsChanged = progress > 0 && (ink !== lastInk || glow !== lastGlow);
    if (!context || (progress === lastProgress && !colorsChanged)) return;
    lastProgress = progress;
    lastInk = ink;
    lastGlow = glow;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, line.width, height);
    if (!progress) return;
    context.save();
    if (progress < 1) {
      context.beginPath();
      context.rect(0, 0, padding + progress * (line.width - 2 * padding), height);
      context.clip();
    }
    context.font = font;
    context.fillStyle = ink;
    context.shadowColor = glow;
    context.shadowBlur = 9 * scale;
    context.fillText(text, padding, 65);
    context.restore();
  }

  measure();
  document.fonts?.load('63px "Great Vibes"').then(measure).catch(() => {});
  return line;
}

function createHandwrittenLine(parent, text, colors) {
  const letters = letterStrokes(text);
  return letters ? createStrokeLine(parent, text, letters, colors) : createCanvasLine(parent, text, colors);
}

function tintColor(base, tint, amount) {
  const channels = base.map((channel, index) => Math.round(channel + (tint[index] - channel) * amount));
  return `rgb(${channels.join(', ')})`;
}

function createGreeting(root, greetingLines) {
  const greeting = html('div', 'greeting');
  greeting.setAttribute('role', 'img');
  const signature = greetingLines.join(' ');
  greeting.setAttribute('aria-label', signature);
  const content = html('div', 'greeting-lines');
  content.setAttribute('aria-hidden', 'true');
  greeting.append(content);
  root.append(greeting);

  const colors = { ink: '#ffe7b5', glow: '#ffaf63' };
  let startsAt = SHOW.greeting;
  const lines = greetingLines.map((text, index) => {
    const line = createHandwrittenLine(content, text, colors);
    line.scale = index === 0 ? 1 : 0.77;
    line.start = startsAt;
    line.duration = index === 0 ? 2.6 : 1.65;
    startsAt += line.duration + 0.23;
    return line;
  });

  const subtitle = html('div', 'secret-subtitle');
  // Sample the pen paths before the clock starts, with no visible ink or layout footprint.
  subtitle.style.position = 'absolute';
  subtitle.style.visibility = 'hidden';
  content.append(subtitle);
  const subtitleColors = { ink: '#f5d397', glow: '#edb467' };
  subtitle.style.setProperty('--greeting-ink', subtitleColors.ink);
  subtitle.style.setProperty('--greeting-glow', subtitleColors.glow);
  const subtitleLine = SECRET_SUBTITLE.trim() ? createHandwrittenLine(subtitle, SECRET_SUBTITLE, subtitleColors) : null;
  const penSeconds = 4;
  subtitleLine?.update(0, penSeconds);
  subtitle.hidden = true;
  subtitle.style.removeProperty('position');
  subtitle.style.removeProperty('visibility');
  let secretProgress = -1;
  let drawnProgress = -1;
  const lastLine = lines.at(-1);
  const signatureEnd = lastLine ? lastLine.start + lastLine.duration + DUST_LIFETIME : SHOW.greeting;
  let signatureFrom = SHOW.greeting;
  let lastSignatureTime = 0;
  let lastShowTime = 0;
  let subtitleStart = 0.10;
  let reserve = 0;
  let signatureBottom = 0;
  let subtitleHeight = 0;

  function updateBottom() {
    greeting.style.setProperty('--greeting-bottom', String(signatureBottom + subtitleHeight * reserve));
  }

  function layout() {
    const widest = Math.max(1, ...lines.map((line) => line.width * line.scale));
    let totalHeight = 0;
    let firstInset = 0;
    for (const [index, line] of lines.entries()) {
      const relativeHeight = line.height * line.scale / widest;
      line.element.style.width = `${100 * line.width * line.scale / widest}%`;
      if (index === 0) firstInset = relativeHeight * 0.52;
      totalHeight += relativeHeight - (index ? 0.029 : 0);
    }
    greeting.style.setProperty('--greeting-inset', `${-100 * firstInset}%`);
    signatureBottom = totalHeight - firstInset;
    if (subtitleLine) {
      const scale = Math.min(0.54, widest / subtitleLine.width);
      subtitle.style.width = `${100 * scale * subtitleLine.width / widest}%`;
      subtitleHeight = scale * subtitleLine.height / widest;
    }
    updateBottom();
  }

  for (const line of lines) line.layoutChanged = layout;
  if (subtitleLine) subtitleLine.layoutChanged = layout;
  layout();

  let lastX;
  let lastY;
  let lastTint;

  function update(time, position) {
    if (time === 0 && lastShowTime > 0) setSecretProgress(-1);
    lastShowTime = time;
    // An encore can begin with the main show paused before its signature cue.
    const intro = clamp(secretProgress / subtitleStart);
    lastSignatureTime = secretProgress < 0 ? time : Math.max(time, signatureFrom + (signatureEnd - signatureFrom) * intro);
    const beforeGreeting = lastSignatureTime < SHOW.greeting;
    if (greeting.hidden !== beforeGreeting) greeting.hidden = beforeGreeting;
    if (position && Number.isFinite(position.x) && Number.isFinite(position.y)) {
      const x = Math.round(clamp(position.x) * 1000) / 10;
      const y = Math.round(clamp(position.y) * 1000) / 10;
      if (x !== lastX) greeting.style.setProperty('--greeting-x', `${x}%`);
      if (y !== lastY) greeting.style.setProperty('--greeting-y', `${y}%`);
      lastX = x;
      lastY = y;
    }
    for (const line of lines) line.update(lastSignatureTime - line.start, line.duration);
    drawSubtitle();
  }

  function setSecretProgress(value) {
    const progress = subtitleLine && Number.isFinite(value) && value >= 0 ? clamp(value) : -1;
    if (progress === secretProgress) return;
    const visible = progress >= 0;
    if (visible && (secretProgress < 0 || progress < secretProgress)) {
      signatureFrom = clamp(lastSignatureTime, SHOW.greeting, signatureEnd);
      const remaining = (signatureEnd - signatureFrom) / (signatureEnd - SHOW.greeting || 1);
      subtitleStart = 0.10 + 0.34 * remaining;
    }
    if (visible !== (secretProgress >= 0)) {
      subtitle.hidden = !visible;
      greeting.setAttribute('aria-label', visible ? `${signature}. ${SECRET_SUBTITLE}` : signature);
    }
    secretProgress = progress;
    if (visible) {
      greeting.hidden = false;
      drawSubtitle();
    } else {
      drawnProgress = -1;
      reserve = 0;
      updateBottom();
    }
  }

  function drawSubtitle() {
    if (secretProgress < 0 || secretProgress === drawnProgress || root.hidden) return;
    drawnProgress = secretProgress;
    // Ease out the extra room before the nib touches down in short viewports.
    const settling = clamp(secretProgress / 0.10);
    const space = settling * settling * (3 - 2 * settling);
    if (reserve !== space) {
      reserve = space;
      updateBottom();
    }
    const writing = clamp((secretProgress - subtitleStart) / (1 - subtitleStart));
    subtitleLine.update(writing * (penSeconds + DUST_LIFETIME), penSeconds);
  }

  function setTint(color) {
    if (color === lastTint) return;
    const match = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(color);
    if (!match) return;
    lastTint = color;
    const hex = match[1];
    const pairs = hex.length === 3 ? Array.from(hex, (digit) => digit + digit) : hex.match(/../g);
    const tint = pairs.map((pair) => Number.parseInt(pair, 16));
    colors.ink = tintColor([255, 231, 181], tint, 0.19);
    colors.glow = tintColor([255, 175, 99], tint, 0.36);
    greeting.style.setProperty('--greeting-ink', colors.ink);
    greeting.style.setProperty('--greeting-glow', colors.glow);
  }

  return { update, setTint, setSecretProgress };
}

export function createOverlay({ root, greetingLines, palettes = {} }) {
  const editor = createEditor(root, palettes);
  const greeting = createGreeting(root, greetingLines);
  return {
    // The anchor is the center of the first line in viewport fractions.
    update(time, paused, greetingPosition) {
      editor.update(time, paused);
      greeting.update(time, greetingPosition);
    },
    setHidden(hidden) {
      root.hidden = hidden;
    },
    setPalette: editor.setPalette,
    setScene: editor.setScene,
    setCodeVisible: editor.setCodeVisible,
    setGreetingTint: greeting.setTint,
    setSecretProgress: greeting.setSecretProgress,
  };
}
