import { createMusicStrip } from './music-strip.js';

const SVG = 'http://www.w3.org/2000/svg';
const IDLE_DELAY = 3500;
const CLOSE_DELAY = 160;
const TOAST_DURATION = 1400;

const icons = {
  alpineValley: 'M2 18.4 7.9 9.2l3.2 4.8 4.7-10 6.2 14.4H2Zm3.9-6 1.8.7 1.7-.8m4-3.3 2 .9 1.7-1.1M4.2 21c3.1-1.5 4.4.7 7.4-.7 2.4-1 4-.3 6.5-.5',
  frozenLake: 'm2.6 14.1 6-3.1 5.4.8 7.2 2.8-6.5 3.1-6.5-.7-5.6-2.9Zm4.6-.9 3.8 1.4 2.4-2.5M3.6 20.2c2.7-1.1 4.1.9 7.2-.1 2.7-.9 4.5.6 8.6-.7M16 2.6c.3 2.4 1.4 3.5 3.8 3.8-2.4.4-3.5 1.4-3.8 3.8-.4-2.4-1.4-3.4-3.8-3.8 2.4-.3 3.4-1.4 3.8-3.8Z',
  frostedWoods: 'm2.6 17.7 3.6-5.3H4.1l4-7.5 4 7.5H10l3.5 5.3H2.6Zm5.5.1v3m4.4-10.9 3.3-6.6 4.1 8h-2l3.8 5.9h-6.1m.2.1v3.4M3 21.3c2.4-.5 4-.4 6.2-.2 3.3.3 5.9-.4 8.9-.2',
  record: 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Zm0 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM7 12a5 5 0 0 1 5-5m5 5a5 5 0 0 1-5 5',
  previous: 'M5.5 6v12m12-12-9.5 6 9.5 6z',
  play: 'M8 5.5 18 12 8 18.5z',
  pause: 'M9 6v12m6-12v12',
  next: 'M18.5 6v12m-12-12 9.5 6-9.5 6z',
  chevronUp: 'm6 15 6-6 6 6',
  volume: 'M3 9v6h4l5 4V5L7 9H3Zm12.5 0a4.2 4.2 0 0 1 0 6m2.6-8.5a7.6 7.6 0 0 1 0 11',
  mute: 'M3 9v6h4l5 4V5L7 9H3Zm13 1 5 5m0-5-5 5',
  preset: 'm3.5 9.5 8.5-5 8.5 5-8.5 5-8.5-5Zm0 5 8.5 5 8.5-5',
  star: 'M12 3c.8 5.5 3.5 8.2 9 9-5.5.8-8.2 3.5-9 9-.8-5.5-3.5-8.2-9-9 5.5-.8 8.2-3.5 9-9Z',
  gifts: 'M3.5 8.5h17v4h-17zM5.5 12.5v7h13v-7M12 8.5v11M12 8.5h-3a2.2 2.2 0 1 1 2.1-2.9L12 8.5Zm0 0h3a2.2 2.2 0 1 0-2.1-2.9L12 8.5Z',
  code: 'm8 7-5 5 5 5m8-10 5 5-5 5m-2-12-4 14',
  firework: 'M12 3.5v3m0 4v3m-5-9 2 2m6 0 2-2m3 5h-3m-10 0H4m10.5 4 2 2m-7-2-2 2m3 1c-.7 1.8-2.1 3-4 4',
  balloons: 'M12 15.2c-3.2-1.1-5.3-4.6-5.3-7.3a5.3 5.3 0 0 1 10.6 0c0 2.7-2.1 6.2-5.3 7.3Zm0 0-1.1 1.9h2.2L12 15.2Zm0 1.9c3 2-2.6 2.5-.7 4.8M9.3 8.3a3.1 3.1 0 0 1 1.4-2.6',
  replay: 'M4.5 10a7.7 7.7 0 1 1 1.6 7.3M4.5 5v5.5H10',
  fullReplay: 'M2.6 12.5 9.9 7.1l3.2 2.3m3.6 3.1v6.8a1.5 1.5 0 0 1-1.5 1.5H4.1a1.5 1.5 0 0 1-1.5-1.5v-6.8l7 4.5 7.1-4.5M3.8 19.9l4.2-3.4m3.6.1 3.8 3.3M13.7 6.4a4.2 4.2 0 1 1 .9 3.1m-.9-6.3v3.2h3.2',
  fullscreen: 'M9 4.5H4.5V9M15 4.5h4.5V9m0 6v4.5H15m-6 0H4.5V15',
  exitFullscreen: 'M4.5 9H9V4.5M19.5 9H15V4.5m0 15V15h4.5m-15 0H9v4.5',
};

