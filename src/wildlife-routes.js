export const wildlifeEntry = 19;
export const wildlifePeriod = 22;
export const sceneNames = ['alpineValley', 'frozenLake', 'frostedWoods'];

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export function smooth(a, b, x) {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
}

// Valley tracks follow the dry side of the tarn. The hares use the second and
// third lamp shoulders, with their runs offset from the posts and the fox bend.
// The lake tracks stay beyond the foreground ice and the woods tracks use gaps
// between grove rows; their last stretches turn into the respective fog banks.
const fox = [
  [[13.75, -9.65], [12.28, -8.55], [10.65, -6.81], [9.50, -5.94], [9.01, -5.26],
    [9.18, -4.53], [10.15, -4.31], [11.63, -4.91], [13.69, -7.02], [15.90, -9.80]],
  [[16.15, -29.1], [13.78, -28.55], [10.84, -27.9], [8.42, -28.36],
    [8.10, -29.64], [9.82, -31.47], [13.42, -32.64]],
  [[12.66, -14.40], [10.81, -13.17], [8.92, -11.83], [7.61, -10.94], [6.79, -11.32],
    [6.96, -12.43], [7.79, -13.33], [9.06, -13.83], [10.97, -14.34], [13.01, -15.06]],
  [[-16.95, -16.23], [-14.91, -14.54], [-12.67, -12.52], [-10.70, -10.90], [-9.73, -10.58],
    [-9.12, -11.23], [-9.72, -12.80], [-12.65, -15.74], [-15.27, -18.12]],
];
const foxOffsets = [[0.68, 0.46], [0.69, 0.70], [0.68, 0.50], [-0.62, 0.64]];
// Translate the second fox's track so both keep the same turning radius.
const followingFox = fox.map((path, index) => {
  const [dx, dz] = foxOffsets[index];
  return path.map(([x, z]) => [x + dx, z + dz]);
});
const hareA = [
  [[11.86, -9.61], [12.30, -8.98], [12.64, -8.86], [13.14, -9.12], [13.65, -9.71], [14.20, -10.19]],
  [[11.32, -27.87], [11.78, -27.33], [12.41, -26.93], [13.14, -27.15], [13.80, -27.72]],
  [[6.25, -12.73], [6.79, -12.91], [7.55, -12.89], [8.05, -13.20], [8.55, -13.66], [9.05, -14.64]],
];
const hareB = [
  [[16.74, -18.74], [17.05, -18.26], [17.39, -17.68], [17.65, -17.22], [17.88, -16.88], [18.13, -16.57]],
  [[15.59, -29.76], [15.96, -29.08], [16.58, -28.48], [17.03, -28.25], [17.43, -28.77]],
  [[9.04, -5.91], [9.48, -5.76], [10.18, -5.37], [10.61, -5.15], [11.22, -4.96], [11.76, -5.26]],
];
const reindeer = [
  [[15.0, -31.8], [12.2, -32.9], [9.5, -34.1], [6.4, -35.6], [3.9, -36.4]],
  [[15.3, -36.7], [12.1, -37.4], [8.9, -38.4], [5.5, -39.0], [2.8, -39.4]],
  [[15.6, -26.77], [13.31, -25.67], [11.51, -24.94], [9.38, -24.80], [7.15, -25.27], [5.3, -25.88]],
];

const foxGait = { stride: 1.10, duty: 0.416, phase: [0.00, -0.095, -0.46, -0.54], lift: [0.15, 0.19], moveAt: 0.92 };
const hareGait = { stride: 0.90, duty: 0.265, phase: [0.00, -0.062, -0.415, -0.472], lift: [0.21, 0.26], moveAt: 0.67 };
const deerGait = { stride: 1.76, duty: 0.53, phase: [0.00, -0.50, -0.47, -0.044], lift: [0.20, 0.23], moveAt: 0.84 };

export const herds = [
  { kind: 'fox', key: 'foxes', gait: foxGait, fade: [0.73, 6.44, 7.68],
    beats: [[0, 0], [2.56, 0.374], [4.01, 0.374], [7.68, 1]],
    animals: [
      { id: 'fox-1', lanes: [0, 0, 0, 0], scale: 0.90, delay: 0.06, tint: 0.91, paths: fox },
      { id: 'fox-2', lanes: [0, 0, 0, 0], scale: 0.80, delay: 0.55, tint: 1.10, paths: followingFox },
    ] },
  { kind: 'hare', key: 'hares', gait: hareGait, fade: [0.59, 4.61, 5.55],
    beats: [[0, 0], [0.53, 0], [2.10, 0.45], [2.82, 0.45], [5.55, 1]],
    animals: [
      { id: 'hare-1', lanes: [0, 0, 0], scale: 0.86, delay: 0.94, tint: 1.02, paths: hareA },
      { id: 'hare-2', lanes: [0, 0, 0], scale: 0.79, delay: 1.89, tint: 0.87, paths: hareB },
    ] },
  { kind: 'reindeer', key: 'reindeer', gait: deerGait, fade: [0.91, 5.28, 6.64],
    beats: [[0, 0], [6.64, 1]],
    animals: [
      { id: 'reindeer-1', lanes: [0, 0, 0], scale: 0.91, delay: 0.06, tint: 1.02, paths: reindeer },
      { id: 'reindeer-2', lanes: [0.83, 0.85, 0.66], scale: 0.81, delay: 0.77, tint: 0.87, paths: reindeer },
      { id: 'reindeer-3', lanes: [-0.72, -0.69, -0.63], scale: 0.75, delay: 1.46, tint: 1.12, paths: reindeer },
    ] },
];

