// A word stays a single Canvas text run so the script font keeps its joins and ligatures.
const WIDTH = 1080, HEIGHT = 800, EM = 48;
const RASTER_SCALE = 1.6;
const INK_WIDTH = WIDTH * RASTER_SCALE, INK_HEIGHT = HEIGHT * RASTER_SCALE;
const LATIN = '"Great Vibes", "Segoe Script", cursive';
const SERIF = '"KaiTi", "STKaiti", "FangSong", "Songti SC", "SimSun", serif';
const DX = [0, 1, 1, 1, 0, -1, -1, -1];
const DY = [-1, -1, 0, 1, 1, 1, 0, -1];
const latinWord = /[\p{Script=Latin}\p{Mark}\d]+(?:['’\-][\p{Script=Latin}\p{Mark}\d]+)*/uy;
const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
function characters(text) {
  return graphemes ? Array.from(graphemes.segment(text), part => part.segment) : Array.from(text);
}
function surface(w, h, reading = false) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  return canvas.getContext('2d', { willReadFrequently: reading });
}
function font(latin, size) {
  return `${size * (latin ? 1.30 : 1)}px ${latin ? LATIN : SERIF}`;
}
function measureLines(lines, ctx) {
  const cache = new Map();
  function token(text, latin = false) {
    if (cache.has(text)) return cache.get(text);
    ctx.font = font(latin, EM);
    const m = ctx.measureText(text);
    const t = { text, latin, width: m.width, left: -m.actualBoundingBoxLeft,
      right: m.actualBoundingBoxRight, top: -m.actualBoundingBoxAscent,
      bottom: m.actualBoundingBoxDescent, space: /^\s+$/u.test(text) };
    cache.set(text, t);
    return t;
  }
  return lines.map(line => {
    const list = [];
    // Whitespace and punctuation remain part of the user's layout. Complex non-Latin
    // clusters (including variation selectors and combining marks) stay together.
    for (let i = 0; i < line.length;) {
      latinWord.lastIndex = i;
      const match = latinWord.exec(line);
      if (match) {
        const letters = characters(match[0]);
        for (let j = 0; j < letters.length; j += 16) list.push(token(letters.slice(j, j + 16).join(''), true));
        i += match[0].length;
      } else {
        const next = line.slice(i).match(/^[^\p{Script=Latin}\d]+/u)?.[0] || String.fromCodePoint(line.codePointAt(i));
        for (const ch of characters(next)) list.push(token(ch));
        i += next.length;
      }
    }
    return list;
  });
}
function fitPage(groups) {
  const maxWidth = WIDTH * .76, maxHeight = HEIGHT * .76;
  function layout(size) {
    const scale = size / EM, limit = maxWidth / scale, rows = [];
    for (const group of groups) {
      let words = [], advance = 0, xmin = 0, xmax = 0;
      function pushRow() {
        rows.push({ words, xmin, xmax });
        words = []; advance = 0; xmin = 0; xmax = 0;
      }
      for (const t of group) {
        if (words.length && !t.space && advance + t.right - Math.min(xmin, advance + t.left) > limit) pushRow();
        if (t.space) { if (words.length) advance += t.width; continue; }
        words.push({ t, x: advance });
        xmin = Math.min(xmin, advance + t.left);
        xmax = Math.max(xmax, advance + t.right);
        advance += t.width;
      }
      pushRow();
    }
    let height = 0, width = 0;
    for (const row of rows) {
      let top = -.92 * EM, bottom = .26 * EM;
      for (const { t } of row.words) { top = Math.min(top, t.top); bottom = Math.max(bottom, t.bottom); }
      row.baseline = height - top * scale;
      height += (bottom - top + EM * .36) * scale;
      width = Math.max(width, (row.xmax - row.xmin) * scale);
    }
    return { rows, height: height - EM * .36 * scale, width, scale };
  }
  let lo = 0, hi = 89;
  for (let i = 0; i < 18; ++i) {
    const size = (lo + hi) / 2, page = layout(size);
    if (page.height <= maxHeight && page.width <= maxWidth) lo = size;
    else hi = size;
  }
  return layout(lo);
}

// Zhang–Suen thinning retains the topology of the actual rasterized ink, including
// holes, branches and disconnected dots. A border of empty pixels surrounds the word.
function centerline(mask, w, h) {
  const skeleton = mask.slice(), pending = new Int32Array(mask.length);
  let changed;
  do {
    changed = false;
    for (let pass = 0; pass < 2; pass++) {
      let count = 0;
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (!skeleton[i]) continue;
        const a = skeleton[i-w], b = skeleton[i-w+1], c = skeleton[i+1], d = skeleton[i+w+1];
        const e = skeleton[i+w], f = skeleton[i+w-1], g = skeleton[i-1], k = skeleton[i-w-1];
        const n = a+b+c+d+e+f+g+k;
        if (n < 2 || n > 6) continue;
        const starts = (!a&&b) + (!b&&c) + (!c&&d) + (!d&&e) + (!e&&f) + (!f&&g) + (!g&&k) + (!k&&a);
        if (starts !== 1) continue;
        if (pass ? (a*c*g || a*e*g) : (a*c*e || c*e*g)) continue;
        pending[count++] = i;
      }
      for (let j = 0; j < count; j++) skeleton[pending[j]] = 0;
      if (count) changed = true;
    }
  } while (changed);
  return skeleton;
}
function traceWord(image, w, h, latin) {
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = image.data[i*4+3] >= 28 ? 1 : 0;
  const skeleton = centerline(mask, w, h), points = [], route = [], lifts = [];
  const offsets = DX.map((dx, j) => dx + DY[j] * w);
  const time = new Int32Array(w*h), queue = new Int32Array(w*h);
  for (let i = 0; i < skeleton.length; i++) if (skeleton[i]) points.push(i);
  let x = 0, y = 0, traversed = 0;
  while (traversed < points.length) {
    // Start at a nearby free end. With several candidate detached strokes prefer
    // left-to-right for script and upper-left for the CJK pen position.
    let next = -1, best = Infinity;
    for (const p of points) {
      if (!skeleton[p]) continue;
      const px = p % w, py = Math.floor(p / w);
      let degree = 0;
      for (const d of offsets) degree += skeleton[p+d];
      const cost = Math.hypot(px-x, py-y) + (latin ? .32*px : .22*(px+py)) + (degree > 1 ? 9 : 0);
      if (cost < best) { best = cost; next = p; }
    }
    if (route.length) {
      const previous = route[route.length-1];
      const distance = Math.hypot(next % w - x, Math.floor(next / w) - y);
      const pause = Math.min(7, Math.floor(distance / 3));
      for (let j = 0; j < pause; j++) { route.push(previous); lifts.push(true); }
    }
    let vx = 1, vy = 0;
    while (next >= 0) {
      const p = next;
      x = p % w; y = Math.floor(p / w);
      skeleton[p] = 0;
      route.push(p); lifts.push(false); time[p] = route.length; queue[traversed++] = p;
      let score = -Infinity;
      next = -1;
      for (let j = 0; j < 8; j++) {
        const q = p + offsets[j];
        if (!skeleton[q]) continue;
        const dx = DX[j], dy = DY[j], length = Math.hypot(dx,dy);
        const continuity = (vx*dx + vy*dy)/length + .12*dx + .025*dy;
        if (continuity > score) { score = continuity; next = q; }
      }
      if (next >= 0) { vx = next % w - x; vy = Math.floor(next / w) - y; }
    }
  }
  // Assign each neighboring texel to its closest centerline sample. Dilating the
  // timestamps across the empty border also preserves fine anti-aliased edge ink.
  let tail = traversed;
  for (let head = 0; head < tail; head++) {
    const p = queue[head], px = p % w, py = Math.floor(p / w);
    for (let j = 0; j < 8; j++) {
      const nx = px + DX[j], ny = py + DY[j], q = p + offsets[j];
      if (nx < 0 || nx >= w || ny < 0 || ny >= h || time[q]) continue;
      time[q] = time[p]; queue[tail++] = q;
    }
  }
  return { route, lifts, time };
}
function wordArt(t) {
  const ox = Math.floor(t.left)-3, oy = Math.floor(t.top)-3;
  const w = Math.ceil(t.right)-ox+3, h = Math.ceil(t.bottom)-oy+3;
  const sample = surface(w, h, true);
  sample.font = font(t.latin, EM);
  sample.fillText(t.text, -ox, -oy);
  const pixels = sample.getImageData(0, 0, w, h);
  const { route, lifts, time } = traceWord(pixels, w, h, t.latin);
  return { w, h, ox, oy, route, lifts, mask(tick) {
    for (let i = 0; i < time.length; i++) pixels.data[i*4+3] = time[i] && time[i] <= tick ? 255 : 0;
    sample.putImageData(pixels, 0, 0);
    return sample.canvas;
  } };
}

