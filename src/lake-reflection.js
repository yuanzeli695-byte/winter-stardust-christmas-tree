export const ICE_PLANE_Y = -0.069;
const budgets = [
  { scale: 0.48, edge: 768, hz: 30 },
  { scale: 0.39, edge: 576, hz: 24 },
  { scale: 0.32, edge: 432, hz: 20 },
];
const tarnBudgets = [
  { scale: 0.30, edge: 520, hz: 28 },
  { scale: 0.25, edge: 416, hz: 24 },
  { scale: 0.20, edge: 320, hz: 20 },
];

// The dome is at infinity. The mirror camera rasterises the direction, while vClip
// addresses the aurora field and its screen masks in the original camera's frame.
const skyVertex = /* glsl */`
  uniform mat4 uIceSkyProjection;
  varying vec3 vDirection;
  varying vec4 vClip;
  void main() {
    vDirection = (modelMatrix * vec4(position, 0.0)).xyz;
    vClip = uIceSkyProjection * vec4(vDirection, 0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(vDirection, 0.0);
    gl_Position.z = 0.9999 * gl_Position.w;
  }
`;

function linkedShader(THREE, source, uniforms, vertexShader = source.vertexShader) {
  return new THREE.ShaderMaterial({
    name: `${source.name || source.type} (lake reflection)`, vertexShader, fragmentShader: source.fragmentShader, uniforms,
    defines: source.defines, glslVersion: source.glslVersion, side: source.side, blending: source.blending,
    transparent: source.transparent, depthTest: source.depthTest, depthWrite: source.depthWrite, toneMapped: source.toneMapped,
  });
}

// Each stratum supplies one real particle. The three ranges share the main draw's
// vertex attributes and keep the live prefix selected by the show's quality tier.
function sampledPoints(THREE, geometry) {
  const count = geometry.getAttribute('position').count;
  if (geometry.index || count < 6000) return null;
  const strides = count >= 80000 ? [6, 8, 12] : [2, 3, 4];
  const ranges = [], indices = [];
  for (const stride of strides) {
    const start = indices.length;
    for (let i = 0; i < count; i += stride) {
      // Jitter the choice inside each block. Roots interleave sixteen particle types.
      let h = Math.imul((i / stride) ^ 0x75ab, 0x45d9f3b);
      h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
      indices.push(i + ((h ^ (h >>> 16)) >>> 0) % Math.min(stride, count - i));
    }
    ranges.push({ start, end: indices.length, stride });
  }
  const view = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) view.setAttribute(name, attribute);
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  view.boundingSphere = geometry.boundingSphere;
  view.setIndex(indices);
  const index = view.index.array;
  function boundary(vertex, { start, end, stride }) {
    const block = Math.min(end, start + Math.floor(vertex / stride));
    return block < end && index[block] < vertex ? block + 1 : block;
  }
  return {
    view,
    update(quality) {
      const first = Math.min(count, geometry.drawRange.start);
      const last = Math.min(count, first + geometry.drawRange.count);
      const range = ranges[quality], begin = boundary(first, range);
      view.setDrawRange(begin, boundary(last, range) - begin);
      return Math.sqrt((last - first) / Math.max(1, view.drawRange.count));
    },
    dispose() {
      // The source still owns the attribute buffers. Release only this index and VAO.
      for (const key of Object.keys(view.attributes)) view.deleteAttribute(key);
      view.dispose();
    },
  };
}

function collectSources(input, scene) {
  const result = new Set();
  function visit(item) {
    if (Array.isArray(item)) { item.forEach(visit); return; }
    if (!item?.isObject3D || item === scene || item.isScene) return;
    item.traverse(node => {
      if (!(node.isMesh || node.isPoints || node.isLine)) return;
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      if (materials.some(material => material?.uniforms?.uIceReflection)) return;
      result.add(node);
    });
  }
  if (Array.isArray(input) || input?.isObject3D) visit(input);
  else for (const [key, value] of Object.entries(input ?? {})) if (key !== 'groundGifts') visit(value);
  return [...result];
}