function icon(name) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', icons[name]);
  path.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.append(path);
  return { svg, path };
}

function control(label, content, activate, shortcut) {
  const button = document.createElement('button');
  button.className = 'show-dock-control';
  button.type = 'button';
  button.setAttribute('aria-label', label);
  if (shortcut) button.setAttribute('aria-keyshortcuts', shortcut);
  const tooltip = document.createElement('span');
  tooltip.className = 'show-dock-tooltip';
  tooltip.setAttribute('aria-hidden', 'true');

  function setTooltip(text) {
    tooltip.textContent = shortcut ? `${text} · ${shortcut}` : text;
  }

  setTooltip(label);
  button.append(content, tooltip);
  button.addEventListener('click', activate);
  return { button, setTooltip };
}

function group(label, kind) {
  const element = document.createElement('div');
  element.className = `show-dock-group show-dock-${kind}`;
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', label);
  return element;
}

function addPalettes(panel, kind, label, entries, shades, select) {
  const paletteGroup = group(label, kind);
  const buttons = entries.map(({ id, label, colors }, index) => {
    const gem = document.createElement('span');
    gem.className = 'show-dock-gem';
    gem.setAttribute('aria-hidden', 'true');
    gem.style.setProperty('--gem-dark', colors[shades[0]]);
    gem.style.setProperty('--gem-mid', colors[shades[1]]);
    gem.style.setProperty('--gem-bright', colors[shades[2]]);
    const shortcut = `${kind === 'aurora' ? 'Shift+' : ''}${index + 1}`;
    const { button } = control(label, gem, () => select(index), shortcut);
    button.classList.add('show-dock-swatch');
    button.dataset.dockPalette = kind;
    button.dataset.paletteId = id;
    button.dataset.paletteIndex = index;
    paletteGroup.append(button);
    return button;
  });
  panel.append(paletteGroup);
  return buttons;
}

function addScenes(header, environments, select) {
  const scenes = group('演出场景', 'scenes');
  scenes.setAttribute('aria-keyshortcuts', 'S');
  scenes.setAttribute('aria-description', '按 S 轮换场景');
  const buttons = environments.map(({ id, label }, index) => {
    const face = document.createElement('span');
    face.className = 'show-dock-scene-face';
    const name = document.createElement('span');
    name.textContent = label;
    face.append(icon(Object.hasOwn(icons, id) ? id : 'star').svg, name);
    const { button, setTooltip } = control(label, face, () => select(index));
    button.classList.add('show-dock-scene');
    button.setAttribute('aria-description', '按 S 轮换场景');
    button.dataset.dockScene = id;
    button.dataset.sceneIndex = index;
    setTooltip(`${label} · S 轮换`);
    scenes.append(button);
    return button;
  });
  if (buttons.length) header.append(scenes);
  return buttons;
}

