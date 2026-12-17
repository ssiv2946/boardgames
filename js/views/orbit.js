import { RINGS, before, rotate, adjacent } from '../rules/orbit.js';
import { stone, dot, ring, glow, winLine } from './draw.js';

const CELL = 220, ORIGIN = 170, R = 78, BUTTON = 68;
const center = (i) => [ORIGIN + (i % 4) * CELL, ORIGIN + (i >> 2) * CELL];
const NEXT = [];
for (const r of RINGS) r.forEach((from, k) => { NEXT[from] = r[(k + 1) % r.length]; });

const pick = (pt) => {
  for (let i = 0; i < 16; i++) {
    const [x, y] = center(i);
    if ((pt.x - x) ** 2 + (pt.y - y) ** 2 <= (CELL / 2) ** 2) return i;
  }
  return -1;
};
const onButton = (pt) => (pt.x - 500) ** 2 + (pt.y - 500) ** 2 <= (BUTTON + 6) ** 2;

export const pending = (ui) => (ui.pend ||= { from: null, to: null, place: null });

/** 아직 돌리기 전, 지금까지 고른 것을 반영한 판 */
function preview(s, ui) {
  const board = s.board.slice();
  const p = ui.pend;
  if (!p || !ui.canAct) return board;
  if (p.to != null) { board[p.to] = board[p.from]; board[p.from] = '.'; }
  if (p.place != null) board[p.place] = s.turn === 0 ? 'b' : 'w';
  return board;
}

function background(g) {
  const grad = g.createRadialGradient(500, 380, 60, 500, 500, 720);
  grad.addColorStop(0, '#2b3566');
  grad.addColorStop(1, '#141a38');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1000, 1000);
  // 궤도와 도는 방향 화살표
  g.lineJoin = 'round';
  for (const [a, b, color] of [[ORIGIN, ORIGIN + 3 * CELL, '#e6b566'], [ORIGIN + CELL, ORIGIN + 2 * CELL, '#6fd3c7']]) {
    g.strokeStyle = color;
    g.globalAlpha = 0.45;
    g.lineWidth = 16;
    g.beginPath();
    g.roundRect(a, a, b - a, b - a, 56);
    g.stroke();
    g.globalAlpha = 0.95;
  }
  RINGS.forEach((r, n) => {
    g.fillStyle = n ? '#6fd3c7' : '#e6b566';
    r.forEach((from, k) => {
      const [x1, y1] = center(from), [x2, y2] = center(r[(k + 1) % r.length]);
      g.save();
      g.translate((x1 + x2) / 2, (y1 + y2) / 2);
      g.rotate(Math.atan2(y2 - y1, x2 - x1));
      g.beginPath();
      g.moveTo(17, 0); g.lineTo(-11, -18); g.lineTo(-11, 18);
      g.fill();
      g.restore();
    });
  });
  g.globalAlpha = 1;
  for (let i = 0; i < 16; i++) {
    const [x, y] = center(i);
    // 오목하게 파인 구슬 자리
    const pit = g.createLinearGradient(0, y - R, 0, y + R);
    pit.addColorStop(0, '#05071a');
    pit.addColorStop(1, '#1a2148');
    dot(g, x, y, R + 7, pit);
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(0,0,0,.5)';
    g.beginPath(); g.arc(x, y, R + 7, Math.PI, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(190,205,255,.3)';
    g.beginPath(); g.arc(x, y, R + 7, 0, Math.PI); g.stroke();
  }
}

function button(g, active, angle = 0) {
  if (active) glow(g, 500, 500, BUTTON * 1.75, '255,110,60', 0.6);
  const cap = g.createLinearGradient(0, 500 - BUTTON, 0, 500 + BUTTON);
  cap.addColorStop(0, active ? '#ff7d52' : '#3f4a7c');
  cap.addColorStop(1, active ? '#c23d18' : '#262e53');
  dot(g, 500, 500, BUTTON, cap);
  ring(g, 500, 500, BUTTON, active ? '#ffd9c9' : 'rgba(255,255,255,.2)', 5);
  g.save();
  g.translate(500, 500);
  g.rotate(angle);
  g.strokeStyle = g.fillStyle = active ? '#fff' : 'rgba(255,255,255,.4)';
  g.lineWidth = 10;
  g.beginPath();
  g.arc(0, 0, 32, -0.2, 4.6);
  g.stroke();
  // 반시계 화살촉
  g.beginPath();
  g.moveTo(52, -2); g.lineTo(12, -2); g.lineTo(32, -32);
  g.fill();
  g.restore();
}

const marble = (g, x, y, c, scale = 1) => stone(g, x, y, R * scale, c === 'b', 1, 1);
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

