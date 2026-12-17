import { clone, finish } from './common.js';

export const meta = {
  id: 'baduk',
  name: '바둑',
  sides: ['흑', '백'],
  undo: true,
  options: [
    { key: 'size', label: '판 크기', choices: [['19', '19줄'], ['13', '13줄'], ['9', '9줄']] },
    { key: 'handicap', label: '접바둑', choices: [['0', '호선 (덤 6.5)'], ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => [String(n), `${n}점`])] },
  ],
};

export function starPoints(n) {
  const e = n === 9 ? 2 : 3, m = (n - 1) / 2, f = n - 1 - e;
  const pts = [[e, e], [f, e], [e, f], [f, f], [m, m]];
  if (n === 19) pts.push([e, m], [f, m], [m, e], [m, f]);
  return pts.map(([x, y]) => y * n + x);
}

function handicapPoints(n, h) {
  const e = n === 9 ? 2 : 3, m = (n - 1) / 2, f = n - 1 - e;
  const corners = [[f, e], [e, f], [f, f], [e, e]];
  let pts = corners.slice(0, Math.min(h, 4));
  if (h === 5) pts = [...corners, [m, m]];
  if (h >= 6) pts = [...corners, [e, m], [f, m]];
  if (h === 7) pts.push([m, m]);
  if (h >= 8) pts.push([m, e], [m, f]);
  if (h === 9) pts.push([m, m]);
  return pts.map(([x, y]) => y * n + x);
}

export function create(opts = {}) {
  const n = [9, 13, 19].includes(+opts.size) ? +opts.size : 19;
  const h = Math.min(9, Math.max(0, +opts.handicap || 0));
  const board = Array(n * n).fill('.');
  if (h >= 2) for (const p of handicapPoints(n, h)) board[p] = 'b';
  return {
    game: 'baduk', n, board, turn: h >= 2 ? 1 : 0, komi: h >= 2 ? 0.5 : 6.5, ko: -1, passes: 0,
    caps: [0, 0], phase: 'play', dead: [], accept: [false, false], last: null, over: null,
  };
}

export function neighbors(n, p) {
  const x = p % n, y = (p / n) | 0, out = [];
  if (x > 0) out.push(p - 1);
  if (x < n - 1) out.push(p + 1);
  if (y > 0) out.push(p - n);
  if (y < n - 1) out.push(p + n);
  return out;
}

export function group(board, n, p) {
  const color = board[p], stones = [p], seen = new Set([p]), libs = new Set();
  for (let i = 0; i < stones.length; i++) {
    for (const q of neighbors(n, stones[i])) {
      if (board[q] === '.') libs.add(q);
      else if (board[q] === color && !seen.has(q)) { seen.add(q); stones.push(q); }
    }
  }
  return { stones, libs };
}

/** 착수 결과. 둘 수 없으면 이유 문자열 */
export function tryPlace(state, p, side) {
  const { n } = state;
  if (state.board[p] !== '.') return '이미 돌이 있어요';
  if (p === state.ko) return '패 — 바로 되따낼 수 없어요';
  const b = state.board.slice(), me = side === 0 ? 'b' : 'w', you = side === 0 ? 'w' : 'b';
  b[p] = me;
  const taken = [];
  for (const q of neighbors(n, p)) {
    if (b[q] !== you) continue;
    const g = group(b, n, q);
    if (!g.libs.size) for (const s of g.stones) { b[s] = '.'; taken.push(s); }
  }
  const mine = group(b, n, p);
  if (!mine.libs.size) return '자살수는 둘 수 없어요';
  const ko = taken.length === 1 && mine.stones.length === 1 && mine.libs.size === 1 ? taken[0] : -1;
  return { board: b, taken: taken.length, ko };
}

/** 한국식 계가: 집 + 사석, 백에 덤 */
export function score(state) {
  const { n } = state;
  const b = state.board.slice();
  const caps = state.caps.slice();
  for (const p of state.dead) {
    caps[b[p] === 'w' ? 0 : 1] += 1;
    b[p] = '.';
  }
  const owner = Array(n * n).fill(null), seen = new Set(), terr = [0, 0];
  for (let p = 0; p < n * n; p++) {
    if (b[p] !== '.' || seen.has(p)) continue;
    const region = [p], colors = new Set();
    seen.add(p);
    for (let i = 0; i < region.length; i++) {
      for (const q of neighbors(n, region[i])) {
        if (b[q] !== '.') colors.add(b[q]);
        else if (!seen.has(q)) { seen.add(q); region.push(q); }
      }
    }
    if (colors.size !== 1) continue;
    const who = colors.has('b') ? 0 : 1;
    terr[who] += region.length;
    for (const r of region) owner[r] = who;
  }
  return { owner, terr, caps, total: [terr[0] + caps[0], terr[1] + caps[1] + state.komi] };
}

export const canAct = (state, side, move) => (state.phase === 'score' ? ['dead', 'accept', 'resume'].includes(move.type) : side === state.turn);

export function apply(state, move, side) {
  if (state.over || !canAct(state, side, move)) return null;
  if (state.phase === 'score') {
    const s = clone(state);
    if (move.type === 'resume') {
      Object.assign(s, { phase: 'play', passes: 0, dead: [], accept: [false, false] });
      return s;
    }
    if (move.type === 'dead') {
      if (!'bw'.includes(s.board[move.i])) return null;
      const { stones } = group(s.board, s.n, move.i);
      const dead = new Set(s.dead);
      const was = dead.has(move.i);
      for (const p of stones) was ? dead.delete(p) : dead.add(p);
      s.dead = [...dead];
      s.accept = [false, false];
      return s;
    }
    s.accept[side] = true;
    if (s.accept[0] && s.accept[1]) {
      const { total } = score(s);
      const diff = total[0] - total[1];
      finish(s, diff > 0 ? 0 : 1, `${Math.abs(diff)}집 차이 (흑 ${total[0]} : 백 ${total[1]})`);
    }
    return s;
  }
  if (move.type === 'pass') {
    const s = clone(state);
    s.turn = 1 - side;
    s.ko = -1;
    s.passes += 1;
    s.last = null;
    if (s.passes >= 2) s.phase = 'score';
    return s;
  }
  if (move.type !== 'place' || !Number.isInteger(move.i)) return null;
  const r = tryPlace(state, move.i, side);
  if (typeof r === 'string') return null;
  const s = clone(state);
  s.board = r.board;
  s.ko = r.ko;
  s.caps[side] += r.taken;
  s.turn = 1 - side;
  s.passes = 0;
  s.last = move.i;
  return s;
}
