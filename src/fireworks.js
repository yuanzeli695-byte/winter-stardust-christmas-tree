import { SHOW, TAU, TREE, randomGenerator } from './choreography.js'

const ASCENT_TIME = 0.88
const BURST_TIME = 5.1
const ROCKET_TAIL_TIME = 0.51
const HEART_DURATION = 7.7
const SHOW_CYCLE = 13.4
const SHOW_BEATS = [
  [0, -1], [1.72, 1], [4.02, -1], [6.18, 1], [8.86, -1], [10.68, 1],
]
const STRANDS_BY_QUALITY = [416, 284, 168]
const COMET_BY_QUALITY = [46, 33, 21]
const HEART_BY_QUALITY = [680, 510, 352]
const STRAND_SEGMENTS = 12
const SPARK_SAMPLES = 4
const HEART_SAMPLES = 4
const SALVO_CANOPY_TIME = 1.55
const SALVO_MOON_MARGIN = 0.010
const SALVO_HEART_WIDTH = 0.081
const SALVO_HEART_END = 0.030
const SALVO_ROCKET_BOX = { xmin: -2.6, xmax: 2.6, ymin: -17, ymax: 0, zmin: -7, zmax: 7 }
// Preferred centers run from landscape to portrait. Additional centers let the right
// pair reframe around the moon as the camera orbits.
const STAR_SALVO = [
  { offset: 0, side: -1, seed: 61231, depth: 42, light: 1.08, frost: 0,
    centers: [[0.323, 0.116, 0.185, 0.094], [0.295, 0.133, 0.161, 0.081]] },
  { offset: 0.13, side: 1, seed: 83269, depth: 44, light: 0.98, frost: 0.78,
    centers: [[0.918, 0.129, 0.813, 0.072], [0.731, 0.125, 0.800, 0.089], [0.853, 0.075, 0.787, 0.062]] },
  { offset: 0.34, side: -1, seed: 104159, depth: 44, light: 0.96, frost: 0.67,
    centers: [[0.153, 0.267, 0.168, 0.257], [0.178, 0.238, 0.199, 0.222]] },
  { offset: 0.55, side: 1, seed: 124907, depth: 42, light: 1.05, frost: 0,
    centers: [[0.829, 0.332, 0.844, 0.180], [0.880, 0.330, 0.787, 0.200], [0.931, 0.288, 0.867, 0.153], [0.867, 0.387, 0.865, 0.299]] },
]
const SALVO_START = SHOW.star + STAR_SALVO[0].offset - ASCENT_TIME
const SALVO_END = SHOW.star + STAR_SALVO.at(-1).offset + BURST_TIME

const burstVertex = /* glsl */ `
  attribute vec4 aMotion;
  attribute vec4 aWind;
  attribute vec4 aSpark;
  uniform float uAge, uAscent, uRadius, uRotation, uSeed, uSide, uRose, uFrost, uLight, uPixelRatio, uDepth;
  varying float vOpacity;
  varying vec3 vColor;

  void main() {
    float age = uAge - uAscent;
    float lag = aSpark.w;
    float t = max(0.0, age - lag * aSpark.x);
    float c = cos(uRotation), s = sin(uRotation);
    mat2 rotation = mat2(c, s, -s, c);
    vec2 radial = rotation * position.xz;
    vec2 tangent = vec2(-radial.y, radial.x);
    float phase = aWind.z + 6.28318 * uSeed;

    // Integrate quadratic drag. Outer stars keep travelling outward as the canopy bends.
    float travel = aMotion.x * log(1.0 + aMotion.y * t) / aMotion.y;
    float bend = t * t / (1.35 + t);
    vec2 eddy = vec2(sin(phase + t * (0.86 + 0.47 * aSpark.z)) - sin(phase),
                     cos(phase * 0.81 - t * (0.76 + 0.53 * aSpark.y)) - cos(phase * 0.81));
    vec2 wind = rotation * aWind.xy + vec2(0.08 * uSide, -0.045);
    vec2 swept = radial * travel + bend * (wind + eddy * aWind.w + tangent * 0.32 * sin(phase + t));
    float fall = aMotion.z * t * t / (1.0 + 0.19 * t);
    float y = position.y * travel - fall + bend * 0.16 * sin(phase - t * 1.31);
    vec3 point = vec3(swept.x, y, swept.y);

    float front = 0.5 + 0.5 * radial.y;
    float lifespan = 1.0 - smoothstep(aMotion.w * 0.52, aMotion.w, t);
    float dusk = 1.0 - smoothstep(4.06, ${BURST_TIME}, age);
    float light = smoothstep(0.016, 0.21, t) * lifespan * dusk * uLight * mix(0.60, 1.06, front);
    float wink = 0.5 + 0.5 * sin(phase * 3.23 + t * (10.0 + 11.0 * aSpark.y));
    float glitter = wink * wink * wink;
    float warmth = clamp(uRose + (aSpark.y - 0.5) * 0.42, 0.0, 1.0);
    vec3 ember = mix(vec3(1.38, 0.48, 0.105), vec3(1.54, 0.34, 0.29), warmth);
    vec3 star = mix(vec3(2.37, 1.66, 0.83), vec3(2.49, 1.31, 1.02), warmth);
    ember = mix(ember, vec3(1.36, 0.53, 0.69), uFrost);
    star = mix(star, vec3(2.28, 1.52, 1.72), uFrost);
    vColor = mix(ember, star, 0.18 + 0.39 * aSpark.z);

    #ifdef SPARK_POINTS
      float head = 1.0 - step(0.002, lag);
      point.xz += lag * 0.115 * eddy * smoothstep(0.12, 0.75, t);
      float emberLight = (0.22 + 0.68 * glitter) * exp(-2.65 * lag);
      vOpacity = light * mix(emberLight, 0.72 + 0.36 * glitter, head) * (0.62 + 0.38 * aSpark.z);
      vColor = mix(vColor, star, head * (0.61 + 0.34 * glitter));
      vec4 eye = modelViewMatrix * vec4(point * uRadius, 1.0);
      float size = mix(1.55 + 1.24 * glitter, 2.40 + 1.37 * aSpark.z + 0.85 * glitter, head);
      gl_PointSize = max(1.0, size * uPixelRatio * clamp(uDepth / max(1.0, -eye.z), 0.78, 1.24));
      gl_Position = projectionMatrix * eye;
    #else
      float taper = exp(-2.7 * lag) * (1.0 - smoothstep(0.66, 1.0, lag));
      float strand = 0.065 + 0.29 * aSpark.z * aSpark.z;
      vOpacity = light * strand * taper * (0.62 + 0.38 * wink);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(point * uRadius, 1.0);
    #endif
  }
`

