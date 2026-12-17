import { clone, finish } from './common.js';

// 4×4 판. 매 차례가 끝날 때마다 바깥 12칸과 안쪽 4칸이 각각 반시계 방향으로 한 칸 돈다.
export const SIZE = 4;
export const RINGS = [
  [0, 4, 8, 12, 13, 14, 15, 11, 7, 3, 2, 1], // 바깥 궤도 (화면에서 반시계 순서)
  [5, 9, 10, 6], // 안쪽 궤도
];
export const EXTRA_SPINS = 5;
const LINES = [
  [0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11], [12, 13, 14, 15],
  [0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15],
  [0, 5, 10, 15], [3, 6, 9, 12],
];

export const meta = { id: 'orbit', name: '궤도 사목', sides: ['흑', '백'], undo: true, options: [] };

export function create() {
  return { game: 'orbit', board: Array(16).fill('.'), turn: 0, last: null, spins: 0, lines: [], over: null };
}

export function rotate(board) {
  const out = board.slice();
  for (const ring of RINGS) ring.forEach((from, k) => { out[ring[(k + 1) % ring.length]] = board[from]; });
  return out;
}

export function adjacent(a, b) {
  return Math.abs((a % 4) - (b % 4)) + Math.abs((a >> 2) - (b >> 2)) === 1;
}

const linesOf = (board, c) => LINES.filter((l) => l.every((i) => board[i] === c));
const cell = (i) => Number.isInteger(i) && i >= 0 && i < 16;

/** 돌리기 직전의 판. 규칙에 어긋나면 null */
export function before(state, move) {
  const me = state.turn === 0 ? 'b' : 'w', you = state.turn === 0 ? 'w' : 'b';
  const board = state.board.slice();
  const { from = null, to = null, place } = move;
  if (from !== null || to !== null) {
    if (!cell(from) || !cell(to) || board[from] !== you || board[to] !== '.' || !adjacent(from, to)) return null;
    board[to] = you;
    board[from] = '.';
  }
  if (!cell(place) || board[place] !== '.') return null;
  board[place] = me;
  return board;
}

export function apply(state, move, side) {
  if (state.over || move.type !== 'turn' || side !== state.turn) return null;
  let board = before(state, move);
  if (!board) return null;
  const s = clone(state);
  s.last = { from: move.from ?? null, to: move.to ?? null, place: move.place };
  s.turn = 1 - side;
  s.spins = 0;
  // 판이 가득 차면 승부가 날 때까지 최대 5번 더 돌린다
  const limit = board.includes('.') ? 1 : 1 + EXTRA_SPINS;
  while (s.spins < limit) {
    board = rotate(board);
    s.spins += 1;
    const black = linesOf(board, 'b'), white = linesOf(board, 'w');
    s.board = board;
    s.lines = [...black, ...white];
    if (black.length && white.length) return finish(s, null, '동시에 4줄');
    if (black.length) return finish(s, 0, '4줄 완성');
    if (white.length) return finish(s, 1, '4줄 완성');
  }
  if (!board.includes('.')) return finish(s, null, `${EXTRA_SPINS}번 더 돌려도 4줄 없음`);
  return s;
}