function drawAnim(g, a) {
  background(g);
  button(g, a.spinning, a.spinning ? -a.t * Math.PI : 0);
  a.board.forEach((c, i) => {
    if (c === '.') return;
    let [x, y] = center(i), scale = 1;
    const move = a.moving?.[i];
    if (move != null) {
      const [x2, y2] = center(move), k = ease(a.t);
      x += (x2 - x) * k;
      y += (y2 - y) * k;
    }
    if (a.pop === i) scale = 1 + (1 - ease(a.t)) * 0.45;
    marble(g, x, y, c, scale);
  });
}

export const orbitView = {
  dims: () => [1000, 1000],
  busy: '궤도가 도는 중…',
  animates: (move) => move.type === 'turn',

  draw(g, s, ui) {
    if (ui.anim) return drawAnim(g, ui.anim);
    background(g);
    const p = ui.canAct && !s.over ? ui.pend : null;
    button(g, p?.place != null);
    const board = preview(s, ui);
    board.forEach((c, i) => {
      if (c === '.') return;
      const [x, y] = center(i);
      marble(g, x, y, c);
    });
    const mark = (i, color, width = 8) => { const [x, y] = center(i); ring(g, x, y, R + 12, color, width); };
    if (s.over) {
      for (const cells of s.lines) {
        for (const i of cells) mark(i, '#ffd54a', 10);
        winLine(g, ...center(cells[0]), ...center(cells[3]), 30);
      }
    }
    if (p?.place != null) mark(p.place, '#e4572e', 10);
    if (p?.to != null) mark(p.to, '#6fd3c7', 10);
    if (p && ui.sel != null) {
      mark(ui.sel, '#6fd3c7', 12);
      for (let i = 0; i < 16; i++) {
        if (board[i] !== '.' || !adjacent(ui.sel, i)) continue;
        const [x, y] = center(i);
        dot(g, x, y, 22, '#6fd3c7');
      }
    }
  },

  up(pt, api) {
    const s = api.state, ui = api.ui;
    if (!api.canAct) return;
    const p = pending(ui);
    if (onButton(pt)) {
      if (p.place == null) return api.toast('먼저 내 구슬을 놓아 주세요');
      return api.submit({ type: 'turn', from: p.from, to: p.to, place: p.place });
    }
    const i = pick(pt);
    if (i < 0) return;
    const you = s.turn === 0 ? 'w' : 'b';
    const board = preview(s, { ...ui, canAct: true });
    if (i === p.place) p.place = null;
    else if (i === p.to) { p.from = p.to = null; }
    else if (board[i] === you && p.to == null) ui.sel = ui.sel === i ? null : i;
    else if (board[i] === '.') {
      if (ui.sel != null && adjacent(ui.sel, i)) { p.from = ui.sel; p.to = i; }
      else p.place = i;
      ui.sel = null;
    }
    api.refresh();
  },

  controls(s, ui, api, can) {
    const p = ui.pend;
    if (s.over || !can) return [];
    const chosen = p && (p.place != null || p.to != null);
    return [
      ['궤도 돌리기', () => api.submit({ type: 'turn', from: p.from, to: p.to, place: p.place }), p?.place != null, 'primary'],
      ...(chosen ? [['다시 고르기', () => { ui.pend = null; ui.sel = null; api.refresh(); }, true]] : []),
    ];
  },

  hint(s, ui) {
    if (ui.sel != null) return '옮길 옆 칸을 누르세요';
    if (ui.pend?.place != null) return '가운데 버튼으로 궤도를 돌리세요';
    const canPush = s.board.includes(s.turn === 0 ? 'w' : 'b') && ui.pend?.to == null;
    return canPush ? '상대 구슬을 옮기거나(선택) 내 구슬을 놓으세요' : '빈칸에 내 구슬을 놓으세요';
  },

  /** 옮기기 → 놓기 → 돌리기 순서로 보여준다 */
  animate(prev, move, ui, { redraw, sound, done, result }) {
    const steps = [];
    let board = prev.board.slice();
    if (move.to != null) steps.push({ ms: 320, board: board.slice(), moving: { [move.from]: move.to } });
    board = before(prev, move);
    steps.push({ ms: 260, board: board.slice(), pop: move.place, sound: 'place' });
    for (let k = 0; k < result.spins; k++) {
      steps.push({ ms: 480, board: board.slice(), moving: NEXT, spinning: true, sound: 'spin' });
      board = rotate(board);
    }
    const run = { board: [], t: 0 };
    ui.anim = run;
    let index = -1, start = 0;
    const frame = (now) => {
      if (ui.anim !== run) return;
      if (index < 0 || now - start >= steps[index].ms) {
        index += 1;
        if (index >= steps.length || document.hidden) { ui.anim = null; return done(); }
        start = now;
        const st = steps[index];
        Object.assign(run, { board: st.board, moving: st.moving, pop: st.pop, spinning: !!st.spinning, t: 0 });
        if (st.sound) sound(st.sound, 600);
      }
      run.t = Math.min(1, (now - start) / steps[index].ms);
      redraw();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  },
};
