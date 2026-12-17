import { clone, finish } from './common.js';

export const meta = { id: 'chess', name: '체스', sides: ['백', '흑'], undo: true, options: [] };

// board[y*8+x], y=0 이 8랭크. 대문자 = 백
const START = 'rnbqkbnr' + 'pppppppp' + '........'.repeat(4) + 'PPPPPPPP' + 'RNBQKBNR';

export function create() {
  const s = { game: 'chess', board: START.split(''), turn: 0, castle: 'KQkq', ep: -1, half: 0, seen: {}, last: null, check: false, over: null };
  s.seen[key(s)] = 1;
  return s;
}

export const sideOf = (p) => (p === '.' ? -1 : p === p.toUpperCase() ? 0 : 1);
const inside = (x, y) => x >= 0 && y >= 0 && x < 8 && y < 8;
const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISHOP = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const KING = [...ROOK, ...BISHOP];

function attacked(b, sq, by) {
  const x = sq % 8, y = sq >> 3;
  const want = (t) => (by === 0 ? t : t.toLowerCase());
  const at = (dx, dy) => (inside(x + dx, y + dy) ? b[(y + dy) * 8 + x + dx] : null);
  const py = by === 0 ? 1 : -1; // 공격하는 폰이 있는 방향
  if (at(-1, py) === want('P') || at(1, py) === want('P')) return true;
  if (KNIGHT.some(([dx, dy]) => at(dx, dy) === want('N'))) return true;
  if (KING.some(([dx, dy]) => at(dx, dy) === want('K'))) return true;
  for (const [dirs, types] of [[ROOK, ['R', 'Q']], [BISHOP, ['B', 'Q']]]) {
    for (const [dx, dy] of dirs) {
      for (let k = 1; k < 8; k++) {
        const p = at(dx * k, dy * k);
        if (p === null) break;
        if (p === '.') continue;
        if (types.some((t) => p === want(t))) return true;
        break;
      }
    }
  }
  return false;
}

export const inCheck = (b, side) => attacked(b, b.indexOf(side === 0 ? 'K' : 'k'), 1 - side);

function pseudo(s, from) {
  const b = s.board, piece = b[from], side = sideOf(piece), type = piece.toUpperCase();
  const x = from % 8, y = from >> 3, out = [];
  const push = (to) => out.push(to);
  const step = (dirs, slide) => {
    for (const [dx, dy] of dirs) {
      for (let k = 1; k < 8; k++) {
        const nx = x + dx * k, ny = y + dy * k;
        if (!inside(nx, ny)) break;
        const to = ny * 8 + nx;
        if (sideOf(b[to]) === side) break;
        push(to);
        if (b[to] !== '.' || !slide) break;
      }
    }
  };
  if (type === 'P') {
    const d = side === 0 ? -1 : 1, start = side === 0 ? 6 : 1;
    if (inside(x, y + d) && b[from + d * 8] === '.') {
      push(from + d * 8);
      if (y === start && b[from + d * 16] === '.') push(from + d * 16);
    }
    for (const dx of [-1, 1]) {
      if (!inside(x + dx, y + d)) continue;
      const to = (y + d) * 8 + x + dx;
      if (sideOf(b[to]) === 1 - side || to === s.ep) push(to);
    }
  } else if (type === 'N') step(KNIGHT, false);
  else if (type === 'B') step(BISHOP, true);
  else if (type === 'R') step(ROOK, true);
  else if (type === 'Q') step(KING, true);
  else {
    step(KING, false);
    const home = side === 0 ? 60 : 4;
    const [kf, qf] = side === 0 ? ['K', 'Q'] : ['k', 'q'];
    const rook = side === 0 ? 'R' : 'r';
    if (from === home && !attacked(b, home, 1 - side)) {
      if (s.castle.includes(kf) && b[home + 3] === rook && b[home + 1] === '.' && b[home + 2] === '.'
        && !attacked(b, home + 1, 1 - side)) push(home + 2);
      if (s.castle.includes(qf) && b[home - 4] === rook && b[home - 1] === '.' && b[home - 2] === '.' && b[home - 3] === '.'
        && !attacked(b, home - 1, 1 - side)) push(home - 2);
    }
  }
  return out;
}

