import { clone, finish } from './common.js';
import { starPoints } from './baduk.js';

// 3~4명이 함께 두는 오목. 19줄 판, 쉼표 없이 자유롭게 둔다.
export const SIZE = 19;
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
const NAMES = ['흑', '백', '적', '청'];

export const meta = {
  id: 'gomokuN',
  name: '다인 오목',
  sides: NAMES,
  undo: true,
  seats: (o) => (o.mode === '3' ? 3 : 4),
  seatName: (s, i) => (s.team ? ['흑 1', '백 1', '흑 2', '백 2'][i] : NAMES[i]),
  options: [
    { key: 'mode', label: '인원·방식', choices: [['4', '4명 개인전'], ['team', '4명 2:2 팀전'], ['3', '3명 개인전']] },
    { key: 'win', label: '이기는 줄', choices: [['5', '5목'], ['4', '4목']] },
  ],
};

export function create(opts = {}) {
  const team = opts.mode === 'team', players = opts.mode === '3' ? 3 : 4;
  // 자리마다 돌 색: 팀전에서는 같은 팀이 같은 색
  const cols = team ? ['b', 'w', 'b', 'w'] : ['b', 'w', 'r', 'u'].slice(0, players);
  return { game: 'gomokuN', players, team, win: +opts.win === 4 ? 4 : 5, cols, board: Array(SIZE * SIZE).fill('.'), turn: 0, last: null, line: null, over: null };
}

const inside = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;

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

export function apply(state, move, side) {
  if (state.over || move.type !== 'place' || side !== state.turn) return null;
  const p = move.i;
  if (!Number.isInteger(p) || p < 0 || p >= SIZE * SIZE || state.board[p] !== '.') return null;
  const s = clone(state);
  const c = s.cols[side];
  s.board[p] = c;
  s.last = p;
  s.turn = (side + 1) % s.players;
  const x = p % SIZE, y = (p / SIZE) | 0;
  for (const [dx, dy] of DIRS) {
    const r = run(s.board, x, y, dx, dy, c);
    if (r.length >= s.win) {
      s.line = r;
      const winners = s.team ? [side % 2, side % 2 + 2] : [side];
      return finish(s, side, `${s.win}목`, { winners, label: s.team ? `${side % 2 ? '백' : '흑'} 팀` : NAMES[side] });
    }
  }
  if (!s.board.includes('.')) finish(s, null, '판이 가득 참', { winners: [] });
  return s;
}

export { starPoints };
