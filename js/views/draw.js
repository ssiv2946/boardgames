// 판과 돌을 그리는 공용 도구. 무거운 질감은 한 번만 그려 두고 재사용한다.
const cache = new Map();

export function cached(key, w, h, paint) {
  let c = cache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = Math.ceil(w);
    c.height = Math.ceil(h);
    paint(c.getContext('2d'), w, h);
    cache.set(key, c);
  }
  return c;
}

/** 어느 기기에서나 같은 무늬가 나오는 난수 */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 세로 나뭇결: 넓은 띠 + 가는 결 + 물관 점 */
export function grain(g, w, h, seed, { dark = '110,62,18', light = '255,226,170', strength = 1 } = {}) {
  const r = rng(seed);
  const flow = (x, width, color, phase, amp) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    for (let y = -20; y <= h + 20; y += 20) {
      const dx = Math.sin(y / 190 + phase) * amp + Math.sin(y / 67 + phase * 2.3) * amp * 0.3;
      g[y < 0 ? 'moveTo' : 'lineTo'](x + dx, y);
    }
    g.stroke();
  };
  for (let i = 0; i < w / 45; i++) {
    flow(r() * w, 14 + r() * 40, `rgba(${r() < 0.5 ? dark : light},${(0.03 + r() * 0.06) * strength})`, r() * 6, 6 + r() * 14);
  }
  for (let i = 0; i < w / 7; i++) {
    flow(r() * w, 0.6 + r() * 2.2, `rgba(${dark},${(0.05 + r() * 0.14) * strength})`, r() * 1.4 + 1, 5 + r() * 7);
  }
  g.fillStyle = `rgba(${dark},${0.16 * strength})`;
  for (let i = 0; i < (w * h) / 900; i++) g.fillRect(r() * w, r() * h, 1.2, 2 + r() * 6);
}

export function wood(g, w, h) {
  const k = 1.25;
  g.drawImage(cached(`wood:${w}x${h}`, w * k, h * k, (c) => {
    c.scale(k, k);
    const base = c.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, '#ecc37b');
    base.addColorStop(0.5, '#dfae61');
    base.addColorStop(1, '#cf994c');
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    grain(c, w, h, 7);
    const shade = c.createRadialGradient(w * 0.42, h * 0.36, Math.min(w, h) * 0.15, w / 2, h / 2, Math.hypot(w, h) * 0.58);
    shade.addColorStop(0, 'rgba(255,240,205,.16)');
    shade.addColorStop(0.6, 'rgba(255,240,205,0)');
    shade.addColorStop(1, 'rgba(70,35,5,.28)');
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);
    bevel(c, w, h, 7);
  }), 0, 0, w, h);
}

/** 판 가장자리의 모서리 깎임 */
export function bevel(g, w, h, t) {
  const side = (color, pts) => {
    g.fillStyle = color;
    g.beginPath();
    pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
    g.fill();
  };
  side('rgba(255,236,190,.55)', [[0, 0], [w, 0], [w - t, t], [t, t]]);
  side('rgba(255,236,190,.3)', [[0, 0], [t, t], [t, h - t], [0, h]]);
  side('rgba(60,30,5,.45)', [[0, h], [t, h - t], [w - t, h - t], [w, h]]);
  side('rgba(60,30,5,.3)', [[w, 0], [w, h], [w - t, h - t], [w - t, t]]);
}

// 돌 색: true=흑, false=백, 그 밖에는 이름
const TINTS = {
  red: { base: '#8c1610', stops: [[0, '#ffa08f'], [0.38, '#d9382c'], [0.8, '#8c1610'], [1, '#3f0604']], rim: 'rgba(255,190,160,.45)' },
  blue: { base: '#17327f', stops: [[0, '#a6c6ff'], [0.38, '#3b6bdc'], [0.8, '#17327f'], [1, '#081539']], rim: 'rgba(170,200,255,.45)' },
};

