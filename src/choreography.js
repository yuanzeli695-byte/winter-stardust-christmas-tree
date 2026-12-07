export const SHOW = { spiral: 2.2, ornaments: 6.8, ribbon: 10.5, aurora: 13, star: 13.74, greeting: 15.3 };
export const TREE = { height: 11, baseRadius: 5.8, tiers: 24, skirt: 1.22 };
export const PALETTE = {
  indigo: '#242953', violet: '#252044', glacier: '#5d93e0', frost: '#eef6ff',
  champagne: '#ffc98a', ivory: '#fff6e0', aurora: '#2fe8a6',
};
export const TAU = Math.PI * 2;

export function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// u runs from the hem of the lowest boughs to the crown.
export function canopyRadius(u) {
  const belly = Math.sin(Math.PI * u);
  const hem = Math.exp(-u * u * 72);
  return TREE.baseRadius * Math.pow(1 - u, 1.04) * (0.92 + 0.22 * belly + 0.08 * hem - 0.08 * u);
}

export function orbPath(k, u, target) {
  const a = k * (TAU / 3) + TAU * 1.86 * u - 0.22;
  const r = canopyRadius(u) * (0.67 + 0.15 * Math.sin(u * Math.PI)) + 0.55 * Math.sin(Math.PI * u);
  return target.set(r * Math.cos(a), 0.48 + (TREE.height - 0.37) * u, r * Math.sin(a));
}

export function soloPath(u, target) {
  const a = -0.72 + TAU * 3.04 * u + 0.18 * Math.sin(TAU * u * 1.8);
  const hem = canopyRadius(u);
  const fold = 1 + 0.063 * Math.sin(4 * a + 2.6 * u) + 0.049 * Math.sin(7 * a - 8 * u);
  const r = hem * fold + 0.65 * Math.pow(1 - u, 0.8);
  const y = 0.65 + (TREE.height - 0.54) * u + Math.sin(Math.PI * u) * (0.14 * Math.sin(2 * a) + 0.09 * Math.cos(5 * a));
  return target.set(r * Math.cos(a), y, r * Math.sin(a));
}

export const pathGLSL = /* glsl */`
  const float TAU = 6.28318530718;
  const float TREE_HEIGHT = ${TREE.height.toFixed(1)};
  const float TREE_RADIUS = ${TREE.baseRadius.toFixed(1)};
  const float PI = TAU / 2.0;

  float canopyRadius(float u) {
    float belly = sin(PI * u);
    float hem = exp(-u * u * 72.0);
    return TREE_RADIUS * pow(max(0.0, 1.0 - u), 1.04) * (0.92 + 0.22 * belly + 0.08 * hem - 0.08 * u);
  }

  vec3 orbPath(float k, float u) {
    float a = k * (TAU / 3.0) + TAU * 1.86 * u - 0.22;
    float r = canopyRadius(u) * (0.67 + 0.15 * sin(u * PI)) + 0.55 * sin(PI * u);
    return vec3(r * cos(a), 0.48 + (TREE_HEIGHT - 0.37) * u, r * sin(a));
  }

  vec3 soloPath(float u) {
    float a = -0.72 + TAU * 3.04 * u + 0.18 * sin(TAU * u * 1.8);
    float fold = 1.0 + 0.063 * sin(4.0 * a + 2.6 * u) + 0.049 * sin(7.0 * a - 8.0 * u);
    float r = canopyRadius(u) * fold + 0.65 * pow(max(0.0, 1.0 - u), 0.8);
    float y = 0.65 + (TREE_HEIGHT - 0.54) * u + sin(PI * u) * (0.14 * sin(2.0 * a) + 0.09 * cos(5.0 * a));
    return vec3(r * cos(a), y, r * sin(a));
  }
`;
