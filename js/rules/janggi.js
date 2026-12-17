import { clone, finish } from './common.js';

export const meta = { id: 'janggi', name: '장기', sides: ['초', '한'], undo: true, options: [] };

export const ARRANGE = ['마상마상', '상마상마', '마상상마', '상마마상'];
export const VALUE = { R: 13, C: 7, N: 5, E: 3, A: 3, P: 2, K: 0 };
export const DUM = 1.5;

// board[y*9+x], y=0 이 한(후수) 진영. 대문자 = 초(선수)
export const sideOf = (p) => (p === '.' ? -1 : p === p.toUpperCase() ? 0 : 1);
const inside = (x, y) => x >= 0 && y >= 0 && x < 9 && y < 10;
const at = (x, y) => y * 9 + x;

const LINES = [];
for (const top of [0, 7]) {
  LINES.push([at(3, top), at(4, top + 1), at(5, top + 2)]);
  LINES.push([at(5, top), at(4, top + 1), at(3, top + 2)]);
}
const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function create() {
  const board = Array(90).fill('.');
  const put = (x, y, p) => { board[at(x, y)] = p; };
  for (const [side, back, king, cannon, pawn] of [[0, 9, 8, 7, 6], [1, 0, 1, 2, 3]]) {
    const c = (t) => (side === 0 ? t : t.toLowerCase());
    put(0, back, c('R')); put(8, back, c('R'));
    put(3, back, c('A')); put(5, back, c('A'));
    put(4, king, c('K'));
    put(1, cannon, c('C')); put(7, cannon, c('C'));
    for (const x of [0, 2, 4, 6, 8]) put(x, pawn, c('P'));
  }
  // 상차림: 한이 먼저, 초가 나중에 고른다
  return { game: 'janggi', board, phase: 'setup', turn: 1, arrange: [null, null], last: null, check: false, bikjang: false, passes: 0, over: null };
}

function setup(s, side, name) {
  const back = side === 0 ? 9 : 0;
  // 상차림 이름은 각자 자기 왼쪽부터 읽는다
  const cols = side === 0 ? [1, 2, 6, 7] : [7, 6, 2, 1];
  [...name].forEach((ch, i) => {
    const t = ch === '마' ? 'N' : 'E';
    s.board[at(cols[i], back)] = side === 0 ? t : t.toLowerCase();
  });
  s.arrange[side] = name;
}

export function pseudo(b, from) {
  const piece = b[from], side = sideOf(piece), type = piece.toUpperCase();
  const x = from % 9, y = (from / 9) | 0, out = [];
  const can = (to) => sideOf(b[to]) !== side;
  if (type === 'K' || type === 'A') {
    const top = side === 0 ? 7 : 0;
    for (const [dx, dy] of ORTH) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 3 && nx <= 5 && ny >= top && ny <= top + 2 && can(at(nx, ny))) out.push(at(nx, ny));
    }
    for (const line of LINES) {
      const i = line.indexOf(from);
      if (i < 0) continue;
      for (const j of [i - 1, i + 1]) if (line[j] !== undefined && can(line[j])) out.push(line[j]);
    }
  } else if (type === 'R') {
    for (const [dx, dy] of ORTH) {
      for (let nx = x + dx, ny = y + dy; inside(nx, ny); nx += dx, ny += dy) {
        const to = at(nx, ny);
        if (can(to)) out.push(to);
        if (b[to] !== '.') break;
      }
    }
    for (const line of LINES) {
      const i = line.indexOf(from);
      if (i < 0) continue;
      for (const d of [-1, 1]) {
        for (let j = i + d; j >= 0 && j < 3; j += d) {
          if (can(line[j])) out.push(line[j]);
          if (b[line[j]] !== '.') break;
        }
      }
    }
  } else if (type === 'C') {
    const isCannon = (p) => p.toUpperCase() === 'C';
    for (const [dx, dy] of ORTH) {
      let jumped = false;
      for (let nx = x + dx, ny = y + dy; inside(nx, ny); nx += dx, ny += dy) {
        const to = at(nx, ny), t = b[to];
        if (!jumped) {
          if (t === '.') continue;
          if (isCannon(t)) break; // 포는 포를 넘지 못한다
          jumped = true;
          continue;
        }
        if (t === '.') { out.push(to); continue; }
        if (can(to) && !isCannon(t)) out.push(to); // 포는 포를 잡지 못한다
        break;
      }
    }
    for (const line of LINES) {
      const i = line.indexOf(from);
      if (i !== 0 && i !== 2) continue;
      const mid = b[line[1]], to = line[2 - i];
      if (mid !== '.' && !isCannon(mid) && can(to) && !isCannon(b[to])) out.push(to);
    }
  } else if (type === 'N' || type === 'E') {
    for (const [ox, oy] of ORTH) {
      for (const s of [-1, 1]) {
        const px = oy ? s : 0, py = ox ? s : 0;
        const path = [[x + ox, y + oy]];
        if (type === 'E') path.push([x + 2 * ox + px, y + 2 * oy + py]);
        const end = type === 'N'
          ? [x + 2 * ox + px, y + 2 * oy + py]
          : [x + 3 * ox + 2 * px, y + 3 * oy + 2 * py];
        if (!inside(...end) || path.some(([a, c]) => !inside(a, c) || b[at(a, c)] !== '.')) continue;
        if (can(at(...end))) out.push(at(...end));
      }
    }
  } else {
    const fy = side === 0 ? -1 : 1;
    for (const [dx, dy] of [[0, fy], [1, 0], [-1, 0]]) {
      if (inside(x + dx, y + dy) && can(at(x + dx, y + dy))) out.push(at(x + dx, y + dy));
    }
    for (const line of LINES) {
      const i = line.indexOf(from);
      if (i < 0) continue;
      for (const j of [i - 1, i + 1]) {
        const to = line[j];
        if (to !== undefined && ((to / 9) | 0) - y === fy && can(to)) out.push(to);
      }
    }
  }
  return out;
}

