import { SHOW } from './choreography.js';
import { createGiftModel } from './gift-model.js';

const FADE_MS = 550;
const RETURN_MS = 390;
const BRANCHES = [
  { angle: 2.86, y: 3.65, size: 0.72, yaw: -0.68, tilt: -0.065, offset: -0.17, delay: 0.24 },
  { angle: 1.66, y: 5.95, size: 0.66, yaw: 0.13, tilt: 0.054, offset: -0.15, delay: 0.94 },
  { angle: 0.86, y: 3.42, size: 0.73, yaw: -0.57, tilt: -0.048, offset: -0.20, delay: 0.55 },
];
const GROUND = [
  { x: -4.49, z: 0.99, size: 0.83, yaw: -0.28, delay: 0.48 },
  { x: -3.27, z: 2.08, size: 0.77, yaw: 0.40, delay: 0.77 },
  { x: -2.27, z: -0.58, size: 0.70, yaw: -0.16, delay: 1.25 },
  { x: 2.62, z: 0.56, size: 0.81, yaw: -0.39, delay: 0.89 },
  { x: 4.18, z: 1.56, size: 0.88, yaw: 0.27, delay: 1.49 },
];

function chooseBranchAnchors(anchors) {
  const remaining = anchors.slice();
  return BRANCHES.map(({ angle, y }) => {
    let best = -1, bestScore = Infinity;
    remaining.forEach((anchor, i) => {
      const a = anchor.angle ?? Math.atan2(anchor.z, anchor.x);
      const distance = Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle)));
      const score = 3.0 * distance + 0.54 * Math.abs(anchor.y - y);
      if (score < bestScore) { best = i; bestScore = score; }
    });
    return best < 0 ? null : remaining.splice(best, 1)[0];
  });
}

