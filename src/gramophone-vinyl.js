const textures = new WeakMap();
const TAU = 2 * Math.PI;

function paint(size) {
  const pixels = new Uint8ClampedArray(size * size * 4);
  const center = size / 2;
  for (let row = 0; row < size; row++) {
    const y = (row + 0.5 - center) / center;
    for (let column = 0; column < size; column++) {
      const x = (column + 0.5 - center) / center;
      const r = Math.hypot(x, y);
      const i = (row * size + column) * 4;
      pixels[i + 3] = 255;
      if (r > 1.02) continue;
      const theta = Math.atan2(y, x);
      const grain = ((Math.imul(column + 7919, 1597334677) ^ Math.imul(row + 104729, 3812015801)) >>> 23) / 511;
      if (r < 0.344) {
        const rr = r / 0.344;
        const petals = Math.cos(6 * theta + 6.8 * rr);
        const rose = Math.max(0, 1 - 34 * Math.abs(rr - (0.38 + 0.14 * petals)));
        const inner = Math.max(0, 1 - 47 * Math.abs(rr - (0.21 + 0.09 * Math.cos(5 * theta - 6 * rr))));
        const rings = Math.max(0, 1 - 115 * Math.abs(rr - 0.91)) + 0.64 * Math.max(0, 1 - 111 * Math.abs(rr - 0.83));
        const dots = Math.pow(Math.abs(Math.cos(theta * 24)), 20) * Math.max(0, 1 - 49 * Math.abs(rr - 0.73));
        const foil = (rose * 0.85 + inner * 0.67 + rings + dots * 0.73) * (0.76 + 0.24 * Math.sin(2 * theta + rr * 11));
        pixels[i] = 70 + 115 * foil + 8 * grain;
        pixels[i + 1] = 29 + 103 * foil + 4 * grain;
        pixels[i + 2] = 57 + 66 * foil + 5 * grain;
      } else {
        const cloud = 0.5 + 0.5 * Math.sin(8 * x + 9 * y + 2.6 * Math.sin(8 * y - 4 * x));
        const lane = Math.pow(0.5 + 0.5 * Math.sin(2 * theta + 6.4 * r + 0.87 * Math.sin(7 * r)), 9);
        const nebula = lane * (0.17 + 0.83 * cloud) * (0.64 + 0.36 * Math.sin(26 * r + 3 * theta));
        const groove = 0.5 + 0.5 * Math.cos(TAU * (r * 221.0 - theta / TAU));
        const track = Math.max(0, 1 - 410 * Math.min(Math.abs(r - 0.91), Math.abs(r - 0.76), Math.abs(r - 0.59), Math.abs(r - 0.414)));
        const stars = grain > 0.996 ? 22 * (0.15 + cloud * lane) : 0;
        pixels[i] = 19 + 33 * nebula + 10 * groove + 27 * track + 5 * grain + stars;
        pixels[i + 1] = 19 + 12 * nebula + 7 * groove + 14 * track + 4 * grain + stars * 0.76;
        pixels[i + 2] = 35 + 28 * cloud + 12 * groove + 11 * track + 5 * grain + stars;
      }
    }
  }
  return pixels;
}

export function createVinylTexture(THREE) {
  if (textures.has(THREE)) return textures.get(THREE);
  const canvas = globalThis.document?.createElement('canvas');
  const context = canvas?.getContext('2d');
  const size = context ? 2048 : 1024;
  const pixels = paint(size);
  let map;
  if (context) {
    canvas.width = canvas.height = size;
    const image = context.createImageData(size, size);
    image.data.set(pixels);
    context.putImageData(image, 0, 0);
    map = new THREE.CanvasTexture(canvas);
  } else {
    map = new THREE.DataTexture(new Uint8Array(pixels.buffer), size, size);
    map.flipY = true;
  }
  map.name = 'Midnight indigo pressed grooves and rose-gold foil';
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 8;
  map.needsUpdate = true;
  const texture = { map, size, source: context ? 'canvas' : 'computed' };
  textures.set(THREE, texture);
  return texture;
}
