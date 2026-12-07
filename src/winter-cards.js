// Local, deterministic artwork. The landscapes share drawing techniques, each with its own skyline and point of light.
const width = 720;
const height = 960;
const number = value => Math.round(value * 10) / 10;
const point = ([x, y]) => `${number(x)} ${number(y)}`;
const line = points => `M${points.map(point).join('L')}`;
const shape = (d, fill, opacity = 1) => `<path d="${d}" fill="${fill}" opacity="${opacity}"/>`;

function randomFrom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function gradient(id, stops) {
  return `<linearGradient id="${id}" x2="0" y2="1">${stops.map(([offset, color, opacity = 1]) =>
    `<stop offset="${offset}" stop-color="${color}" stop-opacity="${opacity}"/>`).join('')}</linearGradient>`;
}

function glow(x, y, rx, ry, color, strength) {
  const id = `glow${color.slice(1)}`;
  return `<defs><radialGradient id="${id}"><stop stop-color="${color}" stop-opacity=".95"/><stop offset=".42" stop-color="${color}" stop-opacity=".59"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${id})" opacity="${strength}"/>`;
}

function stars(random, count, floor) {
  const dust = [[], [], []];
  for (let i = 0; i < count; i++) {
    const x = Math.round(random() * width);
    const y = Math.round(random() * floor);
    const size = Math.floor(random() ** 2.1 * dust.length);
    dust[size].push(`M${x} ${y}h.12`);
  }
  return `<g fill="none" stroke="#f4fbff" stroke-linecap="round">${dust.map((paths, i) =>
    `<path d="${paths.join('')}" stroke-width="${[1.1, 1.7, 2.8][i]}" opacity="${[0.44, 0.64, 0.8][i]}"/>`).join('')}</g>`;
}

// A photographed curtain has a narrow lower edge and uneven, tapering rays above it.
function aurora(random, { knots, color, tall, lean, intensity }) {
  const base = [];
  const tops = [];
  const phase = random() * 6;
  for (let i = 0; i < knots.length - 1; i++) {
    const [x0, y0] = knots[i];
    const [x1, y1] = knots[i + 1];
    const steps = Math.ceil((x1 - x0) / 7);
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      const x = x0 + (x1 - x0) * t;
      const eased = t * t * (3 - 2 * t);
      const y = y0 + (y1 - y0) * eased + Math.sin(x / 28 + phase) * 3;
      const h = tall * (0.64 + 0.26 * Math.sin(x / 101 + phase) + 0.11 * Math.sin(x / 29));
      base.push([x, y]);
      tops.push([x + lean * h, y - h]);
    }
  }
  // Nested translucent bands give the body a local fade, even when the ribbon bends across the frame.
  const veils = [];
  const rays = [[], [], []];
  for (let layer = 0; layer < 9; layer++) {
    const level = (layer + 1) / 9;
    const edge = base.map(([x, y], i) => [x + (tops[i][0] - x) * level, y + (tops[i][1] - y) * level]);
    veils.push(shape(`${line(base)}L${edge.reverse().map(point).join('L')}Z`, color, number(0.35 + 0.65 * (1 - level)) / 17));
  }
  for (let i = 0; i < base.length; i++) {
    const [x, y] = base[i];
    const ray = 0.16 + random() ** 1.5 * 0.85;
    const dx = (tops[i][0] - x) * ray;
    const dy = (tops[i][1] - y) * ray;
    rays[Math.floor(random() * 3)].push(`M${point([x, y - 1])}q${point([dx * 0.43, dy * 0.55])} ${point([dx, dy])}`);
  }
  return `<g opacity="${intensity}"><g filter="url(#silk)">${veils.join('')}</g><g stroke="${color}" fill="none" filter="url(#silk)">${rays.map((r, i) => `<path d="${r.join('')}" stroke-width="${[1.4, 2.6, 4][i]}" opacity="${[0.16, 0.12, 0.09][i]}"/>`).join('')}</g><path d="${line(base)}" stroke="${color}" stroke-width="2.7" opacity=".21" fill="none" filter="url(#silk)"/></g>`;
}

