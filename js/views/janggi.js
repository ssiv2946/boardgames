import * as janggi from '../rules/janggi.js';
import { wood, line, dot, ring } from './draw.js';

const HANJA = {
  K: '楚', A: '士', R: '車', C: '包', N: '馬', E: '象', P: '卒',
  k: '漢', a: '士', r: '車', c: '包', n: '馬', e: '象', p: '兵',
};
const RADIUS = { K: 48, R: 43, C: 43, N: 41, E: 41, A: 33, P: 33 };

const pos = (i, flip) => { const j = flip ? 89 - i : i; return [50 + (j % 9) * 100, 50 + Math.floor(j / 9) * 100]; };

function piece(g, p, x, y, turned) {
  const r = RADIUS[p.toUpperCase()];
  const red = p === p.toLowerCase();
  g.save();
  g.translate(x, y);
  if (turned) g.rotate(Math.PI);
  const path = (rr) => {
    g.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = Math.PI / 8 + (k * Math.PI) / 4;
      g[k ? 'lineTo' : 'moveTo'](rr * Math.cos(a), rr * Math.sin(a));
    }
    g.closePath();
  };
  g.shadowColor = 'rgba(40,20,0,.5)';
  g.shadowBlur = 9;
  g.shadowOffsetY = turned ? -5 : 5;
  path(r);
  const grad = g.createLinearGradient(0, -r, 0, r);
  grad.addColorStop(0, '#fff3d6');
  grad.addColorStop(1, '#ecd2a0');
  g.fillStyle = grad;
  g.fill();
  g.shadowColor = 'transparent';
  const ink = red ? '#b3261e' : '#14603f';
  g.strokeStyle = ink;
  g.lineWidth = 2.5;
  path(r * 0.84);
  g.stroke();
  g.fillStyle = ink;
  g.font = `900 ${Math.round(r * 1.05)}px "Noto Serif CJK KR","Noto Serif KR","Apple SD Gothic Neo","Batang",serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(HANJA[p], 0, r * 0.05);
  g.restore();
}

export const janggiView = {
  dims: () => [900, 1000],
  draw(g, s, ui) {
    wood(g, 900, 1000);
    for (let y = 0; y < 10; y++) line(g, 50, 50 + y * 100, 850, 50 + y * 100);
    for (let x = 0; x < 9; x++) line(g, 50 + x * 100, 50, 50 + x * 100, 950);
    for (const t of [50, 750]) { line(g, 350, t, 550, t + 200); line(g, 550, t, 350, t + 200); }

    if (s.last) for (const i of s.last) { const [x, y] = pos(i, ui.flip); dot(g, x, y, 49, 'rgba(255,230,70,.55)'); }
    if (s.check) { const [x, y] = pos(s.board.indexOf(s.turn === 0 ? 'K' : 'k'), ui.flip); dot(g, x, y, 56, 'rgba(220,40,30,.55)'); }
    if (ui.sel != null) { const [x, y] = pos(ui.sel, ui.flip); dot(g, x, y, 52, 'rgba(40,150,100,.6)'); }
    for (let i = 0; i < 90; i++) {
      const p = s.board[i];
      if (p === '.') continue;
      const [x, y] = pos(i, ui.flip);
      piece(g, p, x, y, ui.facing && janggi.sideOf(p) !== (ui.flip ? 1 : 0));
    }
    if (ui.sel != null) {
      for (const to of janggi.legalMoves(s, ui.sel)) {
        const [x, y] = pos(to, ui.flip);
        if (s.board[to] === '.') dot(g, x, y, 14, 'rgba(15,95,60,.75)');
        else ring(g, x, y, 49, '#c62828', 6);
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
