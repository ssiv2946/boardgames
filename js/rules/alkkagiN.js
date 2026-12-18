import { clone, finish } from './common.js';
import { BOARD, R, MAXV, createSim } from './alkkagi.js';

// 3~4명이 한 판 위에서 겨루는 알까기. 자리마다 한 변을 맡는다 (아래 → 왼쪽 → 위 → 오른쪽 순서).
const NAMES = ['흑', '백', '적', '청'];

export const meta = {
  id: 'alkkagiN',
  name: '다인 알까기',
  sides: NAMES,
  undo: false,
  seats: (o) => (o.mode === '3' ? 3 : 4),
  seatName: (s, i) => (s.team ? ['흑 1', '백 1', '흑 2', '백 2'][i] : NAMES[i]),
  options: [
    { key: 'mode', label: '인원·방식', choices: [['4', '4명 개인전'], ['team', '4명 2:2 팀전'], ['3', '3명 개인전']] },
    { key: 'count', label: '알 개수 (한 사람)', choices: [['5', '5개'], ['3', '3개'], ['7', '7개']] },
    { key: 'again', label: '떨어뜨리면', choices: [['0', '차례 넘김'], ['1', '한 번 더']] },
    { key: 'king', label: '왕 알', choices: [['0', '없음'], ['1', '있음 (왕이 떨어지면 탈락)']] },
  ],
};

/** 자리별 알을 놓을 위치 */
function place(seat, i, count) {
  const t = 220 + (560 * (i + 1)) / (count + 1);
  return [[t, 840], [160, t], [BOARD - t, 160], [840, BOARD - t]][seat];
}

export function create(opts = {}) {
  const team = opts.mode === 'team', players = opts.mode === '3' ? 3 : 4;
  const count = [3, 5, 7].includes(+opts.count) ? +opts.count : 5;
  const king = opts.king === '1' || opts.king === true;
  const pieces = [];
  for (let side = 0; side < players; side++) {
    for (let i = 0; i < count; i++) {
      const [x, y] = place(side, i, count);
      pieces.push({ x, y, side, alive: true, ...(king && i === (count - 1) / 2 | 0 ? { king: true } : {}) });
    }
  }
  const cols = team ? ['black', 'white', 'black', 'white'] : ['black', 'white', 'red', 'blue'].slice(0, players);
  return { game: 'alkkagiN', players, team, again: opts.again === '1' || opts.again === true, king, cols, pieces, turn: 0, shots: 0, last: null, over: null };
}

const teamOf = (s, seat) => (s.team ? seat % 2 : seat);
const alive = (pieces, seat) => pieces.some((p) => p.side === seat && p.alive);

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
  s.pieces = sim.balls.map(({ x, y, side: sd, alive: a, king }) => ({ x, y, side: sd, alive: a, ...(king ? { king: true } : {}) }));
  s.shots += 1;
  s.last = { i, vx, vy };

  const fell = (seat) => state.pieces.filter((q) => q.side === seat && q.alive).length - s.pieces.filter((q) => q.side === seat && q.alive).length;
  let ownFell = 0, foeFell = 0;
  for (let seat = 0; seat < s.players; seat++) {
    if (teamOf(s, seat) === teamOf(s, side)) ownFell += fell(seat);
    else foeFell += fell(seat);
  }
  // 왕이 떨어진 사람은 알이 모두 사라진다
  if (s.king) {
    for (let seat = 0; seat < s.players; seat++) {
      const king = s.pieces.find((q) => q.side === seat && q.king);
      if (king && !king.alive) for (const q of s.pieces) if (q.side === seat) q.alive = false;
    }
  }

  const left = [...new Set(Array.from({ length: s.players }, (_, k) => k).filter((k) => alive(s.pieces, k)).map((k) => teamOf(s, k)))];
  if (left.length <= 1) {
    if (!left.length) return finish(s, null, '모든 알이 떨어짐', { winners: [] });
    const winners = Array.from({ length: s.players }, (_, k) => k).filter((k) => teamOf(s, k) === left[0]);
    const winner = winners.find((k) => alive(s.pieces, k)) ?? winners[0];
    const label = s.team ? `${left[0] ? '백' : '흑'} 팀` : NAMES[winner];
    return finish(s, winner, s.king ? '남은 왕과 알로 승리' : '상대 알을 모두 떨어뜨림', { winners, label });
  }

  if (s.again && foeFell > 0 && ownFell === 0 && alive(s.pieces, side)) return s; // 한 번 더
  let next = (side + 1) % s.players;
  while (!alive(s.pieces, next)) next = (next + 1) % s.players;
  s.turn = next;
  return s;
}

export { R };