const snowVertex = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv * 2.0 - 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const snowFragment = /* glsl */`
  uniform float uOpacity;
  uniform float uLight;
  uniform vec3 uTreeMid;
  uniform vec3 uTreeRibbon;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv;
    float outline = length(max(abs(p * vec2(1.03, 1.22)) - vec2(0.27, 0.19), 0.0));
    float shadow = exp(-outline * outline * 38.0);
    vec2 soft = (p - vec2(0.045, -0.16)) * vec2(1.23, 1.39);
    float reflection = exp(-dot(soft, soft) * 3.7);
    float snow = 0.84 + 0.16 * sin(p.x * 55.0 + p.y * 77.0) * sin(p.y * 66.0 - p.x * 20.0);
    vec3 color = mix(uTreeMid * 0.20 + uTreeRibbon * 0.11, vec3(0.009, 0.013, 0.027), shadow);
    float alpha = (0.19 * reflection * snow * uLight + 0.53 * shadow) * (1.0 - smoothstep(0.67, 1.0, length(p)));
    gl_FragColor = vec4(color, alpha * uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createGifts({ THREE, scene, uniforms, anchors }) {
  const { smoothstep, lerp, clamp } = THREE.MathUtils;
  const root = new THREE.Group(), boughs = new THREE.Group();
  root.name = 'Eight Christmas keepsakes';
  boughs.name = 'Keepsakes resting on fir boughs';
  root.add(boughs);
  scene.add(root);

  const placements = chooseBranchAnchors(anchors).flatMap((anchor, i) => anchor ? [{ ...BRANCHES[i], anchor }] : []);
  const branchCount = placements.length;
  const snowPlane = new THREE.PlaneGeometry(1, 1);
  const gifts = [...placements, ...GROUND].map((place, index) => {
    const model = createGiftModel(THREE, uniforms, index);
    const { size, yaw, delay } = place;
    const transform = model.root;
    transform.rotation.order = 'YXZ';
    transform.rotation.y = yaw;
    transform.scale.setScalar(size);
    let contact = null;
    if (place.anchor) {
      const { x, y, z } = place.anchor;
      const a = place.anchor.angle ?? Math.atan2(z, x);
      // The footprint straddles the branch tip, slightly embedded in its needle spray.
      transform.position.set(x + place.offset * Math.cos(a), y - (model.base + 0.065) * size, z + place.offset * Math.sin(a));
      transform.rotation.z = place.tilt;
      boughs.add(transform);
    } else {
      transform.position.set(place.x, -model.base * size + 0.012, place.z);
      contact = new THREE.Mesh(snowPlane, new THREE.ShaderMaterial({
        vertexShader: snowVertex, fragmentShader: snowFragment,
        uniforms: { uTreeMid: uniforms.uTreeMid, uTreeRibbon: uniforms.uTreeRibbon, uOpacity: { value: 0 }, uLight: { value: 1 } },
        transparent: true, depthWrite: false, toneMapped: false,
      }));
      contact.rotation.set(-Math.PI / 2, 0, yaw, 'YXZ');
      contact.scale.set(2.11 * size, 2.30 * size, 1);
      contact.position.set(place.x, -0.035, place.z + 0.080 * size);
      contact.name = 'Soft snow contact and reflected foil';
      contact.renderOrder = 1;
      root.add(transform, contact);
    }
    transform.visible = false;
    if (contact) contact.visible = false;
    return { model, place, delay, contact, hover: 0, opacity: 0, returnedAt: -Infinity };
  });
  root.visible = false;

  let fadeStart = 0, fadeFrom = 1, fadeTarget = 1, visibility = 1;
  let hovered = -1, featured = -1;
  let lastUi = null, currentTime = 0, lastDpr = 0;
  const targets = [], intersections = [];
  const worldToClip = new THREE.Matrix4(), localToClip = new THREE.Matrix4();
  const center = new THREE.Vector3(), up = new THREE.Vector3(), point = new THREE.Vector3();
  const cameraPosition = new THREE.Vector3(), forward = new THREE.Vector3();

  function fadeAt(now) { return lerp(fadeFrom, fadeTarget, smoothstep(now - fadeStart, 0, FADE_MS)); }
  function isAvailable(i) {
    return Number.isInteger(i) && !!gifts[i] && i !== featured && fadeTarget === 1 && root.visible && gifts[i].opacity > 0.27;
  }

  return {
    branchCount, groundCount: GROUND.length, visibility: () => visibility, isAvailable,
    setVisible(visible, uiNow = performance.now()) {
      const next = visible ? 1 : 0;
      if (next === fadeTarget) return;
      fadeFrom = visibility = fadeAt(uiNow);
      fadeStart = uiNow;
      fadeTarget = next;
      if (!visible) hovered = -1;
    },
    setHovered(index) { hovered = isAvailable(index) ? index : -1; },
    setFeatured(index) {
      const next = Number.isInteger(index) && gifts[index] ? index : -1;
      if (next === featured) return;
      if (featured >= 0) gifts[featured].returnedAt = lastUi ?? performance.now();
      featured = next;
      if (next >= 0) {
        const gift = gifts[next];
        gift.model.root.visible = false;
        if (gift.contact) gift.contact.visible = false;
        gift.opacity = gift.hover = 0;
      }
      hovered = -1;
    },
    pick(raycaster) {
      if (!root.visible || !fadeTarget) return -1;
      targets.length = intersections.length = 0;
      root.updateWorldMatrix(true, true);
      for (let i = 0; i < gifts.length; i++) if (isAvailable(i)) targets.push(...gifts[i].model.hit);
      raycaster.intersectObjects(targets, false, intersections);
      return intersections[0]?.object.userData.giftIndex ?? -1;
    },
    screenPose(index, camera) {
      const gift = gifts[index];
      if (!gift) return null;
      const { model } = gift;
      model.shape.updateWorldMatrix(true, false);
      camera.updateWorldMatrix(true, false);
      worldToClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      localToClip.multiplyMatrices(worldToClip, model.shape.matrixWorld);
      let left = Infinity, top = -Infinity, right = -Infinity, bottom = Infinity;
      for (const local of model.silhouette) {
        point.copy(local).applyMatrix4(localToClip);
        left = Math.min(left, point.x); right = Math.max(right, point.x);
        bottom = Math.min(bottom, point.y); top = Math.max(top, point.y);
      }
      center.setFromMatrixPosition(model.shape.matrixWorld);
      cameraPosition.setFromMatrixPosition(camera.matrixWorld);
      if (camera.isOrthographicCamera) point.setFromMatrixColumn(camera.matrixWorld, 2);
      else point.subVectors(cameraPosition, center);
      const eyeYaw = Math.atan2(point.x, point.z);
      const pitch = Math.atan2(point.y, Math.hypot(point.x, point.z));
      forward.setFromMatrixColumn(model.shape.matrixWorld, 2);
      const relative = Math.atan2(forward.x, forward.z) - eyeYaw;
      center.set(0, 0, 0).applyMatrix4(localToClip);
      up.set(0, 0.5, 0).applyMatrix4(localToClip);
      const aspect = Math.abs(camera.projectionMatrix.elements[5] / camera.projectionMatrix.elements[0]);
      return {
        x: clamp((left + right) * 0.25 + 0.5, 0, 1), y: clamp(0.5 - (bottom + top) * 0.25, 0, 1),
        height: (top - bottom) * 0.5, yaw: Math.atan2(Math.sin(relative), Math.cos(relative)),
        pitch, tilt: Math.atan2(-(up.x - center.x) * aspect, up.y - center.y),
      };
    },
    update(time, quality = 0, uiNow = performance.now()) {
      const dt = lastUi === null ? 0 : clamp((uiNow - lastUi) * 0.001, 0, 0.17);
      lastUi = uiNow;
      visibility = fadeAt(uiNow);
      root.visible = time >= SHOW.ornaments && visibility > 0.001;
      boughs.rotation.y = time * 0.019 + 0.075 * Math.sin(time * 0.29);
      if (time < currentTime) hovered = -1;
      currentTime = time;
      const dpr = Math.min(globalThis.devicePixelRatio || 1, [2, 1.30, 0.90][quality] ?? 1);
      const hoverStep = 1 - Math.exp(-dt * 10.5);
      for (const [i, gift] of gifts.entries()) {
        const { model, contact, place } = gift;
        if (dpr !== lastDpr) model.setPixelRatio(dpr);
        const shown = smoothstep(time - SHOW.ornaments - gift.delay, 0, 0.82 + 0.055 * (i % 4));
        const returned = smoothstep(uiNow - gift.returnedAt, 0, RETURN_MS);
        gift.opacity = featured === i ? 0 : visibility * shown * returned;
        model.root.visible = root.visible && gift.opacity > 0.001;
        if (place.anchor) {
          const sway = Math.sin(time * 0.81 + i * 2.91);
          model.root.rotation.x = 0.012 * sway;
          model.root.rotation.z = place.tilt + 0.014 * sway;
        }
        if (contact) contact.visible = model.root.visible;
        gift.hover = model.root.visible ? lerp(gift.hover, hovered === i ? 1 : 0, hoverStep) : 0;
        model.shape.position.y = gift.hover * 0.088;
        if (!model.root.visible) continue;
        if (contact) {
          contact.material.uniforms.uOpacity.value = gift.opacity * (1 - 0.17 * gift.hover);
          contact.material.uniforms.uLight.value = 0.92 + 0.24 * gift.hover;
        }
        model.pose({ time, opacity: gift.opacity, hover: gift.hover });
      }
      lastDpr = dpr;
    },
  };
}