export function inCheck(b, side) {
  const king = b.indexOf(side === 0 ? 'K' : 'k');
  return b.some((p, i) => sideOf(p) === 1 - side && pseudo(b, i).includes(king));
}

/** 두 궁이 같은 줄에서 사이에 아무것도 없이 마주 보는가 */
export function facing(b) {
  const a = b.indexOf('K'), c = b.indexOf('k');
  if (a % 9 !== c % 9) return false;
  for (let i = c + 9; i < a; i += 9) if (b[i] !== '.') return false;
  return true;
}

export function legalMoves(s, from) {
  if (s.phase !== 'play' || sideOf(s.board[from]) !== s.turn) return [];
  return pseudo(s.board, from).filter((to) => {
    const b = s.board.slice();
    b[to] = b[from];
    b[from] = '.';
    if (inCheck(b, s.turn)) return false;
    return !(s.bikjang && facing(b)); // 빅장은 풀거나 받아야 한다
  });
}

export const hasMove = (s) => s.board.some((p, i) => sideOf(p) === s.turn && legalMoves(s, i).length > 0);

export function score(b) {
  const out = [0, DUM];
  for (const p of b) if (p !== '.') out[sideOf(p)] += VALUE[p.toUpperCase()];
  return out;
}

export function apply(state, move, side) {
  if (state.over || side !== state.turn) return null;
  if (state.phase === 'setup') {
    if (move.type !== 'setup' || !ARRANGE.includes(move.name)) return null;
    const s = clone(state);
    setup(s, side, move.name);
    if (side === 1) s.turn = 0;
    else { s.phase = 'play'; s.turn = 0; }
    return s;
  }
  if (move.type === 'bikjang') {
    return state.bikjang ? finish(clone(state), null, '빅장 (비김)') : null;
  }
  if (move.type === 'pass') {
    if (state.check || state.bikjang) return null;
    const s = clone(state);
    s.turn = 1 - side;
    s.passes += 1;
    s.last = null;
    return s;
  }
  if (move.type !== 'move' || !legalMoves(state, move.from).includes(move.to)) return null;
  const s = clone(state);
  s.board[move.to] = s.board[move.from];
  s.board[move.from] = '.';
  s.turn = 1 - side;
  s.last = [move.from, move.to];
  s.passes = 0;
  s.check = inCheck(s.board, s.turn);
  s.bikjang = !s.check && facing(s.board);
  if (s.check && !hasMove(s)) finish(s, side, '외통');
  return s;
}

/** 합의했을 때의 점수 판정 */
export function judge(state) {
  const [a, b] = score(state.board);
  return finish(clone(state), a > b ? 0 : 1, `점수 판정 ${a} : ${b}`);
}
