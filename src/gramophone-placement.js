const SCREEN_INSET = 0.018;
const CLEARANCE = 0.011;
const DEPTH_OPTIONS = [0, -1.2, 1.0, -2.7, 2.5, -4.7, 4.1, -7.2, 5.5, 7.4, 9.3, 11.2];
const SCALE_OPTIONS = [1, 0.92, 0.84, 0.76, 0.68, 0.60, 0.52, 0.46];

function rect() {
  return { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
}

function clear(target) {
  target.left = target.bottom = Infinity;
  target.right = target.top = -Infinity;
}

function include(target, point) {
  target.left = Math.min(target.left, point.x);
  target.right = Math.max(target.right, point.x);
  target.bottom = Math.min(target.bottom, point.y);
  target.top = Math.max(target.top, point.y);
}

function overlaps(a, b) {
  return a.left < b.right + CLEARANCE && a.right > b.left - CLEARANCE
    && a.bottom < b.top + CLEARANCE && a.top > b.bottom - CLEARANCE;
}

function corners(THREE, box) {
  const points = [];
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) {
    for (const z of [box.min.z, box.max.z]) points.push(new THREE.Vector3(x, y, z));
  }
  return points;
}

export function createGramophonePlacement(THREE, scene, camera, uniforms, yaw, sampleGround) {
  const { lerp, smoothstep } = THREE.MathUtils;
  const gifts = new Map();
  const code = rect(), projected = rect(), candidate = rect();
  const clip = new THREE.Matrix4(), transform = new THREE.Matrix4();
  const position = new THREE.Vector3(), point = new THREE.Vector3(), result = new THREE.Vector4();
  const edge = 1 - SCREEN_INSET;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const outline = [];
  // Sample the circular plinth and bound the deck, moving crank and bell above it.
  const pointAt = (x, y, z) => new THREE.Vector3(cos * x + sin * z, y, -sin * x + cos * z);
  for (const y of [-0.218, 0.136]) for (let i = 0; i < 16; i++) {
    const angle = Math.PI * i / 8;
    outline.push(pointAt(0.935 * Math.cos(angle), y, 0.935 * Math.sin(angle)));
  }
  for (const [lo, hi] of [
    [[-0.72, 0.120, -0.61], [0.94, 0.535, 0.62]],
    [[-0.78, 0.12, -0.58], [-0.70, 0.51, 0.58]],
    [[-0.64, 0.47, -0.68], [0.81, 0.84, 0.61]],
    [[-0.50, 0.89, -0.45], [0.30, 1.33, 0.37]],
    [[-0.40, 1.09, -0.31], [0.53, 1.84, 0.73]],
    [[-0.22, 1.74, 0.07], [0.23, 2.065, 0.60]],
  ]) {
    const box = new THREE.Box3(new THREE.Vector3(...lo), new THREE.Vector3(...hi));
    for (const p of corners(THREE, box)) outline.push(pointAt(p.x, p.y, p.z));
  }
  scene.traverse(mesh => {
    if (!mesh.isMesh || !Number.isInteger(mesh.userData.giftIndex) || !mesh.geometry?.attributes.position) return;
    const index = mesh.userData.giftIndex;
    if (!gifts.has(index)) gifts.set(index, { bounds: rect(), volumes: [] });
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    gifts.get(index).volumes.push({ mesh, points: corners(THREE, mesh.geometry.boundingBox) });
  });
  const obstacles = [];
  const shifts = new Float64Array((gifts.size + 1) * 2 + 3);

  function stageObstacles() {
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    obstacles.length = 0;
    const bounds = uniforms.uCodeBounds?.value;
    if (bounds && bounds.z > bounds.x && bounds.w > bounds.y) {
      code.left = bounds.x * 2 - 1;
      code.right = bounds.z * 2 - 1;
      code.bottom = 1 - 2 * bounds.w;
      code.top = 1 - 2 * bounds.y;
      obstacles.push(code);
    }
    for (const { bounds, volumes } of gifts.values()) {
      clear(bounds);
      for (const { mesh, points } of volumes) {
        mesh.updateWorldMatrix(true, false);
        transform.multiplyMatrices(clip, mesh.matrixWorld);
        for (const corner of points) include(bounds, point.copy(corner).applyMatrix4(transform));
      }
      obstacles.push(bounds);
    }
  }

  function project(x, z, size, target) {
    position.set(x, sampleGround(x, z) - size * 0.019, z);
    clear(target);
    for (const vertex of outline) include(target, point.copy(vertex).multiplyScalar(size).add(position).applyMatrix4(clip));
    return position.y;
  }

  function fit() {
    const narrow = 1 - smoothstep(camera.aspect || 1.7, 0.50, 0.94);
    const x = lerp(-6.67, -6.64, narrow);
    const z = lerp(0.60, -11.10, narrow);
    const nominalScale = lerp(1.45, 0.99, narrow);
    if (!camera.isPerspectiveCamera || camera.position.lengthSq() < 1) {
      return result.set(x, sampleGround(x, z) - nominalScale * 0.019, z, nominalScale);
    }
    stageObstacles();
    const rightX = camera.matrixWorld.elements[0], rightZ = camera.matrixWorld.elements[2];
    let bestScore = Infinity, fallback = Infinity;
    for (const factor of SCALE_OPTIONS) {
      const size = nominalScale * factor;
      const reduction = 1 - factor;
      const scoreScale = 20 * reduction + 36 * reduction * reduction;
      if (scoreScale >= bestScore) break;
      for (const offset of DEPTH_OPTIONS) {
        const scoreZ = offset * offset * 0.18 + Math.abs(offset) * 0.14;
        if (scoreScale + scoreZ >= bestScore) continue;
        const lane = z + offset;
        if (lane < -15.3 || lane > 8.4) continue;
        const y = project(x, lane, size, projected);
        const depth = -point.set(x, y + 0.68 * size, lane).applyMatrix4(camera.matrixWorldInverse).z;
        const unit = depth / camera.projectionMatrix.elements[0];
        let count = 1;
        shifts[0] = 0;
        if (projected.left < -edge) shifts[count++] = -edge - projected.left + 0.006;
        if (projected.right > edge) shifts[count++] = edge - projected.right - 0.006;
        for (const obstacle of obstacles) {
          if (projected.bottom >= obstacle.top + CLEARANCE || projected.top <= obstacle.bottom - CLEARANCE) continue;
          shifts[count++] = obstacle.left - projected.right - CLEARANCE - 0.008;
          shifts[count++] = obstacle.right - projected.left + CLEARANCE + 0.008;
        }
        for (let i = 0; i < count; i++) {
          const shift = shifts[i] * unit;
          if (Math.abs(shift) > 6.9) continue;
          const px = x + shift * rightX, pz = lane + shift * rightZ;
          const height = i ? project(px, pz, size, candidate) : y;
          const bounds = i ? candidate : projected;
          const overflow = Math.max(0, -edge - bounds.left, bounds.right - edge, -edge - bounds.bottom, bounds.top - edge);
          let blocked = 0;
          for (const obstacle of obstacles) if (overlaps(bounds, obstacle)) blocked++;
          const driftTowardTree = Math.max(0, px + 3.9);
          const score = shift * shift * 0.73 + scoreZ + scoreScale + 4 * driftTowardTree ** 2;
          if (!overflow && !blocked) {
            if (score >= bestScore) continue;
            bestScore = score;
            result.set(px, height, pz, size);
            if (score === 0) return result;
          } else if (!Number.isFinite(bestScore)) {
            const cost = 240 * overflow + 35 * blocked + score + 24 * (1 - factor);
            if (cost < fallback) {
              fallback = cost;
              result.set(px, height, pz, size);
            }
          }
        }
      }
    }
    return result;
  }
  return fit;
}