const sparkFragment = /* glsl */ `
  uniform vec4 uMoonWindow, uSkyViewport;
  varying float vOpacity;
  varying vec3 vColor;
  void main() {
    float opacity = vOpacity;
    if (uMoonWindow.z > 0.0) {
      vec2 screen = (gl_FragCoord.xy - uSkyViewport.xy) / uSkyViewport.zw;
      vec2 distanceToMoon = (screen - uMoonWindow.xy) * vec2(uSkyViewport.z / uSkyViewport.w, 1.0);
      float d2 = dot(distanceToMoon, distanceToMoon);
      opacity *= smoothstep(uMoonWindow.z * uMoonWindow.z, uMoonWindow.w * uMoonWindow.w, d2);
    }
    #ifdef SPARK_POINTS
      vec2 delta = 2.0 * gl_PointCoord - 1.0;
      float r2 = dot(delta, delta);
      float halo = exp(-3.9 * r2), core = exp(-14.0 * r2);
      opacity *= (0.65 * halo + 0.43 * core) * (1.0 - smoothstep(0.62, 1.0, r2));
    #endif
    gl_FragColor = vec4(vColor, opacity);
    #include <colorspace_fragment>
  }
`

const cometVertex = /* glsl */ `
  uniform float uAge, uAscent, uRadius, uSide, uPixelRatio, uSeed, uLight, uRose;
  uniform vec3 uLaunchOffset;
  varying float vOpacity;
  varying vec3 vColor;
  void main() {
    float lag = position.x;
    float sampleAge = uAge - lag;
    float progress = clamp(sampleAge / uAscent, 0.0, 1.0);
    float height = 1.0 - pow(1.0 - progress, 1.32);
    float arc = sin(3.14159 * progress) * uRadius;
    float flutter = sin(sampleAge * 8.8 + position.y * 9.0 + uSeed * 8.0);
    vec3 point = uLaunchOffset * (1.0 - height);
    point.x += arc * (0.28 * uSide + 0.11 * flutter) + uRadius * lag * (position.y + 0.17 * flutter);
    point.y -= lag * lag * (0.48 + 0.27 * position.z);
    point.z += arc * 0.20 * sin(progress * 1.8 + uSeed * 3.0) + lag * position.z * 0.41;
    float head = 1.0 - step(0.001, lag);
    float embers = 1.0 - smoothstep(0.035, 0.43, lag);
    float lit = smoothstep(-0.014, 0.10, sampleAge) * (1.0 - step(uAscent, sampleAge));
    vOpacity = lit * mix(embers * (0.24 + 0.09 * flutter), 0.93, head);
    vec3 warm = mix(vec3(1.53, 0.74, 0.28), vec3(1.67, 0.58, 0.46), uRose);
    vColor = mix(warm, vec3(2.40, 1.80, 1.13), head);
    float size = mix((2.0 + 0.66 * flutter) * embers, 5.0 + 0.48 * flutter, head);
    if (uAge >= uAscent && head > 0.5) {
      float burstAge = uAge - uAscent;
      point = vec3(0.0);
      vOpacity = 0.92 * exp(-9.0 * burstAge) * (1.0 - smoothstep(0.17, ${ROCKET_TAIL_TIME}, burstAge));
      vColor = mix(vec3(3.03, 2.64, 2.02), warm, smoothstep(0.0, 0.31, burstAge));
      size = mix(12.0, 28.0, smoothstep(0.0, 0.33, burstAge));
    }
    vOpacity *= uLight;
    gl_PointSize = max(1.0, size * uPixelRatio);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 1.0);
  }
`

const heartVertex = /* glsl */ `
  attribute vec4 aRain;
  attribute vec4 aStar;
  uniform float uAge, uRadius, uPixelRatio, uSeed;
  varying float vOpacity;
  varying vec3 vColor;
  void main() {
    float lag = aStar.w;
    float t = max(0.0, uAge - lag * (0.27 + 0.28 * aStar.y));
    float release = 3.02 + 1.31 * aRain.w;
    float held = min(t, release);
    float falling = max(0.0, t - release);
    float phase = aStar.z + uSeed * 6.28318;
    float form = smoothstep(0.02 + 0.32 * aStar.y, 0.95 + 0.43 * aStar.y, held);
    float angle = 0.22 * sin(held * 0.81 - 0.96) + 0.055 * sin(uSeed * 6.28318);
    float c = cos(angle), s = sin(angle);
    vec3 point = vec3(c * position.x + s * position.z, position.y, c * position.z - s * position.x);
    point *= 0.10 + 0.90 * form;
    point.y -= (1.0 - form) * 0.29;
    point.x += (1.0 - form) * 0.12 * sin(phase + held * 2.7);
    float bend = falling * falling / (1.0 + 0.42 * falling);
    point.y -= 0.15 * falling + aRain.z * bend;
    point.xz += falling * aRain.xy + 0.051 * bend * vec2(sin(phase + falling * 1.42), cos(phase - falling));
    float released = smoothstep(0.01, 0.76, falling);
    float glow = 1.0 - smoothstep(1.33 + 0.49 * aStar.y, 2.80 + 0.64 * aStar.y, falling);
    glow *= smoothstep(0.04, 0.66, t) * (1.0 - smoothstep(6.91, ${HEART_DURATION}, uAge));
    float wink = 0.5 + 0.5 * sin(phase * 2.1 + t * (3.35 + 4.8 * aStar.y));
    float head = 1.0 - step(0.001, lag);
    vOpacity = glow * (0.62 + 0.38 * wink) * mix(released * exp(-2.4 * lag) * 0.56, 0.92, head);
    vec3 gold = vec3(2.28, 1.56, 0.72), rose = vec3(2.29, 0.85, 1.08);
    vColor = mix(mix(gold, rose, smoothstep(0.24, 0.83, aStar.x)), vec3(2.08, 1.14, 0.36), released);
    float size = mix(1.55, 2.08 + 1.53 * aStar.y + 0.48 * wink, head);
    gl_PointSize = max(1.0, size * uPixelRatio * (1.0 + 0.12 * position.z));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(point * uRadius, 1.0);
  }
`

