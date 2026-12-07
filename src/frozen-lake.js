import { randomGenerator } from './choreography.js';
import { createReflectionPass, ICE_PLANE_Y } from './lake-reflection.js';

// One non-repeating sheet covers the visible foreground. Red holds hairline fractures,
// green holds powder trapped against the actual roots and the five ground contacts.
const MARK_WIDTH = 768, MARK_HEIGHT = 640;
const METRES_PER_TEXEL = 0.09375;
const MIN_X = -36, MIN_Z = -34;

function makeIceMarks(THREE) {
  const data = new Uint8Array(MARK_WIDTH * MARK_HEIGHT * 2);
  const random = randomGenerator(0x3965d7);
  const texture = new THREE.DataTexture(data, MARK_WIDTH, MARK_HEIGHT, THREE.RGFormat);
  texture.name = 'Lake stress fractures and settled contact snow';
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;

  function fractureSegment(x, z, endX, endZ, strength) {
    const ax = (x - MIN_X) / METRES_PER_TEXEL, ay = (z - MIN_Z) / METRES_PER_TEXEL;
    const dx = (endX - x) / METRES_PER_TEXEL, dy = (endZ - z) / METRES_PER_TEXEL;
    const lengthSq = Math.max(0.0001, dx * dx + dy * dy);
    const left = Math.max(0, Math.floor(Math.min(ax, ax + dx) - 2));
    const right = Math.min(MARK_WIDTH - 1, Math.ceil(Math.max(ax, ax + dx) + 2));
    const bottom = Math.max(0, Math.floor(Math.min(ay, ay + dy) - 2));
    const top = Math.min(MARK_HEIGHT - 1, Math.ceil(Math.max(ay, ay + dy) + 2));
    for (let j = bottom; j <= top; j++) for (let i = left; i <= right; i++) {
      const px = i + 0.5 - ax, py = j + 0.5 - ay;
      const t = Math.min(1, Math.max(0, (px * dx + py * dy) / lengthSq));
      const d2 = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      const k = (j * MARK_WIDTH + i) * 2;
      data[k] = Math.max(data[k], Math.round(255 * strength * Math.exp(-1.95 * d2)));
    }
  }

  function fracture(x, z, heading, length, strength, fork) {
    let remaining = length;
    const forkAt = length * (0.32 + 0.39 * random());
    while (remaining > 0.01) {
      const step = Math.min(remaining, 0.27 + 0.86 * random());
      heading += (random() - 0.5) * 0.66;
      const nx = x + Math.cos(heading) * step, nz = z + Math.sin(heading) * step;
      fractureSegment(x, z, nx, nz, strength * Math.min(1, remaining / 1.25));
      if (fork && remaining >= forkAt && remaining - step < forkAt) {
        const turn = (random() < 0.5 ? -1 : 1) * (0.52 + 0.63 * random());
        fracture(nx, nz, heading + turn, length * (0.21 + 0.16 * random()), strength * 0.60, false);
      }
      remaining -= step;
      x = nx; z = nz;
    }
  }

  for (const [x, z, angle, length] of [
    [-12.2, 6.9, -0.34, 9.5], [1.8, 12.4, 0.32, 6.9], [12.4, 1.1, 2.58, 7.4],
    [-2.0, -5.8, -1.83, 5.2], [11.7, -8.0, -0.74, 10.9], [-20.5, -12.3, 0.84, 10.8],
    [-18.2, 16.7, 2.59, 5.7], [22.8, 8.2, -1.23, 6.3], [5.1, -20.3, 2.95, 8.8],
  ]) fracture(x, z, angle, length, 0.69 + random() * 0.25, true);

  function powder(x, z, radiusX, radiusZ, strength) {
    const cx = (x - MIN_X) / METRES_PER_TEXEL, cz = (z - MIN_Z) / METRES_PER_TEXEL;
    const rx = radiusX / METRES_PER_TEXEL, rz = radiusZ / METRES_PER_TEXEL;
    const left = Math.max(0, Math.floor(cx - rx * 2)), right = Math.min(MARK_WIDTH - 1, Math.ceil(cx + rx * 2));
    const bottom = Math.max(0, Math.floor(cz - rz * 2)), top = Math.min(MARK_HEIGHT - 1, Math.ceil(cz + rz * 2));
    for (let j = bottom; j <= top; j++) for (let i = left; i <= right; i++) {
      const d2 = ((i + 0.5 - cx) / rx) ** 2 + ((j + 0.5 - cz) / rz) ** 2;
      const k = (j * MARK_WIDTH + i) * 2 + 1;
      data[k] = Math.max(data[k], Math.round(255 * strength * Math.exp(-1.7 * d2)));
    }
  }

  const point = new THREE.Vector3();
  function bindContacts(sources, contacts) {
    for (let i = 1; i < data.length; i += 2) data[i] = 0;
    for (const source of sources) {
      const kind = source.geometry?.getAttribute('aLight');
      const positions = source.geometry?.getAttribute('position');
      if (!source.isPoints || kind?.itemSize !== 4 || !positions) continue;
      source.updateWorldMatrix(true, false);
      for (let i = 0; i < kind.count; i += 19) {
        if (kind.getW(i) !== 1) continue;
        point.fromBufferAttribute(positions, i).applyMatrix4(source.matrixWorld);
        powder(point.x, point.z, 0.27, 0.22, 0.58);
      }
    }
    for (const contact of contacts) {
      contact.getWorldPosition(point);
      if (Math.abs(point.y - ICE_PLANE_Y) > 0.55) continue;
      const width = Math.min(2.4, Math.max(0.7, contact.scale.x));
      powder(point.x, point.z, width * 0.54, width * 0.48, 0.85);
    }
    texture.needsUpdate = true;
  }
  texture.needsUpdate = true;
  return { texture, bindContacts };
}

