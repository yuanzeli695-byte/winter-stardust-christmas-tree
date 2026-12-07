import { winterCard } from './winter-cards.js';

// 礼盒顺序与这里的顺序相同。修改 title 和 caption 即可更换相册中的文字。
export const GIFT_CAPTIONS = [
  { title: '山那边的绿光', caption: '极光沿着雪谷的轮廓缓缓亮起。' },
  { title: '借一弯月', caption: '新月照过林间，松枝上的霜像细碎的星光。' },
  { title: '留一盏灯', caption: '远处的小屋留着一盏灯，照亮归来的脚印。' },
  { title: '星星经过', caption: '趁流星还亮着，许一个冬日愿望。' },
  { title: '听海湾结冰', caption: '冰面把蓝色的夜空和星光一起揽了进去。' },
  { title: '晨光落在山尖', caption: '天亮之前，第一抹金色停在雪山顶上。' },
  { title: '海岸的晚灯', caption: '傍晚的潮水把岸边的灯映成点点金光。' },
  { title: '雪地里的小路', caption: '脚印穿过银白的山坡，消失在松林边。' },
];

const moduleUrl = new URL(import.meta.url);

function localPhotoSource(value) {
  if (typeof value !== 'string') return '';
  const source = value.trim();
  if (!source) return '';
  try {
    const url = new URL(source, moduleUrl);
    if (url.protocol === moduleUrl.protocol && url.host === moduleUrl.host) return source;
  } catch {
    // A malformed manifest entry keeps its own illustrated card.
  }
  return '';
}

export function createMemoryEntries(photos = []) {
  return GIFT_CAPTIONS.map(({ title, caption }, index) => {
    const art = new URL(`../assets/winter-cards/${String(index + 1).padStart(2, '0')}.webp`, moduleUrl).href;
    const photo = Array.isArray(photos) ? localPhotoSource(photos[index]) : '';
    return {
      title, caption, src: photo || art, placeholder: !photo,
      // Baked artwork keeps SVG filtering off the animation clock. The original drawing is available offline too.
      get fallback() { return photo ? art : winterCard(index); },
    };
  });
}