function makeBurstGeometries(THREE) {
  const random = randomGenerator(641918)
  const count = STRANDS_BY_QUALITY[0]
  const vertices = count * (STRAND_SEGMENTS + 1)
  const positions = new Float32Array(vertices * 3)
  const motion = new Float32Array(vertices * 4)
  const wind = new Float32Array(vertices * 4)
  const sparks = new Float32Array(vertices * 4)
  const lines = new Uint16Array(count * STRAND_SEGMENTS * 2)
  const points = new Uint16Array(count * SPARK_SAMPLES)
  for (let i = 0; i < count; i++) {
    const y = 2 * random() - 1
    const azimuth = random() * TAU
    const horizontal = Math.sqrt(1 - y * y)
    const direction = [horizontal * Math.cos(azimuth), y, horizontal * Math.sin(azimuth)]
    const speed = 2.7 + 7.6 * Math.pow(random(), 0.68)
    const flight = [speed, 0.96 + 1.65 * random(), 0.53 + 0.89 * random(), 2.30 + 2.38 * random()]
    const gust = random() * TAU
    const push = 0.21 + 1.22 * random()
    const flow = [push * Math.cos(gust), push * Math.sin(gust), random() * TAU, 0.23 + 0.61 * random()]
    const trail = 0.43 + 1.11 * Math.pow(random(), 1.3)
    const hue = random(), brightness = random(), spacing = 0.80 + 0.48 * random()
    const first = i * (STRAND_SEGMENTS + 1)
    for (let j = 0; j <= STRAND_SEGMENTS; j++) {
      const vertex = first + j
      positions.set(direction, vertex * 3)
      motion.set(flight, vertex * 4)
      wind.set(flow, vertex * 4)
      sparks.set([trail, hue, brightness, Math.pow(j / STRAND_SEGMENTS, spacing)], vertex * 4)
      if (j < STRAND_SEGMENTS) lines.set([vertex, vertex + 1], (i * STRAND_SEGMENTS + j) * 2)
    }
    points.set([first, first + 2, first + 4 + Math.floor(2 * random()), first + 8 + Math.floor(3 * random())], i * SPARK_SAMPLES)
  }
  const attributes = {
    position: new THREE.BufferAttribute(positions, 3), aMotion: new THREE.BufferAttribute(motion, 4),
    aWind: new THREE.BufferAttribute(wind, 4), aSpark: new THREE.BufferAttribute(sparks, 4),
  }
  function indexedGeometry(indices) {
    const geometry = new THREE.BufferGeometry()
    for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, attribute)
    geometry.setIndex(new THREE.BufferAttribute(indices, 1))
    return geometry
  }
  return { trails: indexedGeometry(lines), stars: indexedGeometry(points) }
}

function makeCometGeometry(THREE) {
  const random = randomGenerator(972778)
  const positions = new Float32Array(COMET_BY_QUALITY[0] * 3)
  for (let i = 1; i < COMET_BY_QUALITY[0]; i++) {
    positions.set([0.014 + Math.pow(random(), 1.35) * 0.41, 2 * random() - 1, 2 * random() - 1], i * 3)
  }
  const geometry = new THREE.BufferGeometry()
  return geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
}

