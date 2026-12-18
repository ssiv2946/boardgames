import { clone, finish } from './common.js';

// 쿼리도: 말을 한 칸 옮기거나 벽을 하나 놓는다. 먼저 반대편 줄에 닿으면 승리.
export const SIZE = 9;
const NAMES = ['흑', '백', '적', '청'];
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export const meta = {
  id: 'quoridor',
  name: '쿼리도',
  sides: NAMES,
  undo: true,
  seats: (o) => (+o.players === 4 ? 4 : 2),
  seatName: (s, i) => NAMES[i],
  options: [{ key: 'players', label: '인원', choices: [['2', '2명'], ['4', '4명 (각자 개인전)']] }],
};

const START2 = [[4, 8], [4, 0]];
const START4 = [[4, 8], [0, 4], [4, 0], [8, 4]];

export function create(opts = {}) {
  const players = +opts.players === 4 ? 4 : 2;
  return {
    game: 'quoridor', players, cols: ['black', 'white', 'red', 'blue'].slice(0, players),
    pawns: (players === 4 ? START4 : START2).map(([x, y]) => y * SIZE + x),
    walls: Array(players).fill(players === 4 ? 5 : 10),
    hw: Array(64).fill(0), vw: Array(64).fill(0), // 가로벽·세로벽 (교차점 번호)
    turn: 0, last: null, over: null,
  };
}

/** 사람마다 닿아야 하는 변 */
export function reached(cell, seat, players) {
  const x = cell % SIZE, y = (cell / SIZE) | 0;
  if (players === 2) return seat === 0 ? y === 0 : y === 8;
  return [y === 0, x === 8, y === 8, x === 0][seat];
}

/** 벽 자리: 교차점 (ix, iy) 둘 다 1~8 */
export const slot = (ix, iy) => (iy - 1) * 8 + (ix - 1);

/** 이웃한 두 칸 사이가 벽으로 막혀 있는가 */
export function blocked(hw, vw, a, b) {
  const ax = a % SIZE, ay = (a / SIZE) | 0, bx = b % SIZE, by = (b / SIZE) | 0;
  if (ay === by) {
    const ix = Math.max(ax, bx);
    return !!((ay >= 1 && vw[slot(ix, ay)]) || (ay + 1 <= 8 && vw[slot(ix, ay + 1)]));
  }
  const iy = Math.max(ay, by);
  return !!((ax >= 1 && hw[slot(ax, iy)]) || (ax + 1 <= 8 && hw[slot(ax + 1, iy)]));
}

export function legalMoves(s, seat) {
  const from = s.pawns[seat], x = from % SIZE, y = (from / SIZE) | 0;
  const inside = (cx, cy) => cx >= 0 && cy >= 0 && cx < SIZE && cy < SIZE;
  const taken = (c) => s.pawns.includes(c);
  const out = new Set();
  for (const [dx, dy] of DIRS) {
    const nx = x + dx, ny = y + dy;
    if (!inside(nx, ny)) continue;
    const n = ny * SIZE + nx;
    if (blocked(s.hw, s.vw, from, n)) continue;
    if (!taken(n)) { out.add(n); continue; }
    const jx = nx + dx, jy = ny + dy, j = jy * SIZE + jx;
    if (inside(jx, jy) && !blocked(s.hw, s.vw, n, j) && !taken(j)) { out.add(j); continue; }
    // 앞이 막혔으면 옆칸으로 비스듬히
    for (const [px, py] of dx ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]]) {
      const mx = nx + px, my = ny + py, m = my * SIZE + mx;
      if (inside(mx, my) && !blocked(s.hw, s.vw, n, m) && !taken(m)) out.add(m);
    }
  }
  return [...out];
}

/** 말이 벽만 피해서 목표 변까지 갈 수 있는가 (다른 말은 무시) */
function hasPath(s, seat) {
  const seen = new Set([s.pawns[seat]]), stack = [s.pawns[seat]];
  while (stack.length) {
    const c = stack.pop();
    if (reached(c, seat, s.players)) return true;
    const x = c % SIZE, y = (c / SIZE) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) continue;
      const n = ny * SIZE + nx;
      if (seen.has(n) || blocked(s.hw, s.vw, c, n)) continue;
      seen.add(n);
      stack.push(n);
    }
  }
  return false;
}

/** 벽을 놓을 수 없는 이유. 놓을 수 있으면 null */
export function wallError(s, ix, iy, dir) {
  if (!Number.isInteger(ix) || !Number.isInteger(iy) || ix < 1 || ix > 8 || iy < 1 || iy > 8 || (dir !== 'h' && dir !== 'v')) return '판 밖이에요';
  const mine = dir === 'h' ? s.hw : s.vw, other = dir === 'h' ? s.vw : s.hw, k = slot(ix, iy);
  if (mine[k]) return '이미 벽이 있어요';
  if (other[k]) return '벽이 십자로 겹쳐요';
  const next = dir === 'h' ? [[ix - 1, iy], [ix + 1, iy]] : [[ix, iy - 1], [ix, iy + 1]];
  for (const [x, y] of next) if (x >= 1 && x <= 8 && y >= 1 && y <= 8 && mine[slot(x, y)]) return '벽이 겹쳐요';
  mine[k] = 1;
  const open = Array.from({ length: s.players }, (_, seat) => hasPath(s, seat)).every(Boolean);
  mine[k] = 0;
  return open ? null : '길을 완전히 막을 수는 없어요';
}

const canDoAnything = (s, seat) => legalMoves(s, seat).length > 0 || s.walls[seat] > 0;

export function apply(state, move, side) {
  if (state.over || side !== state.turn) return null;
  const s = clone(state);
  if (move.type === 'move') {
    if (!legalMoves(state, side).includes(move.to)) return null;
    s.last = { type: 'move', seat: side, from: state.pawns[side], to: move.to };
    s.pawns[side] = move.to;
    if (reached(move.to, side, s.players)) return finish(s, side, '반대편에 도착', { winners: [side] });
  } else if (move.type === 'wall') {
    if (s.walls[side] <= 0 || wallError(state, move.ix, move.iy, move.dir)) return null;
    (move.dir === 'h' ? s.hw : s.vw)[slot(move.ix, move.iy)] = 1;
    s.walls[side] -= 1;
    s.last = { type: 'wall', seat: side, ix: move.ix, iy: move.iy, dir: move.dir };
  } else return null;
  // 움직일 수도, 벽을 놓을 수도 없는 사람은 건너뛴다
  let next = (side + 1) % s.players, tries = 0;
  while (!canDoAnything(s, next) && tries++ < s.players) next = (next + 1) % s.players;
  if (tries > s.players) return finish(s, null, '아무도 움직일 수 없음', { winners: [] });
  s.turn = next;
  return s;
}