const samples = 96;
const ramp = 0.17;

function samplePath(track, distance, out) {
  // Extend the tangent beyond the ends so early/late footsteps still have room.
  const d = clamp(distance, 0, track.length), sample = d * samples / track.length;
  const index = Math.min(samples - 1, Math.floor(sample)), u = sample - index;
  const a = track.points[index], b = track.points[index + 1];
  const tx = lerp(a.tx, b.tx, u), tz = lerp(a.tz, b.tz, u), inv = 1 / Math.hypot(tx, tz);
  out.tx = tx * inv;
  out.tz = tz * inv;
  out.x = lerp(a.x, b.x, u) + (distance - d) * out.tx;
  out.z = lerp(a.z, b.z, u) + (distance - d) * out.tz;
  return out;
}

function progress(u) {
  if (u < ramp) return u * u / (2 * ramp * (1 - ramp));
  if (u > 1 - ramp) return 1 - (1 - u) ** 2 / (2 * ramp * (1 - ramp));
  return (u - ramp / 2) / (1 - ramp);
}

function timeAtProgress(p) {
  const edge = ramp / (2 * (1 - ramp));
  if (p < edge) return Math.sqrt(2 * ramp * (1 - ramp) * p);
  if (p > 1 - edge) return 1 - Math.sqrt(2 * ramp * (1 - ramp) * (1 - p));
  return ramp / 2 + p * (1 - ramp);
}

export function followTrack(track, time, out) {
  const { beats, length } = track;
  let i = 1;
  while (i < beats.length - 1 && time > beats[i][0]) i++;
  const [start, from] = beats[i - 1], [end, to] = beats[i];
  const u = clamp((time - start) / (end - start));
  out.distance = length * lerp(from, to, progress(u));
  out.speed = length * (to - from) / ((end - start) * (1 - ramp)) * clamp(Math.min(u, 1 - u) / ramp);
  return samplePath(track, out.distance, out);
}

export function sampleStride(track, body, movement, i, out, next) {
  const leg = track.legs[i], { stride, duty, phase, scale } = track;
  const cycles = body.distance / stride + phase[i], cycle = Math.floor(cycles), p = cycles - cycle;
  const swing = p > duty ? (p - duty) / (1 - duty) : 0;
  const plant = (cycle - phase[i] + duty * 0.5) * stride + leg.paw * scale;
  samplePath(track, plant, out);
  samplePath(track, plant + stride, next);
  const blend = smooth(0, 1, swing), side = (i % 2 === 0 ? 1 : -1) * scale * leg.hip[2];
  const x = lerp(out.x - out.tz * side, next.x - next.tz * side, blend);
  const z = lerp(out.z + out.tx * side, next.z + next.tx * side, blend);
  const neutralX = body.x + body.tx * leg.paw * scale - body.tz * side;
  const neutralZ = body.z + body.tz * leg.paw * scale + body.tx * side;
  out.tx = lerp(body.tx, lerp(out.tx, next.tx, blend), movement);
  out.tz = lerp(body.tz, lerp(out.tz, next.tz, blend), movement);
  out.x = lerp(neutralX, x, movement);
  out.z = lerp(neutralZ, z, movement);
  out.swing = Math.sin(Math.PI * swing) * movement;
  out.phase = p;
  return out;
}

export function movementAt(track, speed) {
  return smooth(0.06, track.moveAt, speed);
}

export function makeTracks(THREE, paths, lanes, spec, gait, beats, scale) {
  const direction = new THREE.Vector3();
  return paths.map((path, environment) => {
    const center = new THREE.CatmullRomCurve3(path.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const lane = lanes[environment];
    const curve = lane === 0 ? center : new THREE.CatmullRomCurve3(center.getPoints(24).map((p, i) => {
      center.getTangent(i / 24, direction);
      return p.set(p.x - direction.z * lane, 0, p.z + direction.x * lane);
    }));
    curve.arcLengthDivisions = 240;
    const points = curve.getSpacedPoints(samples).map((p, i) => {
      curve.getTangentAt(i / samples, direction);
      return { x: p.x, z: p.z, tx: direction.x, tz: direction.z };
    });
    const track = { points, beats, length: curve.getLength(), scale, ...gait,
      stride: gait.stride * scale, legs: [spec.fore, spec.fore, spec.hind, spec.hind], events: [] };
    const body = {}, foot = {}, next = {};
    for (let i = 0; i < 4; i++) for (let j = 1; j < beats.length; j++) {
      const [start, from] = beats[j - 1], [end, to] = beats[j];
      if (from === to) continue;
      const first = Math.ceil(from * track.length / track.stride + track.phase[i]);
      for (let cycle = first; ; cycle++) {
        const within = ((cycle - track.phase[i]) * track.stride / track.length - from) / (to - from);
        if (within >= 1) break;
        const time = lerp(start, end, timeAtProgress(clamp(within)));
        followTrack(track, time, body);
        const strength = movementAt(track, body.speed);
        if (strength < 0.47) continue;
        // A tiny forward sample chooses the planted side of the phase boundary.
        body.distance += 0.000001;
        sampleStride(track, body, strength, i, foot, next);
        track.events.push({ time, x: foot.x, z: foot.z, tx: foot.tx, tz: foot.tz, strength, leg: i });
      }
    }
    track.events.sort((a, b) => a.time - b.time || a.leg - b.leg);
    return track;
  });
}
