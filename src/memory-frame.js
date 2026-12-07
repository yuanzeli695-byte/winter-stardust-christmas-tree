import { createFrameDust, frameOrnaments, prepareFrameOrnaments } from './frame-ornaments.js';

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const total = 8;
const revealStart = .82;
const revealEnd = 1.25;

function button(action, label, shortcut, path) {
  return `<button type="button" class="mf-control mf-${action}" data-frame-action="${action}" aria-label="${label}" title="${label}" aria-keyshortcuts="${shortcut}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${path}"/></svg></button>`;
}

export function createMemoryFrame({ root, onClose, onStep }) {
  const element = document.createElement('section');
  element.className = 'memory-frame';
  element.dataset.memoryFrame = '';
  // Rasterize the stationary glass behind the opaque scene before a gift can be opened.
  element.dataset.state = 'hidden';
  element.dataset.prepaint = '';
  element.hidden = true;
  element.inert = true;
  element.tabIndex = -1;
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-modal', 'true');
  element.setAttribute('aria-label', '礼盒相册');
  element.innerHTML = `<div class="mf-reveal" inert>
    <div class="mf-card" data-frame-card>
      <div class="mf-glass" aria-hidden="true"></div><div class="mf-halo" aria-hidden="true"></div>
      <div class="mf-window" data-frame-mat>
        <svg class="mf-seal" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle cx="32" cy="32" r="22"/><circle cx="32" cy="32" r="18" stroke-dasharray="1 5"/><path d="m32 12 2.1 14.6 7.5-4.3-4.6 7.8L52 32l-15 1.9 4.6 7.8-7.5-4.3L32 52l-2.1-14.6-7.5 4.3 4.6-7.8L12 32l15-1.9-4.6-7.8 7.5 4.3Z"/></svg>
      </div>
      <div class="mf-foot" aria-live="polite" aria-atomic="true">
        <span class="mf-count" data-frame-count>GIFT <b>01</b> <i>/</i> 08</span>
        <div class="mf-copy"><h2 data-frame-title></h2><p data-frame-caption></p></div>
      </div>
      ${frameOrnaments()}
      <canvas class="mf-dust" aria-hidden="true"></canvas>
      ${button('close', '关闭相册', 'Escape', 'm7 7 10 10M17 7 7 17')}
      ${button('previous', '上一张', 'ArrowLeft', 'm14.5 5-7 7 7 7')}
      ${button('next', '下一张', 'ArrowRight', 'm9.5 5 7 7-7 7')}
    </div>
  </div>`;
  root.append(element);
  prepareFrameOrnaments(element);
  const find = selector => element.querySelector(selector);
  const pose = find('.mf-reveal');
  const card = find('.mf-card');
  const mat = find('.mf-window');
  const foot = find('.mf-foot');
  const halo = find('.mf-halo');
  const title = find('[data-frame-title]');
  const caption = find('[data-frame-caption]');
  const number = find('.mf-count b');
  const close = find('.mf-close');
  const previous = find('.mf-previous');
  const next = find('.mf-next');
  const canvas = find('.mf-dust');
  const dust = createFrameDust(canvas);
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const buttons = [close, previous, next];
  let active = false;
  let serial = 0;
  let ratio = 1.5;
  let current = null;
  let previousFocus = null;
  let lastReveal = -1;
  let lastWeight = -1;
  let canStep = true;
  let pending = null;

  function fit() {
    if (!active) return;
    const w = root.clientWidth;
    const h = root.clientHeight;
    if (!w || !h) return;
    const cardStyle = getComputedStyle(card);
    const pad = parseFloat(cardStyle.paddingTop) || 0;
    const narrow = window.matchMedia('(max-width: 760px)').matches;
    const edgeX = narrow ? 16 : 62;
    const edgeY = h <= 420 ? 39 : 53;
    const maximumW = Math.max(1, Math.min(w * .82, w - 2 * (edgeX + pad)));
    const maximumH = Math.max(1, Math.min(h * .66, h - foot.offsetHeight - 2 * (edgeY + pad)));
    const imageW = Math.min(maximumW, maximumH * ratio);
    const imageH = imageW / ratio;
    card.style.setProperty('--mf-photo-w', `${imageW.toFixed(3)}px`);
    card.style.setProperty('--mf-photo-h', `${imageH.toFixed(3)}px`);
  }

  const sizing = new ResizeObserver(entries => {
    if (!active) return;
    let fitNeeded = false;
    for (const item of entries) {
      if (item.target === canvas) dust.size(item.contentRect.width, item.contentRect.height);
      else fitNeeded = true;
    }
    if (fitNeeded) fit();
  });
  sizing.observe(root);
  sizing.observe(foot);
  sizing.observe(canvas);

  function setCopy(entry, index) {
    title.textContent = entry.title || '';
    caption.textContent = entry.caption || '';
    number.textContent = String(index + 1).padStart(2, '0');
    element.dataset.shownIndex = String(index);
    element.setAttribute('aria-label', `礼盒相册，第 ${index + 1} 张，共 ${total} 张${entry.title ? `，${entry.title}` : ''}`);
  }

  function pulse(direction) {
    if (motion.matches) return;
    halo.style.setProperty('--mf-halo-x', direction < 0 ? '20%' : '80%');
    halo.getAnimations().forEach(animation => animation.cancel());
    halo.animate([{ opacity: 0 }, { opacity: .8, offset: .32 }, { opacity: 0 }], { duration: 580 });
  }

  function replacePhoto(image, entry, index, direction, usedFallback) {
    const outgoing = current;
    for (const layer of mat.querySelectorAll('[data-frame-photo]')) {
      if (layer !== outgoing) layer.remove();
    }
    current = image;
    if (image) {
      image.className = 'mf-photo';
      image.dataset.framePhoto = '';
      image.dataset.index = String(index);
      image.dataset.current = 'true';
      image.alt = entry.title || `第 ${index + 1} 张照片`;
      image.draggable = false;
      mat.append(image);
      ratio = image.naturalWidth / image.naturalHeight;
    }
    setCopy(entry, index);
    element.dataset.image = image ? usedFallback ? 'fallback' : 'ready' : 'unavailable';
    element.dataset.placeholder = String(Boolean(entry.placeholder || usedFallback || !image));
    mat.dataset.hasPhoto = String(Boolean(image));
    mat.setAttribute('aria-busy', 'false');
    fit();
    if (outgoing) {
      outgoing.dataset.current = 'false';
      outgoing.alt = '';
      outgoing.setAttribute('aria-hidden', 'true');
      const opacity = getComputedStyle(outgoing).opacity;
      outgoing.getAnimations().forEach(animation => animation.cancel());
      if (motion.matches || lastReveal <= 0) outgoing.remove();
      else {
        const fade = outgoing.animate([{ opacity }, { opacity: 0 }], { duration: 300, easing: 'ease-out', fill: 'forwards' });
        fade.onfinish = () => outgoing.remove();
      }
    }
    if (image && !motion.matches && lastReveal > 0) {
      image.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 410, easing: 'ease-in-out' });
      pulse(direction);
    }
  }

  function detachPending() {
    if (!pending) return;
    pending.onload = null;
    pending.onerror = null;
    pending = null;
  }

  function load(entry, index, direction = 1) {
    const ticket = ++serial;
    detachPending();
    element.dataset.index = String(index);
    element.dataset.image = 'loading';
    element.dataset.direction = direction < 0 ? 'previous' : 'next';
    mat.setAttribute('aria-busy', 'true');
    if (!current) setCopy(entry, index);
    const valid = () => active && ticket === serial;
    function request(src, fallback) {
      if (!valid()) return;
      if (!src) {
        replacePhoto(null, entry, index, direction, true);
        return;
      }
      const image = new Image();
      pending = image;
      image.decoding = 'async';
      image.onload = async () => {
        if (image.decode) {
          try { await image.decode(); } catch { /* onload already supplied a displayable image */ }
        }
        if (!valid() || pending !== image) return;
        detachPending();
        if (image.naturalWidth && image.naturalHeight) replacePhoto(image, entry, index, direction, fallback);
        else failed();
      };
      function failed() {
        if (!valid()) return;
        detachPending();
        if (!fallback && entry.fallback && entry.fallback !== src) request(entry.fallback, true);
        else replacePhoto(null, entry, index, direction, true);
      }
      image.onerror = failed;
      image.src = src;
    }
    request(entry.src || entry.fallback, !entry.src);
  }

  function setCanStep(enabled) {
    const hadArrowFocus = document.activeElement === previous || document.activeElement === next;
    canStep = Boolean(enabled);
    previous.disabled = !canStep;
    next.disabled = !canStep;
    element.dataset.canStep = String(canStep);
    if (!canStep && hadArrowFocus) close.focus({ preventScroll: true });
  }

  function resetTilt() {
    card.style.setProperty('--mf-rx', '0deg');
    card.style.setProperty('--mf-ry', '0deg');
    card.style.setProperty('--mf-shine-x', '34%');
    card.style.setProperty('--mf-shine-a', '128deg');
  }

  card.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || motion.matches || lastWeight < 1) return;
    const box = pose.getBoundingClientRect();
    const x = clamp((event.clientX - box.left) / Math.max(1, box.width));
    const y = clamp((event.clientY - box.top) / Math.max(1, box.height));
    card.style.setProperty('--mf-rx', `${((.5 - y) * 7).toFixed(2)}deg`);
    card.style.setProperty('--mf-ry', `${((x - .5) * 8).toFixed(2)}deg`);
    card.style.setProperty('--mf-shine-x', `${(x * 94 + 3).toFixed(1)}%`);
    card.style.setProperty('--mf-shine-a', `${(85 + x * 115 + y * 24).toFixed(1)}deg`);
  }, { passive: true });
  card.addEventListener('pointerleave', resetTilt);

  element.addEventListener('click', event => {
    if (!active) return;
    event.stopPropagation();
    const control = event.target.closest('[data-frame-action]');
    if (control) {
      if (control.disabled) return;
      if (control === close) onClose();
      else if (canStep) onStep(control === previous ? -1 : 1);
    } else if (pose.inert || !card.contains(event.target)) onClose();
  });
  element.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || !active) return;
    event.preventDefault();
    if (pose.inert) return element.focus({ preventScroll: true });
    const enabled = buttons.filter(control => !control.disabled);
    const activeIndex = enabled.indexOf(document.activeElement);
    const index = activeIndex < 0 ? event.shiftKey ? enabled.length - 1 : 0 : (activeIndex + (event.shiftKey ? -1 : 1) + enabled.length) % enabled.length;
    enabled[index].focus({ preventScroll: true });
  });
  function keepFocus(event) {
    if (active && !element.contains(event.target)) element.focus({ preventScroll: true });
  }

  function begin(entry, index) {
    if (active) { change(entry, index, 1); return; }
    active = true;
    previousFocus = document.activeElement;
    lastReveal = -1;
    lastWeight = -1;
    ratio = 1.5;
    delete element.dataset.prepaint;
    element.dataset.state = 'flight';
    element.dataset.placeholder = String(Boolean(entry.placeholder));
    mat.dataset.hasPhoto = 'false';
    pose.inert = true;
    pose.style.opacity = '0';
    element.inert = false;
    element.hidden = false;
    resetTilt();
    document.addEventListener('focusin', keepFocus);
    element.focus({ preventScroll: true });
    load(entry, index);
    fit();
    update(0, 1);
  }

  function update(age, weight = 1) {
    if (!active) return;
    const t = clamp((age - revealStart) / (revealEnd - revealStart));
    const w = clamp(weight);
    if (lastReveal !== t || lastWeight !== w) {
      lastReveal = t;
      lastWeight = w;
      const alpha = t * t * (3 - 2 * t) * w;
      // The box mouth is at about 56% of the viewport after its flight.
      const remaining = motion.matches ? 0 : (1 - t) ** 2.25;
      const exit = motion.matches ? 0 : 1 - w;
      const offset = root.clientHeight * .061 * (remaining + (1 - remaining) * exit);
      const scale = (1 - .85 * remaining) * (1 - .65 * exit);
      pose.style.opacity = alpha.toFixed(4);
      pose.style.transform = `translate3d(0, ${offset.toFixed(2)}px, 0) rotateX(${(-9 * remaining + 5 * exit).toFixed(2)}deg) rotateZ(${(-2.1 * remaining).toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      halo.style.opacity = motion.matches ? '0' : (Math.sin(Math.PI * t) * .55 * w + exit * .36).toFixed(3);
      element.dataset.state = w < 1 ? 'closing' : t <= 0 ? 'flight' : t >= 1 ? 'open' : 'revealing';
      pose.inert = alpha < .015 || w < 1;
    }
    if (t > 0 && w > 0) dust.draw(performance.now() * .001, motion.matches);
  }

  function change(entry, index, direction) {
    if (active) load(entry, index, direction);
  }

  function end() {
    if (!active) return;
    active = false;
    ++serial;
    detachPending();
    document.removeEventListener('focusin', keepFocus);
    pose.inert = true;
    element.inert = true;
    element.hidden = true;
    element.dataset.state = 'hidden';
    for (const image of mat.querySelectorAll('[data-frame-photo]')) image.remove();
    current = null;
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    previousFocus = null;
  }

  setCanStep(true);
  return { begin, update, change, setCanStep, end, element };
}
