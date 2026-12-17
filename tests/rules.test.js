import test from 'node:test';
import assert from 'node:assert/strict';
import * as gomoku from '../js/rules/gomoku.js';
import * as chess from '../js/rules/chess.js';
import * as janggi from '../js/rules/janggi.js';
import * as baduk from '../js/rules/baduk.js';
import * as alkkagi from '../js/rules/alkkagi.js';
import * as orbit from '../js/rules/orbit.js';

// ---------- 오목 ----------
const G = (black, white = [], rule = 'renju') => {
  const s = gomoku.create({ rule });
  for (const [x, y] of black) s.board[y * 15 + x] = 'b';
  for (const [x, y] of white) s.board[y * 15 + x] = 'w';
  return s;
};
const P = (x, y) => y * 15 + x;

test('오목: 5목 승리', () => {
  const s = gomoku.apply(G([[3, 7], [4, 7], [5, 7], [6, 7]]), { type: 'place', i: P(7, 7) }, 0);
  assert.equal(s.over.winner, 0);
});
test('오목: 3·3, 4·4, 장목 금수', () => {
  assert.equal(gomoku.forbidden(G([[5, 7], [6, 7], [7, 5], [7, 6]]), P(7, 7)), '3·3');
  assert.equal(gomoku.forbidden(G([[4, 7], [5, 7], [6, 7], [7, 4], [7, 5], [7, 6]]), P(7, 7)), '4·4');
  assert.equal(gomoku.forbidden(G([[2, 7], [3, 7], [4, 7], [5, 7], [6, 7]]), P(7, 7)), '장목');
  // 한 줄 안의 4·4: ●●_●_●●  가운데
  assert.equal(gomoku.forbidden(G([[2, 7], [4, 7], [5, 7], [8, 7]]), P(6, 7)), '4·4');
});
test('오목: 열린 4 하나는 금수가 아니다, 막힌 3은 3·3이 아니다', () => {
  assert.equal(gomoku.forbidden(G([[4, 7], [5, 7], [6, 7]]), P(7, 7)), null);
  assert.equal(gomoku.forbidden(G([[5, 7], [6, 7], [7, 5], [7, 6]], [[4, 7]]), P(7, 7)), null);
});
test('오목: 4·3은 허용, 5목은 금수보다 우선, 백은 제한 없음', () => {
  assert.equal(gomoku.forbidden(G([[4, 7], [5, 7], [6, 7], [7, 5], [7, 6]]), P(7, 7)), null);
  assert.equal(gomoku.forbidden(G([[3, 7], [4, 7], [5, 7], [6, 7], [7, 5], [7, 6], [8, 8], [9, 9]]), P(7, 7)), null);
  const s = G([], [[5, 7], [6, 7], [7, 5], [7, 6]]);
  s.turn = 1;
  assert.equal(gomoku.forbidden(s, P(7, 7)), null);
});

