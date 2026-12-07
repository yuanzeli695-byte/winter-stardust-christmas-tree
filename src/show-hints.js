import { AURORA_PALETTES, TREE_PALETTES } from './palettes.js';

const HINT_ROWS = [
  { name: '配色、场景与礼盒', items: [
    { action: 'tree', key: 'T', label: '树色', title: '轮换圣诞树配色' },
    { action: 'tree-select', key: '1–5', label: '直选树色', title: '按数字选择树色', choices: TREE_PALETTES },
    { action: 'aurora', key: 'A', label: '极光', title: '轮换极光配色' },
    { action: 'aurora-select', key: 'Shift+1–4', label: '直选极光', title: '按 Shift 和数字选择极光', choices: AURORA_PALETTES },
    { action: 'preset', key: 'P', label: '联动套装', title: '切换树色与极光的联动套装' },
    { action: 'scene', key: 'S', label: '场景', title: '轮换冬夜场景' },
    { action: 'gifts', key: 'G', label: '礼盒', title: '显示或隐藏礼盒' },
    { action: 'sparkler', key: 'Shift+拖', label: '星尘', title: '按住 Shift 拖动画面，或点击这里洒下星尘', gesture: true },
  ] },
  { name: '演出与回忆', items: [
    { action: 'firework', key: 'F', label: '放烟花', title: '释放烟花' },
    { action: 'balloons', key: 'B', label: '放飞气球', title: '放飞一波珠光气球' },
    { action: 'music-mute', key: 'M', label: '静音', title: '静音或恢复留声机音量' },
    { action: 'music-next', key: 'N', label: '切歌', title: '切到留声机的下一首歌' },
    { action: 'music-volume', key: '-/+', label: '音量', title: '用 - / + 调整音量，或点击打开音量滑块', gesture: true },
    { action: 'replay', key: 'R', label: '重播', title: '从第一幕重新播放' },
    { action: 'pause', key: 'Space', label: '暂停', title: '暂停或继续演出' },
    { action: 'interface', key: 'H', label: '隐藏界面', title: '显示或隐藏演出界面' },
    { action: 'fullscreen', key: '双击', label: '全屏', title: '双击画面或点击此处切换全屏', gesture: true },
    { action: 'escape', key: 'Esc', label: '退出', title: '退出全屏或关闭桌面窗口' },
    { action: 'memory', key: '点击礼盒', label: '拆开回忆', title: '拆开礼盒。← / → 切换，Esc 关闭', gesture: true },
    { action: 'encore', key: '✦', label: '重温彩蛋', title: '重温彩蛋', gesture: true },
  ] },
];