function clouds(random, y, color, strength, spread = 110) {
  const wisps = [];
  for (let i = 0; i < 9; i++) {
    const x = random() * 920 - 230;
    const top = y + (random() - 0.5) * spread;
    const w = 120 + random() * 400;
    const h = 4 + random() * 16;
    wisps.push(`M${point([x, top])}q${point([w * 0.31, -h])} ${point([w * 0.63, -h * 0.3])}t${point([w * 0.42, h * 0.2])}q${point([-w * 0.2, h * 0.7])} ${point([-w * 0.53, h * 0.5])}t${point([-w * 0.52, -h * 0.4])}Z`);
  }
  return `<path d="${wisps.join('')}" fill="${color}" opacity="${strength}" filter="url(#mist)"/>`;
}

// The surveyed outline sets the scale of each mountain. Short broken gullies follow its local fall line.
function ridge(random, knots, rock, { rough = 8, snow, depth = 80, faces, shore } = {}) {
  const outline = [];
  const gullies = [[], []];
  const facets = [];
  for (let i = 0; i < knots.length - 1; i++) {
    const [x0, y0] = knots[i];
    const [x1, y1] = knots[i + 1];
    const steps = Math.max(2, Math.ceil((x1 - x0) / 7));
    const segment = [];
    const direction = Math.sign(y1 - y0) || 1;
    let jag = 0;
    for (let j = 0; j <= steps; j++) {
      const t = j / steps;
      const x = x0 + (x1 - x0) * t;
      jag = (jag * 0.42 + (random() - 0.5) * rough) * Math.sin(t * Math.PI);
      const y = y0 + (y1 - y0) * t + jag;
      segment.push([x, y]);
      if (j < steps) outline.push([x, y]);
      if (!snow || random() < 0.21) continue;
      const drop = (0.1 + random() ** 1.4 * 0.95) * depth;
      const dx = direction * drop * (0.21 + random() * 0.22);
      const bend = (random() - 0.5) * 5;
      const tip = [x + dx, y + drop];
      gullies[direction < 0 ? 0 : 1].push(`${line([[x - 1.6, y + 1], [x + 1.8, y], [x + dx * 0.44 + bend + 1.2, y + drop * 0.45], tip, [x + dx * 0.44 + bend - 1.3, y + drop * 0.45]])}Z`);
    }
    if (faces && direction < 0 && y0 - y1 > 12) {
      const faceDepth = Math.min(depth * 1.45, (y0 - y1) * 1.28);
      const fold = [x1 + faceDepth * 0.21, y1 + faceDepth];
      facets.push(shape(`${line(segment)}L${point([x1 + faceDepth * 0.06, y1 + faceDepth * 0.4])}L${point(fold)}L${point([x0 + (x1 - x0) * 0.33, y0 + faceDepth * 0.47])}Z`, faces, 0.65));
    }
  }
  outline.push(knots[knots.length - 1]);
  const silhouette = line(outline) + (shore || `V${height + 5}H${knots[0][0]}Z`);
  if (!snow && !faces) return shape(silhouette, rock);
  const clip = `s${Math.floor(random() * 0xffffff).toString(16)}`;
  return `<defs><clipPath id="${clip}"><path d="${silhouette}"/></clipPath></defs>${shape(silhouette, rock)}<g clip-path="url(#${clip})">${facets.join('')}${snow ? gullies.map((g, i) => shape(g.join(''), snow, i ? 0.27 : 0.68)).join('') : ''}</g>`;
}

function firDefinitions(random) {
  const trees = [];
  for (let v = 0; v < 3; v++) {
    const sides = [[[-0.3, -100]], [[0.3, -100]]];
    const rime = [];
    for (let level = 1; level <= 14; level++) {
      const t = level / 14;
      const y = -99 + t * 91;
      for (let side = 0; side < 2; side++) {
        const dir = side ? 1 : -1;
        const reach = dir * (1.3 + 13.5 * t ** 0.78) * (0.73 + random() * 0.43);
        const rise = 2 + 4 * t;
        sides[side].push([reach * 0.27, y - rise], [reach * 0.71, y - 0.7], [reach, y - 1.4], [reach * 0.86, y + 1.6], [reach * 0.37, y + 2.3]);
        if ((level + side) % 3 !== 0) rime.push(`${line([[reach * 0.29, y - rise + 1], [reach * 0.71, y - 0.1], [reach * 0.98, y - 1.2], [reach * 0.73, y + 0.95]])}Z`);
      }
    }
    const tree = [...sides[0], [-1.1, -6], [-1.3, 0], [1.3, 0], [1.1, -6], ...sides[1].reverse()];
    trees.push(`<path id="fir${v}" d="${line(tree)}Z"/><path id="rime${v}" d="${rime.join('')}"/>`);
  }
  return trees.join('');
}

