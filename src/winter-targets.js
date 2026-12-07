export function createWinterTargets({ THREE, root, canvas, camera, gramophone, wildlife, stag, musicLabel }) {
  const ray = new THREE.Raycaster();
  const cursor = new THREE.Vector2();
  const anchorPoint = new THREE.Vector3();
  const capsule = document.createElement('div');
  capsule.className = 'winter-target-label';
  capsule.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  capsule.append(label);
  root.append(capsule);
  let hovered = null;
  let labelWidth = 0;
  new ResizeObserver(([entry]) => {
    labelWidth = entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width + 24;
  }).observe(capsule);

  function pick({ clientX, clientY }, gramophoneOnly = false) {
    const box = canvas.getBoundingClientRect();
    cursor.set(2 * (clientX - box.left) / box.width - 1, 1 - 2 * (clientY - box.top) / box.height);
    if (!(Math.abs(cursor.x) <= 1 && Math.abs(cursor.y) <= 1)) return null;
    ray.setFromCamera(cursor, camera);
    const distance = gramophone.pick(ray.ray, box.height);
    let nearest = distance == null ? null : { id: 'gramophone', kind: 'gramophone', distance, actor: gramophone };
    if (gramophoneOnly) return nearest;
    for (const actor of [wildlife, stag]) {
      const hit = actor?.pick(ray.ray, box.width, box.height);
      if (hit && (!nearest || hit.distance < nearest.distance)) nearest = { ...hit, actor };
    }
    return nearest;
  }

  function setHover(hit) {
    if (hit?.id === hovered?.id) return;
    hovered = hit;
    gramophone.setHover(hit?.kind === 'gramophone');
    canvas.classList.toggle('over-performer', Boolean(hit));
    if (!hit) capsule.removeAttribute('data-visible');
  }

  function update(enabled) {
    if (!enabled) setHover(null);
    if (!hovered) return;
    const phonograph = hovered.kind === 'gramophone';
    const point = phonograph ? gramophone.anchor(anchorPoint) : hovered.actor.anchor(hovered.id, anchorPoint);
    if (!point) { setHover(null); return; }
    if (!phonograph) point.y += hovered.kind === 'stag' || hovered.kind === 'reindeer' ? 1.25 : .49;
    point.project(camera);
    if (point.z > 1 || point.z < -1 || Math.abs(point.x) > 1.04 || Math.abs(point.y) > 1.04) {
      setHover(null);
      return;
    }
    const text = phonograph ? musicLabel() : `✦ ${hovered.name}`;
    if (label.textContent !== text) label.textContent = text;
    const width = canvas.clientWidth;
    const inset = Math.min(width * .5, labelWidth * .5 + 11);
    const x = THREE.MathUtils.clamp((point.x + 1) * width / 2, inset, width - inset);
    const y = Math.max(45, (1 - point.y) * canvas.clientHeight / 2 - 10);
    capsule.style.left = `${x.toFixed(1)}px`;
    capsule.style.top = `${y.toFixed(1)}px`;
    capsule.dataset.kind = hovered.kind;
    capsule.setAttribute('data-visible', '');
  }

  return { pick, setHover, update, get hovered() { return hovered?.id ?? ''; } };
}
