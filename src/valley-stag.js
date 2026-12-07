import { antlerGlowGLSL } from './wildlife-gestures.js';

// An oblique, solid silhouette. The two indexed draws meet at the poll, allowing
// the animal to turn its head while its chest and four planted feet stay still.
function sculpt(THREE, body = false) {
  const positions = [], colors = [], feet = [], details = [], indices = [];
  const tangent = new THREE.Vector3(), side = new THREE.Vector3(), rise = new THREE.Vector3();
  function sweep(knots, color, sides = 10, foot = -1) {
    const first = positions.length / 3;
    for (let i = 0; i < knots.length; i++) {
      const k = knots[i], a = knots[Math.max(0, i - 1)], b = knots[Math.min(knots.length - 1, i + 1)];
      tangent.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (Math.abs(tangent.z) < 0.94) side.set(0, 0, 1); else side.set(0, 1, 0);
      side.addScaledVector(tangent, -side.dot(tangent)).normalize(); rise.crossVectors(tangent, side);
      for (let j = 0; j < sides; j++) {
        const angle = 2 * Math.PI * j / sides, r = Math.cos(angle) * k[3], s = Math.sin(angle) * (k[4] ?? k[3]);
        const x = k[0] + rise.x * r + side.x * s, y = k[1] + rise.y * r + side.y * s;
        positions.push(x, y, k[2] + rise.z * r + side.z * s);
        colors.push(...color);
        const follow = 1 - THREE.MathUtils.smoothstep(y, 0.10, 1.07);
        for (let f = 0; f < 4; f++) feet.push(f === foot ? follow : 0);
        const flex = body ? THREE.MathUtils.smoothstep(-x, 0.40, 0.94) * THREE.MathUtils.smoothstep(y, 1.31, 2.015) : 0;
        details.push(Number(color === silver), flex);
        if (i + 1 < knots.length) {
          const p = first + i * sides + j, q = first + i * sides + (j + 1) % sides;
          indices.push(p, p + sides, q, q, p + sides, q + sides);
        }
      }
    }
    const end = first + (knots.length - 1) * sides;
    for (let j = 1; j < sides - 1; j++) indices.push(first, first + j, first + j + 1, end, end + j + 1, end + j);
  }
  function finish() {
    const mesh = new THREE.BufferGeometry();
    mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    mesh.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    mesh.setAttribute('aFoot', new THREE.Float32BufferAttribute(feet, 4));
    mesh.setAttribute('aDetail', new THREE.Float32BufferAttribute(details, 2));
    mesh.setIndex(indices); mesh.computeVertexNormals(); mesh.computeBoundingSphere();
    mesh.boundingSphere.radius += 0.45;
    return mesh;
  }
  return { sweep, finish };
}

const coat = [0.013, 0.024, 0.039], dark = [0.006, 0.011, 0.020];
const chine = [0.068, 0.102, 0.135], silver = [0.135, 0.185, 0.235];
const hoofSites = [[-0.73, 0.196], [-0.365, -0.174], [0.54, 0.19], [0.84, -0.162]];

