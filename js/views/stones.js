// 오목·바둑 공용 화면
import * as gomoku from '../rules/gomoku.js';
import * as baduk from '../rules/baduk.js';
import { stone, wood, line, dot, ring } from './draw.js';

function makeView(kind) {
  const size = (s) => (kind === 'gomoku' ? gomoku.SIZE : s.n);
  const geo = (s) => {
    const n = size(s), cell = 1000 / n;
    return { n, cell, px: (i) => cell / 2 + (i % n) * cell, py: (i) => cell / 2 + Math.floor(i / n) * cell };
  };
  const pick = (s, pt) => {
    const { n, cell } = geo(s);
    const x = Math.floor(pt.x / cell), y = Math.floor(pt.y / cell);
    return x >= 0 && y >= 0 && x < n && y < n ? y * n + x : -1;
  };

  return {
    grid: true,
    dims: () => [1000, 1000],
    draw(g, s, ui) {
      const { n, cell, px, py } = geo(s);
      wood(g, 1000, 1000);
      for (let i = 0; i < n; i++) {
        const a = cell / 2, b = 1000 - cell / 2, c = a + i * cell;
        const w = i === 0 || i === n - 1 ? 3 : 1.6;
        line(g, a, c, b, c, w);
        line(g, c, a, c, b, w);
      }
      const stars = kind === 'gomoku' ? [[3, 3], [11, 3], [7, 7], [3, 11], [11, 11]].map(([x, y]) => y * 15 + x) : baduk.starPoints(n);
      for (const p of stars) dot(g, px(p), py(p), cell * 0.1, '#3a2108');

      const dead = new Set(s.dead || []);
      for (let p = 0; p < n * n; p++) {
        if (s.board[p] === '.') continue;
        stone(g, px(p), py(p), cell * 0.47, s.board[p] === 'b', dead.has(p) ? 0.35 : 1);
      }
      if (s.last != null && s.board[s.last] !== '.') dot(g, px(s.last), py(s.last), cell * 0.12, '#e4572e');

      if (kind === 'gomoku') {
        if (s.line) for (const p of s.line) ring(g, px(p), py(p), cell * 0.36, '#e4572e', cell * 0.08);
        if (!s.over && s.rule !== 'free' && ui.canAct) {
          for (let p = 0; p < n * n; p++) {
            if (s.board[p] !== '.' || !gomoku.forbidden(s, p)) continue;
            const r = cell * 0.16, x = px(p), y = py(p);
            g.strokeStyle = '#c62828';
            g.lineWidth = cell * 0.08;
            g.beginPath();
            g.moveTo(x - r, y - r); g.lineTo(x + r, y + r);
            g.moveTo(x + r, y - r); g.lineTo(x - r, y + r);
            g.stroke();
          }
        }
      } else {
        if (s.ko >= 0 && !s.over) { g.strokeStyle = '#c62828'; g.lineWidth = 3; g.strokeRect(px(s.ko) - cell * 0.2, py(s.ko) - cell * 0.2, cell * 0.4, cell * 0.4); }
        if (s.phase === 'score') {
          const { owner } = baduk.score(s);
          for (let p = 0; p < n * n; p++) {
            if (owner[p] == null) continue;
            const q = cell * 0.26;
            g.fillStyle = owner[p] === 0 ? '#17171a' : '#fbfaf6';
            g.fillRect(px(p) - q / 2, py(p) - q / 2, q, q);
          }
        }
      }
      if (ui.sel != null && s.board[ui.sel] === '.' && ui.canAct) {
        stone(g, px(ui.sel), py(ui.sel), cell * 0.47, s.turn === 0, 0.55);
        ring(g, px(ui.sel), py(ui.sel), cell * 0.55, '#e4572e', cell * 0.08);
      }
    },
    up(pt, api) {
      const s = api.state, p = pick(s, pt);
      if (p < 0 || !api.canAct) return;
      if (s.phase === 'score') { if (s.board[p] !== '.') api.submit({ type: 'dead', i: p }); return; }
      if (s.board[p] !== '.') return;
      if (kind === 'gomoku') {
        const why = gomoku.forbidden(s, p);
        if (why) return api.toast(`${why} 금수 자리예요`);
      } else {
        const r = baduk.tryPlace(s, p, s.turn);
        if (typeof r === 'string') return api.toast(r);
      }
      if (api.ui.confirm && api.ui.sel !== p) { api.ui.sel = p; return api.refresh(); }
      api.submit({ type: 'place', i: p });
    },
  };
}

export const gomokuView = makeView('gomoku');
export const badukView = makeView('baduk');
