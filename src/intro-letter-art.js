// All artwork uses canvas coordinates. Three's CanvasTexture flips Y on upload,
// so the top edge of the flap drawing is the v=1 hinge.
const TAU = Math.PI * 2;
const WIDTH = 1024;

function canvas(width, height) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return element.getContext('2d');
}

function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function paperGrain() {
  const ctx = canvas(256, 256);
  const random = randomSource(1931);
  const grain = ctx.createImageData(256, 256);
  for (let i = 0; i < grain.data.length; i += 4) {
    const light = random() > 0.47;
    grain.data[i] = light ? 255 : 100;
    grain.data[i + 1] = light ? 253 : 74;
    grain.data[i + 2] = light ? 229 : 49;
    grain.data[i + 3] = Math.round(2 + random() * 21);
  }
  ctx.putImageData(grain, 0, 0);
  for (let i = 0; i < 350; i++) {
    const x = random() * 256, y = random() * 256;
    const length = 2 + 7 * random(), drift = random() * 3 - 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + length * 0.55, y + drift + 0.8, x + length, y + drift);
    ctx.strokeStyle = i % 3 ? 'rgba(101,77,65,0.13)' : 'rgba(255,255,249,0.7)';
    ctx.lineWidth = 0.35 + random() * 0.55;
    ctx.stroke();
  }
  return ctx.canvas;
}

function stationery(height, colors, grain) {
  const ctx = canvas(WIDTH, height);
  const wash = ctx.createLinearGradient(0, 0, WIDTH * 0.8, height);
  colors.forEach((color, i) => wash.addColorStop(i / (colors.length - 1), color));
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, WIDTH, height);
  // Closely spaced laid wires and much finer, widely spaced chain wires.
  for (let y = 1; y < height; y += 3.7) {
    ctx.fillStyle = 'rgba(137,112,84,0.045)';
    ctx.fillRect(0, y, WIDTH, 0.65);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, y + 0.75, WIDTH, 0.75);
  }
  ctx.fillStyle = 'rgba(142,118,96,0.044)';
  for (let x = 19; x < WIDTH; x += 63) ctx.fillRect(x, 0, 1.15, height);
  ctx.fillStyle = ctx.createPattern(grain, 'repeat');
  ctx.fillRect(0, 0, WIDTH, height);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  return ctx;
}

function stroke(ctx, path, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(path);
}

function emboss(ctx, path, color, width, relief = 'rgba(255,253,230,0.86)') {
  ctx.save();
  ctx.translate(0.6, 1.1);
  stroke(ctx, path, relief, width + 0.5);
  ctx.restore();
  stroke(ctx, path, color, width);
}

function gilt(ctx) {
  const foil = ctx.createLinearGradient(0, 0, ctx.canvas.width, ctx.canvas.height * 0.42);
  const stops = ['#a18763', '#c8ac75', '#9d8157', '#d8c28f', '#97744f', '#bf9d69'];
  stops.forEach((color, i) => foil.addColorStop(i / (stops.length - 1), color));
  return foil;
}

function unevenFrame(ctx, inset, width, foil, seed, relief) {
  const right = ctx.canvas.width - inset, bottom = ctx.canvas.height - inset;
  const points = [[inset, inset], [right, inset], [right, bottom], [inset, bottom], [inset, inset]];
  const path = new Path2D();
  path.moveTo(inset, inset);
  const random = randomSource(seed);
  for (let side = 1; side < points.length; side++) {
    const [x, y] = points[side - 1];
    const dx = points[side][0] - x, dy = points[side][1] - y;
    const length = Math.hypot(dx, dy), segments = Math.ceil(length / 14);
    for (let i = 1; i <= segments; i++) {
      const t = i / segments, wobble = i === segments ? 0 : (random() - 0.5) * 1.6;
      path.lineTo(x + dx * t - dy / length * wobble, y + dy * t + dx / length * wobble);
    }
  }
  path.closePath();
  emboss(ctx, path, foil, width, relief);
}