function makeBody(THREE) {
  const { sweep, finish } = sculpt(THREE, true);
  // Haunch, curved belly, deep brisket and raised withers share one skin.
  sweep([[0.84,1.28,0,0.08,0.13],[0.75,1.31,0,0.245,0.226],[0.52,1.32,0,0.333,0.260],
    [0.21,1.32,0,0.311,0.229],[-0.08,1.31,0,0.319,0.223],[-0.38,1.34,0,0.363,0.251],
    [-0.57,1.39,0,0.362,0.239],[-0.72,1.44,0,0.279,0.19],[-0.78,1.48,0,0.167,0.132]], coat, 16);
  sweep([[-0.46,1.38,0,0.255,0.226],[-0.63,1.57,0,0.264,0.201],[-0.74,1.76,0,0.199,0.157],
    [-0.855,1.91,0,0.146,0.122],[-0.94,2.015,0,0.108,0.103]], coat, 14);
  sweep([[0.71,1.45,0,0.092,0.078],[0.86,1.40,0,0.101,0.09],[0.91,1.28,0,0.072,0.053],
    [0.93,1.19,0,0.018,0.011]], dark);
  // A broken silver line follows the actual upper contour; it stays fine at the rump.
  sweep([[0.71,1.568,0.036,0.008],[0.51,1.650,0.042,0.020],[0.29,1.635,0.052,0.023],
    [0.06,1.624,0.044,0.015],[-0.17,1.647,0.050,0.019],[-0.38,1.694,0.037,0.023],
    [-0.54,1.741,0.023,0.010]], chine, 7);
  for (let i = 0; i < 4; i++) {
    const [footX, z] = hoofSites[i], fore = i < 2, far = i % 2 === 1;
    const shade = far ? dark : coat, rootX = fore ? -0.51 : 0.55;
    const kneeX = fore ? footX + 0.079 : footX - 0.28;
    const hockX = fore ? footX + 0.04 : footX + 0.13;
    sweep([[rootX,1.34,z*0.64,fore?0.140:0.184,0.122],[rootX+(fore?-0.03:-0.075),1.06,z,fore?0.092:0.142,0.093],
      [kneeX,fore?0.72:0.84,z,fore?0.057:0.087,0.062],[hockX,fore?0.49:0.505,z,fore?0.046:0.065,0.048],
      [footX+0.035,0.197,z,0.038,0.033],[footX+0.017,0.116,z,0.049,0.039],
      [footX-0.010,0.061,z,0.046,0.040]], shade, 9, i);
    sweep([[footX+0.012,0.124,z,0.040,0.038],[footX-0.006,0.072,z,0.063,0.046],
      [footX-0.039,0.022,z,0.068,0.048],[footX-0.045,-0.013,z,0.060,0.046]], dark, 9, i);
  }
  return finish();
}

function makeHead(THREE) {
  const { sweep, finish } = sculpt(THREE);
  sweep([[0.105,-0.036,0,0.103,0.098],[0.00,0.013,0,0.160,0.128],[-0.146,0.010,0,0.151,0.131],
    [-0.286,-0.070,0,0.107,0.101],[-0.442,-0.125,0,0.080,0.079],[-0.525,-0.121,0,0.057,0.069]], coat, 14);
  sweep([[-0.476,-0.113,0,0.068,0.071],[-0.529,-0.114,0,0.057,0.068],[-0.555,-0.104,0,0.030,0.055]], dark);
  for (const s of [-1, 1]) {
    sweep([[0.016,0.073,s*0.085,0.054,0.046],[0.100,0.152,s*0.176,0.068,0.056],
      [0.183,0.217,s*0.246,0.057,0.041],[0.269,0.285,s*0.294,0.006,0.008]], coat);
    sweep([[0.075,0.138,s*0.188,0.008],[0.155,0.205,s*0.248,0.018],
      [0.237,0.267,s*0.285,0.004]], chine, 6);
    sweep([[-0.183,0.045,s*0.116,0.008],[-0.205,0.044,s*0.122,0.017,0.011],
      [-0.224,0.039,s*0.118,0.007]], [0.18,0.19,0.171], 7);
    // A swept beam and four separate tapering tines, staggered between the racks.
    const shift = s < 0 ? 0.075 : 0;
    const beam = (x, y, z, r) => [x + shift * Math.max(0, y - 0.15), y, s * z, r];
    sweep([beam(-0.079,0.112,0.078,0.047),beam(-0.041,0.250,0.142,0.043),beam(0.085,0.407,0.214,0.037),
      beam(0.249,0.515,0.295,0.033),beam(0.425,0.574,0.342,0.030),beam(0.560,0.673,0.373,0.021),
      beam(0.638,0.789,0.365,0.012),beam(0.668,0.879,0.350,0.004)], silver, 8);
    sweep([beam(-0.008,0.288,0.158,0.031),beam(-0.131,0.373,0.203,0.024),beam(-0.248,0.473,0.209,0.013),
      beam(-0.286,0.572,0.205,0.004)], silver, 7);
    sweep([beam(0.113,0.429,0.235,0.029),beam(0.052,0.548,0.273,0.021),beam(-0.004,0.681,0.282,0.011),
      beam(-0.010,0.759,0.262,0.003)], silver, 7);
    sweep([beam(0.280,0.528,0.302,0.027),beam(0.264,0.675,0.352,0.019),beam(0.228,0.807,0.347,0.010),
      beam(0.199,0.871,0.331,0.003)], silver, 7);
    sweep([beam(0.486,0.619,0.358,0.024),beam(0.475,0.755,0.389,0.015),beam(0.455,0.862,0.379,0.008),
      beam(0.432,0.915,0.364,0.003)], silver, 7);
  }
  return finish();
}