function forest(random, count, x0, x1, ground, minHeight, maxHeight, green, frost) {
  const trees = [];
  for (let i = 0; i < count; i++) {
    const x = x0 + (x1 - x0) * (i + random() * 0.8) / count;
    const y = ground(x) + random() * 3;
    const h = (minHeight + random() * (maxHeight - minHeight)) / 100;
    const stretch = h * (0.75 + random() * 0.6);
    const v = Math.floor(random() * 3);
    const transform = `translate(${point([x, y])}) scale(${stretch.toFixed(3)} ${h.toFixed(3)})`;
    trees.push(`<g transform="${transform}"><use xlink:href="#fir${v}" fill="${green}"/>${frost ? `<use xlink:href="#rime${v}" fill="${frost}"/>` : ''}</g>`);
  }
  return trees.join('');
}

function water(random, y, sky, deep, gleam, lightX, reflection = '') {
  const ripples = [[], []];
  for (let i = 0; i < 145; i++) {
    const t = random() ** 1.5;
    const yy = y + t * (height - y);
    const x = i % 3 ? random() * 750 - 15 : lightX + (random() - 0.5) * (25 + t * 215);
    const w = (2 + t * 25) * (0.4 + random() * 1.4);
    ripples[i % 3 ? 0 : 1].push(`M${point([x, yy])}q${point([w * 0.4, -0.2 - t * 0.6])} ${point([w, t * 0.25])}`);
  }
  return `<defs>${gradient('water', [[0, sky], [1, deep]])}<clipPath id="waterline"><rect y="${y}" width="720" height="${height - y}"/></clipPath></defs><rect y="${y}" width="720" height="${height - y}" fill="url(#water)"/>${reflection ? `<g clip-path="url(#waterline)"><use xlink:href="#${reflection}" transform="translate(0 ${number(y * 1.46)}) scale(1 -.46)" opacity=".45" filter="url(#silk)"/></g>` : ''}<g fill="none" stroke="${gleam}" stroke-linecap="round"><path d="${ripples[0].join('')}" opacity=".21"/><path d="${ripples[1].join('')}" opacity=".48" stroke-width="1.2"/></g>`;
}

function powder(random, start, color, count = 58) {
  const marks = [];
  for (let i = 0; i < count; i++) {
    const y = start + random() * (height - start);
    const w = (0.3 + (y - start) / (height - start)) * (2 + random() ** 2 * 34);
    marks.push(`M${point([random() * width, y])}q${point([w * 0.5, -w * 0.12])} ${point([w, -w * 0.13])}`);
  }
  return `<path d="${marks.join('')}" fill="none" stroke="${color}" stroke-width="1.3" opacity=".36"/>`;
}

function summit(r) {
  return aurora(r, { knots: [[-70, 445], [82, 424], [244, 357], [404, 377], [572, 283], [800, 196]], color: '#8be6bd', tall: 177, lean: 0.31, intensity: 0.89 })
    + ridge(r, [[-8, 624], [117, 544], [161, 559], [250, 504], [305, 540], [434, 509], [578, 562], [728, 491]], '#536579', { rough: 10 })
    + clouds(r, 585, '#c9dddb', 0.27, 45)
    + ridge(r, [[-8, 558], [67, 585], [123, 564], [202, 654], [255, 621], [304, 633], [369, 560], [413, 551], [485, 465], [508, 473], [522, 455], [580, 535], [607, 531], [674, 598], [728, 563]], '#293a50', { rough: 14, faces: '#52697a', snow: '#c4d4d9', depth: 126 })
    + shape('M-2 736Q121 710 222 755T425 750Q567 689 722 698V963H-2Z', 'url(#snow)')
    + forest(r, 41, -12, 736, x => 744 + 25 * Math.sin(x / 139) - x * 0.055, 11, 41, '#30444b')
    + shape('M-2 747Q100 720 222 765T425 761Q567 701 722 710V963H-2Z', 'url(#snow)')
    + shape('M-2 851Q151 819 308 844T570 822Q643 813 722 817V963H-2Z', '#4d6875', 0.58)
    + forest(r, 7, -31, 134, x => 844 - 0.18 * x, 42, 110, '#193239', '#708b8e')
    + powder(r, 793, '#9cb2b9');
}

