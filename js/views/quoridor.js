import * as q from '../rules/quoridor.js';
import { wood, dot, ring, glow, stone, cached, grain, rotateCtx, unrotate, kindOf } from './draw.js';
import { fxAt, ease, burst } from '../fx.js';

// 판 좌표: 칸 88, 홈 16 — 가장자리 40
const M = 40, C = 88, G = 16, P = C + G, SIZE = 1000;
const cx = (c) => M + (c % 9) * P + C / 2;
const cy = (c) => M + ((c / 9) | 0) * P + C / 2;
const wx = (ix) => M + ix * P - G / 2; // 벽 교차점
const COLORS = { black: '#26262b', white: '#f2eee2', red: '#d9382c', blue: '#3b6bdc' };

const pend = (ui) => (ui.pend ||= { mode: 'move', wall: null, hover: null });
const colorName = (s, seat) => s.cols[seat];

/** 누른 자리에서 가장 가까운 벽 자리 */
function slotAt(pt) {
  const fx = (pt.x - M + G / 2) / P, fy = (pt.y - M + G / 2) / P;
  const ix = Math.max(1, Math.min(8, Math.round(fx))), iy = Math.max(1, Math.min(8, Math.round(fy)));
  return { ix, iy, dir: Math.abs(fx - ix) > Math.abs(fy - iy) ? 'h' : 'v' };
}

function cellAt(pt) {
  const x = Math.floor((pt.x - M + G / 2) / P), y = Math.floor((pt.y - M + G / 2) / P);
  return x >= 0 && y >= 0 && x < 9 && y < 9 ? y * 9 + x : -1;
}

/** 벽 하나 (교차점 중심) */
function drawWall(g, ix, iy, dir, { alpha = 1, color = null, lift = 0 } = {}) {
  const x = wx(ix), y = wx(iy), len = 2 * C + G, t = G * 0.92;
  g.save();
  g.translate(x, y - lift);
  if (dir === 'v') g.rotate(Math.PI / 2);
  g.globalAlpha = alpha;
  g.shadowColor = 'rgba(30,12,0,.55)';
  g.shadowBlur = 8;
  g.shadowOffsetY = 3 + lift * 0.3;
  const body = g.createLinearGradient(0, -t / 2, 0, t / 2);
  if (color) { body.addColorStop(0, color); body.addColorStop(1, color); }
  else { body.addColorStop(0, '#9a6a35'); body.addColorStop(0.45, '#6e4521'); body.addColorStop(1, '#4a2c12'); }
  g.fillStyle = body;
  g.beginPath();
  g.roundRect(-len / 2, -t / 2, len, t, t / 2);
  g.fill();
  g.shadowColor = 'transparent';
  if (!color) {
    g.fillStyle = 'rgba(255,225,170,.35)';
    g.fillRect(-len / 2 + t / 2, -t / 2 + 1.5, len - t, 2);
  }
  g.restore();
}

function boardImage() {
  return cached('quoridor:board', SIZE * 1.25, SIZE * 1.25, (g) => {
    g.scale(1.25, 1.25);
    wood(g, SIZE, SIZE);
    // 홈이 파인 판: 칸마다 살짝 눌린 사각형
    for (let c = 0; c < 81; c++) {
      const x = M + (c % 9) * P, y = M + ((c / 9) | 0) * P;
      const grad = g.createLinearGradient(x, y, x + C, y + C);
      grad.addColorStop(0, '#b98a4c');
      grad.addColorStop(1, '#c99b5b');
      g.fillStyle = grad;
      g.beginPath();
      g.roundRect(x, y, C, C, 10);
      g.fill();
      g.strokeStyle = 'rgba(60,30,5,.5)';
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(x + 8, y + C); g.lineTo(x + C - 8, y + C); g.lineTo(x + C, y + C - 8);
      g.stroke();
      g.strokeStyle = 'rgba(255,238,200,.3)';
      g.beginPath();
      g.moveTo(x + 8, y); g.lineTo(x + C - 8, y);
      g.stroke();
    }
  });
}

/** 사람마다 닿아야 하는 변을 색으로 */
function goals(g, s) {
  const bar = (seat, rect) => {
    g.fillStyle = COLORS[colorName(s, seat)];
    g.globalAlpha = 0.9;
    g.beginPath();
    g.roundRect(...rect, 6);
    g.fill();
    g.strokeStyle = 'rgba(40,20,0,.6)';
    g.lineWidth = 2;
    g.stroke();
    g.globalAlpha = 1;
  };
  const span = 9 * P - G, edge = [M - 24, 8, 0];
  for (let seat = 0; seat < s.players; seat++) {
    const side = s.players === 2 ? (seat === 0 ? 'top' : 'bottom') : ['top', 'right', 'bottom', 'left'][seat];
    if (side === 'top') bar(seat, [M, 12, span, 12]);
    else if (side === 'bottom') bar(seat, [M, SIZE - 24, span, 12]);
    else if (side === 'left') bar(seat, [12, M, 12, span]);
    else bar(seat, [SIZE - 24, M, 12, span]);
  }
}

