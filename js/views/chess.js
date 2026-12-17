import * as chess from '../rules/chess.js';
import { dot, ring } from './draw.js';

const images = {};
let ready = null;
export function loadPieces(onLoad) {
  ready ||= fetch(new URL('../../assets/chess-pieces.svg', import.meta.url))
    .then((r) => r.text())
    .then((text) => {
      const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
      return Promise.all(['w', 'b'].flatMap((c) => [...'kqrbnp'].map((t) => new Promise((done) => {
        const node = doc.getElementById(c + t).cloneNode(true);
        node.removeAttribute('transform');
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

export function piece(g, p, x, y, size, turned) {
  const img = images[p];
  if (!img || !img.complete) return;
  g.save();
  g.translate(x + size / 2, y + size / 2);
  if (turned) g.rotate(Math.PI);
  g.drawImage(img, -size * 0.47, -size * 0.47, size * 0.94, size * 0.94);
  g.restore();
}

export const chessView = {
  dims: () => [800, 800],
  draw(g, s, ui) {
    for (let j = 0; j < 64; j++) {
      const x = (j % 8) * 100, y = (j >> 3) * 100;
      g.fillStyle = ((j % 8) + (j >> 3)) % 2 ? '#a9784f' : '#efd9b4';
      g.fillRect(x, y, 100, 100);
    }
    const mark = (i, color) => { const [x, y] = at(i, ui.flip); g.fillStyle = color; g.fillRect(x, y, 100, 100); };
    if (s.last) for (const i of s.last) mark(i, 'rgba(250,210,60,.45)');
    if (s.check) mark(s.board.indexOf(s.turn === 0 ? 'K' : 'k'), 'rgba(220,40,30,.55)');
    if (ui.sel != null) mark(ui.sel, 'rgba(60,160,110,.55)');
    // 좌표
    g.font = '600 17px system-ui, sans-serif';
    for (let k = 0; k < 8; k++) {
      g.fillStyle = k % 2 ? '#efd9b4' : '#a9784f';
      g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText(String(ui.flip ? k + 1 : 8 - k), 4, k * 100 + 4);
      g.fillStyle = k % 2 ? '#a9784f' : '#efd9b4';
      g.textAlign = 'right'; g.textBaseline = 'bottom';
      g.fillText('abcdefgh'[ui.flip ? 7 - k : k], k * 100 + 96, 797);
    }
    for (let i = 0; i < 64; i++) {
      if (s.board[i] === '.') continue;
      const [x, y] = at(i, ui.flip);
      piece(g, s.board[i], x, y, 100, ui.facing && chess.sideOf(s.board[i]) !== (ui.flip ? 1 : 0));
    }
    if (ui.sel != null) {
      for (const to of chess.legalMoves(s, ui.sel)) {
        const [x, y] = at(to, ui.flip);
        if (s.board[to] === '.') dot(g, x + 50, y + 50, 14, 'rgba(20,90,60,.55)');
        else ring(g, x + 50, y + 50, 44, 'rgba(20,90,60,.7)', 7);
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