function moonLake(r) {
  const moon = `<defs><mask id="crescent" maskUnits="userSpaceOnUse" x="163" y="202" width="76" height="76"><circle cx="201" cy="240" r="26" fill="white"/><circle cx="211" cy="233" r="26" fill="black"/></mask></defs>${glow(201, 240, 86, 86, '#cbdcf7', 0.23)}<circle cx="201" cy="240" r="26" fill="#f6ebd5" mask="url(#crescent)"/>`;
  const far = ridge(r, [[-6, 605], [106, 569], [182, 575], [316, 535], [394, 559], [470, 553], [580, 581], [726, 552]], '#767d98', { rough: 5 });
  const shore = shape('M-4 624Q109 605 216 630T452 645Q551 630 724 634V962H-4Z', '#394756')
    + forest(r, 55, -12, 728, x => 630 + 12 * Math.sin((x - 70) / 155) + 0.012 * x, 10, 32, '#394756');
  return moon + clouds(r, 473, '#e5cedb', 0.35, 73) + far + `<g id="pineshore">${shore}</g>`
    + water(r, 657, '#a1a4b5', '#35475f', '#e5dfde', 200, 'pineshore')
    + shape('M-3 700Q66 685 118 693Q158 697 166 699Q124 703 80 707Q34 711 -3 721Z', '#a8b7ca')
    + shape('M723 768Q634 756 583 775Q622 774 655 786Q686 794 723 792Z', '#59677c')
    + shape('M-3 872Q90 844 164 875T340 891Q282 898 226 905Q99 917 -3 949Z', '#8492a9')
    + `<path d="M380 838l31-11 24-3 27-13 33-3m-59 15-6 8-22 10m155 43 36-17 27-2 39-21" stroke="#cad2dc" stroke-width="1.6" fill="none" opacity=".53"/>`;
}

function cabin(r) {
  const house = `<g transform="translate(445 700)">${glow(32, -20, 86, 56, '#ffb674', 0.25)}${shape('M-18-37 31-54 90-35 87 4 30 9-17-1Z', '#463c43')}${shape('M31-52 90-35 87 4 29 9Z', '#3b343e')}${shape('M3-53 4-71 11-70 10-48Z', '#59505a')}${shape('M-27-36 17-69 32-62 101-36 88-27 28-47-17-27Z', '#9fa8b8')}${shape('M-27-36 17-69 32-62 97-39 88-39 18-61-17-31Z', '#d4d3d4')}${shape('M-3-28 9-31 9-17-3-15ZM43-34 57-30 57-16 43-19ZM63-28 76-24 76-12 63-15Z', '#eec38b')}<path d="M3-31v15m47-17v16m20-11v14" stroke="#554241" stroke-width="2"/>${shape('M14-24 22-25 22 6 14 5Z', '#2e2d36')}</g>`;
  return ridge(r, [[-8, 559], [113, 543], [244, 586], [348, 573], [474, 597], [635, 550], [728, 573]], '#8c8595', { rough: 5 })
    + clouds(r, 553, '#f5d4c0', 0.42, 69)
    + shape('M-3 630Q103 614 194 639T408 624Q551 586 724 602V963H-3Z', '#6c7384')
    + forest(r, 65, -12, 731, x => 632 + 13 * Math.sin(x / 135) - 0.038 * x, 20, 58, '#566777')
    + shape('M-3 652Q112 628 255 664T473 653Q604 625 724 625V963H-3Z', 'url(#snow)')
    + forest(r, 13, -22, 185, x => 679 + 0.1 * x, 50, 123, '#394d5b', '#929fac')
    + forest(r, 10, 553, 749, x => 700 - 0.15 * (x - 555), 45, 92, '#435360', '#9da7b1')
    + house + shape('M-3 761Q143 714 346 719Q477 713 541 701Q639 685 724 692V963H-3Z', 'url(#snow)')
    + shape('M192 810Q325 784 423 745Q477 726 511 716Q451 742 413 763Q337 799 265 820Z', '#8894a8', 0.42)
    + powder(r, 737, '#f5e4dc', 80);
}

