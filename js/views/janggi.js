import * as janggi from '../rules/janggi.js';
import { wood, line, dot, ring, glow, cached, grain } from './draw.js';
import { ease, fxAt, burst } from '../fx.js';

const HANJA = {
  K: '楚', A: '士', R: '車', C: '包', N: '馬', E: '象', P: '卒',
  k: '漢', a: '士', r: '車', c: '包', n: '馬', e: '象', p: '兵',
};
const RADIUS = { K: 48, R: 43, C: 43, N: 41, E: 41, A: 33, P: 33 };

const pos = (i, flip) => { const j = flip ? 89 - i : i; return [50 + (j % 9) * 100, 50 + Math.floor(j / 9) * 100]; };

const FONT = '"Noto Serif CJK KR","Noto Serif KR","Apple SD Gothic Neo","Batang",serif';

function octagon(g, r, dy = 0) {
  g.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = Math.PI / 8 + (k * Math.PI) / 4;
    g[k ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a) + dy);
  }
  g.closePath();
}

/** 두께가 있는 나무 말 */
function paintPiece(g, p, turned) {
  const r = RADIUS[p.toUpperCase()];
  const red = p === p.toLowerCase();
  const thick = r * 0.15;
  g.save();
  g.shadowColor = 'rgba(40,18,0,.55)';
  g.shadowBlur = 12;
  g.shadowOffsetX = 3;
  g.shadowOffsetY = 9;
  octagon(g, r, thick);
  g.fillStyle = '#8a5a26';
  g.fill();
  g.restore();
  // 옆면
  const side = g.createLinearGradient(-r, 0, r, 0);
  side.addColorStop(0, '#c08c4c');
  side.addColorStop(0.5, '#a57235');
  side.addColorStop(1, '#7d5020');
  g.fillStyle = side;
  for (let dy = thick; dy > 0; dy -= 1) { octagon(g, r, dy); g.fill(); }
  // 윗면
  const face = g.createLinearGradient(-r * 0.6, -r, r * 0.6, r);
  face.addColorStop(0, '#fff6dc');
  face.addColorStop(0.55, '#f4dfaf');
  face.addColorStop(1, '#e2c085');
  octagon(g, r);
  g.fillStyle = face;
  g.fill();
  g.save();
  g.clip();
  g.translate(-r, -r);
  grain(g, r * 2, r * 2, p.charCodeAt(0), { dark: '160,105,45', light: '255,250,225', strength: 0.75 });
  g.restore();
  g.strokeStyle = 'rgba(255,252,235,.9)';
  g.lineWidth = 2;
  octagon(g, r - 1.5);
  g.stroke();
  const ink = red ? '#b3261e' : '#11573a';
  g.strokeStyle = ink;
  g.lineWidth = 2.6;
  octagon(g, r * 0.83);
  g.stroke();
  // 새겨 넣은 글자
  g.save();
  if (turned) g.rotate(Math.PI);
  g.font = `900 ${Math.round(r * 1.05)}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,253,240,.95)';
  g.fillText(HANJA[p], 1.2, r * 0.05 + 1.8);
  g.fillStyle = ink;
  g.fillText(HANJA[p], 0, r * 0.05);
  g.restore();
}

export function piece(g, p, x, y, turned, scale = 1, alpha = 1) {
  if (alpha <= 0) return;
  const sprite = cached(`janggi:${p}:${turned ? 1 : 0}`, 260, 260, (c) => {
    c.scale(2, 2);
    c.translate(65, 62);
    paintPiece(c, p, turned);
  });
  const size = 130 * scale;
  g.globalAlpha = alpha;
  g.drawImage(sprite, x - size / 2, y - size * (62 / 130), size, size);
  g.globalAlpha = 1;
}

export const janggiView = {
  dims: () => [900, 1000],
  draw(g, s, ui) {
    wood(g, 900, 1000);
    for (let y = 0; y < 10; y++) line(g, 50, 50 + y * 100, 850, 50 + y * 100, y % 9 ? 2 : 3.6);
    for (let x = 0; x < 9; x++) line(g, 50 + x * 100, 50, 50 + x * 100, 950, x % 8 ? 2 : 3.6);
    for (const t of [50, 750]) { line(g, 350, t, 550, t + 200); line(g, 550, t, 350, t + 200); }

    const fx = ui.fx;
    if (s.last) {
      const [from, to] = s.last;
      const [fx1, fy1] = pos(from, ui.flip);
      glow(g, fx1, fy1, 40, '255,224,60', 0.85);
      ring(g, fx1, fy1, 22, 'rgba(255,244,170,.95)', 4);
      glow(g, ...pos(to, ui.flip), 66, '255,224,60', 0.95);
    }
    if (s.check) glow(g, ...pos(s.board.indexOf(s.turn === 0 ? 'K' : 'k'), ui.flip), 76, '232,40,30', 0.9);
    if (ui.sel != null) glow(g, ...pos(ui.sel, ui.flip), 70, '40,180,110', 0.95);
    const turned = (p) => ui.facing && janggi.sideOf(p) !== (ui.flip ? 1 : 0);
    const moving = new Set(fx?.moves.map((m) => m.to));
    for (let i = 0; i < 90; i++) {
      const p = s.board[i];
      if (p === '.' || moving.has(i)) continue;
      piece(g, p, ...pos(i, ui.flip), turned(p), i === ui.sel ? 1.06 : 1);
    }
    if (fx) {
      const slide = ease(fxAt(fx, 0, 280)), gone = fxAt(fx, 220, 440);
      for (const { i, piece: p } of fx.removed) piece(g, p, ...pos(i, ui.flip), turned(p), 1 - gone * 0.45, 1 - gone);
      for (const m of fx.moves) {
        const [x1, y1] = pos(m.from, ui.flip), [x2, y2] = pos(m.to, ui.flip);
        const lift = Math.sin(Math.PI * slide) * 18;
        piece(g, m.piece, x1 + (x2 - x1) * slide, y1 + (y2 - y1) * slide - lift * 0.7, turned(m.piece), 1 + lift / 100);
      }
      for (const { i } of fx.removed) burst(g, ...pos(i, ui.flip), fxAt(fx, 240, 600), 66);
    }
    if (ui.sel != null) {
      for (const to of janggi.legalMoves(s, ui.sel)) {
        const [x, y] = pos(to, ui.flip);
        if (s.board[to] === '.') { dot(g, x, y, 15, 'rgba(15,95,60,.75)'); ring(g, x, y, 15, 'rgba(235,255,240,.6)', 3); }
        else ring(g, x, y, 52, '#c62828', 6);
      }
    }
  },
  up(pt, api) {
    const s = api.state;
    if (!api.canAct || s.phase !== 'play') return;
    const x = Math.floor(pt.x / 100), y = Math.floor(pt.y / 100);
    if (x < 0 || y < 0 || x > 8 || y > 9) return;
    let i = y * 9 + x;
    if (api.ui.flip) i = 89 - i;
    const from = api.ui.sel;
    if (from != null && janggi.legalMoves(s, from).includes(i)) return api.submit({ type: 'move', from, to: i });
    api.ui.sel = janggi.sideOf(s.board[i]) === s.turn && i !== from ? i : null;
    if (api.ui.sel != null && s.bikjang && !janggi.legalMoves(s, i).length) api.toast('빅장이에요. 빅장을 풀거나 받아야 해요');
    api.refresh();
  },
};
