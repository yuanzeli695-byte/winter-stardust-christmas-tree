import { createIntroGalaxy } from './intro-galaxy.js';
import { COVER_DISSOLVE, LETTER, cinematic, cinematicGLSL, progress, reached } from './intro-timing.js';

const GRAINS = 5600;
const stylesheet = new URL('./intro.css', import.meta.url).href;

function randomStream(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const inkVertex = `
  ${cinematicGLSL}
  uniform float age, density;
  uniform vec2 buttonShift;
  attribute vec4 aGrain;
  varying vec3 silver;
  varying float opacity;
  void main() {
    // Unproject measured DOM positions onto the stage origin's view-space
    // plane. This also handles a parent changing camera zoom to fit portrait.
    float distanceToPlane = max(.01, -(modelViewMatrix * vec4(0.,0.,0.,1.)).z);
    vec2 film = distanceToPlane / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
    vec3 view = vec3((position.xy + position.z * buttonShift + vec2(projectionMatrix[2][0],projectionMatrix[2][1])) * film, -distanceToPlane);
    float release = aGrain.x * .27 + .08 * (position.x + 1.);
    float t = max(age - release, 0.);
    float travel = 1.75 * t*t / (1. + t);
    float phase = aGrain.y * 6.283185;
    float spin = phase + t * (.54 + aGrain.w);
    vec3 flow = vec3(.21 + .48*cos(spin), .22 + .49*sin(spin), .76*(aGrain.z-.34));
    flow.xy += vec2(.23*sin(position.y*7.+t), .14*sin(position.x*9.+phase));
    view += flow * travel * min(film.x,film.y);
    gl_Position = projectionMatrix * vec4(view,1.);
    gl_PointSize = density * (.95 + 1.55*aGrain.w) * clamp(-distanceToPlane / view.z,.65,1.6);
    float freed = cinematic(clamp(t / .24, 0., 1.));
    float tail = 1. - smoothstep(.55 + .25*aGrain.y, ${COVER_DISSOLVE}, age);
    opacity = (.54 + .42*aGrain.z) * freed * tail;
    silver = mix(vec3(.69,.77,.92),vec3(1.12,1.02,.89),aGrain.z);
  }`;

const inkFragment = `
  varying vec3 silver;
  varying float opacity;
  void main() {
    vec2 p = gl_PointCoord*2.-1.;
    float r = dot(p,p);
    gl_FragColor = vec4(silver, opacity * exp(-2.6*r) * (1.-smoothstep(.64,1.,r)));
  }`;

function makeInk(THREE, stage) {
  const uniforms = { density: { value: 1 }, age: { value: 0 }, buttonShift: { value: new THREE.Vector2() } };
  // The original glyph stream began after the old sky's points were seeded.
  const random = randomStream(0x2b0c32db);
  const position = new Float32Array(GRAINS * 3);
  const grain = new Float32Array(GRAINS * 4);
  for (let i = 0; i < GRAINS; i++) {
    position.set([random(), random(), random()], i * 3);
    grain.set([random(), random(), random(), random()], i * 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('aGrain', new THREE.BufferAttribute(grain, 4));
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader: inkVertex, fragmentShader: inkFragment, depthWrite: false,
    transparent: true, blending: THREE.AdditiveBlending,
  });
  const ink = new THREE.Points(geometry, material);
  ink.renderOrder = 1;
  ink.frustumCulled = false;
  ink.name = 'Prologue • silver lettering';
  ink.geometry.setDrawRange(0, 0);
  ink.visible = false;
  stage.add(ink);
  return { ink, uniforms };
}

function textElement(document, tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  const node = document.createTextNode(text);
  const baseline = document.createElement('i');
  baseline.className = 'intro-baseline';
  baseline.setAttribute('aria-hidden', 'true');
  el.append(node, baseline);
  return { el, node, baseline };
}

// Range provides actual line breaks and shaped text origins. A zero-height
// inline box gives the alphabetic baseline, including for a fallback font.
function paintText(ctx, part, win) {
  const style = win.getComputedStyle(part.el);
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
  ctx.direction = style.direction;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const range = part.el.ownerDocument.createRange();
  const lines = [];
  let offset = 0;
  for (const ch of part.node.data) {
    range.setStart(part.node, offset);
    offset += ch.length;
    range.setEnd(part.node, offset);
    const box = range.getBoundingClientRect();
    if (!box.width || ch === '\n') continue;
    let line = lines[lines.length - 1];
    if (!line || Math.abs(line.top - box.top) > parseFloat(style.fontSize) * .55) {
      line = { top: box.top, left: box.left, text: '' };
      lines.push(line);
    }
    line.left = Math.min(line.left, box.left);
    line.text += ch;
  }
  if (!lines.length) return;
  const baseline = part.baseline.getBoundingClientRect().top;
  const lastTop = lines[lines.length - 1].top;
  for (const line of lines) ctx.fillText(line.text, line.left, baseline + line.top - lastTop);
}

function captureInk(ctx, ink, title, label, button, viewport, win) {
  const titleBox = title.el.getBoundingClientRect();
  const edge = button.getBoundingClientRect();
  if (!edge.width || !titleBox.height || !viewport.width || !viewport.height) return 0;
  const pad = Math.ceil(titleBox.height * .20 + 4);
  const x = Math.max(viewport.left, Math.min(titleBox.left, edge.left) - pad);
  const y = Math.max(viewport.top, Math.min(titleBox.top, edge.top) - pad);
  const w = Math.min(viewport.right, Math.max(titleBox.right, edge.right) + pad) - x;
  const h = Math.min(viewport.bottom, Math.max(titleBox.bottom, edge.bottom) + pad) - y;
  if (w < 1 || h < 1) return 0;
  const scale = Math.min(2, 1600 / w, 1000 / h);
  const canvas = ctx.canvas;
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  ctx.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
  ctx.fillStyle = ctx.strokeStyle = '#fff';
  paintText(ctx, title, win);
  paintText(ctx, label, win);
  const stroke = parseFloat(win.getComputedStyle(button).borderTopWidth) || 1;
  ctx.lineWidth = stroke;
  ctx.beginPath();
  ctx.roundRect(edge.x + stroke/2, edge.y + stroke/2, edge.width - stroke, edge.height - stroke, (edge.height - stroke)/2);
  ctx.stroke();
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let total = 0;
  for (let i = 3; i < pixels.length; i += 4) total += pixels[i];
  if (!total) return 0;
  // Stratify by covered ink area, including antialiased hairlines. The same
  // seeded quantiles survive a resize without changing the flow pattern.
  const random = randomStream(0x27ce);
  const attr = ink.geometry.getAttribute('position');
  let sum = pixels[3], pixel = 0;
  for (let i = 0; i < GRAINS; ++i) {
    const mark = (i + random()) * total / GRAINS;
    while (sum <= mark && pixel + 1 < pixels.length / 4) sum += pixels[++pixel * 4 + 3];
    const u = (x - viewport.left + (pixel % canvas.width + random()) / scale) / viewport.width;
    const v = (y - viewport.top + (Math.floor(pixel / canvas.width) + random()) / scale) / viewport.height;
    attr.setXYZ(i, u * 2 - 1, 1 - v * 2, viewport.top + v * viewport.height >= edge.top ? 1 : 0);
  }
  attr.needsUpdate = true;
  return GRAINS;
}

export function createIntroCover({ THREE, scene, stage, host, title = 'Merry Christmas', buttonText = '♥ Tap to open', onOpen, onSkip, onContinue }) {
  const document = host.ownerDocument, win = document.defaultView;
  const galaxy = createIntroGalaxy({ THREE, scene, host });
  const { ink, uniforms } = makeInk(THREE, stage);
  const root = document.createElement('div');
  root.className = 'intro-cover';
  root.tabIndex = -1;
  const card = document.createElement('div');
  card.className = 'intro-card';
  const heading = textElement(document, 'h1', 'intro-title', Array.isArray(title) ? title.join('\n') : title);
  const label = textElement(document, 'span', 'intro-label', buttonText);
  function control(name, text) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute(`data-intro-${name}`, '');
    button.textContent = text;
    return button;
  }
  const open = control('open', ''), skip = control('skip', '跳过序幕'), next = control('continue', '轻触继续');
  open.append(label.el);
  card.append(heading.el, open);
  root.append(card, next, skip);
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  let act = 0, age = 0, clock = 0, count = 0, disposed = false;
  let opened = false, skipped = false, continued = false;
  let maskButtonTop = 0;
  const events = new win.AbortController();
  const options = { signal: events.signal };
  // Also usable in the native ES-module page without a CSS bundler. Reuse
  // the parent's stylesheet if present, otherwise scope its lifetime to root.
  let link = Array.from(document.querySelectorAll('link[rel~="stylesheet"]')).find(el => el.href === stylesheet);
  if (!link) {
    link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = stylesheet;
    root.prepend(link);
  }
  link.addEventListener('load', resize, options);
  host.classList.add('intro-cover-host');
  host.append(root);

  function resize() {
    if (disposed) return;
    const viewport = host.getBoundingClientRect();
    if (!viewport.width || !viewport.height) return;
    galaxy.resize(viewport);
    uniforms.density.value = Math.min(2, win.devicePixelRatio || 1);
    if (act === 1 && !opened && ctx) {
      maskButtonTop = open.getBoundingClientRect().top;
      count = captureInk(ctx, ink, heading, label, open, viewport, win);
      ink.geometry.setDrawRange(0, count);
    }
  }

  function click(event) {
    if (disposed || skipped) return;
    event.stopPropagation();
    const target = event.target.closest?.('button');
    if (target === skip) {
      skipped = true;
      onSkip?.();
    } else if (act === 1 && target === open && !opened) {
      opened = true;
      const box = open.getBoundingClientRect();
      uniforms.buttonShift.value.y = 2 * (maskButtonTop - box.top) / Math.max(1, host.clientHeight);
      if (event.detail) {
        open.style.setProperty('--intro-touch-x', `${event.clientX - box.left}px`);
        open.style.setProperty('--intro-touch-y', `${event.clientY - box.top}px`);
      }
      root.setAttribute('data-opening', '');
      onOpen?.();
    } else if (act === 4 && !continued && (!target || target === next)) {
      continued = true;
      onContinue?.();
    }
  }
  host.addEventListener('click', click, options);

  function update(newAct, elapsed, sceneClock) {
    if (disposed) return;
    age = Math.max(0, elapsed);
    clock = sceneClock;
    galaxy.update(clock);
    if (act !== newAct) {
      if (document.activeElement === open || document.activeElement === next) root.focus({ preventScroll: true });
      act = newAct;
      root.dataset.act = String(act);
      card.hidden = act > 2;
      card.inert = act !== 1;
      open.disabled = act !== 1;
    }
    const dissolving = act === 2 && !reached(age, COVER_DISSOLVE);
    const hideContinue = act !== 4 || !reached(age, LETTER.write[1]);
    if (next.hidden !== hideContinue) next.hidden = hideContinue;
    if (act === 2) {
      card.hidden = !dissolving;
      card.style.setProperty('--intro-ink', String(1 - cinematic(progress(0, .78, age))));
      uniforms.age.value = age;
    }
    ink.visible = dissolving && count > 0;
  }

  update(1, 0, 0);
  resize();
  const observer = win.ResizeObserver ? new win.ResizeObserver(resize) : null;
  if (observer) observer.observe(host);
  else win.addEventListener('resize', resize, options);
  document.fonts?.load('64px "Great Vibes"', heading.node.data).then(() => {
    if (!disposed && act === 1 && !opened) resize();
  }).catch(() => {});

  function dispose() {
    if (disposed) return;
    disposed = true;
    events.abort();
    observer?.disconnect();
    host.classList.remove('intro-cover-host');
    root.remove();
    if (ctx) ctx.canvas.width = ctx.canvas.height = 0;
    galaxy.dispose();
    ink.removeFromParent();
    ink.geometry.dispose();
    ink.material.dispose();
    count = 0;
  }
  return { update, resize, dispose, inspect() {
    const sky = galaxy.inspect();
    return { act, age, clock, disposed, opened, continued, skipped, ...sky, galaxy: sky,
      glyphParticles: count, dispersing: !disposed && ink.visible,
      dissolveDuration: COVER_DISSOLVE,
      dissolveAge: act === 1 ? 0 : act === 2 ? Math.min(age, COVER_DISSOLVE) : COVER_DISSOLVE };
  } };
}