function meteor(r) {
  const trail = `<defs><linearGradient id="trail"><stop stop-color="#dce7fa" stop-opacity="0"/><stop offset="1" stop-color="#f9ecd5" stop-opacity=".95"/></linearGradient></defs><path d="M115 126Q215 187 310 250" fill="none" stroke="url(#trail)" stroke-width="2"/>${glow(310, 250, 11, 11, '#f1dcc1', 0.6)}<circle cx="310" cy="250" r="1.7" fill="#f9efe0"/>`;
  return aurora(r, { knots: [[-80, 422], [128, 454], [279, 434], [398, 463], [542, 407], [810, 365]], color: '#b49acb', tall: 105, lean: -0.25, intensity: 0.45 }) + trail
    + ridge(r, [[-8, 647], [119, 614], [197, 628], [319, 569], [364, 582], [461, 559], [540, 582], [667, 543], [728, 554]], '#66667f', { rough: 7 })
    + clouds(r, 617, '#c8c5d8', 0.28, 55)
    + ridge(r, [[-8, 594], [53, 616], [108, 591], [155, 599], [217, 531], [241, 530], [271, 474], [288, 511], [316, 502], [350, 552], [373, 538], [422, 606], [480, 586], [545, 631], [612, 602], [728, 635]], '#34384e', { rough: 12, snow: '#bec1d0', faces: '#717286', depth: 116 })
    + ridge(r, [[-8, 714], [96, 673], [206, 696], [332, 756], [411, 724], [509, 750], [650, 688], [728, 666]], '#454b60', { rough: 5, snow: '#828da1', depth: 65 })
    + shape('M-3 756Q101 748 165 767T328 795Q436 801 558 746T724 707V963H-3Z', 'url(#snow)')
    + shape('M-3 814Q92 832 205 827T436 842Q572 845 724 798V963H-3Z', '#59657b', 0.7)
    + powder(r, 781, '#aeb4c5');
}

function fjord(r) {
  const cliffs = ridge(r, [[-8, 361], [43, 379], [76, 446], [122, 452], [142, 512], [186, 559], [216, 562], [284, 649], [336, 673], [389, 702], [480, 729], [728, 741]], '#243d4b', { rough: 15, snow: '#a0bdc2', faces: '#536c78', depth: 141 })
    + ridge(r, [[-8, 749], [232, 740], [329, 726], [421, 696], [487, 649], [514, 650], [571, 589], [615, 581], [684, 498], [728, 512]], '#3d5664', { rough: 10, snow: '#b4cdd0', faces: '#647b85', depth: 89 });
  return aurora(r, { knots: [[-85, 353], [80, 303], [203, 285], [328, 364], [439, 335], [580, 238], [809, 201]], color: '#98e6c8', tall: 167, lean: -0.41, intensity: 0.8 })
    + ridge(r, [[-8, 657], [96, 592], [185, 629], [289, 585], [377, 641], [466, 607], [528, 620], [629, 546], [728, 577]], '#698792', { rough: 7 })
    + clouds(r, 632, '#c5e1d9', 0.51, 58) + `<g id="cliffs">${cliffs}</g>`
    + water(r, 738, '#72919a', '#253f4e', '#c1dcd2', 400, 'cliffs')
    + shape('M-3 791Q67 789 104 776Q139 767 187 768Q139 778 117 785Q78 799-3 802Z', '#a3bbc0')
    + shape('M724 874Q672 855 618 860Q577 865 538 864Q578 869 608 877Q654 890 724 891Z', '#97aeb7', 0.8);
}

function dawn(r) {
  return glow(583, 513, 145, 119, '#ffcd9c', 0.52) + `<circle cx="583" cy="513" r="12" fill="#ffe4bf" opacity=".86"/>`
    + ridge(r, [[-8, 599], [98, 540], [164, 568], [269, 498], [351, 547], [459, 516], [548, 561], [641, 526], [728, 553]], '#ac91a0', { rough: 8 })
    + clouds(r, 538, '#f4d6cb', 0.6, 40)
    + ridge(r, [[-8, 581], [49, 551], [102, 562], [143, 487], [166, 481], [217, 395], [240, 404], [265, 437], [289, 432], [333, 518], [369, 498], [438, 566], [482, 547], [563, 609], [661, 573], [728, 592]], '#77778a', { rough: 13, snow: '#ffe2d3', faces: '#c4a5aa', depth: 133 })
    + shape('M-4 664Q74 612 176 640T366 631Q468 602 545 625T724 611V963H-4Z', '#b7a8b5')
    + clouds(r, 645, '#e4d3d0', 0.65, 95) + clouds(r, 680, '#d5c0c6', 0.65, 65)
    + ridge(r, [[-8, 694], [95, 719], [188, 710], [318, 757], [414, 743], [519, 804], [621, 799], [728, 839]], '#69768a', { rough: 8, snow: '#d7c1c4', faces: '#9895a3', depth: 52 })
    + shape('M-3 767Q110 752 207 789Q284 820 361 824Q512 829 625 881Q680 902 724 901V963H-3Z', 'url(#snow)')
    + powder(r, 856, '#e6ced0');
}