function paintStone(c, r, kind, variant) {
  const black = kind === 'k', tint = TINTS[kind];
  const circle = (x, y, rr) => { c.beginPath(); c.arc(x, y, rr, 0, Math.PI * 2); };
  c.save();
  c.shadowColor = 'rgba(30,14,0,.5)';
  c.shadowBlur = r * 0.34;
  c.shadowOffsetX = r * 0.09;
  c.shadowOffsetY = r * 0.2;
  c.fillStyle = tint ? tint.base : black ? '#111114' : '#e9e4d8';
  circle(0, 0, r);
  c.fill();
  c.restore();

  const body = c.createRadialGradient(-r * 0.3, -r * 0.38, r * 0.05, 0, 0, r * 1.02);
  const stops = tint ? tint.stops : black
    ? [[0, '#5d5e66'], [0.38, '#292a2f'], [0.8, '#101013'], [1, '#040405']]
    : [[0, '#ffffff'], [0.5, '#f6f3ea'], [0.85, '#e0dacb'], [1, '#bbb3a1']];
  for (const [at, color] of stops) body.addColorStop(at, color);
  c.fillStyle = body;
  circle(0, 0, r);
  c.fill();

  c.save();
  circle(0, 0, r * 0.98);
  c.clip();
  if (kind === 'w') {
    // 조개껍데기 결
    const rand = rng(variant * 31 + 5);
    const angle = -0.5 + rand() * 1.4;
    c.rotate(angle);
    c.lineWidth = Math.max(0.6, r * 0.022);
    for (let i = 0; i < 13; i++) {
      const y = -r * 0.95 + i * r * 0.16 + rand() * r * 0.05;
      c.strokeStyle = `rgba(150,128,92,${0.07 + rand() * 0.12})`;
      c.beginPath();
      c.moveTo(-r, y);
      c.quadraticCurveTo(0, y + r * 0.24, r, y);
      c.stroke();
    }
    c.rotate(-angle);
  }
  // 바닥에서 되비치는 빛
  const rim = c.createRadialGradient(-r * 0.22, -r * 0.3, r * 0.75, -r * 0.1, -r * 0.14, r * 1.18);
  rim.addColorStop(0, 'rgba(255,255,255,0)');
  rim.addColorStop(1, tint ? tint.rim : black ? 'rgba(140,150,190,.34)' : 'rgba(255,222,165,.5)');
  c.fillStyle = rim;
  circle(0, 0, r);
  c.fill();
  c.restore();

  // 반짝임
  c.save();
  c.translate(-r * 0.34, -r * 0.42);
  c.rotate(-0.65);
  c.scale(1, 0.62);
  const shine = c.createRadialGradient(0, 0, 0, 0, 0, r * 0.42);
  shine.addColorStop(0, black ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.95)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = shine;
  circle(0, 0, r * 0.42);
  c.fill();
  c.restore();
}

export function stone(g, x, y, r, black, alpha = 1, variant = 0) {
  if (r <= 0 || alpha <= 0) return;
  const base = Math.max(24, Math.round(Math.min(r, 90) / 4) * 4);
  const kind = black === true ? 'k' : black === false ? 'w' : black;
  const v = kind === 'w' ? variant % 4 : 0;
  const half = base * 1.7;
  const k = 2;
  const sprite = cached(`stone:${base}:${kind}:${v}`, half * 2 * k, half * 2 * k, (c) => {
    c.scale(k, k);
    c.translate(half, half);
    paintStone(c, base, kind, v);
  });
  const size = half * 2 * (r / base);
  const before = g.globalAlpha;
  g.globalAlpha = before * alpha;
  g.drawImage(sprite, x - size / 2, y - size / 2, size, size);
  g.globalAlpha = before;
}

export function line(g, x1, y1, x2, y2, width = 2) {
  g.lineCap = 'round';
  for (const [dx, color] of [[1.4, 'rgba(255,235,190,.42)'], [0, 'rgba(48,26,6,.88)']]) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x1 + dx, y1 + dx);
    g.lineTo(x2 + dx, y2 + dx);
    g.stroke();
  }
}

export function dot(g, x, y, r, color) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

export function ring(g, x, y, r, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.stroke();
}

/** 가운데가 진하고 밖으로 사라지는 빛무리 */
export function glow(g, x, y, r, rgb, alpha = 0.8) {
  const grad = g.createRadialGradient(x, y, r * 0.2, x, y, r);
  grad.addColorStop(0, `rgba(${rgb},${alpha})`);
  grad.addColorStop(0.65, `rgba(${rgb},${alpha * 0.6})`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  dot(g, x, y, r, grad);
}

/** 승리한 줄: 빛나는 선이 t(0→1)만큼 그어진다 */
export function winLine(g, x1, y1, x2, y2, width, t = 1) {
  const ex = x1 + (x2 - x1) * t, ey = y1 + (y2 - y1) * t;
  g.save();
  g.lineCap = 'round';
  g.shadowColor = '#ffcf33';
  g.shadowBlur = width * 2.5;
  for (const [w, color] of [[width, 'rgba(255,196,40,.9)'], [width * 0.34, '#fffbe6']]) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(ex, ey);
    g.stroke();
  }
  g.restore();
}

/** 판 전체를 가운데 기준으로 rot×90° 돌려서 그린다 (그리기 전에 호출) */
export function rotateCtx(g, size, rot) {
  g.translate(size / 2, size / 2);
  g.rotate((rot * Math.PI) / 2);
  g.translate(-size / 2, -size / 2);
}

/** 화면에서 누른 자리를 돌리기 전 판 좌표로 되돌린다 */
export function unrotate(pt, size, rot) {
  let x = pt.x - size / 2, y = pt.y - size / 2;
  for (let k = 0; k < rot; k++) [x, y] = [y, -x];
  return { x: x + size / 2, y: y + size / 2 };
}

/** 자리의 돌 색 이름 → stone()에 넘기는 값 */
export const kindOf = (name) => (name === 'black' || name === 'b' ? true : name === 'white' || name === 'w' ? false : name === 'r' ? 'red' : name === 'u' ? 'blue' : name);