// ---------- 체스 ----------
function fen(str) {
  const [board, turn, castle, ep] = str.split(' ');
  const s = chess.create();
  s.board = board.replace(/\//g, '').replace(/\d/g, (n) => '.'.repeat(+n)).split('');
  s.turn = turn === 'w' ? 0 : 1;
  s.castle = castle === '-' ? '' : castle;
  s.ep = !ep || ep === '-' ? -1 : (8 - +ep[1]) * 8 + 'abcdefgh'.indexOf(ep[0]);
  s.seen = {};
  return s;
}
function perft(s, d) {
  if (!d) return 1;
  let n = 0;
  for (const [f, t] of chess.allMoves(s)) {
    const promo = s.board[f].toUpperCase() === 'P' && (t < 8 || t >= 56) ? ['q', 'r', 'b', 'n'] : [null];
    for (const p of promo) n += perft(chess.advance(s, f, t, p), d - 1);
  }
  return n;
}
test('체스: perft 시작 위치', () => assert.equal(perft(chess.create(), 4), 197281));
test('체스: perft 캐슬링·앙파상·승진 위치', () => {
  assert.equal(perft(fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -'), 3), 97862);
  assert.equal(perft(fen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -'), 4), 43238);
  assert.equal(perft(fen('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -'), 3), 9467);
});
test('체스: 풀스메이트 → 체크메이트', () => {
  let s = chess.create();
  const sq = (a) => (8 - +a[1]) * 8 + 'abcdefgh'.indexOf(a[0]);
  for (const [f, t] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) {
    s = chess.apply(s, { type: 'move', from: sq(f), to: sq(t) }, s.turn);
  }
  assert.equal(s.over.winner, 1);
  assert.equal(s.over.reason, '체크메이트');
});

// ---------- 장기 ----------
const J = (list, turn = 0) => {
  const s = janggi.create();
  s.board = Array(90).fill('.');
  for (const [p, x, y] of list) s.board[y * 9 + x] = p;
  s.phase = 'play';
  s.turn = turn;
  return s;
};
const xy = (arr) => arr.map((i) => `${i % 9},${(i / 9) | 0}`).sort();
const moves = (s, x, y) => xy(janggi.legalMoves(s, y * 9 + x));
const kings = [['K', 3, 8], ['k', 5, 1]];

test('장기: 상차림 순서와 배치', () => {
  let s = janggi.create();
  assert.equal(s.turn, 1);
  s = janggi.apply(s, { type: 'setup', name: '마상마상' }, 1);
  s = janggi.apply(s, { type: 'setup', name: '상마상마' }, 0);
  assert.equal(s.phase, 'play');
  assert.equal(s.turn, 0);
  assert.equal([0, 1, 2, 3, 4, 5, 6, 7, 8].map((x) => s.board[81 + x]).join(''), 'RENA.AENR');
  assert.equal([0, 1, 2, 3, 4, 5, 6, 7, 8].map((x) => s.board[x]).join(''), 'rena.aenr');
});
test('장기: 포는 다리를 넘고, 포는 넘거나 잡지 못한다', () => {
  assert.deepEqual(moves(J([...kings, ['C', 0, 7], ['P', 0, 5]]), 0, 7), xy([0, 9, 18, 27, 36]));
  assert.deepEqual(moves(J([...kings, ['C', 0, 7], ['C', 0, 5]]), 0, 7), []);
  const s = J([...kings, ['C', 0, 7], ['P', 0, 5], ['c', 0, 2]]);
  assert.ok(!moves(s, 0, 7).includes('0,2'));
});
test('장기: 궁성 대각선 — 차·포·졸·사', () => {
  assert.ok(moves(J([...kings, ['R', 3, 0]]), 3, 0).includes('5,2'));
  assert.ok(moves(J([...kings, ['C', 3, 2], ['P', 4, 1]]), 3, 2).includes('5,0'));
  assert.ok(moves(J([...kings, ['P', 3, 2]]), 3, 2).includes('4,1'));
  assert.ok(moves(J([...kings, ['A', 4, 8]]), 4, 8).includes('5,9'));
  assert.ok(!moves(J([...kings, ['A', 4, 7]]), 4, 7).includes('3,8')); // 선이 없는 대각
});
test('장기: 마·상 멱', () => {
  assert.equal(moves(J([...kings, ['N', 4, 5]]), 4, 5).length, 8);
  assert.ok(!moves(J([...kings, ['N', 4, 5], ['P', 4, 4]]), 4, 5).includes('3,3'));
  assert.equal(moves(J([...kings, ['E', 4, 5]]), 4, 5).length, 8);
  assert.ok(!moves(J([...kings, ['E', 4, 5], ['P', 3, 3]]), 4, 5).includes('2,2'));
});
test('장기: 빅장은 받거나 풀어야 한다', () => {
  let s = J([['K', 4, 8], ['k', 3, 1], ['R', 0, 5]]);
  s = janggi.apply(s, { type: 'move', from: 8 * 9 + 4, to: 8 * 9 + 3 }, 0);
  assert.equal(s.bikjang, true);
  assert.equal(janggi.apply(s, { type: 'pass' }, 1), null);
  assert.deepEqual(moves(s, 3, 1), ['4,1']); // 줄에서 벗어나는 수만
  assert.equal(janggi.apply(s, { type: 'bikjang' }, 1).over.winner, null);
});
test('장기: 외통', () => {
  let s = J([['K', 3, 8], ['k', 4, 0], ['R', 0, 1], ['R', 8, 2]]);
  s = janggi.apply(s, { type: 'move', from: 2 * 9 + 8, to: 8 }, 0);
  assert.equal(s.check, true);
  assert.equal(s.over.reason, '외통');
  assert.equal(s.over.winner, 0);
});

// ---------- 바둑 ----------
const B = (rows) => {
  const s = baduk.create({ size: '9' });
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '.') s.board[y * 9 + x] = c; }));
  return s;
};
test('바둑: 따내기, 패, 자살수', () => {
  let s = B(['.bw......', 'bw.w.....', '.bw......']);
  s = baduk.apply(s, { type: 'place', i: 9 + 2 }, 0);
  assert.equal(s.caps[0], 1);
  assert.equal(s.ko, 10);
  assert.equal(baduk.apply(s, { type: 'place', i: 10 }, 1), null);
  const t = B(['.w.......', 'w........']);
  assert.equal(baduk.apply(t, { type: 'place', i: 0 }, 0), null);
});
test('바둑: 두 번 패스 → 계가, 사석 처리', () => {
  let s = B(Array(9).fill('...bw....'));
  s.board[0] = 'w';
  s = baduk.apply(s, { type: 'pass' }, 0);
  s = baduk.apply(s, { type: 'pass' }, 1);
  assert.equal(s.phase, 'score');
  s = baduk.apply(s, { type: 'dead', i: 0 }, 0);
  const r = baduk.score(s);
  assert.deepEqual(r.terr, [27, 36]);
  assert.deepEqual(r.caps, [1, 0]);
  s = baduk.apply(s, { type: 'accept' }, 0);
  s = baduk.apply(s, { type: 'accept' }, 1);
  assert.equal(s.over.winner, 1);
});
test('바둑: 접바둑', () => {
  const s = baduk.create({ handicap: '9' });
  assert.equal(s.board.filter((c) => c === 'b').length, 9);
  assert.equal(s.turn, 1);
});

// ---------- 알까기 ----------
test('알까기: 충돌, 낙하, 같은 입력이면 같은 결과', () => {
  const s = alkkagi.create({ count: '5' });
  const shot = { type: 'shot', i: 2, vx: 0, vy: -2400 };
  const a = alkkagi.apply(s, shot, 0);
  const b = alkkagi.apply(JSON.parse(JSON.stringify(s)), shot, 0);
  assert.deepEqual(a, b);
  assert.ok(a.pieces.some((p) => !p.alive), '정면으로 세게 치면 하나는 떨어진다');
  assert.equal(a.turn, 1);
  assert.equal(alkkagi.apply(s, { ...shot, vy: -9000 }, 0), null);
  assert.equal(alkkagi.apply(s, { ...shot, i: 7 }, 0), null);
});

// ---------- 궤도 사목 ----------
const O = (black, white = [], turn = 0) => {
  const s = orbit.create();
  for (const i of black) s.board[i] = 'b';
  for (const i of white) s.board[i] = 'w';
  s.turn = turn;
  return s;
};
test('궤도: 바깥 12칸·안쪽 4칸이 반시계로 한 칸', () => {
  const at = (i) => orbit.rotate(O([i]).board).indexOf('b');
  assert.equal(at(0), 4);
  assert.equal(at(12), 13);
  assert.equal(at(3), 2);
  assert.equal(at(5), 9);
  assert.equal(at(6), 5);
  let b = O([0, 5]).board;
  for (let i = 0; i < 12; i++) b = orbit.rotate(b);
  assert.deepEqual(b, O([0, 5]).board);
});
test('궤도: 상대 구슬 옮기기는 옆 빈칸만, 옮긴 자리에 놓을 수 있다', () => {
  const s = O([], [5]);
  assert.equal(orbit.apply(s, { type: 'turn', from: 5, to: 10, place: 0 }, 0), null);
  assert.equal(orbit.apply(s, { type: 'turn', from: 0, to: 1, place: 2 }, 0), null);
  assert.equal(orbit.apply(s, { type: 'turn', place: 5 }, 0), null);
  const t = orbit.apply(s, { type: 'turn', from: 5, to: 6, place: 5 }, 0);
  assert.equal(t.board[9], 'b');
  assert.equal(t.board[5], 'w');
  assert.equal(t.turn, 1);
});
test('궤도: 돌린 뒤에 4줄을 판정, 상대 줄이 되면 상대 승', () => {
  // 돌리면 맨 윗줄(0~3)이 되는 자리 = 1, 2, 3, 7
  const win = orbit.apply(O([1, 2, 3]), { type: 'turn', place: 7 }, 0);
  assert.equal(win.over.winner, 0);
  const gift = orbit.apply(O([], [1, 2, 3, 7], 0), { type: 'turn', place: 10 }, 0);
  assert.equal(gift.over.winner, 1);
  const both = orbit.apply(O([1, 2, 3], [8, 12, 13, 14]), { type: 'turn', place: 7 }, 0);
  assert.equal(both.over.winner, null);
});
test('궤도: 판이 차면 최대 5번 더 돌린다', () => {
  // 어느 쪽도 줄이 안 생기는 무작위 배치를 만들어 마지막 수를 둔다
  let found = false;
  for (let seed = 1; seed < 4000 && !found; seed++) {
    let x = seed;
    const order = [...Array(16).keys()].sort(() => ((x = (x * 48271) % 2147483647) % 3) - 1);
    const s = O(order.slice(0, 7), order.slice(7, 15));
    const r = orbit.apply(s, { type: 'turn', place: order[15] }, 0);
    if (r.over.reason.includes('5번')) { assert.equal(r.spins, 6); assert.equal(r.over.winner, null); found = true; }
  }
  assert.ok(found);
});