// Copperplate-style tapered needles along a curved fir twig.
function fir(path, x, y, length, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const point = (t, normal) => {
    const u = length * t, v = normal + length * 0.085 * Math.sin(Math.PI * t);
    return [x + u * c - v * s, y + u * s + v * c];
  };
  path.moveTo(...point(0, 0));
  path.quadraticCurveTo(...point(0.5, length * 0.042), ...point(1, 0));
  const count = Math.max(8, Math.round(length / 6));
  for (let i = 0; i < count; i++) {
    const t = 0.06 + i / count * 0.85;
    for (const sign of [-1, 1]) {
      const start = t + (sign > 0 ? 0.017 : 0);
      const span = (0.062 + 0.085 * Math.sin(Math.PI * start)) * (1.14 - 0.52 * start) * length;
      const end = Math.min(1.02, start + 0.13 + 0.04 * Math.sin(i * 2.4));
      path.moveTo(...point(start, 0));
      path.quadraticCurveTo(...point(start + 0.038, span * sign * 0.53), ...point(end, sign * span));
    }
  }
}

function flower(path, x, y, r, phase = 0) {
  for (let i = 0; i < 6; i++) {
    const a = phase + i * TAU / 6;
    const p = (d, n) => [x + Math.cos(a) * d - Math.sin(a) * n, y + Math.sin(a) * d + Math.cos(a) * n];
    path.moveTo(...p(r * 0.18, 0));
    path.bezierCurveTo(...p(r * 0.45, -r * 0.29), ...p(r * 0.78, -r * 0.25), ...p(r, 0));
    path.bezierCurveTo(...p(r * 0.72, r * 0.11), ...p(r * 0.58, r * 0.41), ...p(r * 0.18, 0));
    path.moveTo(...p(r * 0.3, 0));
    path.lineTo(...p(r * 0.75, -r * 0.025));
  }
  path.moveTo(x + 0.17 * r, y);
  path.arc(x, y, r * 0.17, 0, TAU);
}

function sparkle(path, x, y, r) {
  path.moveTo(x, y - r);
  for (let i = 1; i <= 8; i++) {
    const a = i * Math.PI / 4 - Math.PI / 2;
    const length = i % 2 ? r * 0.20 : r;
    path.lineTo(x + Math.cos(a) * length * 0.75, y + Math.sin(a) * length);
  }
  path.closePath();
}

function winterSpray(ctx, x, y, scale, angle, ink, relief) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  const stems = new Path2D();
  stems.moveTo(0, 0);
  stems.bezierCurveTo(31, -31, 77, -35, 172, -31);
  fir(stems, 12, -12, 96, -1.27);
  fir(stems, 34, -23, 78, -0.98);
  fir(stems, 69, -30, 86, -0.50);
  fir(stems, 94, -31, 92, 0.045);
  stems.moveTo(6, -7);
  stems.quadraticCurveTo(2, -43, 17, -69);
  stems.moveTo(8, -46);
  stems.quadraticCurveTo(-2, -57, -5, -65);
  stems.moveTo(11, -52);
  stems.quadraticCurveTo(26, -57, 31, -65);
  for (const [bx, by, r] of [[17,-73,4],[-6,-68,3.5],[32,-68,3.2]]) {
    stems.moveTo(bx + r, by);
    stems.arc(bx, by, r, 0, TAU);
  }
  emboss(ctx, stems, ink, 1.13, relief);
  const blossoms = new Path2D();
  flower(blossoms, 48, -30, 13.4, 0.13);
  flower(blossoms, 88, -32, 8.7, -0.29);
  sparkle(blossoms, 40, -84, 5.5);
  sparkle(blossoms, 147, -50, 4.5);
  sparkle(blossoms, 173, -39, 3);
  emboss(ctx, blossoms, '#a17a51', 1.0, relief);
  ctx.restore();
}

function sampleWash({ width, height, values }, u, v) {
  const x = u * (width - 1), y = v * (height - 1);
  const ix = Math.min(Math.floor(x), width - 2), iy = Math.min(Math.floor(y), height - 2);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const i = iy * width + ix;
  const top = values[i] + (values[i + 1] - values[i]) * sx;
  const bottom = values[i + width] + (values[i + width + 1] - values[i + width]) * sx;
  return top + (bottom - top) * sy;
}