function beacon(r) {
  const lamp = `<g transform="translate(506 661)">${shape('M-7 0-5-44 4-44 8 0Z', '#c5c2b6')}${shape('M1-44 4-44 8 0 3 0Z', '#838e94')}${shape('M-5-22 6-21 6-14-5-15Z', '#805e5b')}${shape('M-7-44H6V-47H-7ZM-6-53-1-58 5-53Z', '#343d48')}<path d="M-4-53H3V-47H-4Z" fill="#ffe3a6"/>${glow(-0.5, -50, 37, 32, '#ffc977', 0.75)}<path d="M-8 0h16" stroke="#d9cfba" stroke-width="2"/></g>`;
  return clouds(r, 428, '#9caeba', 0.22, 140) + clouds(r, 545, '#d9b9b5', 0.38, 44)
    + ridge(r, [[-8, 635], [77, 623], [139, 628], [222, 604], [291, 617], [379, 598], [449, 607], [531, 584], [651, 609], [728, 603]], '#748192', { rough: 4 })
    + water(r, 648, '#8d9ca9', '#293e52', '#d5d0c5', 506)
    + ridge(r, [[266, 693], [314, 686], [375, 678], [416, 665], [475, 667], [499, 657], [538, 661], [563, 652], [596, 657], [640, 639], [728, 628]], '#435461', { rough: 6, snow: '#bac4c6', depth: 15, shore: 'L728 699Q620 697 515 690T345 692Q301 697 266 693Z' })
    + lamp + shape('M-4 795Q32 778 73 783L111 797 142 795 199 818Q154 815 118 822Q58 833-4 831Z', '#364856')
    + shape('M-3 795Q31 778 72 783L106 796 140 795 187 813Q144 808 113 810Q58 800-3 803Z', '#9faeb5');
}

function lane(r) {
  const prints = [];
  for (let i = 0; i < 12; i++) {
    const t = (i + 1) / 12;
    const y = 672 + t ** 1.8 * 218;
    const x = 408 - 125 * t + 41 * Math.sin(t * 6.3) + (i % 2 ? 5 : -5) * t;
    prints.push(`<ellipse cx="${number(x)}" cy="${number(y)}" rx="${number(0.7 + 3.6 * t)}" ry="${number(0.5 + 1.9 * t)}" fill="#748795" opacity=".66"/>`);
  }
  return aurora(r, { knots: [[-80, 337], [109, 376], [252, 334], [425, 397], [591, 375], [807, 310]], color: '#c3dbcf', tall: 102, lean: 0.45, intensity: 0.47 })
    + clouds(r, 535, '#e6d1c5', 0.37, 85)
    + ridge(r, [[-8, 623], [91, 600], [186, 614], [286, 590], [413, 619], [523, 585], [608, 593], [728, 554]], '#748895', { rough: 6 })
    + forest(r, 57, -20, 739, x => 637 - 17 * Math.sin(x / 118), 17, 41, '#71858e')
    + shape('M-3 651Q132 629 259 656T440 648Q589 621 724 612V963H-3Z', 'url(#snow)')
    + forest(r, 31, -25, 375, x => 695 - x * 0.125, 39, 102, '#495e69', '#aab6b7')
    + forest(r, 27, 445, 743, x => 648 + (x - 445) * 0.19, 33, 96, '#53666c', '#b2bcb9')
    + shape('M-3 699Q116 682 229 682T411 669Q503 659 572 677T724 684V963H-3Z', 'url(#snow)')
    + shape('M-3 757Q115 720 233 721T409 670Q402 690 363 712Q299 754 213 769T-3 835Z', '#8198a7', 0.48)
    + shape('M724 750Q627 724 526 721T421 675Q440 688 477 694Q583 698 724 717Z', '#8da1a7', 0.49)
    + forest(r, 3, -42, 101, x => 776 + x * 0.03, 156, 236, '#344c56', '#a4b4b5')
    + forest(r, 3, 600, 770, x => 767 - (x - 600) * 0.17, 116, 204, '#40575d', '#acb7b4')
    + powder(r, 751, '#dce6e2', 69) + prints.join('');
}