export function createShowHints({ root, onAction }) {
  const bar = document.createElement('aside');
  bar.className = 'show-hints';
  bar.setAttribute('aria-label', '演出快捷键');
  const buttons = new Map();
  const rows = [];
  let openPicker = null;
  let flashedButton = null;
  let flashTimer;

  function close(restoreFocus = false) {
    if (!openPicker) return;
    const { button, panel } = openPicker;
    openPicker = null;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', dismissOutside, true);
    if (restoreFocus) button.focus({ preventScroll: true });
  }

  function isInPicker(target) {
    return openPicker && (openPicker.button.contains(target) || openPicker.panel.contains(target));
  }

  function dismissOutside(event) {
    if (!isInPicker(event.target)) close();
  }

  function flash(action) {
    const button = buttons.get(action);
    if (!button || button.hidden || button.disabled) return;
    close(openPicker?.panel.contains(document.activeElement));
    clearTimeout(flashTimer);
    flashedButton?.removeAttribute('data-flash');
    flashedButton = button;
    button.setAttribute('data-flash', '');
    flashTimer = setTimeout(() => {
      button.removeAttribute('data-flash');
      flashedButton = null;
    }, 470);
  }

  function activate(action, value) {
    flash(action);
    onAction(action, value);
  }

  function placePicker({ button, panel }) {
    const left = button.getBoundingClientRect().left - bar.getBoundingClientRect().left;
    const last = Math.max(0, bar.clientWidth - panel.offsetWidth);
    panel.style.left = `${Math.min(Math.max(0, left), last)}px`;
  }

  function updateEdges(row) {
    if (!row.clientWidth) return;
    row.toggleAttribute('data-more-left', row.scrollLeft > 1);
    row.toggleAttribute('data-more-right', row.scrollWidth - row.clientWidth - row.scrollLeft > 1);
  }

  function addChoices(button, item) {
    const panel = document.createElement('div');
    panel.className = 'show-hint-choices';
    panel.id = `show-hints-${item.action}-choices`;
    panel.hidden = true;
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', item.label);
    button.setAttribute('aria-controls', panel.id);
    button.setAttribute('aria-expanded', 'false');
    const shortcuts = [];
    item.choices.forEach(({ label, colors }, index) => {
      const number = String(index + 1);
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'show-hint-choice';
      choice.dataset.action = item.action;
      choice.dataset.value = String(index);
      choice.textContent = number;
      choice.title = label;
      choice.setAttribute('aria-label', `${number}，${label}`);
      const shortcut = item.action === 'aurora-select' ? `Shift+${number}` : number;
      choice.setAttribute('aria-keyshortcuts', shortcut);
      shortcuts.push(shortcut);
      choice.style.setProperty('--choice-color', colors.mid);
      choice.addEventListener('click', () => {
        close(true);
        activate(item.action, index);
      });
      panel.append(choice);
    });
    button.setAttribute('aria-keyshortcuts', shortcuts.join(' '));
    // The popup is a sibling of both horizontal scrollers, so neither row can clip it.
    bar.append(panel);
    button.addEventListener('click', event => {
      const wasOpen = openPicker?.panel === panel;
      close();
      if (wasOpen) return;
      openPicker = { button, panel };
      panel.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      placePicker(openPicker);
      document.addEventListener('pointerdown', dismissOutside, { capture: true, passive: true });
      if (event.detail === 0) panel.firstElementChild.focus({ preventScroll: true });
    });
  }

  for (const { name, items } of HINT_ROWS) {
    const row = document.createElement('div');
    row.className = 'show-hint-row';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', name);
    for (const item of items) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'show-hint';
      button.dataset.action = item.action;
      button.title = item.title;
      button.setAttribute('aria-label', `${item.key}，${item.title}`);
      const key = document.createElement('kbd');
      key.className = 'show-hint-key';
      key.textContent = item.key;
      if (item.gesture) key.classList.add('show-hint-gesture');
      const label = document.createElement('span');
      label.textContent = item.label;
      button.append(key, label);
      buttons.set(item.action, button);
      row.append(button);
      if (item.choices) {
        addChoices(button, item);
      } else {
        if (!item.gesture) button.setAttribute('aria-keyshortcuts', item.key === 'Esc' ? 'Escape' : item.key);
        button.addEventListener('click', () => activate(item.action));
      }
    }
    row.addEventListener('scroll', () => {
      updateEdges(row);
      if (openPicker?.button.parentElement === row) placePicker(openPicker);
    }, { passive: true });
    row.addEventListener('wheel', event => {
      if (event.ctrlKey || event.deltaX || !event.deltaY || row.scrollWidth <= row.clientWidth) return;
      const before = row.scrollLeft;
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? row.clientWidth : 1;
      row.scrollLeft += event.deltaY * scale;
      if (row.scrollLeft !== before) event.preventDefault();
    }, { passive: false });
    row.addEventListener('focusin', event => {
      if (row.scrollWidth <= row.clientWidth) return;
      const item = event.target.getBoundingClientRect();
      const bounds = row.getBoundingClientRect();
      if (item.left < bounds.left + 8) row.scrollLeft += item.left - bounds.left - 8;
      else if (item.right > bounds.right - 8) row.scrollLeft += item.right - bounds.right + 8;
    });
    rows.push(row);
    bar.append(row);
  }
  // The dock closes on outside pointerdown. Keep the pressed hint under the pointer through its click.
  window.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !bar.contains(event.target) || !root.querySelector('.show-dock[data-open="true"]')) return;
    root.setAttribute('data-hints-hold-layout', '');
    function release() {
      window.removeEventListener('pointerup', release, true);
      window.removeEventListener('pointercancel', release, true);
      window.removeEventListener('blur', release);
      setTimeout(() => root.removeAttribute('data-hints-hold-layout'), 0);
    }
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointercancel', release, true);
    window.addEventListener('blur', release);
  }, { capture: true, passive: true });
  bar.addEventListener('focusout', event => {
    if (openPicker && !isInPicker(event.relatedTarget)) close();
  });
  bar.addEventListener('keydown', event => {
    if (!openPicker) return;
    const { button, panel } = openPicker;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === 'Tab') {
      if (!event.shiftKey && event.target === button) {
        event.preventDefault();
        panel.firstElementChild.focus({ preventScroll: true });
      } else if (event.shiftKey && event.target === panel.firstElementChild) {
        event.preventDefault();
        close(true);
      } else if (!event.shiftKey && event.target === panel.lastElementChild) {
        event.preventDefault();
        close();
        button.nextElementSibling.focus({ preventScroll: true });
      }
    }
  });

  const memoryButton = buttons.get('memory');
  const memoryTitle = memoryButton.title;
  function setGiftReady(ready) {
    if (memoryButton.disabled === !ready) return;
    memoryButton.disabled = !ready;
    memoryButton.title = ready ? memoryTitle : '礼盒出现后即可拆开回忆';
  }
  const encoreButton = buttons.get('encore');
  encoreButton.setAttribute('aria-label', encoreButton.title);
  function setUnlocked(unlocked) {
    if (encoreButton.hidden === !unlocked) return;
    encoreButton.hidden = !unlocked;
    encoreButton.disabled = !unlocked;
    updateEdges(encoreButton.parentElement);
  }
  setUnlocked(false);
  setGiftReady(false);
  root.append(bar);
  // The greeting can reserve exactly the number of lines the shortcuts occupy.
  const sizeObserver = new ResizeObserver(([entry]) => {
    if (entry.contentRect.height > 0) {
      rows.forEach(updateEdges);
      root.style.setProperty('--show-hints-height', `${Math.ceil(entry.contentRect.height)}px`);
      if (openPicker) placePicker(openPicker);
    }
  });
  sizeObserver.observe(bar);
  return { flash, setGiftReady, setUnlocked, close };
}