export function createValleyStag(THREE, uniforms) {
  const hoofLift = { value: new THREE.Vector4(0, 0, 0, 0) };
  const bow = { value: 0 }, reaction = { value: new THREE.Vector2() };
  const material = new THREE.ShaderMaterial({ vertexColors: true, toneMapped: false,
    uniforms: { uSceneWeights: uniforms.uSceneWeights, uHoofLift: hoofLift, uBow: bow, uReaction: reaction },
    vertexShader: /* glsl */`
      uniform vec4 uHoofLift;
      uniform float uBow;
      attribute vec4 aFoot;
      attribute vec2 aDetail;
      varying vec3 vColor, vNormal, vEye;
      varying vec4 vAntler;
      void main() {
        vec3 p = position;
        p.y += dot(aFoot, uHoofLift);
        p.xy += vec2(-0.14, -0.26) * (uBow * aDetail.y);
        vec4 world = modelMatrix * vec4(p, 1.0);
        vColor = color; vNormal = mat3(modelMatrix) * normal; vEye = cameraPosition - world.xyz;
        vAntler = vec4(position, aDetail.x);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSceneWeights;
      uniform vec2 uReaction;
      varying vec3 vColor, vNormal, vEye;
      varying vec4 vAntler;
      ${antlerGlowGLSL}
      void main() {
        float cover = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (uSceneWeights.x <= cover) discard;
        vec3 n = normalize(vNormal);
        float moon = max(dot(n, vec3(-0.35, 0.72, -0.60)), 0.0);
        float edge = 1.0 - clamp(dot(n, normalize(vEye)), 0.0, 1.0);
        vec3 light = vColor * (0.59 + 0.66 * moon);
        light += vec3(0.015, 0.027, 0.040) * edge * edge * (0.23 + 0.77 * max(n.y, 0.0));
        if (uReaction.x > 0.0 && vAntler.w > 0.0) light += antlerGlow(edge * edge, vAntler.xyz, uReaction);
        gl_FragColor = vec4(light, 1.0);
      }`,
  });
  const group = new THREE.Group(); group.name = 'Blue-black stag on the snow';
  const body = new THREE.Mesh(makeBody(THREE), material), head = new THREE.Mesh(makeHead(THREE), material);
  body.name = 'Planted hooves and silver-backed winter coat'; head.name = 'Head and branching silver antlers';
  head.position.set(-0.94, 2.015, 0); group.add(body, head);
  function seat(x, z, yaw, size, height) {
    group.position.set(x, height(x, z), z); group.rotation.y = yaw; group.scale.setScalar(size);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = 0; i < hoofSites.length; i++) {
      const [lx, lz] = hoofSites[i];
      const ground = height(x + size * (c * lx + s * lz), z + size * (c * lz - s * lx));
      hoofLift.value.setComponent(i, (ground - group.position.y) / size);
    }
  }
  function pose(time, dip = 0, glow = 0, age = 0) {
    const phase = ((time % 23) + 23) % 23;
    const turn = THREE.MathUtils.smoothstep(phase, 5.4, 8.7) * (1 - THREE.MathUtils.smoothstep(phase, 10.4, 14.8));
    head.position.set(-0.94 - 0.14 * dip, 2.015 - 0.26 * dip, 0);
    head.rotation.y = 0.15 + 0.22 * turn - 0.07 * dip;
    head.rotation.z = -0.035 - 0.063 * turn + 0.76 * dip;
    bow.value = dip;
    reaction.value.set(glow, glow ? age : 0);
  }
  return { group, head, seat, pose, hoofLift };
}