function stampInk(ctx, ink, { t, x, y }, scale, word, tick) {
  const sx = x * RASTER_SCALE, sy = y * RASTER_SCALE, size = scale * RASTER_SCALE;
  const left = Math.max(0, Math.floor(sx + t.left * size) - 3);
  const top = Math.max(0, Math.floor(sy + t.top * size) - 3);
  const right = Math.min(INK_WIDTH, Math.ceil(sx + t.right * size) + 3);
  const bottom = Math.min(INK_HEIGHT, Math.ceil(sy + t.bottom * size) + 3);
  const w = right - left, h = bottom - top;
  if (w <= 0 || h <= 0) return false;
  if (ctx.canvas.width < w) ctx.canvas.width = w;
  if (ctx.canvas.height < h) ctx.canvas.height = h;
  ctx.clearRect(0, 0, w, h);
  ctx.font = font(t.latin, EM * size);
  ctx.fillText(t.text, sx - left, sy - top);
  if (word) {
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(word.mask(tick), sx - left + word.ox * size, sy - top + word.oy * size, word.w * size, word.h * size);
    ctx.globalCompositeOperation = 'source-over';
  }
  const tile = ctx.getImageData(0, 0, w, h).data;
  let changed = false;
  for (let row = 0; row < h; row++) {
    // DataTexture rows start at v=0, the bottom of the letter.
    const dst = (INK_HEIGHT - 1 - top - row) * INK_WIDTH + left;
    const src = 4 * row * w + 3;
    for (let col = 0; col < w; col++) {
      const alpha = tile[src + 4 * col];
      if (alpha <= ink[dst + col]) continue;
      ink[dst + col] = alpha;
      changed = true;
    }
  }
  return changed;
}

