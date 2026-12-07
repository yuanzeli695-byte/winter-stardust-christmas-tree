import { Color, MathUtils } from 'three';

export const TREE_PALETTES = [
  { id: 'glacier-ice', label: '冰川星蓝', colors: {
    core: '#122b59', mid: '#6a99de', tip: '#eef6ff', light: '#ffc98a', lightTip: '#fff6e0',
    accent: '#b45777', ribbon: '#ffdbb6', greeting: '#ffe7b5',
  } },
  { id: 'sakura-quartz', label: '樱雾柔粉', colors: {
    core: '#4d1b38', mid: '#f58ab8', tip: '#fff3f8', light: '#ffcca6', lightTip: '#fff9fc',
    accent: '#d26f9e', ribbon: '#ffc2d7', greeting: '#ffe0ed',
  } },
  { id: 'champagne-gold', label: '香槟流金', colors: {
    core: '#472e12', mid: '#ebc378', tip: '#fff9eb', light: '#ffb291', lightTip: '#fff4db',
    accent: '#c47d74', ribbon: '#ffcd91', greeting: '#ffe7b2',
  } },
  { id: 'velvet-emerald', label: '午夜冷杉', colors: {
    core: '#062920', mid: '#1f7a5a', tip: '#e5f7f0', light: '#ffc690', lightTip: '#fff0c5',
    accent: '#ba5278', ribbon: '#d4f3cf', greeting: '#e3f5cf',
  } },
  { id: 'starlight-lavender', label: '星梦丁香', colors: {
    core: '#24174a', mid: '#9b7cf5', tip: '#f4f0ff', light: '#f6bfd9', lightTip: '#c6e6ff',
    accent: '#aa9aee', ribbon: '#e6c8ff', greeting: '#efddff',
  } },
];

export const AURORA_PALETTES = [
  { id: 'arctic-emerald', label: '极地翡翠', colors: { base: '#28e8a8', mid: '#29b8e8', tip: '#5e48c8' } },
  { id: 'sakura-rose', label: '樱花幻粉', colors: { base: '#f57ab8', mid: '#b967e8', tip: '#ffd1e6' } },
  { id: 'nebula-violet', label: '星云幻紫', colors: { base: '#9e6bff', mid: '#3b82f6', tip: '#f497d0' } },
  { id: 'champagne-solar', label: '香槟极光', colors: { base: '#f0bf78', mid: '#e88ba8', tip: '#fff0d6' } },
];

export const PALETTE_PRESETS = [
  { label: '樱雾全粉浪漫', tree: 'sakura-quartz', aurora: 'sakura-rose' },
  { label: '极夜冰蓝翡翠', tree: 'glacier-ice', aurora: 'arctic-emerald' },
  { label: '香槟玫瑰流金', tree: 'champagne-gold', aurora: 'champagne-solar' },
  { label: '星梦丁香极光', tree: 'starlight-lavender', aurora: 'nebula-violet' },
];

export const PALETTE_DURATION_MS = 1200;

function createPaletteBank(palettes, prefix) {
  const keys = Object.keys(palettes[0].colors);
  const values = palettes.map(({ colors }) => keys.map(key => new Color(colors[key])));
  const current = values[0].map(color => color.clone());
  const from = values[0].map(color => color.clone());
  const uniforms = Object.fromEntries(keys.map((key, i) => [
    `u${prefix}${key[0].toUpperCase()}${key.slice(1)}`, { value: current[i] },
  ]));
  let selected = 0;
  let startedAt = null;
  let fraction = 1;

  function update(now) {
    if (startedAt === null) return false;
    fraction = MathUtils.clamp((now - startedAt) / PALETTE_DURATION_MS, 0, 1);
    const eased = fraction * fraction * (3 - 2 * fraction);
    const target = values[selected];
    for (let i = 0; i < current.length; i++) current[i].lerpColors(from[i], target[i], eased);
    if (fraction === 1) startedAt = null;
    return true;
  }

  return {
    uniforms,
    update,
    select(index, now) {
      if (!Number.isInteger(index) || !values[index] || selected === index) return false;
      update(now);
      current.forEach((color, i) => from[i].copy(color));
      selected = index;
      startedAt = now;
      fraction = 0;
      return true;
    },
    get index() { return selected; },
    get progress() { return fraction; },
    get entry() { return palettes[selected]; },
  };
}

export function createPalettes() {
  const tree = createPaletteBank(TREE_PALETTES, 'Tree');
  const aurora = createPaletteBank(AURORA_PALETTES, 'Aurora');
  return { tree, aurora, uniforms: { ...tree.uniforms, ...aurora.uniforms } };
}