export function createReflectionPass({ THREE, renderer, scene, camera, uniforms = {}, planeY = ICE_PLANE_Y, tarn = false }) {
  const qualityBudgets = tarn ? tarnBudgets : budgets;
  const sceneWeight = tarn ? 'x' : 'y';
  const target = new THREE.WebGLRenderTarget(2, 2, {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, colorSpace: THREE.LinearSRGBColorSpace,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
    depthBuffer: true, stencilBuffer: false, samples: 0,
  });
  target.texture.name = tarn ? 'Alpine tarn balloon light' : 'Frozen lake linear HDR reflection';
  const captureScene = new THREE.Scene();
  captureScene.name = target.texture.name;
  captureScene.matrixWorldAutoUpdate = false;
  if (tarn) captureScene.background = new THREE.Color(0x000000);
  const mirror = new THREE.PerspectiveCamera();
  mirror.matrixAutoUpdate = false;
  const flip = new THREE.Matrix4().makeScale(1, -1, 1);
  const planeMirror = flip.clone().setPosition(0, 2 * planeY, 0);
  const guard = new THREE.Matrix4().makeScale(0.965, 0.965, 1);
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), corner = new THREE.Vector4();
  const up = new THREE.Vector3(0, 1, 0), buffer = new THREE.Vector2();
  const mainProjection = { value: new THREE.Matrix4() };
  const lastProjection = new THREE.Matrix4();
  const lakeUniforms = {
    uIceReflection: { value: target.texture }, uIceWorldToClip: { value: new THREE.Matrix4() },
    uIceTexel: { value: new THREE.Vector2(0.5, 0.5) }, uIceReady: { value: 0 },
  };
  const entries = [];
  const activeViewport = new THREE.Vector4(), activeScissor = new THREE.Vector4();
  const targetViewport = new THREE.Vector4(), targetScissor = new THREE.Vector4();
  let hasSky = false, busy = false, warmed = false, active = false;
  let waitingForAurora = false, auroraDeferrals = 0;
  let captures = 0, pointCount = 0, lastQuality = -1, lastTime = -Infinity, lastShowTime = NaN, nextTime = -Infinity;

  function invalidate() {
    warmed = false; active = false; waitingForAurora = false;
    lakeUniforms.uIceReady.value = 0;
    nextTime = -Infinity;
  }
  renderer.domElement.addEventListener('webglcontextrestored', invalidate);

  function bind(objects) {
    for (const entry of entries) {
      captureScene.remove(entry.draw);
      entry.sample?.dispose();
      entry.ownedMaterial?.dispose();
    }
    entries.length = 0;
    const sources = collectSources(objects, scene);
    const sky = objects?.sky ?? sources.find(source => source.material?.uniforms?.uAirWeights && source.material.side === THREE.BackSide);
    hasSky = sources.includes(sky);
    for (const source of sources) {
      const material = source.material;
      const sample = source.isPoints ? sampledPoints(THREE, source.geometry) : null;
      const pixelRatio = source.isPoints ? material.uniforms?.uDpr : null;
      let ownedMaterial = null;
      if (source === sky) {
        ownedMaterial = linkedShader(THREE, material, { ...material.uniforms, uIceSkyProjection: material.uniforms.uSkyViewProjection ?? mainProjection },
          skyVertex);
      } else if (pixelRatio) {
        ownedMaterial = linkedShader(THREE, material, { ...material.uniforms, uDpr: { value: 1 } });
      }
      // Only a drawable shell is private. Geometry, instancing, animation uniforms,
      // source visibility and world transforms come from the live performance.
      const draw = source.clone(false);
      draw.material = ownedMaterial ?? material;
      draw.geometry = sample?.view ?? source.geometry;
      draw.matrixAutoUpdate = false; draw.matrixWorldAutoUpdate = false;
      captureScene.add(draw);
      entries.push({ source, draw, sample, pixelRatio, ownedMaterial });
    }
    invalidate();
    return sources;
  }

  // Rebinding restores the canvas viewport/scissor automatically. A nested target
  // can have temporary overrides applied after binding, distinct from its defaults.
  function restoreTarget(previous, face, mip, scissorTest) {
    if (!previous) { renderer.setRenderTarget(null, face, mip); return; }
    targetViewport.copy(previous.viewport); targetScissor.copy(previous.scissor);
    const targetTest = previous.scissorTest;
    try {
      previous.viewport.copy(activeViewport); previous.scissor.copy(activeScissor);
      previous.scissorTest = scissorTest;
      renderer.setRenderTarget(previous, face, mip);
    } finally {
      previous.viewport.copy(targetViewport); previous.scissor.copy(targetScissor);
      previous.scissorTest = targetTest;
    }
  }

  function positionMirror() {
    camera.updateWorldMatrix(true, false);
    mainProjection.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    // Reflect the eye and basis in world space, then reverse local up to retain a
    // right-handed view. Conjugating the lens also preserves asymmetric view offsets.
    mirror.matrix.multiplyMatrices(planeMirror, camera.matrixWorld).multiply(flip);
    mirror.matrix.decompose(mirror.position, mirror.quaternion, mirror.scale);
    mirror.updateMatrixWorld(true);
    mirror.near = camera.near; mirror.far = camera.far;
    mirror.projectionMatrix.multiplyMatrices(guard, flip).multiply(camera.projectionMatrix).multiply(flip);
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    // Replace the near plane with the ice. The sky vertex sets its own far depth.
    plane.set(up, -planeY + 0.001).applyMatrix4(mirror.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    corner.set(Math.sign(clip.x) || 1, Math.sign(clip.y) || 1, 1, 1).applyMatrix4(mirror.projectionMatrixInverse);
    const denominator = clip.dot(corner);
    if (denominator > 0.00001) {
      clip.multiplyScalar(2 / denominator);
      const p = mirror.projectionMatrix.elements;
      p[2] = clip.x - p[3]; p[6] = clip.y - p[7]; p[10] = clip.z - p[11]; p[14] = clip.w - p[15];
      mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    }
    mirror.layers.mask = camera.layers.mask;
  }

  function sourceVisible(source) {
    let ancestor = source;
    while (ancestor && ancestor.visible && ancestor !== scene) ancestor = ancestor.parent;
    return ancestor === scene && scene.visible && source.material.visible !== false;
  }

  function syncSources(level, pixelScale, dpr) {
    let drawnPoints = 0;
    for (const { source, draw, sample, pixelRatio } of entries) {
      draw.visible = sourceVisible(source);
      if (!draw.visible) continue;
      source.updateWorldMatrix(true, false);
      draw.matrixWorld.copy(source.matrixWorld);
      draw.renderOrder = source.renderOrder;
      draw.layers.mask = source.layers.mask;
      if (draw.isInstancedMesh) {
        draw.count = source.count;
        draw.instanceMatrix = source.instanceMatrix;
        draw.instanceColor = source.instanceColor;
      }
      const density = sample ? sample.update(level) : 1;
      if (pixelRatio) draw.material.uniforms.uDpr.value = (pixelRatio.value ?? dpr) * pixelScale * density;
      if (draw.isPoints && draw.layers.test(mirror.layers)) {
        const { start, count } = draw.geometry.drawRange;
        const vertices = (draw.geometry.index ?? draw.geometry.getAttribute('position')).count;
        drawnPoints += Math.max(0, Math.min(count, vertices - start));
      }
    }
    return drawnPoints;
  }

  // now is the monotonic presentation clock in milliseconds. A dormant lake gets
  // one warm capture. Entering the scene and replay/seek invalidate the cadence.
  function update(now = performance.now(), quality = 0, dpr = 1, auroraSampled = false) {
    if (busy || !entries.length || renderer.getRenderTarget() === target) return false;
    const showing = (uniforms.uSceneWeights?.value[sceneWeight] ?? 1) > 0.0001;
    if (tarn && (!showing || !entries.some(({ source }) => sourceVisible(source)))) {
      active = false;
      lakeUniforms.uIceReady.value = 0;
      return false;
    }
    const entering = showing && !active;
    active = showing;
    if (warmed && !active) return false;
    const level = Math.min(2, Math.max(0, Math.round(quality)));
    const budget = qualityBudgets[level];
    renderer.getDrawingBufferSize(buffer);
    const scale = Math.min(budget.scale, budget.edge / Math.max(1, buffer.x, buffer.y));
    const width = Math.max(2, Math.round(buffer.x * scale)), height = Math.max(2, Math.round(buffer.y * scale));
    const showTime = uniforms.uTime?.value;
    const seek = showTime < lastShowTime || Math.abs(showTime - lastShowTime) > 0.35;
    const refresh = !warmed || entering || seek || now < lastTime || level !== lastQuality ||
      width !== target.width || height !== target.height || !lastProjection.equals(camera.projectionMatrix);
    if (!refresh && now + 0.05 < nextTime) return false;
    // The viewport march and the mirror can use opposite presentation frames.
    // A continuously changing view still gets a capture at the first frame past 52 ms.
    if (!refresh && auroraSampled && now - lastTime < 52) {
      waitingForAurora = true; auroraDeferrals++;
      return false;
    }

    const previous = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
    let scissorTest = false;
    if (previous) {
      renderer.getCurrentViewport(activeViewport);
      const gl = renderer.getContext();
      activeScissor.fromArray(gl.getParameter(gl.SCISSOR_BOX));
      scissorTest = gl.isEnabled(gl.SCISSOR_TEST);
    }
    const xr = renderer.xr.enabled, shadows = renderer.shadowMap.autoUpdate;
    const autoClear = renderer.autoClear, clearColor = renderer.autoClearColor, clearDepth = renderer.autoClearDepth;
    busy = true;
    try {
      positionMirror();
      const points = syncSources(level, height / Math.max(1, buffer.y) * guard.elements[5], dpr);
      if (target.width !== width || target.height !== height) target.setSize(width, height);
      renderer.xr.enabled = false; renderer.shadowMap.autoUpdate = false;
      renderer.autoClear = renderer.autoClearColor = renderer.autoClearDepth = true;
      renderer.setRenderTarget(target);
      if (!warmed) renderer.compile(captureScene, mirror);
      renderer.render(captureScene, mirror);
      lakeUniforms.uIceWorldToClip.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
      lakeUniforms.uIceTexel.value.set(1 / width, 1 / height);
      lakeUniforms.uIceReady.value = 1;
      const interval = 1000 / budget.hz;
      nextTime = now + interval - (refresh ? 0 : Math.max(0, now - nextTime) % interval);
      if (waitingForAurora) nextTime = Math.max(nextTime, now + 1000 / 30);
      waitingForAurora = false;
      lastQuality = level; lastTime = now; lastShowTime = showTime; pointCount = points;
      lastProjection.copy(camera.projectionMatrix);
      warmed = true; captures++;
      return true;
    } catch (error) {
      invalidate();
      throw error;
    } finally {
      renderer.autoClear = autoClear; renderer.autoClearColor = clearColor; renderer.autoClearDepth = clearDepth;
      renderer.xr.enabled = xr; renderer.shadowMap.autoUpdate = shadows;
      try { restoreTarget(previous, face, mip, scissorTest); } finally { busy = false; }
    }
  }

  return {
    uniforms: lakeUniforms, bind, update,
    inspect() {
      return { planeY, active, ready: !!lakeUniforms.uIceReady.value, prewarmed: warmed,
        sky: hasSky, sources: entries.length, sourceNames: entries.map(({ source }) => source.name || source.type),
        visibleSources: active && warmed ? entries.filter(({ draw }) => draw.visible && draw.layers.test(mirror.layers)).length : 0,
        points: pointCount, captures, auroraDeferrals, width: target.width, height: target.height,
        format: 'RGBA16F', depthBuffer: target.depthBuffer,
        quality: lastQuality, hz: qualityBudgets[lastQuality]?.hz ?? 0, lastCaptureMs: captures ? lastTime : null };
    },
  };
}