// Insert after snow-valley's sharedGLSL. The caller applies its common air() once,
// after mixing environments. All values, including the captured highlights, are linear.
export const frozenLakeGLSL = /* glsl */`
  uniform sampler2D uIceReflection, uIceMarks;
  uniform mat4 uIceWorldToClip;
  uniform vec2 uIceTexel;
  uniform float uIceReady;

  vec3 frozenLakeSurface(vec3 world, vec3 eyeDir) {
    vec2 p = world.xz;
    vec2 domain = mat2(0.91, 0.415, -0.415, 0.91) * p;
    vec4 sheet = texture2D(uWindGrain, domain * 0.019 + vec2(0.37, 0.81));
    vec4 frost = texture2D(uWindGrain, domain * vec2(0.059, 0.093) + 0.22 * sheet.gb);
    vec4 grain = texture2D(uWindGrain, p * 0.163 + 0.17 * frost.ar + vec2(0.64, 0.28));
    vec2 marks = texture2D(uIceMarks, (p - vec2(${MIN_X.toFixed(1)}, ${MIN_Z.toFixed(1)}))
      / vec2(${(MARK_WIDTH * METRES_PER_TEXEL).toFixed(1)}, ${(MARK_HEIGHT * METRES_PER_TEXEL).toFixed(1)})).rg;
    float dust = smoothstep(0.555, 0.73, 0.48 * sheet.r + 0.34 * frost.b + 0.18 * grain.a);
    float settled = clamp(dust * 0.55 + marks.g * (0.40 + 0.36 * frost.g), 0.0, 0.83);

    // Independent, stationary fields set the polish, the local slope and the snow.
    float roughness = 0.12 + 0.58 * smoothstep(0.29, 0.73, 0.56 * sheet.a + 0.44 * grain.g) + 0.26 * settled;
    vec2 slope = (sheet.gb - 0.5) * 0.008 + (grain.rb - 0.5) * 0.004;
    vec3 normal = normalize(vec3(slope.x, 1.0, slope.y));
    float facing = clamp(dot(eyeDir, normal), 0.0, 1.0);
    float fresnel = 0.052 + 0.74 * pow(1.0 - facing, 4.0);
    vec3 body = mix(vec3(0.0035, 0.010, 0.024), vec3(0.010, 0.027, 0.048), 0.67 * sheet.b + 0.33 * frost.r);
    vec3 overhead = auroralLight(vec3(0.38, 0.45, 0.17)) * uAurora;
    body += overhead * (0.002 + 0.005 * frost.a);

    // A perturbed reflected ray displaces the projective lookup. A band-limited
    // four-tap footprint softens the silver stars and the individual fir needles.
    vec3 reflected = reflect(-eyeDir, normal);
    vec3 flatRay = vec3(-eyeDir.x, eyeDir.y, -eyeDir.z);
    float distanceToEye = length(cameraPosition - world);
    vec4 clip = uIceWorldToClip * vec4(p.x, ${ICE_PLANE_Y}, p.y, 1.0);
    clip += uIceWorldToClip * vec4((reflected - flatRay) * distanceToEye, 0.0);
    vec2 uv = 0.5 + 0.5 * clip.xy / max(clip.w, 0.0001);
    vec2 border = min(uv, 1.0 - uv);
    float coverage = uIceReady * step(0.0001, clip.w) * smoothstep(0.001, 0.018, min(border.x, border.y));
    vec2 radius = uIceTexel * (0.46 + 2.6 * roughness * roughness);
    vec3 mirror = texture2D(uIceReflection, uv + radius * vec2(0.31, 0.79)).rgb;
    mirror += texture2D(uIceReflection, uv + radius * vec2(-0.86, 0.24)).rgb;
    mirror += texture2D(uIceReflection, uv + radius * vec2(-0.25, -0.82)).rgb;
    mirror += texture2D(uIceReflection, uv + radius * vec2(0.80, -0.21)).rgb;
    mirror *= 0.25;
    vec3 light = body + mix(uFogColor, mirror, coverage) * fresnel * (1.0 - 0.72 * settled);

    vec3 rime = vec3(0.048, 0.077, 0.113) * (0.73 + 0.48 * grain.b) + overhead * 0.016;
    light = mix(light, rime, settled * 0.68);
    float split = marks.r * (0.36 + 0.64 * frost.g) * (1.0 - settled);
    light = light * (1.0 - 0.28 * split) + vec3(0.029, 0.049, 0.066) * split;
    float lowMist = (1.0 - smoothstep(0.025, 0.17, facing)) * (0.30 + 0.55 * sheet.g);
    return mix(light, uFogColor + vec3(0.020, 0.030, 0.039), lowMist * 0.32);
  }
`;

export function createLakeReflection({ THREE, renderer, scene, camera, uniforms }) {
  const pass = createReflectionPass({ THREE, renderer, scene, camera, uniforms });
  const marks = makeIceMarks(THREE);
  return {
    uniforms: { ...pass.uniforms, uIceMarks: { value: marks.texture } },
    bind(objects) {
      const sources = pass.bind(objects);
      const contacts = objects?.groundGifts ?? scene.getObjectsByProperty('name', 'Soft snow contact and reflected foil');
      marks.bindContacts(sources, [].concat(contacts));
    },
    update: pass.update,
    inspect: pass.inspect,
  };
}
