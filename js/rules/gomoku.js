import { clone, finish } from './common.js';

export const SIZE = 15;
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
const inside = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;

export const meta = {
  id: 'gomoku',
  name: '오목',
  sides: ['흑', '백'],
  undo: true,
  options: [{
    key: 'rule', label: '규칙', choices: [
      ['renju', '렌주룰 (흑만 3·3, 4·4, 장목 금지)'],
      ['sam', '3·3 금지 (흑·백 모두)'],
      ['free', '자유룰 (제한 없음)'],
    ],
  }],
};

export function create(opts = {}) {
  return { game: 'gomoku', rule: opts.rule || 'renju', board: Array(SIZE * SIZE).fill('.'), turn: 0, last: null, line: null, over: null };
}

/** (x,y)를 지나는 한 방향의 같은 색 연속 돌 목록 */
function run(b, x, y, dx, dy, c) {
  const cells = [y * SIZE + x];
  for (const s of [1, -1]) {
    let px = x + dx * s, py = y + dy * s;
    while (inside(px, py) && b[py * SIZE + px] === c) {
      cells.push(py * SIZE + px);
      px += dx * s; py += dy * s;
    }
  }
  return cells;
}

/** p를 포함한 '4'의 개수 (한 방향) — 한 수 더 두면 정확히 5가 되는 돌 묶음 */
function countFours(b, p, dx, dy, c) {
  const x = p % SIZE, y = (p / SIZE) | 0;
  const sets = new Set();
  for (let k = -4; k <= 4; k++) {
    const qx = x + dx * k, qy = y + dy * k, q = qy * SIZE + qx;
    if (!k || !inside(qx, qy) || b[q] !== '.') continue;
    b[q] = c;
    const r = run(b, qx, qy, dx, dy, c);
    b[q] = '.';
    if (r.length === 5 && r.includes(p)) sets.add(r.filter((v) => v !== q).sort((a, z) => a - z).join());
  }
  return sets.size;
}

/** p를 포함한 '열린 3'인지 — 한 수 더 두면 양쪽이 모두 5가 될 수 있는 열린 4 */
function isOpenThree(b, p, dx, dy, c, rule, depth) {
  const x = p % SIZE, y = (p / SIZE) | 0;
  for (let k = -4; k <= 4; k++) {
    const qx = x + dx * k, qy = y + dy * k, q = qy * SIZE + qx;
    if (!k || !inside(qx, qy) || b[q] !== '.') continue;
    b[q] = c;
    const r = run(b, qx, qy, dx, dy, c);
    let ok = false;
    if (r.length === 4 && r.includes(p)) {
      const t = r.map((v) => (v % SIZE - qx) * dx + (((v / SIZE) | 0) - qy) * dy);
      // dx*dx+dy*dy 로 나눠 실제 칸 수로 환산
      const unit = dx * dx + dy * dy;
      const lo = Math.min(...t) / unit, hi = Math.max(...t) / unit;
      ok = [[lo - 1, lo - 2], [hi + 1, hi + 2]].every(([e, beyond]) => {
        const ex = qx + dx * e, ey = qy + dy * e, bx = qx + dx * beyond, by = qy + dy * beyond;
        return inside(ex, ey) && b[ey * SIZE + ex] === '.' && !(inside(bx, by) && b[by * SIZE + bx] === c);
      });
      // 그 자리가 다시 금수라면 3이 아니다
      if (ok && depth < 4 && forbiddenPlaced(b, q, c, rule, depth + 1)) ok = false;
    }
    b[q] = '.';
    if (ok) return true;
  }
  return false;
}

/** 이미 b[p]=c 로 놓인 상태에서 금수인지 */
function forbiddenPlaced(b, p, c, rule, depth) {
  const x = p % SIZE, y = (p / SIZE) | 0;
  const lens = DIRS.map(([dx, dy]) => run(b, x, y, dx, dy, c).length);
  const renju = rule === 'renju';
  if (lens.some((n) => (renju ? n === 5 : n >= 5))) return null; // 5목이 우선
  if (renju) {
    if (lens.some((n) => n > 5)) return '장목';
    let fours = 0;
    for (const [dx, dy] of DIRS) fours += countFours(b, p, dx, dy, c);
    if (fours >= 2) return '4·4';
  }
  let threes = 0;
  for (const [dx, dy] of DIRS) if (isOpenThree(b, p, dx, dy, c, rule, depth)) threes++;
  return threes >= 2 ? '3·3' : null;
}

export function forbidden(state, p, side = state.turn) {
  const { rule } = state;
  if (rule === 'free' || (rule === 'renju' && side !== 0) || state.board[p] !== '.') return null;
  const c = side === 0 ? 'b' : 'w';
  state.board[p] = c;
  const r = forbiddenPlaced(state.board, p, c, rule, 0);
  state.board[p] = '.';
  return r;
}

export function apply(state, move, side) {
  if (state.over || move.type !== 'place' || side !== state.turn) return null;
  const p = move.i;
  if (!Number.isInteger(p) || state.board[p] !== '.') return null;
  if (forbidden(state, p)) return null;
  const s = clone(state);
  const c = side === 0 ? 'b' : 'w';
  s.board[p] = c;
  s.last = p;
  s.turn = 1 - side;
  const x = p % SIZE, y = (p / SIZE) | 0;
  const exact = s.rule === 'renju' && side === 0;
  for (const [dx, dy] of DIRS) {
    const r = run(s.board, x, y, dx, dy, c);
    if (exact ? r.length === 5 : r.length >= 5) {
      s.line = r;
      return finish(s, side, '5목');
    }
  }
  if (!s.board.includes('.')) finish(s, null, '판이 가득 참');
  return s;
}
