import test from 'node:test';
import assert from 'node:assert/strict';
import * as gomoku from '../js/rules/gomoku.js';
import * as chess from '../js/rules/chess.js';
import * as janggi from '../js/rules/janggi.js';
import * as baduk from '../js/rules/baduk.js';
import * as alkkagi from '../js/rules/alkkagi.js';
import * as orbit from '../js/rules/orbit.js';
import * as quoridor from '../js/rules/quoridor.js';
import * as gomokuN from '../js/rules/gomokuN.js';
import * as alkkagiN from '../js/rules/alkkagiN.js';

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

// ---------- 쿼리도 ----------
test('쿼리도: 처음 움직일 수 있는 칸과 벽 개수', () => {
  const s = quoridor.create({ players: '2' });
  assert.deepEqual(quoridor.legalMoves(s, 0).sort((a, b) => a - b), [67, 75, 77]);
  assert.deepEqual(s.walls, [10, 10]);
  assert.deepEqual(quoridor.create({ players: '4' }).walls, [5, 5, 5, 5]);
  assert.equal(quoridor.create({ players: '4' }).pawns.length, 4);
});
test('쿼리도: 벽은 겹치거나 십자로 놓을 수 없고, 길을 완전히 막으면 안 된다', () => {
  let s = quoridor.create({ players: '2' });
  s = quoridor.apply(s, { type: 'wall', ix: 4, iy: 4, dir: 'h' }, 0);
  assert.ok(s);
  assert.equal(quoridor.wallError(s, 4, 4, 'v'), '벽이 십자로 겹쳐요');
  assert.equal(quoridor.wallError(s, 5, 4, 'h'), '벽이 겹쳐요');
  assert.equal(quoridor.wallError(s, 4, 4, 'h'), '이미 벽이 있어요');
  assert.equal(quoridor.wallError(s, 0, 4, 'h'), '판 밖이에요');
  assert.equal(s.walls[0], 9);
  assert.equal(s.turn, 1);
  // 흰 말(4,0) 주변에 방을 만들면 마지막 벽이 길을 끊는다
  const room = quoridor.create({ players: '2' });
  room.hw[quoridor.slot(4, 1)] = 1; // 아래쪽 (열 3,4)
  room.vw[quoridor.slot(3, 1)] = 1; // 왼쪽 (행 0,1)
  assert.equal(quoridor.wallError(room, 7, 4, 'h'), null);
  assert.match(quoridor.wallError(room, 5, 1, 'v') || '', /막을 수는 없어요/);
});
test('쿼리도: 마주 선 말은 뛰어넘고, 막히면 비스듬히 간다', () => {
  const s = quoridor.create({ players: '2' });
  s.pawns = [4 * 9 + 4, 3 * 9 + 4]; // 흑(4,4) 바로 위에 백(4,3)
  assert.ok(quoridor.legalMoves(s, 0).includes(2 * 9 + 4), '뛰어넘기');
  s.hw[quoridor.slot(4, 3)] = 1; // 백 뒤(4,2)-(4,3) 사이를 벽으로 막음
  const moves = quoridor.legalMoves(s, 0);
  assert.ok(!moves.includes(2 * 9 + 4));
  assert.ok(moves.includes(3 * 9 + 3) || moves.includes(3 * 9 + 5), '비스듬히');
});
test('쿼리도: 반대편에 닿으면 승리, 4명은 자기 변 기준', () => {
  let s = quoridor.create({ players: '2' });
  s.pawns = [1 * 9 + 4, 8 * 9 + 8];
  s = quoridor.apply(s, { type: 'move', to: 4 }, 0);
  assert.equal(s.over.winner, 0);
  const f = quoridor.create({ players: '4' });
  assert.equal(quoridor.reached(8 * 9 + 8, 1, 4), true); // 왼쪽 사람은 오른쪽 변
  assert.equal(quoridor.reached(8 * 9 + 8, 3, 4), false);
  assert.equal(quoridor.apply(f, { type: 'move', to: 0 }, 1), null, '내 차례가 아님');
});