const editions = [
  { draw: summit, seed: 1039, stars: 220, sky: ['#10253f', '#2a4e62', '#9caeb1', '#c2c6c5'], snow: ['#879da3', '#3c5867'], glow: [464, 482, 485, 288, '#b9d3c7', 0.46] },
  { draw: moonLake, seed: 2081, stars: 150, sky: ['#202844', '#4f5879', '#bbadb6', '#d7c8bf'], snow: ['#a0a9be', '#52617b'], glow: [207, 502, 413, 235, '#d8c3c8', 0.4] },
  { draw: cabin, seed: 3203, stars: 72, sky: ['#374360', '#7c788a', '#d6ada4', '#e4c4ab'], snow: ['#ccc6c9', '#8390a2'], glow: [483, 520, 448, 263, '#ffc9a4', 0.59] },
  { draw: meteor, seed: 4127, stars: 295, sky: ['#141b34', '#3a3b59', '#938597', '#bab2b6'], snow: ['#9298ac', '#4b576d'], glow: [469, 554, 420, 265, '#cdb4c7', 0.39] },
  { draw: fjord, seed: 5279, stars: 185, sky: ['#173442', '#386675', '#a3b8b5', '#c4d2cc'], snow: ['#a5bfc3', '#506d78'], glow: [379, 486, 444, 276, '#c6ded1', 0.51] },
  { draw: dawn, seed: 6353, stars: 21, sky: ['#655e7c', '#ac8b9c', '#edbcac', '#efd1b8'], snow: ['#d9c7c9', '#9096a5'], glow: [566, 511, 455, 265, '#ffe1bb', 0.53] },
  { draw: beacon, seed: 7481, stars: 127, sky: ['#1f344b', '#556d82', '#b4abb3', '#c9bfba'], snow: ['#b8b9bb', '#788695'], glow: [509, 548, 450, 165, '#e8c3ad', 0.42] },
  { draw: lane, seed: 8539, stars: 86, sky: ['#394c61', '#708a96', '#c1b9ae', '#ddd4be'], snow: ['#d0d5cf', '#8a9eaa'], glow: [412, 548, 361, 204, '#ffe0b7', 0.53] },
];
const cache = [];

export function winterCard(index) {
  if (cache[index]) return cache[index];
  const edition = editions[index];
  const random = randomFrom(edition.seed);
  const defs = gradient('sky', [[0, edition.sky[0]], [0.36, edition.sky[1]], [0.69, edition.sky[2]], [1, edition.sky[3]]])
    + gradient('snow', [[0, edition.snow[0]], [1, edition.snow[1]]])
    + gradient('footer', [[0, '#142432', 0], [0.62, '#142432', 0.52], [1, '#102030', 0.76]])
    + `<filter id="mist" x="-20%" y="-80%" width="140%" height="260%"><feGaussianBlur stdDeviation="7"/></filter><filter id="silk" x="-8%" y="-15%" width="116%" height="130%"><feGaussianBlur stdDeviation="1.9"/></filter><filter id="grain" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".68" numOctaves="2" seed="${index + 1}" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>`
    + firDefinitions(random);
  const art = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="720" height="960" viewBox="0 0 720 960"><defs>${defs}</defs><path fill="url(#sky)" d="M0 0H720V960H0Z"/>${stars(random, edition.stars, 521)}${glow(...edition.glow)}${edition.draw(random)}<path d="M0 0H720V960H0Z" filter="url(#grain)" opacity=".055"/><rect y="810" width="720" height="150" fill="url(#footer)"/><text x="360" y="913" text-anchor="middle" fill="#f5f4ef" font-family="Microsoft YaHei, PingFang SC, Noto Sans CJK SC, sans-serif" font-size="24" letter-spacing=".4">请将照片放入 assets/photos/ 文件夹</text></svg>`;
  cache[index] = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(art)}`;
  return cache[index];
}
