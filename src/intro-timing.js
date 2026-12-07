export const COVER_DISSOLVE = 1.4;
export const HEART = Object.freeze({ assembly: 2.2, holdEnd: 4.4, end: 5.6 });
export const CARDS_DURATION = 4.8;
export const LETTER = Object.freeze({
  glide: Object.freeze([0, 1]),
  wax: Object.freeze([.70, 1.60]),
  flap: Object.freeze([1.45, 2.55]),
  unfold: Object.freeze([2.20, 3.30]),
  write: Object.freeze([3.30, 6.50]),
  end: 9.0,
  shed: .70,
});
export const LANDING = Object.freeze({ core: .35, launch: 1.15, impact: 2.34, end: 2.60 });

// Frame deltas are in seconds. Tolerate roundoff when they sum to a cue.
const CUE_EPSILON = 1e-9;

export function reached(time, cue) {
  return time >= cue - CUE_EPSILON;
}

export function progress(start, end, time) {
  if (time <= start + CUE_EPSILON) return 0;
  if (reached(time, end)) return 1;
  return (time - start) / (end - start);
}

// CSS cubic-bezier(.22, 1, .36, 1), using x as time and solving for parameter t.
export function cinematic(t) {
  if (t <= 0 || t >= 1) return t <= 0 ? 0 : 1;
  let low = 0, high = 1;
  for (let i = 0; i < 16; i++) {
    const u = (low + high) * .5;
    const v = 1 - u;
    const x = 3 * v * u * (.22 * v + .36 * u) + u * u * u;
    if (x < t) low = u;
    else high = u;
  }
  const v = 1 - (low + high) * .5;
  return 1 - v * v * v;
}

export const cinematicGLSL = /* glsl */`
  float cinematic(float t) {
    if (t <= 0.0 || t >= 1.0) return clamp(t, 0.0, 1.0);
    float low = 0.0, high = 1.0;
    for (int i = 0; i < 16; ++i) {
      float u = (low + high) * .5;
      float v = 1.0 - u;
      float x = 3.0 * v * u * (.22 * v + .36 * u) + u * u * u;
      if (x < t) low = u;
      else high = u;
    }
    float v = 1.0 - (low + high) * .5;
    return 1.0 - v * v * v;
  }
`;
