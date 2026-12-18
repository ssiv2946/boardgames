import * as chess from '../rules/chess.js';
import { dot, ring, glow, cached, grain, bevel } from './draw.js';
import { ease, fxAt, burst } from '../fx.js';

const images = {};
let ready = null;
export function loadPieces(onLoad) {
  ready ||= fetch(new URL('../../assets/chess-pieces.svg', import.meta.url))
    .then((r) => r.text())
    .then((text) => {
      const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
      return Promise.all(['w', 'b'].flatMap((c) => [...'kqrbnp'].map((t) => new Promise((done) => {
        const node = doc.getElementById(c + t).cloneNode(true);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="160" height="160" viewBox="0 0 40 40">${new XMLSerializer().serializeToString(node)}</svg>`;
        const img = new Image();
        img.onload = img.onerror = done;
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        images[c === 'w' ? t.toUpperCase() : t] = img;
      }))));
    });
  return ready.then(onLoad);
}

const at = (i, flip) => { const j = flip ? 63 - i : i; return [(j % 8) * 100, (j >> 3) * 100]; };

/** 그림자를 미리 입힌 말 그림 */
function sprite(p, turned) {
  const img = images[p];
  if (!img || !img.complete || !img.naturalWidth) return null;
  return cached(`chess:${p}:${turned ? 1 : 0}`, 240, 240, (c) => {
    // 그림자는 변환의 영향을 받지 않아서, 뒤집힌 말도 빛은 같은 쪽에서 온다
    c.shadowColor = 'rgba(35,18,4,.5)';
    c.shadowBlur = 10;
    c.shadowOffsetX = 3;
    c.shadowOffsetY = 9;
    if (turned) { c.translate(120, 116); c.rotate(Math.PI); c.translate(-120, -116); }
    c.drawImage(img, 20, 16, 200, 200);
  });
}

export function piece(g, p, x, y, size, turned) {
  const pic = sprite(p, turned);
  if (!pic) return;
  const full = size * 1.128; // 여백을 뺀 말 크기가 칸의 94%
  g.drawImage(pic, x + size / 2 - full / 2, y + size / 2 - full / 2 + full * 0.017, full, full);
}

export function board() {
  return cached('chess:board', 1600, 1600, (c) => {
    c.scale(2, 2);
    for (let j = 0; j < 64; j++) {
      const x = (j % 8) * 100, y = (j >> 3) * 100;
      const dark = ((j % 8) + (j >> 3)) % 2 === 1;
      c.save();
      c.beginPath();
      c.rect(x, y, 100, 100);
      c.clip();
      const base = c.createLinearGradient(x, y, x + 100, y + 100);
      base.addColorStop(0, dark ? '#b08055' : '#f4e0bc');
      base.addColorStop(1, dark ? '#98683f' : '#e8cd9f');
      c.fillStyle = base;
      c.fillRect(x, y, 100, 100);
      // 칸마다 다른 결이 되도록 방향을 번갈아
      c.translate(x + 50, y + 50);
      if (dark) c.rotate(Math.PI / 2);
      c.translate(-50, -50);
      grain(c, 100, 100, j + 11, dark ? { dark: '60,30,8', light: '220,170,120', strength: 1.2 } : { dark: '150,100,45', light: '255,245,215', strength: 0.8 });
      c.restore();
      c.fillStyle = 'rgba(255,240,205,.22)';
      c.fillRect(x, y, 100, 1.2);
      c.fillStyle = 'rgba(60,30,5,.2)';
      c.fillRect(x, y + 98.8, 100, 1.2);
    }
    bevel(c, 800, 800, 4);
  });
}

export const chessView = {
  dims: () => [800, 800],
  draw(g, s, ui) {
    g.drawImage(board(), 0, 0, 800, 800);
    const fx = ui.fx;
    const center = (i) => { const [x, y] = at(i, ui.flip); return [x + 50, y + 50]; };
    const mark = (i, color) => { const [x, y] = at(i, ui.flip); g.fillStyle = color; g.fillRect(x, y, 100, 100); };
    if (s.last) for (const i of s.last) mark(i, 'rgba(255,212,50,.4)');
    if (s.check) glow(g, ...center(s.board.indexOf(s.turn === 0 ? 'K' : 'k')), 68, '232,40,30', 0.85);
    if (ui.sel != null) {
      mark(ui.sel, 'rgba(60,170,115,.5)');
      const [x, y] = at(ui.sel, ui.flip);
      g.strokeStyle = 'rgba(225,255,235,.8)';
      g.lineWidth = 4;
      g.strokeRect(x + 2, y + 2, 96, 96);
    }
    // 좌표
    g.font = '700 17px system-ui, sans-serif';
    for (let k = 0; k < 8; k++) {
      g.fillStyle = k % 2 ? '#f4e0bc' : '#8d603b';
      g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText(String(ui.flip ? k + 1 : 8 - k), 6, k * 100 + 6);
      g.fillStyle = k % 2 ? '#8d603b' : '#f4e0bc';
      g.textAlign = 'right'; g.textBaseline = 'bottom';
      g.fillText('abcdefgh'[ui.flip ? 7 - k : k], k * 100 + 94, 795);
    }
    const turned = (p) => ui.facing && chess.sideOf(p) !== (ui.flip ? 1 : 0);
    const moving = new Set(fx?.moves.map((m) => m.to));
    for (let i = 0; i < 64; i++) {
      if (s.board[i] === '.' || moving.has(i)) continue;
      const [x, y] = at(i, ui.flip);
      piece(g, s.board[i], x, y, 100, turned(s.board[i]));
    }
    if (fx) {
      const slide = ease(fxAt(fx, 0, 260)), gone = fxAt(fx, 200, 420);
      for (const { i, piece: p } of fx.removed) {
        const [x, y] = at(i, ui.flip), k = 1 - gone * 0.55;
        g.globalAlpha = 1 - gone;
        piece(g, p, x + 50 * (1 - k), y + 50 * (1 - k), 100 * k, turned(p));
        g.globalAlpha = 1;
      }
      for (const m of fx.moves) {
        const [x1, y1] = at(m.from, ui.flip), [x2, y2] = at(m.to, ui.flip);
        const lift = Math.sin(Math.PI * slide) * 16, k = 1 + lift / 100;
        piece(g, m.piece, x1 + (x2 - x1) * slide - 50 * (k - 1), y1 + (y2 - y1) * slide - 50 * (k - 1) - lift * 0.6, 100 * k, turned(m.piece));
      }
      for (const { i } of fx.removed) burst(g, ...center(i), fxAt(fx, 220, 580), 62);
    }
    if (ui.sel != null) {
      for (const to of chess.legalMoves(s, ui.sel)) {
        const [x, y] = center(to);
        if (s.board[to] === '.') { dot(g, x, y, 15, 'rgba(20,90,60,.55)'); ring(g, x, y, 15, 'rgba(230,255,235,.45)', 3); }
        else ring(g, x, y, 45, 'rgba(20,100,65,.75)', 7);
      }
    }
  },
  async up(pt, api) {
    const s = api.state;
    if (!api.canAct || pt.x < 0 || pt.y < 0 || pt.x >= 800 || pt.y >= 800) return;
    let i = Math.floor(pt.y / 100) * 8 + Math.floor(pt.x / 100);
    if (api.ui.flip) i = 63 - i;
    const from = api.ui.sel;
    if (from != null && chess.legalMoves(s, from).includes(i)) {
      const move = { type: 'move', from, to: i };
      if (s.board[from].toUpperCase() === 'P' && (i < 8 || i >= 56)) {
        move.promo = await api.promote(s.turn);
        if (!move.promo || api.state !== s) return;
      }
      return api.submit(move);
    }
    api.ui.sel = chess.sideOf(s.board[i]) === s.turn && i !== from ? i : null;
    api.refresh();
  },
};
