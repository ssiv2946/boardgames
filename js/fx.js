// 수를 둔 직후의 짧은 연출. 입력을 막지 않고 화면만 덧칠한다.
export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const clamp = (t) => Math.max(0, Math.min(1, t));
export const overshoot = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 직전 판(before)과 지금 판(s)의 차이로 연출할 거리를 만든다. 없으면 null */
export function makeFx(before, s) {
  if (!before || before.game !== s.game || reduced() || document.hidden) return null;
  if (s.game === 'quoridor') return quoridorFx(before, s);
  if (!before.board) return null;
  const a = before.board, b = s.board;
  if (String(a) === String(b)) return null;
  const fx = { start: performance.now(), ms: 520, moves: [], removed: [], placed: null, win: !!(s.line && !before.line) };

  if ((s.game === 'chess' || s.game === 'janggi') && Array.isArray(s.last) && s.last !== before.last) {
    const [from, to] = s.last;
    // 무르기처럼 앞으로 둔 수가 아닌 변화는 건너뛴다
    const color = (p) => p === p.toUpperCase();
    if (a[from] === '.' || b[from] !== '.' || b[to] === '.' || a[to] === b[to] || color(a[from]) !== color(b[to])) return null;
    fx.moves.push({ from, to, piece: b[to] });
    if (s.game === 'chess' && a[from].toUpperCase() === 'K' && Math.abs(to - from) === 2) {
      const right = to > from;
      const rf = right ? from + 3 : from - 4, rt = right ? from + 1 : from - 1;
      fx.moves.push({ from: rf, to: rt, piece: b[rt] });
    }
    const movedFrom = new Set(fx.moves.map((m) => m.from));
    for (let i = 0; i < a.length; i++) {
      if (a[i] === '.' || movedFrom.has(i)) continue;
      if (i === to || b[i] === '.') fx.removed.push({ i, piece: a[i] });
    }
    fx.ms = 620;
  } else if (s.game === 'gomoku' || s.game === 'baduk') {
    if (s.last != null && a[s.last] === '.' && b[s.last] !== '.') fx.placed = s.last;
    for (let i = 0; i < a.length; i++) if (a[i] !== '.' && b[i] === '.') fx.removed.push({ i, piece: a[i] });
    // 돌이 놓이지 않았는데 사라지는 건 계가 때의 사석 정리만 연출한다
    if (fx.placed == null && !(before.phase === 'score' && fx.removed.length)) return null;
    if (fx.win) fx.ms = 800;
  } else return null;
  return fx;
}

/** 쿼리도: 말이 미끄러지거나 벽이 내려앉는다. 무르기처럼 앞으로 둔 수가 아닌 변화는 건너뛴다 */
function quoridorFx(before, s) {
  const l = s.last;
  if (!l) return null;
  const fx = { start: performance.now(), ms: 560, moves: [], removed: [], wall: null };
  if (l.type === 'move') {
    if (before.pawns[l.seat] !== l.from || s.pawns[l.seat] !== l.to) return null;
    fx.moves.push({ seat: l.seat, from: l.from, to: l.to });
  } else {
    const count = (x) => x.hw.reduce((a, b) => a + b, 0) + x.vw.reduce((a, b) => a + b, 0);
    if (count(s) !== count(before) + 1) return null;
    fx.wall = { ix: l.ix, iy: l.iy, dir: l.dir };
  }
  return fx;
}

/** 지금 연출이 얼마나 진행됐는지 (0~1) */
export const fxAt = (fx, from, to) => clamp((performance.now() - fx.start - from) / (to - from));

/** 나무 부스러기처럼 튀는 조각 */
export function burst(g, x, y, t, size, color = '255,226,160', count = 12) {
  if (t <= 0 || t >= 1) return;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (i % 3) * 0.3;
    const d = size * (0.35 + 0.75 * (1 - (1 - t) ** 2)) * (0.75 + ((i * 7) % 5) / 10);
    g.fillStyle = `rgba(${color},${1 - t})`;
    g.beginPath();
    g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, size * 0.085 * (1 - t * 0.6), 0, Math.PI * 2);
    g.fill();
  }
}
