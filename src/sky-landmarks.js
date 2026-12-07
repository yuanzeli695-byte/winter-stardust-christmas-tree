import { randomGenerator } from './choreography.js';
import { cabinReplyGLSL, cabinSite, cabinYaw, createMountains } from './mountains.js';
import { createFrostedWoods } from './frosted-woods.js';

const moonElevation = 0.171;
const moonRadius = 0.0106;
const moonDistance = 90;
const cabinCenterHeight = 0.98;

export const moonGLSL = /* glsl */`
  uniform vec3 uMoonDirection;
  uniform vec3 uMoonRight;
  uniform vec3 uMoonUp;

  vec3 lunarSky(vec3 sky, vec3 ray) {
    float cosine = dot(ray, uMoonDirection);
    if (cosine < 0.855) return sky;
    // For a 60-degree ice prism, the first-order halo lies at about 22 degrees.
    // Use a spherical angle, so the arc stays circular with any FOV or screen aspect.
    float ring = (cos(radians(22.0)) - cosine) / sin(radians(22.0));
    float ice = smoothstep(-0.014, 0.002, ring) * exp(-max(0.0, ring) * 63.0);
    float aerosols = exp(-abs(ring) * 26.0);
    float coldSide = smoothstep(-0.004, 0.018, ring);
    vec3 halo = mix(vec3(0.017, 0.017, 0.018), vec3(0.011, 0.021, 0.034), coldSide) * ice;
    sky += (halo + vec3(0.0012, 0.0026, 0.0044) * aerosols) * smoothstep(-0.020, 0.160, ray.y);
    if (cosine < 0.996) return sky;
    vec2 lunar = vec2(dot(ray, uMoonRight), dot(ray, uMoonUp)) / ${Math.sin(moonRadius).toFixed(9)};
    float r = length(lunar);
    float edge = clamp(fwidth(r), 0.02, 0.35);
    float disc = 1.0 - smoothstep(1.0 - edge * 0.6, 1.0 + edge * 0.6, r);
    float limb = length(lunar - vec2(-0.38, 0.16));
    float crescent = smoothstep(0.979 - edge * 0.52, 0.979 + edge * 0.52, limb);
    float outerAir = exp(-0.53 * r * r) * 0.012 + exp(-0.16 * r * r) * 0.002;
    sky += vec3(0.63, 0.82, 1.0) * outerAir;
    vec3 earthshine = vec3(0.0096, 0.0155, 0.025);
    vec3 silver = vec3(0.66, 0.79, 0.96) * (0.80 + 0.20 * smoothstep(0.98, 1.26, limb));
    return mix(sky, mix(earthshine, silver, crescent), disc);
  }
`;

const houseVertex = /* glsl */`
  attribute vec3 aPaint;
  attribute float aWindow;
  varying vec3 vPaint;
  varying float vWindow;
  varying vec2 vPane;
  void main() {
    vPaint = aPaint;
    vWindow = aWindow;
    vPane = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const houseFragment = /* glsl */`
  uniform float uTime;
  uniform float uCabinAge;
  varying vec3 vPaint;
  varying float vWindow;
  varying vec2 vPane;
  ${cabinReplyGLSL}
  void main() {
    vec3 timber = vPaint;
    if (vWindow > 0.5) {
      vec2 edge = abs(vPane - 0.5);
      float aperture = max((edge.x - 0.26) * 1.17, edge.y - 0.31);
      float pixel = max(0.012, fwidth(aperture) * 0.62);
      float pane = 1.0 - smoothstep(-pixel, pixel, aperture);
      vec2 beyond = max(edge - vec2(0.26, 0.31), vec2(0.0));
      float spill = exp(-dot(beyond, beyond) * 67.0) * (1.0 - smoothstep(0.42, 0.5, max(edge.x, edge.y)));
      float age = uCabinAge - (vWindow - 1.0) * 0.14;
      float reply = cabinReply(age);
      float flame = 0.96 + 0.04 * sin(uTime * 1.71 + 3.4 * vWindow);
      vec3 amber = mix(vec3(0.83, 0.30, 0.056), vec3(1.23, 0.68, 0.24), pane * (0.39 + vPane.y * 0.26));
      timber += amber * (0.57 * pane + 0.070 * spill) * (flame + reply * 1.8);
    }
    gl_FragColor = vec4(timber, 1.0);
  }