export const quoridorView = {
  rotates: true,
  twoTap: true,
  dims: () => [SIZE, SIZE],
  busy: '',

  draw(g, s, ui) {
    g.save();
    rotateCtx(g, SIZE, ui.rot || 0);
    g.drawImage(boardImage(), 0, 0, SIZE, SIZE);
    goals(g, s);
    const fx = ui.fx, p = ui.canAct && !s.over ? pend(ui) : null;
    const move = fx?.moves?.[0];

    // 마지막 수 표시
    if (s.last?.type === 'move') {
      const a = s.last.from, b = s.last.to;
      glow(g, cx(a), cy(a), 46, '255,224,60', 0.55);
      glow(g, cx(b), cy(b), 56, '255,224,60', 0.75);
    }

    // 놓인 벽
    const dropping = fx?.wall;
    for (let iy = 1; iy <= 8; iy++) {
      for (let ix = 1; ix <= 8; ix++) {
        for (const dir of ['h', 'v']) {
          if (!(dir === 'h' ? s.hw : s.vw)[q.slot(ix, iy)]) continue;
          const drop = dropping && dropping.ix === ix && dropping.iy === iy && dropping.dir === dir;
          const t = drop ? ease(fxAt(fx, 0, 260)) : 1;
          drawWall(g, ix, iy, dir, { alpha: 0.25 + 0.75 * t, lift: (1 - t) * 40 });
          if (s.last?.type === 'wall' && s.last.ix === ix && s.last.iy === iy && s.last.dir === dir) {
            g.save();
            g.strokeStyle = 'rgba(255,226,80,.9)';
            g.lineWidth = 3;
            g.shadowColor = '#ffd54a';
            g.shadowBlur = 10;
            const len = 2 * C + G, th = G * 0.92;
            g.translate(wx(ix), wx(iy));
            if (dir === 'v') g.rotate(Math.PI / 2);
            g.beginPath(); g.roundRect(-len / 2 - 3, -th / 2 - 3, len + 6, th + 6, th); g.stroke();
            g.restore();
          }
        }
      }
    }

    // 놓으려는 벽 미리 보기
    const want = p && p.mode === 'wall' ? (p.wall || p.hover) : null;
    if (want) {
      const err = q.wallError(s, want.ix, want.iy, want.dir);
      drawWall(g, want.ix, want.iy, want.dir, { alpha: 0.85, color: err ? '#d6402f' : '#3fbf7f' });
    }

    // 말
    s.pawns.forEach((cell, seat) => {
      let x = cx(cell), y = cy(cell);
      if (move && move.seat === seat) {
        const t = ease(fxAt(fx, 0, 240));
        x = cx(move.from) + (cx(move.to) - cx(move.from)) * t;
        y = cy(move.from) + (cy(move.to) - cy(move.from)) * t - Math.sin(Math.PI * t) * 16;
      }
      const turn = !s.over && s.turn === seat;
      if (turn) glow(g, x, y, 62, '255,214,90', 0.7);
      stone(g, x, y, 33, kindOf(colorName(s, seat)), 1, seat * 3);
      // 말머리 장식
      ring(g, x, y, 17, 'rgba(255,255,255,.35)', 2.5);
      if (s.over?.winners?.includes(seat)) ring(g, x, y, 42, '#ffd54a', 5);
    });

    // 갈 수 있는 칸
    if (p && p.mode === 'move') {
      for (const to of q.legalMoves(s, s.turn)) {
        dot(g, cx(to), cy(to), 17, 'rgba(46,160,100,.85)');
        ring(g, cx(to), cy(to), 17, 'rgba(235,255,240,.7)', 3);
      }
    }
    if (fx?.moves?.[0]) burst(g, cx(fx.moves[0].to), cy(fx.moves[0].to), fxAt(fx, 200, 480), 40, '255,238,190', 8);
    g.restore();
  },

  hover(pt, api) {
    const s = api.state, p = pend(api.ui);
    if (!api.canAct || p.mode !== 'wall' || p.wall) return;
    p.hover = slotAt(unrotate(pt, SIZE, api.ui.rot || 0));
    api.redraw();
  },

  up(pt, api) {
    const s = api.state, ui = api.ui, p = pend(ui);
    if (!api.canAct) return;
    const w = unrotate(pt, SIZE, ui.rot || 0);
    if (p.mode === 'move') {
      const to = cellAt(w);
      if (to >= 0 && q.legalMoves(s, s.turn).includes(to)) api.submit({ type: 'move', to });
      return;
    }
    const spot = slotAt(w), err = q.wallError(s, spot.ix, spot.iy, spot.dir);
    if (err) { p.wall = null; p.hover = spot; api.toast(err); return api.redraw(); }
    const same = p.wall && p.wall.ix === spot.ix && p.wall.iy === spot.iy && p.wall.dir === spot.dir;
    if (!ui.confirm || same) return api.submit({ type: 'wall', ...spot });
    p.wall = spot;
    api.refresh();
  },

  controls(s, ui, api, can) {
    if (s.over) return [];
    const p = pend(ui), list = [];
    list.push(['말 이동', () => { p.mode = 'move'; p.wall = null; api.refresh(); }, true, p.mode === 'move' ? 'primary' : '']);
    list.push(['벽 놓기', () => { p.mode = 'wall'; api.refresh(); }, can && s.walls[s.turn] > 0, p.mode === 'wall' ? 'primary' : '']);
    if (p.mode === 'wall' && p.wall && can && !q.wallError(s, p.wall.ix, p.wall.iy, p.wall.dir)) {
      list.push(['여기에 벽 놓기', () => api.submit({ type: 'wall', ...p.wall }), true, 'primary']);
    }
    return list;
  },

  hint(s, ui) {
    const p = pend(ui);
    if (p.mode === 'wall') return p.wall ? '한 번 더 누르면 놓아요' : '벽을 놓을 홈을 누르세요';
    return '초록 점으로 말을 옮기거나 벽 놓기를 고르세요';
  },
};