// ---------- 다인 오목 ----------
test('다인 오목: 순서대로 돌고 5목이면 이긴다', () => {
  let s = gomokuN.create({ mode: '4' });
  assert.equal(s.players, 4);
  const seq = [];
  for (let k = 0; k < 5; k++) for (let seat = 0; seat < 4; seat++) seq.push([seat, seat * 19 * 2 + k]);
  for (const [seat, i] of seq) {
    assert.equal(s.turn, seat);
    s = gomokuN.apply(s, { type: 'place', i }, seat);
    assert.ok(s);
    if (s.over) break;
  }
  assert.equal(s.over.winner, 0);
  assert.equal(s.over.reason, '5목');
  assert.equal(gomokuN.apply(s, { type: 'place', i: 300 }, 1), null);
});
test('다인 오목: 팀전은 같은 팀의 돌이 같은 색이고 팀원이 이어도 이긴다', () => {
  let s = gomokuN.create({ mode: 'team', win: '4' });
  assert.deepEqual(s.cols, ['b', 'w', 'b', 'w']);
  // 흑 1(0번)과 흑 2(2번)이 번갈아 한 줄
  const mine = [0, 1, 2, 3];
  let n = 0;
  for (let k = 0; k < 4; k++) {
    s = gomokuN.apply(s, { type: 'place', i: mine[k] }, s.turn);
    if (s.over) break;
    s = gomokuN.apply(s, { type: 'place', i: 19 * 5 + n++ }, s.turn);
    if (s.over) break;
  }
  // 흑 1·흑 2는 번갈아 두어서 매 두 수마다 돌이 쌓인다
  assert.ok(s.over);
  assert.deepEqual(s.over.winners, [0, 2]);
  assert.equal(s.over.label, '흑 팀');
});
test('다인 오목: 3명이면 세 자리만 돈다', () => {
  let s = gomokuN.create({ mode: '3' });
  for (let k = 0; k < 3; k++) s = gomokuN.apply(s, { type: 'place', i: k * 40 }, s.turn);
  assert.equal(s.turn, 0);
  assert.equal(s.players, 3);
});

// ---------- 다인 알까기 ----------
test('다인 알까기: 자리마다 한 변에 알이 놓이고 겹치지 않는다', () => {
  for (const mode of ['3', '4', 'team']) {
    const s = alkkagiN.create({ mode, count: '7' });
    const n = mode === '3' ? 3 : 4;
    assert.equal(s.pieces.length, n * 7);
    for (let i = 0; i < s.pieces.length; i++) for (let j = i + 1; j < s.pieces.length; j++) {
      const a = s.pieces[i], b = s.pieces[j];
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 62, `${mode}: ${i}와 ${j}가 겹침`);
    }
  }
});
test('다인 알까기: 같은 샷은 어디서나 같은 결과, 순서는 시계 방향', () => {
  const s = alkkagiN.create({ mode: '4', count: '5' });
  const i = s.pieces.findIndex((p) => p.side === 0 && p.x === 500);
  const shot = { type: 'shot', i, vx: 0, vy: -1800 };
  const a = alkkagiN.apply(s, shot, 0), b = alkkagiN.apply(JSON.parse(JSON.stringify(s)), shot, 0);
  assert.deepEqual(a, b);
  assert.equal(a.turn, 1);
  assert.equal(alkkagiN.apply(s, shot, 1), null);
  assert.equal(alkkagiN.apply(s, { ...shot, i: s.pieces.findIndex((p) => p.side === 1) }, 0), null);
});
test('다인 알까기: 왕이 떨어지면 그 사람은 탈락하고 차례에서 빠진다', () => {
  const s = alkkagiN.create({ mode: '4', count: '3', king: '1' });
  assert.equal(s.pieces.filter((p) => p.king).length, 4);
  // 흑의 왕 알을 판 밖으로 쏜다
  const king = s.pieces.findIndex((p) => p.side === 0 && p.king);
  const t = alkkagiN.apply(s, { type: 'shot', i: king, vx: 1600, vy: 1200 }, 0);
  assert.ok(t.pieces.filter((p) => p.side === 0).every((p) => !p.alive), '흑 알이 모두 사라짐');
  assert.equal(t.over, null);
  let u = t;
  for (const seat of [1, 2, 3, 1]) {
    assert.equal(u.turn, seat);
    const pi = u.pieces.findIndex((p) => p.side === seat && p.alive && !p.king);
    // 아주 약하게 굴려서 아무것도 떨어지지 않게
    u = alkkagiN.apply(u, { type: 'shot', i: pi, vx: 0, vy: 0.0001 + 5 }, seat);
    assert.ok(u);
  }
});
test('다인 알까기: 팀전은 한 팀의 알이 모두 없어지면 끝난다', () => {
  const s = alkkagiN.create({ mode: 'team', count: '3' });
  for (const p of s.pieces) if (p.side % 2 === 1) p.alive = false;
  s.pieces[0].alive = true;
  const t = alkkagiN.apply(s, { type: 'shot', i: s.pieces.findIndex((p) => p.side === 0), vx: 0, vy: 5 }, 0);
  assert.ok(t.over);
  assert.deepEqual(t.over.winners, [0, 2]);
  assert.equal(t.over.label, '흑 팀');
});

// ---------- 채팅 ----------
import { cleanText, MAX_TEXT } from '../js/chat.js';
test('채팅: 공백을 정리하고 길이를 제한하며 빈 글은 버린다', () => {
  assert.equal(cleanText('  안녕   하세요\n\n '), '안녕 하세요');
  assert.equal(cleanText('   \n '), null);
  assert.equal(cleanText(null), null);
  assert.equal(cleanText('가'.repeat(500)).length, MAX_TEXT);
  assert.equal(cleanText('<img src=x onerror=alert(1)>'), '<img src=x onerror=alert(1)>', '글자 그대로 두고 화면에서 textContent로만 넣는다');
});
