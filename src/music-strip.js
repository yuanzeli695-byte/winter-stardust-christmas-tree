const MODES = [['order', '顺序'], ['shuffle', '随机'], ['repeat-one', '单曲循环']];
const BANDS = ['low', 'mid', 'high'];
const HOVER_DELAY = 140;
let playlistId = 0;

export function formatTrack({ track, index, mode }) {
  if (!track) return mode === 'music-box' ? '♪ 水晶八音盒' : '♪ 冬夜留声机';
  const number = String(index + 1).padStart(2, '0');
  return `♪ ${number} · ${track.artist ? `${track.artist} - ` : ''}${track.title}`;
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function range(label, max) {
  const input = node('input');
  input.type = 'range';
  input.min = '0';
  input.max = String(max);
  input.step = '1';
  input.value = '0';
  input.setAttribute('aria-label', label);
  input.addEventListener('keydown', event => {
    if (event.code === 'Space') event.stopPropagation();
  });
  return input;
}

function timeLabel(seconds) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

export function createMusicStrip({ music, control, icon, onAction }) {
  const element = node('div', 'show-dock-music');
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', '留声机音乐控制');

  const metadata = node('div', 'show-dock-track');
  const title = node('span', 'show-dock-track-title');
  title.dataset.trackTitle = '';
  title.setAttribute('aria-live', 'polite');
  const disclosure = node('button', 'show-dock-music-disclosure');
  disclosure.type = 'button';
  disclosure.dataset.dockMusic = 'playlist';
  disclosure.setAttribute('aria-expanded', 'false');
  disclosure.setAttribute('aria-label', '播放列表');
  disclosure.append(icon('record').svg, title, icon('chevronUp').svg);
  const progress = range('曲目播放进度', 1000);
  progress.disabled = true;
  progress.addEventListener('change', () => music.seek(Number(progress.value) / 1000));
  metadata.append(disclosure, progress);

  const waveform = node('div', 'show-dock-waveform');
  waveform.setAttribute('aria-hidden', 'true');
  const bars = BANDS.map(() => node('i'));
  waveform.append(...bars);

  const transport = node('div', 'show-dock-transport');
  const previous = control('上一首', icon('previous').svg, () => onAction('music-previous'));
  const playIcon = icon('play');
  const play = control('播放', playIcon.svg, () => onAction('music-toggle'));
  const next = control('下一首', icon('next').svg, () => onAction('music-next'), 'N');
  previous.button.dataset.dockMusic = 'previous';
  play.button.dataset.dockMusic = 'toggle';
  next.button.dataset.dockMusic = 'next';
  transport.append(previous.button, play.button, next.button);

  const volumeControls = node('div', 'show-dock-volume');
  const volumeIcon = icon('volume');
  const mute = control('静音', volumeIcon.svg, () => music.toggleMute(), 'M');
  mute.button.dataset.dockMusic = 'mute';
  const volumeWell = node('div', 'show-dock-volume-well');
  const volume = range('音量', 100);
  volume.dataset.dockMusic = 'volume';
  const bubble = node('span', 'show-dock-volume-bubble');
  bubble.setAttribute('aria-hidden', 'true');
  volumeWell.append(volume, bubble);
  volumeControls.append(mute.button, volumeWell);

  const popover = node('section', 'show-dock-playlist');
  popover.id = `show-dock-playlist-${++playlistId}`;
  popover.dataset.musicPlaylist = '';
  popover.hidden = true;
  disclosure.setAttribute('aria-controls', popover.id);
  const header = node('div', 'show-dock-playlist-header');
  const heading = node('h2', null, '播放列表');
  heading.id = `${popover.id}-heading`;
  popover.setAttribute('aria-labelledby', heading.id);
  const summary = node('span', 'show-dock-playlist-summary');
  summary.setAttribute('role', 'status');
  header.append(heading, summary);
  const modes = node('div', 'show-dock-modes');
  modes.setAttribute('role', 'group');
  modes.setAttribute('aria-label', '播放模式');
  const modeButtons = MODES.map(([mode, label]) => {
    const button = node('button', null, label);
    button.type = 'button';
    button.dataset.musicMode = mode;
    button.addEventListener('click', () => music.setMode(mode));
    modes.append(button);
    return button;
  });
  const list = node('ol', 'show-dock-playlist-tracks');
  list.setAttribute('role', 'list');
  popover.append(header, modes, list);
  element.append(metadata, popover, waveform, transport, volumeControls);

  const playPath = playIcon.path.getAttribute('d');
  const pausePath = icon('pause').path.getAttribute('d');
  const volumePath = volumeIcon.path.getAttribute('d');
  const mutePath = icon('mute').path.getAttribute('d');
  const trackNodes = [];
  let pinned = false;
  let hoverTimer;
  let bubbleTimer;
  let lastWheel = -Infinity;
  let lastRevision = -1;
  let lastTracks;
  let lastIndex;
  let lastVolume;
  let nextSample = 0;

  function setPlaylistOpen(open) {
    clearTimeout(hoverTimer);
    if (open === !popover.hidden) return;
    if (!open) pinned = false;
    popover.hidden = !open;
    disclosure.setAttribute('aria-expanded', String(open));
    element.toggleAttribute('data-playlist-open', open);
    if (open && (!music.state.ready || music.state.availableCount < music.state.count)) music.refreshPlaylist();
  }

  disclosure.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'touch' && !event.buttons) setPlaylistOpen(true);
  });
  disclosure.addEventListener('click', () => {
    if (pinned) {
      setPlaylistOpen(false);
    } else {
      pinned = true;
      setPlaylistOpen(true);
    }
  });
  element.addEventListener('pointerenter', () => clearTimeout(hoverTimer));
  element.addEventListener('pointerleave', () => {
    if (!pinned && !popover.contains(document.activeElement)) {
      hoverTimer = setTimeout(() => setPlaylistOpen(false), HOVER_DELAY);
    }
  });
  element.addEventListener('focusout', event => {
    if (!element.contains(event.relatedTarget)) setPlaylistOpen(false);
  });
  element.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || popover.hidden) return;
    event.preventDefault();
    event.stopPropagation();
    setPlaylistOpen(false);
    disclosure.focus();
  });

  function flashVolume() {
    volumeWell.dataset.changed = '';
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => { delete volumeWell.dataset.changed; }, 950);
  }

  volume.addEventListener('input', () => music.setVolume(Number(volume.value) / 100));
  element.addEventListener('wheel', event => {
    event.stopPropagation();
    if (popover.contains(event.target) || !event.deltaY || event.ctrlKey) return;
    event.preventDefault();
    const now = performance.now();
    if (now - lastWheel < 55) return;
    lastWheel = now;
    music.stepVolume(event.deltaY < 0 ? 0.05 : -0.05);
    flashVolume();
  }, { passive: false });

  function renderTracks(state) {
    for (const [index, track] of state.tracks.entries()) {
      if (!trackNodes[index]) {
        const row = node('li');
        const choice = node('button', 'show-dock-track-choice');
        choice.type = 'button';
        choice.dataset.musicTrackIndex = String(index);
        const number = node('span', 'show-dock-track-number');
        number.setAttribute('aria-hidden', 'true');
        const credit = node('span', 'show-dock-track-credit');
        const name = node('span');
        const artist = node('span');
        credit.append(name, artist);
        const status = node('span', 'show-dock-track-status');
        choice.append(number, credit, status);
        choice.addEventListener('click', () => onAction('music-select', index));
        row.append(choice);
        list.append(row);
        trackNodes.push({ row, choice, number, name, artist, status });
      }
      const { choice, number, name, artist, status } = trackNodes[index];
      const selected = track.available && index === state.index;
      number.textContent = String(track.track).padStart(2, '0');
      name.textContent = track.title;
      artist.textContent = track.artist;
      status.textContent = !track.available ? '待补入' : selected ? '当前曲目' : '可播放';
      choice.disabled = !track.available;
      if (selected) choice.setAttribute('aria-current', 'true');
      else choice.removeAttribute('aria-current');
    }
    while (trackNodes.length > state.tracks.length) trackNodes.pop().row.remove();
  }

  function sync(now, visible) {
    if (!visible && !popover.hidden) setPlaylistOpen(false);
    const state = music.state;
    if (state.revision !== lastRevision) {
      lastRevision = state.revision;
      const label = formatTrack(state);
      if (title.title !== label) {
        title.title = label;
        const caption = state.track ? [state.track.title, state.track.artist].filter(Boolean).join(' · ') : label.slice(2);
        title.replaceChildren(node('span', null, caption));
        disclosure.setAttribute('aria-description', caption);
      }
      const playing = state.playing || (state.desired && !state.blocked);
      const action = playing ? '暂停' : '播放';
      play.button.setAttribute('aria-label', action);
      play.setTooltip(action);
      playIcon.path.setAttribute('d', playing ? pausePath : playPath);
      previous.button.disabled = next.button.disabled = state.availableCount < 2;
      element.dataset.playing = String(playing);
      const muteAction = state.muted ? '取消静音' : '静音';
      mute.button.setAttribute('aria-pressed', String(state.muted));
      mute.setTooltip(muteAction);
      volumeIcon.path.setAttribute('d', state.muted ? mutePath : volumePath);
      const percent = Math.round(state.volume * 100);
      volume.value = String(percent);
      volume.setAttribute('aria-valuetext', `${percent}%`);
      bubble.textContent = `${percent}%`;
      volumeWell.style.setProperty('--music-volume', `${percent}%`);
      if (visible && lastVolume !== undefined && lastVolume !== percent) flashVolume();
      lastVolume = percent;
      const availability = state.refreshing ? '正在检查曲目…' : `${state.availableCount} / ${state.count} 可播放`;
      if (summary.textContent !== availability) summary.textContent = availability;
      modeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.musicMode === state.playMode)));
      if (state.tracks !== lastTracks || state.index !== lastIndex) {
        lastTracks = state.tracks;
        lastIndex = state.index;
        renderTracks(state);
      }
    }
    if (!visible || now < nextSample) return;
    nextSample = now + 50;
    progress.disabled = !(state.duration > 0);
    if (!progress.matches(':active')) progress.value = String(Math.round(1000 * (state.progress || 0)));
    if (!progress.disabled) progress.setAttribute('aria-valuetext', `${timeLabel(state.currentTime || 0)} / ${timeLabel(state.duration)}`);
    for (const [index, band] of BANDS.entries()) {
      const energy = state.playing ? state.bands[band] || 0 : 0;
      bars[index].style.setProperty('--wave-height', (0.13 + 0.87 * energy).toFixed(3));
    }
  }

  sync(0, false);
  return {
    element, controls: [disclosure, progress, previous.button, play.button, next.button, mute.button, volume], sync,
    closePlaylist: () => setPlaylistOpen(false), focusVolume: () => volume.focus(),
  };
}
