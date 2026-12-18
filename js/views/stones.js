// 오목·바둑 공용 화면
import * as gomoku from '../rules/gomoku.js';
import * as baduk from '../rules/baduk.js';
import * as gomokuN from '../rules/gomokuN.js';
import { stone, wood, line, dot, ring, glow, winLine, kindOf } from './draw.js';
import { fxAt, burst } from '../fx.js';

function makeView(kind) {
  const size = (s) => (kind === 'gomoku' ? gomoku.SIZE : kind === 'gomokuN' ? gomokuN.SIZE : s.n);
  // 칸의 글자 → 돌 그림 (흑·백·적·청)
  const color = (s, c) => kindOf(c);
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
        const w = i === 0 || i === n - 1 ? 3.2 : 1.6;
        line(g, a, c, b, c, w);
        line(g, c, a, c, b, w);
      }
      const stars = kind === 'gomoku' ? [[3, 3], [11, 3], [7, 7], [3, 11], [11, 11]].map(([x, y]) => y * 15 + x) : baduk.starPoints(n);
      for (const p of stars) dot(g, px(p), py(p), cell * 0.11, '#301b06');

      const fx = ui.fx;
      const dead = new Set(s.dead || []);
      const radius = cell * 0.47;
      for (let p = 0; p < n * n; p++) {
        if (s.board[p] === '.') continue;
        if (fx?.placed === p) {
          // 위에서 떨어져 ‘탁’ 앉는 연출
          const t = fxAt(fx, 0, 150);
          stone(g, px(p), py(p) - (1 - t * t) * cell * 0.3, radius * (1 + (1 - t * t) * 0.28), color(s, s.board[p]), 0.35 + 0.65 * t, p * 7);
          const r = fxAt(fx, 140, 440);
          if (r > 0 && r < 1) ring(g, px(p), py(p), cell * (0.48 + r * 0.45), `rgba(255,246,214,${0.75 * (1 - r)})`, cell * 0.07 * (1 - r));
          continue;
        }
        stone(g, px(p), py(p), radius, color(s, s.board[p]), dead.has(p) ? 0.35 : 1, p * 7);
      }
      if (fx) {
        const t = fxAt(fx, 140, 500);
        for (const { i, piece } of fx.removed) {
          if (s.board[i] !== '.') continue;
          stone(g, px(i), py(i) - t * cell * 0.35, radius * (1 - t * 0.45), color(s, piece), 1 - t, i * 7);
          burst(g, px(i), py(i), t, cell * 0.6);
        }
      }
      if (s.last != null && s.board[s.last] !== '.') {
        const x = px(s.last), y = py(s.last);
        dot(g, x, y, cell * 0.13, '#ff6a3d');
        ring(g, x, y, cell * 0.13, s.board[s.last] === 'w' ? 'rgba(90,30,10,.7)' : 'rgba(255,255,255,.85)', cell * 0.035);
      }

      if (kind === 'gomoku' || kind === 'gomokuN') {
        if (s.line) {
          const sorted = [...s.line].sort((a, b) => a - b), first = sorted[0], end = sorted[sorted.length - 1];
          winLine(g, px(first), py(first), px(end), py(end), cell * 0.17, fx?.win ? fxAt(fx, 180, 700) : 1);
        }
        if (kind === 'gomoku' && !s.over && s.rule !== 'free' && ui.canAct) {
          for (let p = 0; p < n * n; p++) {
            if (s.board[p] !== '.' || !gomoku.forbidden(s, p)) continue;
            const r = cell * 0.16, x = px(p), y = py(p);
            g.strokeStyle = 'rgba(190,30,30,.85)';
            g.lineCap = 'round';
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
            const q = cell * 0.28;
            g.fillStyle = owner[p] === 0 ? '#17171a' : '#fbfaf6';
            g.strokeStyle = owner[p] === 0 ? 'rgba(255,255,255,.5)' : 'rgba(60,30,5,.6)';
            g.lineWidth = cell * 0.035;
            g.beginPath();
            g.roundRect(px(p) - q / 2, py(p) - q / 2, q, q, q * 0.22);
            g.fill();
            g.stroke();
          }
        }
      }
      if (ui.sel != null && s.board[ui.sel] === '.' && ui.canAct) {
        glow(g, px(ui.sel), py(ui.sel), cell * 0.95, '255,120,60', 0.5);
        stone(g, px(ui.sel), py(ui.sel), radius, kind === 'gomokuN' ? color(s, s.cols[s.turn]) : s.turn === 0, 0.6, ui.sel * 7);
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
      } else if (kind === 'baduk') {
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
export const gomokuNView = makeView('gomokuN');