export function createLetterWriting(THREE, lines) {
  const text = (Array.isArray(lines) ? lines : [lines]).flatMap(line => String(line ?? '').split(/\r\n?|\n/u));
  const ctx = surface(1, 1, true);
  // The Canvas raster supplies coverage only. A mipmapped R8 upload is smaller
  // than the old RGBA canvas even at 1.6x the resolution in each dimension.
  const texture = new THREE.DataTexture(new Uint8Array(INK_WIDTH * INK_HEIGHT), INK_WIDTH, INK_HEIGHT, THREE.RedFormat);
  texture.name = 'Intro letter ink coverage';
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  let disposed = false, items = [], committed = 0, progress = 0, last = -1, total = 0, scale = 1;
  let nib = { u: .5, v: .5, active: false };
  let lastItem = null, lastTick = -1;
  const art = new Map();
  function rebuild() {
    if (disposed) return;
    const page = fitPage(measureLines(text, ctx));
    items = []; committed = 0; total = 0; last = -1; scale = page.scale;
    art.clear(); texture.image.data.fill(0); lastItem = null;
    for (const row of page.rows) for (const { t, x } of row.words) {
      const weight = t.latin ? 1 + t.width / EM * 1.5 : 1 + (t.bottom-t.top) * (t.right-t.left) / (EM*EM);
      items.push({ t, x: WIDTH/2 + (x-(row.xmin+row.xmax)/2)*scale,
        y: (HEIGHT-page.height)/2 + row.baseline, start: total, end: total + weight });
      total += weight;
    }
    texture.needsUpdate = true;
    update(progress);
  }
  function update(value) {
    if (disposed) return { u: nib.u, v: nib.v, active: false };
    progress = Math.max(0,Math.min(1, Number(value) || 0));
    if (progress === last) return nib;
    let changed = false;
    const ink = texture.image.data;
    if (progress < last) { committed = 0; ink.fill(0); lastItem = null; changed = true; }
    last = progress;
    const distance = progress * total;
    while (committed < items.length && items[committed].end <= distance) {
      changed = stampInk(ctx, ink, items[committed++], scale) || changed;
    }
    nib = { u: nib.u, v: nib.v, active: false };
    const item = items[committed];
    if (item && progress > 0) {
      const { t, x, y, start, end } = item;
      if (!art.has(t)) {
        // Long custom messages need only a few recent word masks in memory.
        if (art.size >= 8) art.delete(art.keys().next().value);
        art.set(t, wordArt(t));
      }
      const a = art.get(t), tick = Math.ceil((distance-start)/(end-start) * a.route.length);
      if (tick > 0 && (item !== lastItem || tick !== lastTick)) {
        changed = stampInk(ctx, ink, item, scale, a, tick) || changed;
      }
      lastItem = item; lastTick = tick;
      const index = Math.max(0, tick - 1), point = a.route[index] ?? 0;
      nib = { u: (x + (a.ox + point % a.w + .5)*scale)/WIDTH,
        v: 1 - (y + (a.oy + Math.floor(point/a.w) + .5)*scale)/HEIGHT,
        active: tick > 0 && !a.lifts[index] };
    }
    if (changed) texture.needsUpdate = true;
    return nib;
  }
  rebuild();
  const face = '48px "Great Vibes"';
  if (document.fonts && text.some(line => /\p{Script=Latin}/u.test(line)) && !document.fonts.check(face)) {
    document.fonts.load(face).then(rebuild).catch(() => {});
  }
  return { texture, update, dispose() {
    if (disposed) return;
    disposed = true; texture.dispose(); art.clear(); items.length = 0; lastItem = null;
    texture.image.data = null;
    ctx.canvas.width = ctx.canvas.height = 1;
  } };
}
