import { clone, finish } from './common.js';

export const BOARD = 1000;
export const R = 31;
export const MAXV = 2400;
const FRICTION = 1500; // 감속 (단위/초²)
const BOUNCE = 0.94;
export const DT = 1 / 240;

export const meta = {
  id: 'alkkagi',
  name: '알까기',
  sides: ['흑', '백'],
  undo: false,
  options: [
    { key: 'count', label: '알 개수', choices: [['5', '5개'], ['7', '7개'], ['10', '10개']] },
    { key: 'again', label: '떨어뜨리면', choices: [['0', '차례 넘김'], ['1', '한 번 더']] },
  ],
};

export function create(opts = {}) {
  const count = [5, 7, 10].includes(+opts.count) ? +opts.count : 5;
  const pieces = [];
  for (const side of [0, 1]) {
    for (let i = 0; i < count; i++) {
      let x = (BOARD * (i + 1)) / (count + 1);
      if (side === 1) x = BOARD - x;
      pieces.push({ x, y: side === 0 ? 840 : 160, side, alive: true });
    }
  }
  return { game: 'alkkagi', pieces, turn: 0, again: opts.again === '1' || opts.again === true, shots: 0, last: null, over: null };
}

/**
 * 결정론적 물리 시뮬레이션. 사칙연산과 sqrt 만 써서 어느 기기에서나 같은 결과가 나온다.
 */
export function createSim(pieces, shot) {
  const balls = pieces.map((p) => ({ ...p, vx: 0, vy: 0 }));
  balls[shot.i].vx = shot.vx;
  balls[shot.i].vy = shot.vy;
  let steps = 0;
  const events = [];
  return {
    balls,
    events,
    step() {
      steps++;
      let moving = false;
      for (const b of balls) {
        if (!b.alive) continue;
        const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        if (!v) continue;
        b.x += b.vx * DT;
        b.y += b.vy * DT;
        const k = Math.max(0, v - FRICTION * DT) / v;
        b.vx *= k;
        b.vy *= k;
      }
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        if (!a.alive) continue;
        for (let j = i + 1; j < balls.length; j++) {
          const c = balls[j];
          if (!c.alive) continue;
          const dx = c.x - a.x, dy = c.y - a.y, d2 = dx * dx + dy * dy;
          if (d2 >= 4 * R * R || !d2) continue;
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
          const push = (2 * R - d) / 2;
          a.x -= nx * push; a.y -= ny * push;
          c.x += nx * push; c.y += ny * push;
          const rel = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
          if (rel <= 0) continue;
          const imp = (rel * (1 + BOUNCE)) / 2;
          a.vx -= imp * nx; a.vy -= imp * ny;
          c.vx += imp * nx; c.vy += imp * ny;
          events.push({ type: 'hit', power: rel });
        }
      }
      for (const b of balls) {
        if (!b.alive) continue;
        if (b.x < 0 || b.y < 0 || b.x > BOARD || b.y > BOARD) {
          b.alive = false;
          events.push({ type: 'fall', x: b.x, y: b.y, vx: b.vx, vy: b.vy, side: b.side });
          b.vx = b.vy = 0;
        } else if (b.vx || b.vy) moving = true;
      }
      return moving && steps < 240 * 20;
    },
  };
}

export function apply(state, move, side) {
  if (state.over || move.type !== 'shot' || side !== state.turn) return null;
  const { i, vx, vy } = move;
  const p = state.pieces[i];
  if (!p || !p.alive || p.side !== side || !Number.isFinite(vx) || !Number.isFinite(vy)) return null;
  const speed = Math.sqrt(vx * vx + vy * vy);
  if (speed > MAXV * 1.001 || speed < 1) return null;
  const sim = createSim(state.pieces, move);
  while (sim.step());
  const s = clone(state);
  s.pieces = sim.balls.map(({ x, y, side: sd, alive }) => ({ x, y, side: sd, alive }));
  s.shots += 1;
  s.last = { i, vx, vy };
  const left = (sd) => s.pieces.filter((q) => q.side === sd && q.alive).length;
  const fell = (sd) => state.pieces.filter((q) => q.side === sd && q.alive).length - left(sd);
  s.turn = s.again && fell(1 - side) > 0 && fell(side) === 0 ? side : 1 - side;
  if (!left(0) && !left(1)) return finish(s, null, '모든 알이 떨어짐');
  if (!left(0)) return finish(s, 1, '상대 알을 모두 떨어뜨림');
  if (!left(1)) return finish(s, 0, '상대 알을 모두 떨어뜨림');
  return s;
}