`;

function makeHouse(THREE, uniforms) {
  const positions = [], colors = [], panes = [], uv = [], index = [];
  function face(vertices, color, window = 0) {
    const first = positions.length / 3;
    for (const v of vertices) {
      positions.push(...v);
      colors.push(...color);
      panes.push(window);
    }
    uv.push(0, 0, 1, 0, 1, 1);
    index.push(first, first + 1, first + 2);
    if (vertices.length === 4) { uv.push(0, 1); index.push(first, first + 2, first + 3); }
  }
  function box(x0, y0, z0, x1, y1, z1, front, side, top = front) {
    face([[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]], front);
    face([[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]], side);
    face([[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]], side);
    face([[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]], front);
    face([[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]], top);
  }
  const timber = [0.014,0.0105,0.0125], shadow = [0.0041,0.0055,0.010];
  const slate = [0.016,0.027,0.043], stone = [0.009,0.015,0.023];
  box(-0.89,-0.16,-0.85, 0.89,0.14,0.86, stone, shadow, slate);
  box(-0.80,0.10,-0.77, 0.80,1.02,0.78, timber, shadow);
  face([[-0.8,1.02,0.78],[0.8,1.02,0.78],[0,1.86,0.78]], [0.017,0.015,0.016]);
  face([[0.8,1.02,-0.77],[-0.8,1.02,-0.77],[0,1.86,-0.77]], shadow);
  const x = 0.99, z = 0.98, eave = 0.88, ridge = 1.94, depth = 0.084;
  for (const side of [-1, 1]) {
    const lip = side * x;
    face([[lip,eave,z],[lip,eave,-z],[0,ridge,-z],[0,ridge,z]], side > 0 ? [0.086,0.133,0.174] : [0.045,0.075,0.104]);
    face([[lip,eave-depth,z],[lip,eave,z],[0,ridge,z],[0,ridge-depth,z]], slate);
    face([[lip,eave,-z],[lip,eave,z],[lip,eave-depth,z],[lip,eave-depth,-z]], shadow);
  }
  box(-0.117,0.13,0.783, 0.117,0.75,0.797, [0.005,0.006,0.009], shadow);
  for (const side of [-1, 1]) {
    const cx = side * 0.445, half = 0.220;
    face([[cx-half,0.345,0.806],[cx+half,0.345,0.806],[cx+half,0.815,0.806],[cx-half,0.815,0.806]], timber, side === -1 ? 1 : 2);
  }
  box(0.36,1.25,-0.42, 0.58,1.99,-0.17, [0.016,0.019,0.024], stone, slate);
  box(0.335,1.94,-0.448, 0.608,2.01,-0.14, slate, stone, [0.068,0.098,0.13]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aPaint', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aWindow', new THREE.Float32BufferAttribute(panes, 1));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader: houseVertex, fragmentShader: houseFragment, side: THREE.DoubleSide, toneMapped: false,
  });
  const house = new THREE.Mesh(geometry, material);
  house.name = 'Two ember windows in a Nordic cabin';
  return house;
}

const smokeVertex = /* glsl */`
  uniform float uTime;
  uniform float uCabinAge;
  uniform float uPixelHeight;
  attribute vec4 aPlume;
  varying vec3 vTone;
  varying float vOpacity;
  void main() {
    vec3 p = vec3(0.47, 2.01, -0.292);
    float size;
    if (aPlume.w < 0.5) {
      float t = fract(uTime * 0.148 + aPlume.x);
      p.y += t * 2.1;
      p.x += 0.51 * t * t + t * (0.12 * sin(t * 8.5 - uTime * 0.29) + 0.06 * aPlume.y);
      p.z += t * (0.17 * cos(t * 6.3 - uTime * 0.21) + aPlume.z * 0.07);
      size = mix(0.085, 0.50, t) * (0.84 + 0.30 * aPlume.y);
      vOpacity = (0.22 + 0.055 * aPlume.y) * smoothstep(0.0, 0.10, t) * (1.0 - smoothstep(0.18, 1.0, t));
      vTone = vec3(0.084, 0.111, 0.139);
    } else {
      float t = (uCabinAge - 0.27 - aPlume.x * 0.66) / (1.51 + 0.63 * aPlume.y);
      if (t <= 0.0 || t >= 1.0) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vOpacity = 0.0; vTone = vec3(0.0); return;
      }
      float bearing = 6.2831853 * aPlume.z;
      p.x += t * (0.57 + (0.24 + 0.56 * aPlume.x) * cos(bearing)) + t*t * 0.36;
      p.y += t * (2.0 + aPlume.y) - 0.55 * t * t;
      p.z += t * (0.28 + 0.48 * aPlume.x) * sin(bearing);
      size = (0.082 + 0.08 * aPlume.y) * (1.0 - 0.43 * t);
      vOpacity = sin(t * 3.14159265) * (0.68 + aPlume.y * 0.29);
      vTone = mix(vec3(1.2, 0.49, 0.09), vec3(1.55, 1.01, 0.36), aPlume.y);
    }
    vec4 eye = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * eye;
    gl_PointSize = clamp(size * uPixelHeight * projectionMatrix[1][1] / max(0.01, -2.0 * eye.z), 1.0, 48.0);
  }