function pageArtwork() {
  const ctx = canvas(WIDTH, 758);
  const wash = canvas(384, 284);
  const random = randomSource(2749);
  const layers = [[9, 7, 11], [28, 21, 8], [81, 59, 5]].map(([width, height, strength]) => ({
    width, height, strength,
    values: Float32Array.from({ length: width * height }, () => random() - .5),
  }));
  const { width, height } = wash.canvas;
  const image = wash.createImageData(width, height);
  // Uneven formation in the cotton pulp, with a little more color at the deckle.
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const u = x / (width - 1), v = y / (height - 1);
    const edge = Math.max(0, 1 - Math.min(x, width - 1 - x, y, height - 1 - y) / 2.8);
    let tint = 3 * (random() - .5) - 5 * edge * edge;
    for (const layer of layers) tint += layer.strength * sampleWash(layer, u, v);
    const i = 4 * (y * width + x);
    image.data[i] = 235 + .84 * tint;
    image.data[i + 1] = 225 + tint;
    image.data[i + 2] = 207 + 1.12 * tint;
    image.data[i + 3] = 255;
  }
  wash.putImageData(image, 0, 0);
  ctx.drawImage(wash.canvas, 0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [count, dye, weight] of [[1850, 'rgba(116,97,77,0.18)', .46], [1120, 'rgba(255,249,231,0.42)', .58]]) {
    const fibres = new Path2D();
    for (let i = 0; i < count; i++) {
      const x = random() * ctx.canvas.width, y = random() * ctx.canvas.height;
      const angle = random() * TAU, length = 1.2 + 5.4 * random() ** 2;
      const dx = Math.cos(angle) * length, dy = Math.sin(angle) * length;
      const bend = .35 * (random() - .5);
      fibres.moveTo(x, y);
      fibres.quadraticCurveTo(x + .54 * dx - bend * dy, y + .54 * dy + bend * dx, x + dx, y + dy);
    }
    stroke(ctx, fibres, dye, weight);
  }
  const foil = gilt(ctx);
  const relief = 'rgba(251,243,227,0.38)';
  unevenFrame(ctx, 21, 1.65, foil, 298, relief);
  unevenFrame(ctx, 28, 0.83, foil, 754, relief);
  winterSpray(ctx, 40, 719, 1.02, 0, '#927d60', relief);
  winterSpray(ctx, 984, 42, 0.93, Math.PI, '#927d60', relief);
  return ctx.canvas;
}

function envelopeArtwork(grain, front) {
  const ctx = stationery(631, front ? ['#ad879b', '#d9b9c5', '#b595aa'] : ['#94788f', '#cfb3c5', '#af91a7'], grain);
  const foil = gilt(ctx);
  unevenFrame(ctx, 15, 1.1, foil, 522);
  if (front) {
    const folds = new Path2D('M 1 622 Q 178 482 370 336 M 1023 622 Q 842 478 651 337');
    emboss(ctx, folds, 'rgba(132,106,82,0.3)', 1.45);
    winterSpray(ctx, 408, 575, 1.20, 0.08, '#877152');
  } else {
    unevenFrame(ctx, 21, 0.75, foil, 331);
  }
  return ctx;
}

function lettering(ctx) {
  ctx.save();
  ctx.translate(771, 529);
  ctx.rotate(-0.075);
  ctx.font = '82px "Great Vibes", "Segoe Script", cursive';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff5d9';
  ctx.fillText('for you', 0.8, 1.65);
  ctx.fillStyle = '#967550';
  ctx.fillText('for you', 0, 0);
  const flourish = new Path2D('M -62 12 C -23 0 -7 18 31 13 C 46 11 58 8 67 5');
  emboss(ctx, flourish, '#b39870', 0.9);
  ctx.restore();
}