function makeHeartGeometry(THREE) {
  const random = randomGenerator(437519)
  // Sampling the outline by arc length keeps the cusp as delicate as the two lobes.
  const outline = new THREE.Curve()
  outline.getPoint = (u, out = new THREE.Vector3()) => {
    const t = u * TAU
    return out.set(Math.sin(t) ** 3, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 + 0.14, 0)
  }
  const count = HEART_BY_QUALITY[0]
  const positions = new Float32Array(count * HEART_SAMPLES * 3)
  const rain = new Float32Array(count * HEART_SAMPLES * 4)
  const stars = new Float32Array(count * HEART_SAMPLES * 4)
  const place = new THREE.Vector3()
  for (let i = 0; i < count; i++) {
    outline.getPointAt(random(), place)
    const onRim = random() < 0.59
    const z = onRim ? (random() + random() - 1) * 0.63 : (2 * random() - 1) * 0.98
    const radius = Math.sqrt(1 - z * z) * (onRim ? 0.92 + 0.10 * random() : 0.43 + 0.54 * Math.sqrt(random()))
    const position = [place.x * radius + (random() - 0.5) * 0.046, place.y * radius + (random() - 0.5) * 0.037, z * 0.51]
    const gravity = [(random() - 0.50) * 0.28, (random() - 0.50) * 0.22, 0.21 + 0.36 * random(), random()]
    const shade = random(), light = random(), phase = random() * TAU
    for (let j = 0; j < HEART_SAMPLES; j++) {
      const vertex = i * HEART_SAMPLES + j
      positions.set(position, vertex * 3)
      rain.set(gravity, vertex * 4)
      stars.set([shade, light, phase, j / HEART_SAMPLES], vertex * 4)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aRain', new THREE.BufferAttribute(rain, 4))
  geometry.setAttribute('aStar', new THREE.BufferAttribute(stars, 4))
  return geometry
}

function includePoint(box, x, y, z) {
  box.xmin = Math.min(box.xmin, x); box.xmax = Math.max(box.xmax, x)
  box.ymin = Math.min(box.ymin, y); box.ymax = Math.max(box.ymax, y)
  box.zmin = Math.min(box.zmin, z); box.zmax = Math.max(box.zmax, z)
}

function padWillowBox(box) {
  // A 0.26 s interval deviates from its chord by <0.38 local units (|p''| <44).
  // Afterimages can move another 0.23 sideways. Preserve both margins at every quality.
  box.xmin -= 0.65; box.xmax += 0.65
  box.ymin -= 0.40; box.ymax += 0.40
  box.zmin -= 0.65; box.zmax += 0.65
}

// Heads and delayed embers travel the same path. The opening also keeps a shorter
// envelope so the two bright canopies on each side get room before their long tails merge.
function willowEnvelope(geometry, seed, rotation, side = 1, salvo) {
  const { position, aWind, aMotion, aSpark } = geometry.attributes
  const c = Math.cos(rotation), s = Math.sin(rotation)
  const box = { xmin: -2.3, xmax: 1, ymin: 0, ymax: 0, zmin: -3, zmax: 3 }
  const { canopy, bands } = salvo ?? {}
  for (let i = 0; i < position.count; i += STRAND_SEGMENTS + 1) {
    const dx = c * position.getX(i) - s * position.getZ(i), dz = s * position.getX(i) + c * position.getZ(i)
    const wx = c * aWind.getX(i) - s * aWind.getY(i) + 0.08 * side, wz = s * aWind.getX(i) + c * aWind.getY(i) - 0.045
    const phase = aWind.getZ(i) + 6.28318 * seed, curl = aWind.getW(i)
    const phi = Math.sin(phase), psi = Math.cos(phase * 0.81)
    const xf = 0.86 + 0.47 * aSpark.getZ(i), zf = 0.76 + 0.53 * aSpark.getY(i)
    const speed = aMotion.getX(i), drag = aMotion.getY(i), gravity = aMotion.getZ(i), life = Math.min(BURST_TIME, aMotion.getW(i) + 0.23)
    const steps = Math.ceil(life / 0.26)
    // Include the unlit endpoint of a line segment that straddles the last live ember.
    for (let j = 1; j <= steps; j++) {
      const t = life * j / steps, bend = t * t / (1.35 + t), travel = speed * Math.log1p(drag * t) / drag
      const turn = 0.32 * Math.sin(phase + t)
      const x = dx * travel + bend * (wx + (Math.sin(phase + t * xf) - phi) * curl - dz * turn)
      const z = dz * travel + bend * (wz + (Math.cos(phase * 0.81 - t * zf) - psi) * curl + dx * turn)
      const y = position.getY(i) * travel - gravity * t * t / (1 + 0.19 * t) + 0.16 * bend * Math.sin(phase - t * 1.31)
      includePoint(box, x, y, z)
      if (salvo) {
        // Slabs preserve the relation between horizontal spread and the deep, narrow tail.
        const band = y < -15 ? 0 : y < -8 ? 1 : y < 0 ? 2 : 3
        includePoint(bands[band], x, y, z)
        if (t <= SALVO_CANOPY_TIME + 0.26) includePoint(canopy, x, y, z)
      }
    }
  }
  padWillowBox(box)
  if (salvo) {
    padWillowBox(canopy)
    for (const band of bands) padWillowBox(band)
    bands.push(SALVO_ROCKET_BOX)
  }
  return box
}

// Projecting (x,y,z) divides by (depth-z). Inverting that projection at each edge
// gives legal burst centers and the largest radius that fits this rectangle directly.
function fitSkyLane(fit, lane, left, top, right, bottom, preferredX, preferredY, ratio, p, box, lowest, pad) {
  const flashLeft = left + p.flash / p.aspect, flashRight = right - p.flash / p.aspect
  const flashTop = top + p.flash, flashBottom = bottom - p.flash
  if (flashLeft >= flashRight || flashTop >= flashBottom) return
  left += pad / p.aspect; right -= pad / p.aspect
  top += pad; bottom -= pad
  const minDepthTerm = edge => (edge - 0.5) * (edge < 0.5 ? box.zmax : box.zmin)
  const maxDepthTerm = edge => (edge - 0.5) * (edge < 0.5 ? box.zmin : box.zmax)
  const minX = minDepthTerm(left) + p.fx * box.xmin, maxX = maxDepthTerm(right) + p.fx * box.xmax
  const minY = minDepthTerm(top) - p.fy * box.ymax, maxY = maxDepthTerm(bottom) - p.fy * lowest
  // Only the central ignition flash needs the large halo margin. The moving stars have fine tips.
  const k = Math.min(ratio, (right - left) / (maxX - minX), (bottom - top) / (maxY - minY),
    (flashRight - left) / Math.max(1e-6, -minX), (right - flashLeft) / Math.max(1e-6, maxX),
    (flashBottom - top) / Math.max(1e-6, -minY), (bottom - flashTop) / Math.max(1e-6, maxY))
  if (k <= 0 || k * box.zmax >= 1) return
  const x = Math.max(left - k * minX, flashLeft, Math.min(right - k * maxX, flashRight, preferredX))
  const y = Math.max(top - k * minY, flashTop, Math.min(bottom - k * maxY, flashBottom, preferredY))
  const fraction = k / ratio
  const score = fraction - 0.46 * Math.hypot((x - preferredX) * p.aspect, y - preferredY) - 0.37 * Math.max(0, y - 0.34)
  // Keep an in-flight arrangement stable when two lanes are almost equally good.
  const stickiness = lane === fit.previousLane && fraction >= 0.54 ? 0.075 : 0
  if (score + stickiness <= fit.score) return
  fit.score = score + stickiness
  fit.lane = lane; fit.x = x; fit.y = y; fit.k = k; fit.scale = fraction
}

function projectedEnvelope(out, fit, box, lowest, p, pad) {
  const near = 1 - fit.k * box.zmax, far = 1 - fit.k * box.zmin
  const left = fit.x - 0.5 + p.fx * fit.k * box.xmin, right = fit.x - 0.5 + p.fx * fit.k * box.xmax
  const top = fit.y - 0.5 - p.fy * fit.k * box.ymax, bottom = fit.y - 0.5 - p.fy * fit.k * lowest
  out.left = Math.min(fit.x - p.flash / p.aspect, 0.5 + Math.min(left / near, left / far) - pad / p.aspect)
  out.right = Math.max(fit.x + p.flash / p.aspect, 0.5 + Math.max(right / near, right / far) + pad / p.aspect)
  out.top = Math.min(fit.y - p.flash, 0.5 + Math.min(top / near, top / far) - pad)
  out.bottom = Math.max(fit.y + p.flash, 0.5 + Math.max(bottom / near, bottom / far) + pad)
}

// A screen half-plane is linear in the local flight coordinates after multiplying
// through by (1 - k * z). This gives a conservative radius using only the cached box.
function planeSupport(box, nx, ny, edge, p) {
  const x = nx * p.fx * p.aspect, y = -ny * p.fy
  return x * (x < 0 ? box.xmin : box.xmax) + y * (y < 0 ? box.ymin : box.ymax) +
    edge * (edge < 0 ? box.zmin : box.zmax)
}

function radiusInPlane(boxes, fit, nx, ny, edge, p) {
  const room = edge - nx * fit.cx - ny * fit.cy
  if (room < p.flash) return 0
  let support = 1e-6
  for (const box of boxes) support = Math.max(support, planeSupport(box, nx, ny, edge - p.pad, p))
  return (room - p.pad) / support
}

const DIAGONAL = Math.SQRT1_2
const MOON_PLANES = [[-1, 0], [1, 0], [0, -1], [0, 1],
  [-DIAGONAL, -DIAGONAL], [-DIAGONAL, DIAGONAL], [DIAGONAL, -DIAGONAL], [DIAGONAL, DIAGONAL]]
const TREE_SLOPE = 0.77
const TREE_NORMAL = 1 / Math.hypot(1, TREE_SLOPE)

export function createFireworks({ THREE, scene, camera, getMoon, moonRadius = 0, onBurst }) {
  const root = new THREE.Group()
  root.name = 'Willow fireworks and heart constellation'
  scene.add(root)
  const { stars, trails } = makeBurstGeometries(THREE)
  const comet = makeCometGeometry(THREE)
  const heartGeometry = makeHeartGeometry(THREE)
  const crown = new THREE.Vector3(), eyeAnchor = new THREE.Vector3()
  const eyeMoon = new THREE.Vector3(), screenMoon = new THREE.Vector3()
  const moonWindow = { value: new THREE.Vector4() }, skyViewport = { value: new THREE.Vector4(0, 0, 1, 1) }
  const moon = { visible: false, x: 0, y: 0, disc: 0, guard: 0, feather: 0 }
  const projection = { aspect: 1, fx: 1, fy: 1, flash: 0.02, pad: 0.007 }
  const projectedBand = {}
  const renderSize = new THREE.Vector2()
  const layouts = new Map()
  let screenHeight = 720
  const { clamp, lerp, smoothstep } = THREE.MathUtils
  let previousTime = 0, previousEventTime = 0, activeQuality = -1
  const triggers = { manual: 0, cabin: 0, finaleRounds: 0, finaleShells: 0, heart: 0 }
  let lastCabinOrigin = null, lastRound = null
  const materialOptions = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }

  function updateMoon() {
    moon.visible = false
    moonWindow.value.set(0, 0, 0, 0)
    if (!camera?.isPerspectiveCamera) return
    const matrix = camera.projectionMatrix.elements
    projection.aspect = camera.aspect
    projection.fx = 0.5 * matrix[0]
    projection.fy = 0.5 * matrix[5]
    screenHeight = Math.max(1, globalThis.innerHeight || renderSize.y || 720)
    projection.flash = Math.max(0.012, 14.5 / screenHeight)
    projection.pad = Math.max(0.006, 4.5 / screenHeight)
    if (typeof getMoon !== 'function' || !(moonRadius > 0)) return
    const world = getMoon(eyeMoon)
    if (!world) return
    eyeMoon.copy(world).applyMatrix4(camera.matrixWorldInverse)
    const depth = -eyeMoon.z
    if (depth <= Math.max(moonRadius, camera.near) || depth - moonRadius > camera.far) return
    screenMoon.copy(eyeMoon).applyMatrix4(camera.projectionMatrix)
    moon.x = (screenMoon.x + 1) / 2
    moon.y = (1 - screenMoon.y) / 2
    // The projected limb expands off-axis. This bounds even the near side of a sphere.
    moon.disc = projection.fy * moonRadius * Math.hypot(1, eyeMoon.x / depth, eyeMoon.y / depth) / (depth - moonRadius)
    moon.guard = 1.45 * moon.disc + Math.max(0.015, 9 / screenHeight)
    moon.feather = moon.guard + Math.max(0.009, 5 / screenHeight)
    const rx = moon.feather / camera.aspect
    moon.visible = moon.x > -rx && moon.x < 1 + rx && moon.y > -moon.feather && moon.y < 1 + moon.feather
    if (moon.visible) moonWindow.value.set(moon.x, 1 - moon.y, moon.guard, moon.feather)
  }

  function syncViewport(renderer) {
    if (!moon.visible) return
    renderer.getCurrentViewport(skyViewport.value)
    renderer.getSize(renderSize)
  }

  function makePoints(geometry, vertexShader, uniforms) {
    const material = new THREE.ShaderMaterial({ ...materialOptions, uniforms, vertexShader, fragmentShader: sparkFragment, defines: { SPARK_POINTS: 1 } })
    const points = new THREE.Points(geometry, material)
    points.frustumCulled = false
    points.onBeforeRender = renderer => {
      syncViewport(renderer)
      uniforms.uPixelRatio.value = Math.min(2.5, renderer.getPixelRatio())
    }
    return points
  }

  function makeShell(kind) {
    const group = new THREE.Group()
    group.name = `${kind} willow`
    group.visible = false
    const uniforms = {
      uAge: { value: 0 }, uAscent: { value: ASCENT_TIME }, uRadius: { value: 1 }, uSide: { value: 1 },
      uRotation: { value: 0 }, uSeed: { value: 0 }, uLight: { value: 1 }, uRose: { value: 0 }, uFrost: { value: 0 },
      uDepth: { value: 60 }, uPixelRatio: { value: 1 }, uLaunchOffset: { value: new THREE.Vector3() },
      uMoonWindow: moonWindow, uSkyViewport: skyViewport,
    }
    const streaks = new THREE.LineSegments(trails, new THREE.ShaderMaterial({ ...materialOptions, uniforms, vertexShader: burstVertex, fragmentShader: sparkFragment }))
    streaks.frustumCulled = false
    streaks.onBeforeRender = syncViewport
    const sparks = makePoints(stars, burstVertex, uniforms)
    const rocket = makePoints(comet, cometVertex, uniforms)
    group.add(streaks, sparks, rocket)
    root.add(group)
    const placement = { previousLane: '', lane: '', score: 0, scale: 1, x: 0, y: 0, k: 0, bounds: {} }
    return { kind, group, uniforms, streaks, sparks, rocket, placement, start: -Infinity, seed: -1 }
  }

  // The opening and each gesture own their slots, even when they run together.
  const salvoShells = STAR_SALVO.map((cue, index) => {
    const shell = makeShell('salvo')
    seedShell(shell, SHOW.star + cue.offset - ASCENT_TIME, cue.seed, cue.side)
    const u = shell.uniforms
    u.uDepth.value = shell.depth = cue.depth
    u.uLight.value = cue.light
    u.uRose.value = cue.frost ? 0.48 : 0.06
    u.uFrost.value = cue.frost
    shell.cue = cue
    shell.upper = index < 2
    shell.canopy = { xmin: 0, xmax: 0, ymin: 0, ymax: 0, zmin: 0, zmax: 0 }
    shell.canopyEnvelope = [shell.canopy]
    shell.bands = Array.from({ length: 4 }, () => ({ xmin: Infinity, xmax: -Infinity, ymin: Infinity, ymax: -Infinity, zmin: Infinity, zmax: -Infinity }))
    willowEnvelope(trails, u.uSeed.value, u.uRotation.value, cue.side, shell)
    shell.placement.canopyBounds = {}
    return shell
  })
  const autoShells = Array.from({ length: 3 }, () => makeShell('auto'))
  const manualShells = Array.from({ length: 3 }, () => makeShell('manual'))
  const cabinShells = Array.from({ length: 2 }, () => makeShell('cabin'))
  const finaleShells = Array.from({ length: 6 }, () => makeShell('finale'))
  const allShells = [...autoShells, ...manualShells, ...cabinShells, ...finaleShells]
  const heartUniforms = { uMoonWindow: moonWindow, uSkyViewport: skyViewport, uAge: { value: 0 }, uRadius: { value: 1 }, uPixelRatio: { value: 1 }, uSeed: { value: 0 } }
  const heart = makePoints(heartGeometry, heartVertex, heartUniforms)
  heart.name = 'Rose-gold heart and falling embers'
  heart.visible = false
  root.add(heart)
  let heartStart = -Infinity

  function setQuality(quality) {
    const level = clamp(Math.round(quality) || 0, 0, 2)
    if (activeQuality === level) return
    activeQuality = level
    trails.setDrawRange(0, STRANDS_BY_QUALITY[level] * STRAND_SEGMENTS * 2)
    stars.setDrawRange(0, STRANDS_BY_QUALITY[level] * SPARK_SAMPLES)
    comet.setDrawRange(0, COMET_BY_QUALITY[level])
    heartGeometry.setDrawRange(0, HEART_BY_QUALITY[level] * HEART_SAMPLES)
  }

  function seedShell(shell, start, seed, side) {
    shell.start = start
    if (shell.seed === seed) return
    shell.seed = seed
    const random = randomGenerator(seed)
    shell.side = side
    shell.offsetX = (random() - 0.5) * 0.032
    shell.offsetY = (random() - 0.5) * 0.038
    shell.depth = 53 + random() * 14
    shell.scale = 0.88 + random() * 0.19
    shell.uniforms.uRotation.value = random() * TAU
    shell.uniforms.uSeed.value = random()
    shell.uniforms.uSide.value = side
    shell.uniforms.uAscent.value = ASCENT_TIME
    shell.uniforms.uLight.value = 0.82 + (67 - shell.depth) * 0.013
    shell.uniforms.uRose.value = 0.04 + random() * 0.24
    shell.uniforms.uDepth.value = shell.depth
  }

  function placeInSky(object, x, y, depth) {
    const projection = camera.projectionMatrix.elements
    object.position.set((2 * x - 1) * depth / projection[0], (1 - 2 * y) * depth / projection[5], -depth)
    object.position.applyMatrix4(camera.matrixWorld)
    object.quaternion.setFromRotationMatrix(camera.matrixWorld)
  }

  function salvoCandidates(shell, portrait, crownX, crownY) {
    const p = projection, { side, bands, upper } = shell
    const desired = lerp(0.026, 0.015, portrait) * (upper ? 1 : 0.94) / (2 * p.fy)
    const treeX = -side * TREE_NORMAL, treeY = TREE_SLOPE * TREE_NORMAL
    const treeEdge = treeX * crownX + treeY * crownY - 0.021 * TREE_NORMAL
    const mx = (moon.x - 0.5) * p.aspect, my = moon.y - 0.5
    return shell.cue.centers.map(([wideX, wideY, tallX, tallY], index) => {
      const x = lerp(wideX, tallX, portrait)
      let y = lerp(wideY, tallY, portrait)
      if (side > 0 && !upper && index === 3 && moon.visible) y = Math.max(y, Math.min(0.423, moon.y + moon.feather + 0.070))
      const fit = { x, y, cx: (x - 0.5) * p.aspect, cy: y - 0.5, k: desired, desired, index, moonPlane: null }
      const halfWidth = 0.5 * p.aspect - 0.010
      fit.k = Math.min(fit.k,
        radiusInPlane(bands, fit, -1, 0, halfWidth, p), radiusInPlane(bands, fit, 1, 0, halfWidth, p),
        radiusInPlane(bands, fit, 0, -1, 0.484, p), radiusInPlane(bands, fit, 0, 1, 0.065, p),
        radiusInPlane(bands, fit, treeX, treeY, treeEdge, p),
        Math.max(radiusInPlane(bands, fit, -side, 0, -side * crownX - SALVO_HEART_WIDTH, p),
          radiusInPlane(bands, fit, 0, -1, -crownY - SALVO_HEART_END, p)))
      if (moon.visible && fit.k > 0) {
        let limit = 0
        for (const plane of MOON_PLANES) {
          const [nx, ny] = plane
          const allowed = radiusInPlane(bands, fit, nx, ny, nx * mx + ny * my - moon.feather - SALVO_MOON_MARGIN, p)
          if (allowed <= limit) continue
          fit.moonPlane = plane
          limit = allowed
        }
        fit.k = Math.min(fit.k, limit)
      }
      return fit
    })
  }

  function placeSalvoPair(upper, lower, portrait, crownX, crownY) {
    const p = projection
    const high = salvoCandidates(upper, portrait, crownX, crownY)
    const low = salvoCandidates(lower, portrait, crownX, crownY)
    let bestScore = -Infinity, bestHigh, bestLow, highK, lowK
    for (const a of high) {
      for (const b of low) {
        const dx = b.cx - a.cx, dy = b.cy - a.cy, distance = Math.hypot(dx, dy)
        const nx = dx / distance, ny = dy / distance
        const edge = nx * a.cx + ny * a.cy + 0.58 * distance
        const ak = Math.min(a.k, radiusInPlane(upper.canopyEnvelope, a, nx, ny, edge - 0.005, p))
        const bk = Math.min(b.k, radiusInPlane(lower.canopyEnvelope, b, -nx, -ny, -edge - 0.005, p))
        const first = ak / a.desired, second = bk / b.desired
        const score = 0.95 * Math.min(first, second) + 0.6 * (first + second) - 0.040 * (a.index + b.index)
        if (score <= bestScore) continue
        bestScore = score
        bestHigh = a; bestLow = b; highK = ak; lowK = bk
      }
    }
    placeSalvoShell(upper, bestHigh, highK)
    placeSalvoShell(lower, bestLow, lowK)
  }

  function placeSalvoShell(shell, candidate, k) {
    const fit = shell.placement, p = projection
    Object.assign(fit, candidate, { k, scale: k / candidate.desired })
    const bounds = fit.bounds
    projectedEnvelope(bounds, fit, SALVO_ROCKET_BOX, SALVO_ROCKET_BOX.ymin, p, p.pad)
    for (const band of shell.bands) {
      projectedEnvelope(projectedBand, fit, band, band.ymin, p, p.pad)
      bounds.left = Math.min(bounds.left, projectedBand.left)
      bounds.right = Math.max(bounds.right, projectedBand.right)
      bounds.top = Math.min(bounds.top, projectedBand.top)
      bounds.bottom = Math.max(bounds.bottom, projectedBand.bottom)
    }
    projectedEnvelope(fit.canopyBounds, fit, shell.canopy, shell.canopy.ymin, p, p.pad)
    placeInSky(shell.group, fit.x, fit.y, shell.depth)
    const radius = k * shell.depth
    shell.uniforms.uRadius.value = radius
    shell.uniforms.uLaunchOffset.value.set(-shell.side * 1.56 * radius, -12.5 * radius, -0.42 * radius)
  }

  function renderSalvo(time) {
    const enabled = time >= SALVO_START && time < SALVO_END
    if (enabled && camera?.isPerspectiveCamera) {
      const p = projection, portrait = 1 - smoothstep(p.aspect, 0.54, 1.38)
      const x = 0.5 * p.aspect * crown.x, y = -0.5 * crown.y
      placeSalvoPair(salvoShells[0], salvoShells[2], portrait, x, y)
      placeSalvoPair(salvoShells[1], salvoShells[3], portrait, x, y)
    }
    for (const shell of salvoShells) {
      if (!enabled) {
        shell.group.visible = false
        continue
      }
      if (!camera?.isPerspectiveCamera) {
        shell.group.position.set(shell.side * (shell.upper ? 11 : 17) - 1.5, shell.upper ? 19 : 13, -20)
        shell.uniforms.uRadius.value = shell.upper ? 0.62 : 0.57
        shell.uniforms.uLaunchOffset.value.set(-shell.side * 1.0, -6.5, -0.23)
      }
      renderShell(shell, time)
    }
  }

  function placeRight(shell, x, y, radius, rise) {
    let layout = layouts.get(shell.seed)
    if (!layout) {
      const u = shell.uniforms
      layout = { box: willowEnvelope(trails, u.uSeed.value, u.uRotation.value), lane: '', aspect: camera.aspect }
      // Auto slots change hands as older shells expire. Keep their trajectory and lane by seed.
      if (layouts.size >= 32) layouts.delete(layouts.keys().next().value)
      layouts.set(shell.seed, layout)
    }
    const fit = shell.placement, box = layout.box
    const ratio = radius / shell.depth
    const lowest = Math.min(box.ymin, -rise / radius - 2.5)
    const p = projection, pad = Math.max(0.006, 4.5 / screenHeight)
    fit.previousLane = Math.abs(Math.log(camera.aspect / layout.aspect)) < 0.32 ? layout.lane : ''
    fit.score = -Infinity; fit.lane = 'unrestricted'; fit.x = x; fit.y = y; fit.k = ratio; fit.scale = 1
    if (moon.visible) {
      const left = Math.max(0.525, (crown.x + 1) * 0.5 + 0.025), right = 0.992, top = 0.012, bottom = 0.59
      const mx = moon.feather / p.aspect
      fitSkyLane(fit, 'above', left, top, right, Math.min(bottom, moon.y - moon.feather), x, y, ratio, p, box, lowest, pad)
      fitSkyLane(fit, 'below', left, Math.max(top, moon.y + moon.feather), right, bottom, x, y, ratio, p, box, lowest, pad)
      fitSkyLane(fit, 'left', left, top, Math.min(right, moon.x - mx), bottom, x, y, ratio, p, box, lowest, pad)
      fitSkyLane(fit, 'right', Math.max(left, moon.x + mx), top, right, bottom, x, y, ratio, p, box, lowest, pad)
    }
    layout.lane = fit.lane
    layout.aspect = camera.aspect
    projectedEnvelope(fit.bounds, fit, box, lowest, p, pad)
  }

  function placeSideShell(shell) {
    const { group, uniforms, side, depth } = shell
    if (camera?.isPerspectiveCamera) {
      const portrait = 1 - smoothstep(camera.aspect, 0.69, 1.12)
      const crownX = (1 + crown.x) * 0.5
      const distance = lerp(0.265, 0.368, portrait)
      const x = side < 0 ? clamp(crownX - distance, lerp(0.327, 0.135, portrait), 0.39) : clamp(crownX + distance, 0.72, 0.86)
      const y = side < 0 ? lerp(0.153, 0.30, portrait) : lerp(0.19, 0.226, portrait)
      const preferredX = clamp(x + shell.offsetX, 0.115, 0.884), preferredY = y + shell.offsetY
      const halfHeight = depth / camera.projectionMatrix.elements[5]
      const radius = halfHeight * 0.030 * shell.scale * Math.min(1, camera.aspect / 1.22)
      const rise = halfHeight * (side < 0 ? 0.15 : 0.185) * shell.scale
      let scale = 1
      if (side > 0 && typeof getMoon === 'function' && moonRadius > 0) {
        placeRight(shell, preferredX, preferredY, radius, rise)
        const fit = shell.placement
        placeInSky(group, fit.x, fit.y, depth)
        scale = fit.scale
      } else {
        placeInSky(group, preferredX, preferredY, depth)
        shell.placement.lane = ''
      }
      uniforms.uRadius.value = radius * scale
      uniforms.uLaunchOffset.value.set(-side * 1.26 * uniforms.uRadius.value, -rise * scale, -0.23)
    } else {
      group.position.set(side * 14 - 3, 17 + 16 * shell.offsetY, 25 - depth)
      uniforms.uRadius.value = shell.scale * 0.62
      uniforms.uLaunchOffset.value.set(-side * 0.8, -2.2, -0.23)
    }
  }

  function hearBurst(cue, clock, previous, side) {
    if (onBurst && cue > previous && cue <= clock && clock - previous < 0.32) onBurst(side);
  }

  function renderShell(shell, time, previous = previousTime) {
    const age = time - shell.start
    const ascent = shell.uniforms.uAscent.value
    shell.group.visible = age >= 0 && age < ascent + BURST_TIME
    if (!shell.group.visible) {
      if (age >= ascent + BURST_TIME && shell.kind !== 'salvo') shell.start = -Infinity
      return
    }
    if (shell.kind !== 'cabin' && shell.kind !== 'salvo') placeSideShell(shell)
    hearBurst(shell.start + ascent, time, previous, shell.side)
    shell.uniforms.uAge.value = age
    shell.streaks.visible = age >= ascent + 0.015
    shell.sparks.visible = shell.streaks.visible
    shell.rocket.visible = age < ascent + ROCKET_TAIL_TIME
  }

  function renderHeart(time) {
    const age = time - heartStart
    heart.visible = age >= 0 && age < HEART_DURATION
    if (!heart.visible) {
      if (age >= HEART_DURATION) heartStart = -Infinity
      return
    }
    hearBurst(heartStart + 0.36, time, previousEventTime, 0)
    heartUniforms.uAge.value = age
    if (camera?.isPerspectiveCamera) {
      const depth = 50
      const portrait = 1 - smoothstep(camera.aspect, 0.68, 1.15)
      placeInSky(heart, lerp(0.508, 0.50, portrait), lerp(0.112, 0.133, portrait), depth)
      heartUniforms.uRadius.value = depth / camera.projectionMatrix.elements[5] * Math.min(0.224, camera.aspect * 0.36)
    } else {
      heart.position.set(-2, 15.8, -19)
      heartUniforms.uRadius.value = 3.2
    }
  }

  function update(time, quality = 0, eventClock = time) {
    setQuality(quality)
    if (camera?.isPerspectiveCamera) {
      camera.updateWorldMatrix(true, false)
      crown.set(0, TREE.height, 0).project(camera)
    }
    updateMoon()
    renderSalvo(time)
    const showTime = time - SHOW.aurora
    let activeCount = 0
    if (showTime >= 0) {
      const startCycle = Math.max(0, Math.floor((showTime - BURST_TIME) / SHOW_CYCLE))
      const endCycle = Math.floor((showTime + ASCENT_TIME) / SHOW_CYCLE)
      for (let cycle = startCycle; cycle <= endCycle; cycle++) {
        for (let index = 0; index < SHOW_BEATS.length; index++) {
          const [offset, side] = SHOW_BEATS[index]
          const start = cycle * SHOW_CYCLE + offset - ASCENT_TIME
          const age = showTime - start
          if (age < 0 || age >= ASCENT_TIME + BURST_TIME) continue
          const launchTime = SHOW.aurora + start
          if (launchTime < SALVO_END && launchTime + ASCENT_TIME + BURST_TIME > SALVO_START) continue
          const shell = autoShells[activeCount++]
          seedShell(shell, launchTime, 19031 + (cycle * SHOW_BEATS.length + index) * 6739, side)
          renderShell(shell, time)
        }
      }
    }
    for (let i = activeCount; i < autoShells.length; i++) autoShells[i].group.visible = false
    for (const shell of manualShells) renderShell(shell, time)
    for (const shell of cabinShells) renderShell(shell, eventClock, previousEventTime)
    for (const shell of finaleShells) renderShell(shell, eventClock, previousEventTime)
    renderHeart(eventClock)
    previousTime = time
    previousEventTime = eventClock
  }

  function launch(time = previousTime) {
    const index = triggers.manual++
    seedShell(manualShells[index % manualShells.length], time, 78943 + index * 8917, index % 2 === 0 ? -1 : 1)
    return true
  }

  function launchCabin(anchor, eventClock = previousEventTime) {
    if (!anchor || !Number.isFinite(anchor.x) || !Number.isFinite(anchor.y) || !Number.isFinite(anchor.z)) return false
    const index = triggers.cabin++
    const shell = cabinShells[index % cabinShells.length]
    let depth = 62, halfHeight = 19, ascentFraction = 0.66, side = anchor.x < 0 ? -1 : 1
    if (camera?.isPerspectiveCamera) {
      camera.updateWorldMatrix(true, false)
      eyeAnchor.copy(anchor).applyMatrix4(camera.matrixWorldInverse)
      depth = Math.max(1, -eyeAnchor.z)
      halfHeight = depth / camera.projectionMatrix.elements[5]
      side = eyeAnchor.x < 0 ? -1 : 1
      ascentFraction = clamp(0.52 - eyeAnchor.y / halfHeight, 0.36, 0.95)
    }
    seedShell(shell, eventClock, 438781 + index * 4261, side)
    const u = shell.uniforms
    u.uAscent.value = 1.30
    u.uLight.value = 1.16
    u.uRose.value = 0.80
    u.uDepth.value = depth
    u.uRadius.value = halfHeight * 0.029 * Math.min(1, (camera?.aspect || 1.3) / 1.17)
    u.uLaunchOffset.value.set(side * halfHeight * 0.092, -halfHeight * ascentFraction, halfHeight * 0.055)
    // Keep the source and its burst fixed in the landscape when the viewer orbits.
    shell.group.position.copy(anchor).sub(u.uLaunchOffset.value)
    lastCabinOrigin = [anchor.x, anchor.y, anchor.z]
    return true
  }

  function launchFinaleRound(roundIndex = 0, eventClock = previousEventTime) {
    const round = Math.trunc(roundIndex) || 0
    const pattern = ((round % 3) + 3) % 3
    const firstSide = round % 2 === 0 ? -1 : 1
    const stagger = 0.22 + pattern * 0.055
    triggers.finaleRounds++
    lastRound = round
    for (let i = 0; i < 2; i++) {
      const index = triggers.finaleShells++
      const side = i === 0 ? firstSide : -firstSide
      const shell = finaleShells[index % finaleShells.length]
      seedShell(shell, eventClock + i * stagger, 536201 + index * 5653, side)
      shell.offsetX += side * [-0.048, 0.012, -0.017][pattern]
      shell.offsetY += [0.043, -0.026, 0.014][pattern] * (side < 0 ? 0.84 : 1)
      shell.scale *= [0.87, 0.99, 1.09][pattern]
      shell.uniforms.uRose.value = [0.36, 0.10, 0.52][pattern] + 0.10 * i
      shell.uniforms.uLight.value *= 1.08
    }
    return true
  }

  function launchHeart(eventClock = previousEventTime) {
    heartUniforms.uSeed.value = randomGenerator(363571 + triggers.heart++ * 9239)()
    heartStart = eventClock
    return true
  }

  function reset() {
    previousTime = previousEventTime = 0
    for (const key of Object.keys(triggers)) triggers[key] = 0
    lastCabinOrigin = lastRound = null
    layouts.clear()
    heartStart = -Infinity
    heart.visible = false
    for (const shell of salvoShells) shell.group.visible = false
    for (const shell of allShells) {
      shell.start = -Infinity
      shell.seed = -1
      shell.group.visible = false
    }
  }

  const active = shells => shells.reduce((count, shell) => count + Number(shell.group.visible), 0)
  const manualActive = () => active(manualShells)
  function inspectSalvoShell(shell) {
    const fit = shell.placement, p = projection
    const burstTime = SHOW.star + shell.cue.offset
    let moonGap = null
    if (moon.visible && fit.moonPlane) {
      const [nx, ny] = fit.moonPlane
      const edge = nx * (moon.x - 0.5) * p.aspect + ny * (moon.y - 0.5) - moon.feather
      const room = edge - nx * fit.cx - ny * fit.cy
      moonGap = room - p.flash
      for (const band of shell.bands) {
        const clearance = room - fit.k * planeSupport(band, nx, ny, edge, p)
        moonGap = Math.min(moonGap, clearance / (1 - fit.k * band.zmin) - p.pad)
      }
    }
    const bounds = camera?.isPerspectiveCamera ? fit.bounds : null
    return {
      side: shell.side, seed: shell.seed, color: shell.cue.frost ? 'frosted pink' : 'gold',
      offset: shell.cue.offset, launchTime: shell.start, burstTime,
      age: previousTime - shell.start, burstAge: previousTime - burstTime,
      center: bounds && { x: fit.x, y: fit.y }, scale: bounds ? fit.scale : 1,
      bounds: bounds && { ...bounds }, canopyBounds: bounds && { ...fit.canopyBounds }, moonGap,
    }
  }

  function inspect() {
    const age = previousEventTime - heartStart
    const rightShells = []
    for (const shell of allShells) {
      const fit = shell.placement
      if (!shell.group.visible || shell.side <= 0 || shell.kind === 'cabin' || !fit.lane) continue
      const { left, right, top, bottom } = fit.bounds
      const dx = Math.max(left - moon.x, 0, moon.x - right) * camera.aspect
      const dy = Math.max(top - moon.y, 0, moon.y - bottom)
      rightShells.push({ kind: shell.kind, seed: shell.seed, lane: fit.lane, x: fit.x, y: fit.y, scale: fit.scale,
        bounds: { left, right, top, bottom }, moonGap: moon.visible ? Math.hypot(dx, dy) - moon.guard : null })
    }
    return {
      moon: moon.visible ? { x: moon.x, y: moon.y, radius: moon.disc, protectedRadius: moon.guard, fadeRadius: moon.feather } : null,
      rightShells,
      salvoShells: salvoShells.filter(shell => shell.group.visible).map(inspectSalvoShell),
      active: { auto: active(autoShells), salvo: active(salvoShells), manual: manualActive(), cabin: active(cabinShells), finale: active(finaleShells), heart: Number(heart.visible) },
      triggers: { ...triggers }, strandsPerShell: STRANDS_BY_QUALITY[activeQuality], heartStars: HEART_BY_QUALITY[activeQuality],
      heartPhase: !heart.visible ? 'idle' : age < 1.38 ? 'forming' : age < 3.02 ? 'holding' : 'falling',
      lastCabinOrigin: lastCabinOrigin && [...lastCabinOrigin], lastRound,
    }
  }
  setQuality(0)
  return { update, launch, launchCabin, launchFinaleRound, launchHeart, reset, manualActive, inspect }
}