/** 규칙 검사 없이 말만 옮긴다 */
function move_(s, from, to, promo) {
  const b = s.board, piece = b[from], side = sideOf(piece), type = piece.toUpperCase();
  let captured = b[to];
  b[to] = piece;
  b[from] = '.';
  if (type === 'P') {
    if (to === s.ep) {
      const c = to + (side === 0 ? 8 : -8);
      captured = b[c];
      b[c] = '.';
    }
    if (to < 8 || to >= 56) {
      const p = ['q', 'r', 'b', 'n'].includes(promo) ? promo : 'q';
      b[to] = side === 0 ? p.toUpperCase() : p;
    }
  }
  if (type === 'K' && Math.abs(to - from) === 2) {
    const [rf, rt] = to > from ? [from + 3, from + 1] : [from - 4, from - 1];
    b[rt] = b[rf];
    b[rf] = '.';
  }
  return captured;
}

export function legalMoves(s, from) {
  if (sideOf(s.board[from]) !== s.turn) return [];
  return pseudo(s, from).filter((to) => {
    const t = { board: s.board.slice(), ep: s.ep };
    move_(t, from, to);
    return !inCheck(t.board, s.turn);
  });
}

export const allMoves = (s) => {
  const out = [];
  for (let i = 0; i < 64; i++) {
    if (sideOf(s.board[i]) !== s.turn) continue;
    for (const to of legalMoves(s, i)) out.push([i, to]);
  }
  return out;
};

function epUsable(s) {
  if (s.ep < 0) return false;
  const y = (s.ep >> 3) + (s.turn === 0 ? 1 : -1), x = s.ep % 8, pawn = s.turn === 0 ? 'P' : 'p';
  return [-1, 1].some((dx) => inside(x + dx, y) && s.board[y * 8 + x + dx] === pawn && legalMoves(s, y * 8 + x + dx).includes(s.ep));
}

function key(s) {
  return `${s.board.join('')} ${s.turn} ${s.castle} ${epUsable(s) ? s.ep : -1}`;
}

function insufficient(b) {
  const rest = [];
  for (let i = 0; i < 64; i++) if (!'.Kk'.includes(b[i])) rest.push([b[i].toUpperCase(), ((i >> 3) + i) % 2]);
  if (!rest.length) return true;
  if (rest.length === 1) return 'BN'.includes(rest[0][0]);
  return rest.every(([p, c]) => p === 'B' && c === rest[0][1]);
}

/** 수를 둔 다음 상태 (승패 판정 없음) */
export function advance(state, from, to, promo) {
  const s = { ...state, board: state.board.slice() };
  const piece = s.board[from];
  const captured = move_(s, from, to, promo);
  const lost = { 60: 'KQ', 4: 'kq', 63: 'K', 56: 'Q', 7: 'k', 0: 'q' };
  for (const sq of [from, to]) for (const c of lost[sq] || '') s.castle = s.castle.replace(c, '');
  s.ep = piece.toUpperCase() === 'P' && Math.abs(to - from) === 16 ? (from + to) / 2 : -1;
  s.half = piece.toUpperCase() === 'P' || captured !== '.' ? 0 : s.half + 1;
  s.turn = 1 - state.turn;
  s.last = [from, to];
  return s;
}

export function apply(state, move, side) {
  if (state.over || move.type !== 'move' || side !== state.turn) return null;
  if (!legalMoves(state, move.from).includes(move.to)) return null;
  const s = advance(clone(state), move.from, move.to, move.promo);
  s.check = inCheck(s.board, s.turn);
  const k = key(s);
  s.seen[k] = (s.seen[k] || 0) + 1;
  if (!allMoves(s).length) return s.check ? finish(s, side, '체크메이트') : finish(s, null, '스테일메이트');
  if (insufficient(s.board)) return finish(s, null, '기물 부족');
  if (s.half >= 100) return finish(s, null, '50수 규칙');
  if (s.seen[k] >= 3) return finish(s, null, '동형 3회 반복');
  return s;
}