function flapArtwork(grain) {
  const ctx = stationery(446, ['#d4b4c1', '#c5a2b5', '#a5859e'], grain);
  const bevel = new Path2D('M 0 2 L 512 444 L 1024 2');
  emboss(ctx, bevel, '#b99e79', 3.2);
  const foil = gilt(ctx);
  for (const offset of [11, 16]) {
    const line = new Path2D();
    line.moveTo(offset, 0);
    line.lineTo(512, 443 - offset * 0.92);
    line.lineTo(1024 - offset, 0);
    emboss(ctx, line, foil, offset === 11 ? 1.45 : 0.78);
  }
  return ctx.canvas;
}

function waxArtwork() {
  const ctx = canvas(256, 256), bump = canvas(256, 256);
  const image = ctx.createImageData(256, 256), relief = bump.createImageData(256, 256);
  const random = randomSource(137);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      const dx = (x - 127.5) / 128, dy = (y - 127.5) / 128;
      const angle = Math.atan2(dy, dx), r = Math.hypot(dx, dy);
      const edge = 0.955 + 0.025 * Math.sin(3 * angle + 1) + 0.014 * Math.cos(7 * angle) + 0.008 * Math.sin(11 * angle);
      const lip = Math.exp(-Math.pow((r - edge + 0.092) / 0.064, 2));
      const pressed = Math.exp(-Math.pow((r - 0.706) / 0.023, 2));
      const light = -0.65 * dx - 0.72 * dy, grain = (random() - 0.5) * 5;
      const shade = light * 20 + (light * 38 + 8) * lip - pressed * 17 + grain;
      image.data[i] = 143 + shade;
      image.data[i + 1] = 52 + shade * 0.66;
      image.data[i + 2] = 64 + shade * 0.66;
      image.data[i + 3] = 255 * Math.min(1, Math.max(0, (edge - r) * 118));
      const elevation = 120 + lip * 78 - pressed * 34 + grain;
      relief.data[i] = relief.data[i + 1] = relief.data[i + 2] = elevation;
      relief.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  bump.putImageData(relief, 0, 0);
  const stamp = new Path2D();
  stamp.arc(128, 128, 84, 0, TAU);
  stamp.moveTo(207, 128);
  stamp.arc(128, 128, 79, 0, TAU);
  flower(stamp, 128, 125, 40, -Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) * TAU / 6 - Math.PI / 2;
    sparkle(stamp, 128 + 55 * Math.cos(a), 128 + 55 * Math.sin(a), 7);
  }
  for (const [surface, highlight, shadow] of [[ctx, '#c68378', '#753441'], [bump, '#d4d4d4', '#636363']]) {
    surface.save();
    surface.translate(-1.25, -1.65);
    stroke(surface, stamp, highlight, 3.6);
    surface.restore();
    stroke(surface, stamp, shadow, 2.8);
  }
  return { color: ctx.canvas, bump: bump.canvas };
}

export function createLetterArt(THREE) {
  const grain = paperGrain();
  const front = envelopeArtwork(grain, true);
  // Preserve the unlettered engraving for a clean repaint when the font resolves.
  const labelArea = [606, 417, 326, 165];
  const unlettered = front.getImageData(...labelArea);
  lettering(front);
  const wax = waxArtwork();
  const textures = {};
  const sources = { page: pageArtwork(), front: front.canvas, back: envelopeArtwork(grain, false).canvas,
    flap: flapArtwork(grain), wax: wax.color, waxBump: wax.bump };
  for (const [name, source] of Object.entries(sources)) {
    const texture = new THREE.CanvasTexture(source);
    texture.name = `Intro stationery ${name}`;
    if (name !== 'waxBump') texture.colorSpace = THREE.SRGBColorSpace;
    textures[name] = texture;
  }
  let disposed = false;
  if (document.fonts && !document.fonts.check('82px "Great Vibes"', 'for you')) {
    document.fonts.load('82px "Great Vibes"', 'for you').then(() => {
      if (disposed) return;
      front.putImageData(unlettered, labelArea[0], labelArea[1]);
      lettering(front);
      textures.front.needsUpdate = true;
    }).catch(() => {}); // The system script was already painted synchronously.
  }
  return { ...textures, dispose() {
    if (disposed) return;
    disposed = true;
    for (const texture of Object.values(textures)) {
      texture.dispose();
      texture.image.width = texture.image.height = 1;
    }
  } };
}