export function createDock({ root, treePalettes, auroraPalettes, environments = [], music, actions }) {
  const dock = document.createElement('div');
  dock.className = 'show-dock';
  dock.dataset.dock = '';
  dock.dataset.open = 'false';
  const glass = document.createElement('div');
  glass.className = 'show-dock-glass';
  glass.setAttribute('aria-hidden', 'true');
  const panel = document.createElement('div');
  panel.className = 'show-dock-panel';
  panel.id = 'show-dock-controls';
  panel.inert = true;
  const memoryNotes = document.createElement('div');
  memoryNotes.className = 'show-dock-memory-notes';
  const memoryProgress = document.createElement('span');
  memoryProgress.className = 'show-dock-memory-progress';
  memoryProgress.setAttribute('role', 'status');
  const memoryHint = document.createElement('span');
  memoryHint.textContent = '✦ 试着轻触星芒、弯月、木屋，或轻敲 wish';
  memoryNotes.append(memoryProgress, memoryHint);
  const header = document.createElement('div');
  header.className = 'show-dock-header';
  header.append(memoryNotes);
  const sceneButtons = addScenes(header, environments, actions.chooseScene);
  panel.append(header);
  const musicStrip = music && createMusicStrip({ music, control, icon, onAction: actions.music });
  if (musicStrip) panel.append(musicStrip.element);
  let memoryCount = -1;
  function setMemoryProgress(count) {
    const next = Number.isFinite(count) ? Math.min(6, Math.max(0, Math.trunc(count))) : 0;
    if (memoryCount === next) return;
    memoryCount = next;
    memoryProgress.textContent = `✦ 已点亮 ${next} / 6 份回忆`;
  }
  setMemoryProgress(0);
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'show-dock-trigger';
  trigger.dataset.dockTrigger = '';
  trigger.setAttribute('aria-label', '演出控制');
  trigger.setAttribute('aria-controls', panel.id);
  trigger.setAttribute('aria-expanded', 'false');
  trigger.append(icon('star').svg);

  const trees = addPalettes(panel, 'tree', '圣诞树配色', treePalettes, ['core', 'mid', 'tip'], actions.chooseTree);
  const auroras = addPalettes(panel, 'aurora', '极光配色', auroraPalettes, ['base', 'mid', 'tip'], actions.chooseAurora);
  const actionGroup = group('演出控制', 'actions');
  const actionButtons = {};
  for (const [name, label, activate, shortcut] of [
    ['preset', '联动套装', actions.cyclePreset, 'P'],
    ['gifts', '礼盒', actions.toggleGifts, 'G'],
    ['code', '代码区', actions.toggleCode],
    ['firework', '释放烟花', actions.launchFirework, 'F'],
    ['balloons', '放飞气球', actions.releaseBalloons, 'B'],
    ['replay', '重播', actions.replay, 'R'],
    ['fullReplay', '重温完整开场', actions.fullReplay, 'Shift+R'],
    ['fullscreen', '全屏', actions.fullscreen],
  ]) {
    const { svg, path } = icon(name);
    const action = control(label, svg, activate, shortcut);
    if (name === 'fullReplay') action.button.setAttribute('aria-label', `${label}（${shortcut}）`);
    action.button.dataset.dockAction = name;
    actionButtons[name] = { ...action, path };
    actionGroup.append(action.button);
  }
  panel.append(actionGroup);
  const controls = [...sceneButtons, ...(musicStrip?.controls ?? []), ...trees, ...auroras,
    ...Object.values(actionButtons).map(({ button }) => button)];
  controls.forEach(button => { button.tabIndex = -1; });
  dock.append(glass, trigger, panel);
  root.append(dock);
  new ResizeObserver(([entry]) => {
    if (entry.contentRect.height > 0) root.style.setProperty('--show-dock-height', `${Math.ceil(entry.contentRect.height)}px`);
  }).observe(dock);

  let isOpen = false;
  let pointerInside = false;
  let suppressFocus = false;
  let closeTimer;
  let idleTimer;

  function resetIdle() {
    if (dock.hasAttribute('data-idle')) dock.removeAttribute('data-idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => dock.setAttribute('data-idle', ''), IDLE_DELAY);
  }

  function setOpen(open) {
    clearTimeout(closeTimer);
    if (isOpen === open) return;
    isOpen = open;
    dock.dataset.open = String(open);
    root.toggleAttribute('data-show-dock-open', open);
    trigger.setAttribute('aria-expanded', String(open));
    panel.inert = !open;
    musicStrip?.sync(performance.now(), open);
    controls.forEach(button => { button.tabIndex = open ? 0 : -1; });
  }

  function focusVolume() {
    if (!musicStrip || root.hidden || !dock.getClientRects().length) return false;
    resetIdle();
    setOpen(true);
    musicStrip.focusVolume();
    return true;
  }

  function hasKeyboardFocus() {
    const focused = document.activeElement;
    return dock.contains(focused) && focused.matches(':focus-visible');
  }

  function close() {
    pointerInside = false;
    setOpen(false);
  }

  function closeWhenAway() {
    clearTimeout(closeTimer);
    if (!pointerInside && !hasKeyboardFocus()) closeTimer = setTimeout(close, CLOSE_DELAY);
  }

  trigger.addEventListener('pointerenter', event => {
    if (event.pointerType === 'touch' || event.buttons) return;
    pointerInside = true;
    resetIdle();
    setOpen(true);
  });
  trigger.addEventListener('click', event => {
    resetIdle();
    if (isOpen && event.pointerType === 'touch') close();
    else setOpen(true);
  });
  dock.addEventListener('focusin', event => {
    if (!suppressFocus && event.target.matches(':focus-visible')) setOpen(true);
  });
  dock.addEventListener('focusout', event => {
    if (isOpen && !dock.contains(event.relatedTarget)) closeWhenAway();
  });
  dock.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !isOpen) return;
    event.preventDefault();
    event.stopPropagation();
    suppressFocus = true;
    trigger.focus();
    suppressFocus = false;
    close();
  });
  window.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    resetIdle();
    if (!isOpen || root.hidden) return;
    const { left, top, right, bottom, width, height } = dock.getBoundingClientRect();
    const inBounds = event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom;
    const inside = inBounds || dock.contains(event.target);
    if (inside) {
      clearTimeout(closeTimer);
      if (inBounds && width && height) {
        dock.style.setProperty('--sheen-x', `${(event.clientX - left) / width * 100}%`);
        dock.style.setProperty('--sheen-y', `${(event.clientY - top) / height * 100}%`);
      }
    } else if (pointerInside) {
      pointerInside = false;
      closeWhenAway();
    }
    pointerInside = inside;
  }, { passive: true });
  window.addEventListener('pointerout', event => {
    if (!isOpen || event.relatedTarget || event.pointerType === 'touch') return;
    pointerInside = false;
    closeWhenAway();
  });
  document.addEventListener('pointerdown', event => {
    if (!isOpen) return;
    if (!dock.contains(event.target)) close();
    else if (!musicStrip?.element.contains(event.target)) musicStrip?.closePlaylist();
  }, { capture: true, passive: true });

  function sync({ treeIndex = 0, auroraIndex = 0, sceneIndex = 0, giftsVisible = true, codeVisible = true, fullscreen = false }) {
    sceneButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === sceneIndex)));
    trees.forEach((button, index) => button.setAttribute('aria-pressed', String(index === treeIndex)));
    auroras.forEach((button, index) => button.setAttribute('aria-pressed', String(index === auroraIndex)));
    actionButtons.gifts.button.setAttribute('aria-pressed', String(giftsVisible));
    actionButtons.gifts.setTooltip(giftsVisible ? '隐藏礼盒' : '显示礼盒');
    actionButtons.code.button.setAttribute('aria-pressed', String(codeVisible));
    actionButtons.code.setTooltip(codeVisible ? '隐藏代码区' : '显示代码区');
    actionButtons.fullscreen.button.setAttribute('aria-pressed', String(fullscreen));
    actionButtons.fullscreen.setTooltip(fullscreen ? '退出全屏' : '全屏');
    actionButtons.fullscreen.path.setAttribute('d', fullscreen ? icons.exitFullscreen : icons.fullscreen);
  }

  sync({});
  resetIdle();
  return { sync, close, focusVolume, setMemoryProgress, syncMusic: now => musicStrip?.sync(now, isOpen) };
}

export function createPaletteToast(root) {
  const capsule = document.createElement('div');
  capsule.className = 'show-palette-toast';
  capsule.dataset.paletteToast = '';
  capsule.dataset.visible = 'false';
  capsule.setAttribute('role', 'status');
  capsule.setAttribute('aria-live', 'polite');
  capsule.setAttribute('aria-atomic', 'true');
  const dot = document.createElement('span');
  dot.className = 'show-palette-toast-dot';
  dot.setAttribute('aria-hidden', 'true');
  const text = document.createElement('span');
  text.className = 'show-palette-toast-label';
  text.dataset.toastLabel = '';
  capsule.append(dot, text);
  root.append(capsule);

  let timer;

  function dismiss() {
    clearTimeout(timer);
    capsule.dataset.visible = 'false';
  }

  function show(label, color) {
    if (root.hidden) {
      dismiss();
      return;
    }
    clearTimeout(timer);
    text.textContent = label;
    capsule.style.setProperty('--toast-color', color);
    capsule.dataset.visible = 'true';
    timer = setTimeout(dismiss, TOAST_DURATION);
  }

  return { show, dismiss };
}
