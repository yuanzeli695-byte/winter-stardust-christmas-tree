let serial = 0;

function metal(id) {
  return `<defs>
    <linearGradient id="${id}-gold" x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox">
      <stop stop-color="#8e693f"/><stop offset=".22" stop-color="#ecd3a3"/><stop offset=".41" stop-color="#a58355"/>
      <stop offset=".63" stop-color="#fff0cb"/><stop offset=".82" stop-color="#c5a577"/><stop offset="1" stop-color="#815b38"/>
    </linearGradient>
    <linearGradient id="${id}-leaf" x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox">
      <stop stop-color="#253733"/><stop offset=".48" stop-color="#465047"/><stop offset=".53" stop-color="#1d2928"/><stop offset="1" stop-color="#293431"/>
    </linearGradient>
    <radialGradient id="${id}-wine" cx=".32" cy=".25" r=".8"><stop stop-color="#deb7a4"/><stop offset=".21" stop-color="#ab6a70"/><stop offset=".55" stop-color="#713d4b"/><stop offset="1" stop-color="#322730"/></radialGradient>
    <radialGradient id="${id}-pearl" cx=".32" cy=".25" r=".82"><stop stop-color="#fff3d5"/><stop offset=".4" stop-color="#ccb899"/><stop offset="1" stop-color="#766650"/></radialGradient>
  </defs>`;
}

const needles = `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
  <path stroke-width="1.3" d="M1 2Q23-1 52-13"/>
  <path stroke-width=".95" d="M6 2Q12-4 13-11M9 1Q17-3 19-11M15 0Q22-5 24-13M21-2Q29-8 30-15M27-4Q35-9 37-16M34-7Q41-12 43-17M41-9 50-17M46-11 55-15M8 1Q16 6 20 5M15 0Q22 4 29 3M23-2Q30 1 36-1M30-5Q38-1 43-4M37-7Q44-5 49-8M44-10 55-11"/>
</g>`;

function sprig(id, corner) {
  return `<svg class="mf-sprig mf-sprig-${corner}" viewBox="0 0 184 145" aria-hidden="true" focusable="false">
    ${metal(id)}
    <g stroke="url(#${id}-gold)">
      <g fill="none" stroke-linecap="round">
        <path stroke-width="1.6" d="M41 68Q35 48 53 42Q73 36 91 41T136 46Q153 45 173 38M39 55Q26 71 30 91Q34 110 23 135"/>
        <path stroke-width=".82" opacity=".82" d="M39 65Q31 45 52 39Q69 33 88 38M38 61Q23 76 26 94M59 40Q77 26 101 22M39 62Q22 64 14 77"/>
      </g>
      <g transform="translate(54 41) rotate(-22) scale(.75)">${needles}</g>
      <g transform="translate(80 39) rotate(-6) scale(.79)">${needles}</g>
      <g transform="translate(111 43) rotate(5) scale(.73)">${needles}</g>
      <g transform="translate(137 45) rotate(-2) scale(.68)">${needles}</g>
      <g transform="translate(32 73) rotate(128) scale(.68)">${needles}</g>
      <g transform="translate(30 93) rotate(107) scale(.77)">${needles}</g>
      <g transform="translate(28 111) rotate(112) scale(.53)">${needles}</g>
      <g fill="url(#${id}-leaf)" stroke-width="1.1" stroke-linejoin="round">
        <path d="M43 52Q34 45 31 36Q35 38 35 31Q39 34 40 26Q44 31 48 25Q47 34 53 33Q49 39 54 40Q46 44 43 52Z"/>
        <path d="M41 56Q31 55 19 50Q22 49 16 44Q21 45 15 37Q22 41 23 35Q26 43 30 40Q31 47 35 45Q34 52 41 56Z"/>
        <path d="M44 50Q51 41 57 40Q57 43 63 39Q62 43 70 40Q65 46 69 47Q61 48 63 51Q56 49 55 54Q50 50 44 50Z"/>
      </g>
      <path fill="none" stroke-width=".68" d="M41 56Q40 44 43 31M41 56Q28 48 20 41M43 52Q55 46 65 43M40 54Q32 56 29 62M43 55Q46 60 48 61M37 53Q32 48 26 51"/>
    </g>
    <g stroke="#c4a37a" stroke-width=".55">
      <circle cx="39" cy="57" r="3.55" fill="url(#${id}-wine)"/><circle cx="44.3" cy="54" r="2.85" fill="url(#${id}-wine)"/>
      <circle cx="29.6" cy="61.4" r="1.9" fill="url(#${id}-pearl)"/><circle cx="47.6" cy="60.7" r="1.65" fill="url(#${id}-pearl)"/>
    </g>
    <g fill="none" stroke="#dbc7a3" stroke-linecap="round">
      <path stroke-width=".77" d="M107 17v9m-4.5-4.5h9m-7.4-2.9 5.8 5.8m0-5.8-5.8 5.8M15 95v7m-3.5-3.5h7m-5.6-2.1 4.2 4.2m0-4.2-4.2 4.2"/>
    </g>
    <g fill="#d7be93"><circle cx="81" cy="25" r=".95"/><circle cx="120" cy="34" r=".8"/><circle cx="169" cy="46" r=".85"/><circle cx="19" cy="118" r=".8"/></g>
  </svg>`;
}