`;
const smokeFragment = /* glsl */`
  varying vec3 vTone;
  varying float vOpacity;
  void main() {
    vec2 p = 2.0 * gl_PointCoord - 1.0;
    float r2 = dot(p, p);
    float soft = exp(-3.4 * r2) * (1.0 - smoothstep(0.52, 1.0, r2));
    gl_FragColor = vec4(vTone, vOpacity * soft);
  }
`;

function makeChimney(THREE, uniforms) {
  const smoke = 23, sparks = 24, count = smoke + sparks;
  const random = randomGenerator(0x62c2a3);
  const plume = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    plume.set([i < smoke ? (i + 0.24 * random()) / smoke : random(), random(), random(), Number(i >= smoke)], i * 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('aPlume', new THREE.BufferAttribute(plume, 4));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.6, 3.35, -0.3), 2.15);
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, vertexShader: smokeVertex, fragmentShader: smokeFragment, transparent: true, depthWrite: false, toneMapped: false,
  }));
  points.name = 'Chimney smoke and answering gold dust';
  points.renderOrder = -6;
  return points;
}

export function createSkyLandmarks(THREE, scene, camera, shared) {
  const panorama = new THREE.Group();
  panorama.name = 'Nordic valley';
  scene.add(panorama);
  const uniforms = {
    ...shared,
    uSceneWeights: shared.uSceneWeights ?? { value: new THREE.Vector3(1, 0, 0) },
    uWoodsLandmarks: { value: new THREE.Vector4() },
    uMoonDirection: { value: new THREE.Vector3() }, uMoonRight: { value: new THREE.Vector3() }, uMoonUp: { value: new THREE.Vector3() },
    uCabinAge: { value: -1 }, uPixelHeight: { value: 720 },
  };
  createMountains(THREE, panorama, uniforms);
  const cabin = new THREE.Group();
  cabin.name = 'Cabin on the right shoulder';
  cabin.position.set(cabinSite.x, cabinSite.y + 0.025, cabinSite.z);
  cabin.rotation.y = cabinYaw;
  cabin.add(makeHouse(THREE, uniforms), makeChimney(THREE, uniforms));
  panorama.add(cabin);
  const woods = createFrostedWoods(THREE, scene, uniforms);
  const projected = new THREE.Vector3();
  const cameraRay = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const localAzimuth = Math.atan2(cabinSite.x, -cabinSite.z);
  const siteDistance = Math.hypot(cabinSite.x, cabinSite.z);

  function update(events, pixelHeight) {
    camera.getWorldDirection(cameraRay);
    const orbit = Math.atan2(camera.position.x, camera.position.z);
    const orbitDistance = Math.hypot(camera.position.x, camera.position.z) || 26.85;
    const restHeading = Math.atan2(cameraRay.x, -cameraRay.z) + orbit;
    const halfWidth = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * camera.aspect;
    const portrait = 1 - THREE.MathUtils.smoothstep(camera.aspect, 0.56, 1.25);
    const maxTravel = Math.min(0.105, halfWidth * (0.11 + 0.06 * (1 - portrait)));
    const travel = maxTravel * Math.tanh(orbit / Math.max(0.001, maxTravel));
    // Reframe the whole valley on narrow screens. Keeping a little free orbit gives
    // the distinct depth planes real parallax while the distant cabin stays reachable.
    const cabinBearing = restHeading + Math.min(0.51, Math.atan(halfWidth * (0.72 + 0.045 * portrait)));
    const groundBearing = cabinBearing + Math.asin(THREE.MathUtils.clamp(orbitDistance / siteDistance * Math.sin(cabinBearing), -0.95, 0.95));
    panorama.rotation.y = orbit - travel + localAzimuth - groundBearing;
    panorama.updateWorldMatrix(true, true);

    const moonBearing = restHeading + Math.min(0.48, Math.atan(halfWidth * (0.63 + 0.035 * portrait))) - orbit + travel;
    const direction = uniforms.uMoonDirection.value;
    direction.set(Math.sin(moonBearing) * Math.cos(moonElevation), Math.sin(moonElevation), -Math.cos(moonBearing) * Math.cos(moonElevation));
    uniforms.uMoonRight.value.crossVectors(direction, up).normalize();
    uniforms.uMoonUp.value.crossVectors(uniforms.uMoonRight.value, direction);
    uniforms.uCabinAge.value = Number.isFinite(events.cabinAge) ? events.cabinAge : -1;
    uniforms.uPixelHeight.value = pixelHeight;
    const slots = uniforms.uWoodsLandmarks.value;
    landmark('moon', projected).project(camera);
    slots.x = 0.5 + 0.5 * projected.x;
    slots.y = 0.5 - 0.5 * projected.y;
    landmark('cabin', projected).project(camera);
    slots.z = 0.5 + 0.5 * projected.x;
    slots.w = 0.5 - 0.5 * projected.y;
    woods.update();
  }

  function landmark(name, out) {
    if (name === 'moon') return out.copy(uniforms.uMoonDirection.value).multiplyScalar(moonDistance).add(camera.position);
    if (name === 'cabin') return out.set(0, cabinCenterHeight, 0).applyMatrix4(cabin.matrixWorld);
    if (name === 'cabinGround') return cabin.getWorldPosition(out);
    return null;
  }

  function landmarkRadius(name) {
    if (name === 'moon') return moonDistance * Math.tan(moonRadius);
    return name === 'cabin' ? 1.47 : 0;
  }
  function place(x,y,z) {
    projected.set(x,y,z).project(camera);
    return {world:[x,y,z], screen:[0.5+projected.x*0.5,0.5-projected.y*0.5]};
  }
  function inspect() {
    const ground=landmark('cabinGround',projected);
    const cabinGround=place(ground.x,ground.y,ground.z);
    return {...woods.inspect(place), cabinGround};
  }
  return { uniforms, update, landmark, landmarkRadius, inspect };
}