function crown(id) {
  return `<svg class="mf-crown" viewBox="0 0 204 62" aria-hidden="true" focusable="false">
    ${metal(id)}
    <g fill="none" stroke="url(#${id}-gold)" stroke-linecap="round" stroke-linejoin="round">
      <path stroke-width="1.2" d="M9 48Q29 48 45 45T70 47Q87 52 95 43M195 48Q175 48 159 45T134 47Q117 52 109 43"/>
      <path stroke-width=".72" d="M22 51Q37 49 47 48M182 51Q167 49 157 48M66 39Q76 40 82 45M138 39Q128 40 122 45"/>
      <path fill="#3b3831" stroke-width="1.05" d="M99 43Q80 32 79 38Q78 43 87 46L79 53L85 51L86 55Q94 51 99 44ZM105 43Q124 32 125 38Q126 43 117 46L125 53L119 51L118 55Q110 51 105 44Z"/>
      <path stroke-width=".65" d="M80 38Q87 40 96 43M124 38Q117 40 108 43M83 51Q88 50 94 46M121 51Q116 50 110 46"/>
      <path fill="#25302e" stroke-width="1.15" d="M102 31Q105 39 111 43Q107 50 102 53Q97 50 93 43Q99 39 102 31Z"/>
      <ellipse cx="102" cy="30" rx="13.8" ry="13.8" stroke-width=".62" stroke-dasharray="14 4 1 4"/>
    </g>
    <path fill="url(#${id}-gold)" stroke="#f6ddb0" stroke-width=".45" d="M102 4L104.3 23.3L114 17L107.5 26.7L123 29L107.5 31L114 40.8L104.1 34.8L102 46L99.9 34.8L90 40.8L96.5 31L81 29L96.5 26.7L90 17L99.7 23.3Z"/>
    <path fill="#ffefd1" d="M102 11L102.7 27.7L115 29L102.7 29.6L102 37.5L101.4 29.6L94 29L101.4 27.7Z"/>
    <g fill="#e2c89d"><circle cx="7" cy="48" r="1.1"/><circle cx="197" cy="48" r="1.1"/><circle cx="102" cy="57" r="1.05"/></g>
  </svg>`;
}

export function frameOrnaments() {
  const id = `keepsake-${++serial}`;
  return sprig(`${id}-a`, 'nw') + sprig(`${id}-b`, 'se') + crown(`${id}-c`);
}

// Both corner sprigs share one high-density copy of their authored SVG. Rasterize the
// small static details once, so the compositor can scale them throughout the reveal.
export function prepareFrameOrnaments(root) {
  const groups = [root.querySelectorAll('.mf-sprig'), root.querySelectorAll('.mf-crown')];
  for (const group of groups) {
    const source = group[0];
    const { width, height } = source.viewBox.baseVal;
    const density = Math.max(2, Math.min(3, window.devicePixelRatio || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width * density);
    canvas.height = Math.ceil(height * density);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) continue;
    const drawing = source.cloneNode(true);
    drawing.setAttribute('width', canvas.width);
    drawing.setAttribute('height', canvas.height);
    const image = new Image();
    image.onload = () => {
      ctx.shadowColor = 'rgba(0, 5, 9, .52)';
      ctx.shadowOffsetY = 2 * density;
      ctx.shadowBlur = density;
      ctx.drawImage(image, 0, 0);
      const sprite = canvas.toDataURL();
      for (const ornament of group) {
        const picture = document.createElementNS(source.namespaceURI, 'image');
        picture.setAttribute('width', width);
        picture.setAttribute('height', height);
        picture.addEventListener('load', () => ornament.classList.add('mf-cached'), { once: true });
        picture.setAttribute('href', sprite);
        ornament.append(picture);
      }
    };
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(drawing))}`;
  }
}

export function createFrameDust(canvas) {
  const ctx = canvas.getContext('2d');
  let seed = 11939;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const motes = Array.from({ length: 48 }, (_, i) => ({
    edge: i % 4, along: random(), offset: 8 + random() * 25, seed: random() * Math.PI * 2,
    size: .55 + random() * 1.05, speed: .18 + random() * .35, crystal: i % 7 === 0,
  }));
  let width = 0;
  let height = 0;
  let last = -Infinity;
  const margin = 42;

  function size(w, h) {
    width = w;
    height = h;
    last = -Infinity;
  }

  function draw(time, still) {
    if (!ctx || width <= 2 * margin || height <= 2 * margin || time - last < 1 / 24) return;
    if (still && Number.isFinite(last)) return;
    last = time;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const bw = Math.max(32, Math.ceil(width * dpr / 32) * 32);
    const bh = Math.max(32, Math.ceil(height * dpr / 32) * 32);
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    ctx.setTransform(bw / width, 0, 0, bh / height, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.lineCap = 'round';
    const t = still ? 0 : time;
    for (const p of motes) {
      const phase = t * p.speed + p.seed;
      const horizontal = p.edge % 2 === 0;
      const length = (horizontal ? width : height) - 2 * margin;
      const along = margin + p.along * length + 7 * Math.sin(phase * .61);
      const outside = p.offset + 4 * Math.cos(phase * .78);
      const x = horizontal ? along : p.edge === 1 ? width - margin + outside : margin - outside;
      const y = !horizontal ? along : p.edge === 0 ? margin - outside : height - margin + outside;
      const pulse = .43 + .28 * Math.sin(phase * 1.65);
      if (p.crystal) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.seed + .16 * Math.sin(phase));
        ctx.strokeStyle = `rgba(221, 235, 237, ${pulse})`;
        ctx.lineWidth = .62;
        const r = 2.6 + p.size;
        ctx.beginPath();
        for (let j = 0; j < 6; j++) {
          ctx.moveTo(0, 0); ctx.lineTo(0, -r);
          ctx.moveTo(-r * .27, -r * .71); ctx.lineTo(0, -r * .5); ctx.lineTo(r * .27, -r * .71);
          ctx.rotate(Math.PI / 3);
        }
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = `rgba(239, 208, 157, ${pulse * .85})`;
        ctx.beginPath(); ctx.arc(x, y, p.size * .76, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  return { size, draw };
}
