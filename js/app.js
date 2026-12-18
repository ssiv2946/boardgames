import { createChat } from './chat.js';
import { RULES, canAct } from './rules/index.js';
import { clone, finish } from './rules/common.js';
import * as janggiRules from './rules/janggi.js';
import * as badukRules from './rules/baduk.js';
import { gomokuView, badukView, gomokuNView } from './views/stones.js';
import { chessView, loadPieces, piece as chessPiece, board as chessBoard } from './views/chess.js';
import { janggiView, piece as janggiPiece } from './views/janggi.js';
import { alkkagiView } from './views/alkkagi.js';
import { orbitView } from './views/orbit.js';
import { quoridorView } from './views/quoridor.js';
import { hostRoom, joinRoom, makeCode, cleanCode } from './net.js';
import { play, toggleSound, sound } from './sound.js';
import { makeFx } from './fx.js';
import { confetti, stopConfetti } from './confetti.js';
import { stone as drawStone, wood } from './views/draw.js';

const VIEWS = { gomoku: gomokuView, chess: chessView, janggi: janggiView, baduk: badukView, alkkagi: alkkagiView, orbit: orbitView, quoridor: quoridorView, gomokuN: gomokuNView, alkkagiN: alkkagiView };
const BLURB = { gomoku: '다섯 알 먼저 잇기', chess: '체크메이트를 노려라', janggi: '초한의 대결', baduk: '집을 많이 지으면 승리', alkkagi: '튕겨서 떨어뜨리기', orbit: '오비토 방식 · 빙글 4목', quoridor: '벽을 놓거나 말을 옮기기', gomokuN: '3~4명이 함께 두는 오목', alkkagiN: '3~4명이 한 판에서 튕기기' };
const ASK = { undo: '한 수 무르기', draw: '무승부', judge: '점수 판정으로 끝내기', rematch: '새 판', swap: '자리 바꿔 새 판' };

const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.filter((k) => k != null && k !== false));
  return n;
};

const clientId = sessionStorage.getItem('bg-id') || makeCode() + makeCode();
sessionStorage.setItem('bg-id', clientId);

/** 지금 하고 있는 판 */
let S = null; // { mode: 'local'|'host'|'guest', game, opts, state, history, hostSide, ply, seq }
let net = null, room = null; // room = { code, status }
const ui = { sel: null, drag: null, anim: null, fx: null, flip: false, rot: 0, quarter: 0, turned: false, facing: false, confirm: matchMedia('(pointer: coarse)').matches };
let picked = 'gomoku', waiting = false;

/* ───────────── 공통 도우미 ───────────── */
let toastTimer;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

let closeModal = null;
function modal(text, buttons) {
  closeModal?.(null);
  return new Promise((done) => {
    const close = (v) => { $('modal').hidden = true; closeModal = null; done(v); };
    closeModal = close;
    $('modal-text').textContent = text;
    $('modal-buttons').replaceChildren(...buttons.map(([label, value, cls]) => el('button', { class: cls || '', onclick: () => close(value) }, label)));
    $('modal').hidden = false;
  });
}
const confirmBox = (text, yes = '확인') => modal(text, [['취소', false], [yes, true, 'primary']]);

const online = () => S && S.mode !== 'local';
const nSeats = () => S?.state?.players || 2;
/** 이 기기가 맡은 자리 (한 기기 모드에서는 null) */
const mySide = () => (!online() ? null : S.mode === 'host' ? S.hostSide : (S.seat ?? 1 - S.hostSide));
const winnersOf = (over) => over.winners ?? (over.winner == null ? [] : [over.winner]);

/** 필요한 자리마다 사람이 들어와 있는가 */
function hereAll() {
  if (!online()) return true;
  if (S.mode === 'guest') return S.here !== false;
  const need = nSeats() - 1;
  return (net?.ids() || []).filter((id) => S.seats?.[id] != null && S.seats[id] < nSeats() && S.seats[id] !== S.hostSide).length >= need;
}

/** 새로 들어온 참가자에게 빈 자리를 준다. 자리가 없으면 null */
function assignSeat(id) {
  S.seats ||= {};
  S.order ||= [];
  const n = nSeats(), valid = (k) => k != null && k < n && k !== S.hostSide;
  if (valid(S.seats[id])) return S.seats[id];
  const here = new Set(net?.ids() || []);
  const free = Array.from({ length: n }, (_, k) => k).filter((k) => k !== S.hostSide);
  const holder = (k) => Object.keys(S.seats).find((other) => other !== id && S.seats[other] === k);
  let seat = free.find((k) => !holder(k));
  // 연결이 끊긴 사람이 잡고 있는 자리는 새 사람에게 넘긴다
  seat ??= free.find((k) => !here.has(holder(k)));
  if (seat == null) return null;
  const old = holder(seat);
  if (old) { delete S.seats[old]; S.order = S.order.filter((x) => x !== old); }
  S.seats[id] = seat;
  if (!S.order.includes(id)) S.order.push(id);
  return seat;
}

/** 게임이나 자리가 바뀌면 들어온 순서대로 자리를 다시 나눈다 */
function reseat() {
  const order = [...(S.order || [])];
  S.seats = {};
  S.order = [];
  for (const id of order) if (assignSeat(id) == null) net?.kick(id);
}
/** 지금 이 기기에서 조작할 수 있는 편 */
function actingSide() {
  if (!online()) return S.state.turn;
  const me = mySide();
  if (S.state.game === 'baduk' && S.state.phase === 'score') return me;
  return S.state.turn === me ? me : null;
}
const mayAct = () => !!S && !S.state.over && !ui.anim && !waiting && actingSide() != null && (!online() || (!!net?.connected && hereAll()));
const rules = () => RULES[S.game];
const sideName = (i) => { const m = RULES[S.game].meta; return m.seatName ? m.seatName(S.state, i) : m.sides[i]; };

/* ───────────── 진행 ───────────── */
function newState(game, opts) { return RULES[game].create(opts); }

function start(mode, game, opts, hostSide = 0) {
  S = { mode, game, opts, hostSide, state: newState(game, opts), history: [], ply: 0 };
  resetUi();
  showGame();
}

function resetUi() {
  Object.assign(ui, { sel: null, drag: null, pend: null, anim: null, fx: null, turned: false, quarter: 0 });
  stopConfetti();
  waiting = false;
}

const keepsHistory = (before, move) => !(before.phase === 'score' || move.type === 'accept');

/** 방장 또는 한 기기 모드에서 수를 실제로 적용 */
function commit(move, side) {
  if (!S) return false;
  const before = S.state;
  let next = null;
  try {
    if (move.type === 'resign') next = before.over || nSeats() > 2 ? null : finish(clone(before), 1 - side, `${sideName(side)} 기권`);
    else if (canAct(before, side, move)) next = rules().apply(before, move, side);
  } catch (e) {
    console.warn('잘못된 수', e);
  }
  if (!next) return false;
  if (keepsHistory(before, move)) S.history.push(before);
  if (S.history.length > 600) S.history.shift();
  setState(next, before, move, side);
  return true;
}

/** 상태를 바꾸고 화면·소리·상대에게 반영 */
function setState(next, before, move, side) {
  S.state = next;
  S.ply += 1;
  ui.sel = null;
  ui.drag = null;
  ui.pend = null;
  ui.fx = null;
  const anim = move && VIEWS[S.game].animates?.(move) ? { before, move } : null;
  if (S.mode === 'host') sync(anim);
  save();
  present(before, anim);
}

function present(before, anim) {
  const s = S.state;
  const after = () => {
    const ended = s.over && !before?.over;
    if (ended) {
      play('end', 1, 0.25);
      const won = winnersOf(s.over);
      if (won.length && (!online() || won.includes(mySide()))) confetti();
    }
    render();
    if (ended) announce();
  };
  if (anim) {
    VIEWS[S.game].animate(anim.before, anim.move, ui, { redraw, sound: play, done: after, result: s });
    render();
    return;
  }
  ui.anim = null;
  ui.fx = makeFx(before, s);
  if (before && before.game === s.game && before.board && String(before.board) !== String(s.board)) {
    const count = (b) => [...b].filter((c) => c !== '.').length;
    const wooden = s.game === 'chess' || s.game === 'janggi';
    const taken = count(s.board) < count(before.board);
    // 말이 도착하는 순간에 맞춰 소리를 낸다
    const delay = ui.fx ? (wooden ? 0.23 : 0.13) : 0;
    play(taken ? 'capture' : wooden ? 'move' : 'place', 1, delay);
    if (s.check) play('check', 1, delay + 0.12);
  } else if (before && s.game === 'quoridor' && ui.fx) {
    play(s.last.type === 'wall' ? 'place' : 'move', 1, 0.12);
  }
  after();
  if (ui.fx) runFx(ui.fx);
}

function runFx(fx) {
  const frame = () => {
    if (ui.fx !== fx) return;
    if (performance.now() - fx.start >= fx.ms) ui.fx = null;
    redraw();
    if (ui.fx) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function announce() {
  const { winner, reason, label } = S.state.over, won = winnersOf(S.state.over);
  const who = !won.length ? '무승부' : online() ? (won.includes(mySide()) ? '이겼어요! 🎉' : '졌어요') : `${label || sideName(winner)} 승리! 🎉`;
  const s = S.state;
  setTimeout(async () => {
    if (!S || S.state !== s) return;
    const again = await modal(`${who}\n${reason}`, [['판 보기', false], ['새 판', true, 'primary']]);
    if (again && S && S.state === s) request('rematch');
  }, 900);
}

function submit(move) {
  if (!S) return;
  const side = move.type === 'resign' ? (online() ? mySide() : S.state.turn) : actingSide();
  if (side == null) return;
  if (S.mode === 'guest') {
    if (!net?.connected) return toast('연결이 끊겼어요. 다시 연결하는 중…');
    waiting = true;
    ui.sel = null;
    net.send({ t: 'move', move, ply: S.ply });
    render();
    return;
  }
  commit(move, side);
}

/* ───────────── 무르기·새 판 같은 요청 ───────────── */
/** by 편이 되돌릴 자기 수가 있는가 */
const canUndo = (by) => !!rules().meta.undo && !(online() && nSeats() > 2) && (online()
  ? S.history.some((h) => h.turn === by && (S.state.phase === 'setup' || h.phase !== 'setup'))
  : S.history.length > 0);

function perform(kind, by) {
  const before = S.state;
  if (kind === 'undo') {
    if (!canUndo(by)) return;
    let prev = S.history.pop();
    if (online()) while (prev.turn !== by && S.history.length) prev = S.history.pop();
    setState(clone(prev));
  } else if (kind === 'draw') {
    if (!before.over) setState(finish(clone(before), null, '합의 무승부'), before);
  } else if (kind === 'judge') {
    if (!before.over && before.game === 'janggi') setState(janggiRules.judge(before), before);
  } else if (kind === 'rematch' || kind === 'swap') {
    if (kind === 'swap') { S.hostSide = 1 - S.hostSide; reseat(); }
    S.history = [];
    closeModal?.(null);
    resetUi();
    setState(newState(S.game, S.opts));
  }
}

async function request(kind) {
  if (!S) return;
  const restart = kind === 'rematch' || kind === 'swap';
  if (!online()) {
    if (restart && !S.state.over && S.history.length && !(await confirmBox('지금 판을 버리고 새로 시작할까요?', '새 판'))) return;
    if ((kind === 'draw' || kind === 'judge') && !(await confirmBox(`${ASK[kind]}: 두 사람 모두 동의했나요?`, '동의'))) return;
    return S && perform(kind, S.state.turn);
  }
  if (!net?.connected) {
    if (S.mode === 'host' && restart) return perform(kind, mySide());
    return toast('상대가 연결되면 할 수 있어요');
  }
  if (S.mode === 'guest') { net.send({ t: 'req', kind }); return toast('상대에게 물어보는 중…'); }
  if (kind === 'undo' && !canUndo(mySide())) return toast('무를 수가 없어요');
  // 방장이 요청: 끝난 판의 새 판은 바로, 나머지는 상대 동의
  if (restart && S.state.over) return perform(kind, mySide());
  if (restart && nSeats() > 2) {
    if (!(await confirmBox('지금 판을 버리고 새로 시작할까요?', '새 판'))) return;
    return perform(kind, mySide());
  }
  S.asking = { kind, ply: S.ply };
  net.broadcast({ t: 'ask', kind });
  toast('상대에게 물어보는 중…');
}

async function askMe(kind) {
  return !!(await modal(`상대가 요청했어요\n「${ASK[kind]}」`, [['거절', false], ['수락', true, 'primary']]));
}

/* ───────────── 온라인 ───────────── */
function sync(anim) {
  if (S?.mode !== 'host') return;
  const here = hereAll();
  for (const id of net?.ids() || []) {
    net.sendTo(id, { t: 'sync', game: S.game, opts: S.opts, hostSide: S.hostSide, ply: S.ply, state: S.state, anim: anim || null, seat: S.seats?.[id] ?? null, here, nicks: Array.from({ length: nSeats() }, (_, k) => nickAt(k)) });
  }
}

function save() {
  if (S?.mode !== 'host') return;
  try {
    sessionStorage.setItem('bg-host', JSON.stringify({ code: room.code, chat: chat.log.slice(-100), S: { ...S, asking: null, history: S.history.slice(-100) } }));
  } catch { /* 저장 공간 부족 */ }
}

/* ───────────── 닉네임 ───────────── */
const cleanNick = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 8) || null;
let myNick = null;
try { myNick = cleanNick(localStorage.getItem('bg-nick')); } catch { /* 저장 불가 */ }

/** 그 자리에 앉은 사람의 닉네임 (온라인에서만, 없으면 null) */
function nickAt(seat) {
  if (!online()) return null;
  if (S.mode === 'guest') return S.nicks?.[seat] ?? null;
  if (seat === S.hostSide) return myNick;
  const id = Object.keys(S.seats || {}).find((k) => S.seats[k] === seat);
  return (id && S.nicks?.[id]) || null;
}
/** 닉네임이 있으면 "닉네임(자리)", 없으면 자리 이름 */
const whoAt = (seat) => { const n = nickAt(seat); return n ? `${n}(${sideName(seat)})` : sideName(seat); };

function setNick(v) {
  const next = cleanNick(v);
  for (const id of ['nick', 'nick-home']) if ($(id).value !== (next ?? '')) $(id).value = next ?? '';
  if (next === myNick) return;
  myNick = next;
  try { next ? localStorage.setItem('bg-nick', next) : localStorage.removeItem('bg-nick'); } catch { /* 무시 */ }
  if (!online()) return;
  if (S.mode === 'host') { sync(); render(); save(); } else net?.send({ t: 'nick', nick: myNick });
}
for (const id of ['nick', 'nick-home']) {
  $(id).value = myNick ?? '';
  $(id).addEventListener('change', (e) => setNick(e.target.value));
  $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
}

/* ───────────── 채팅 ───────────── */
const chat = createChat({
  myId: () => (S?.mode === 'host' ? 'host' : clientId),
  toast,
  send(text) {
    if (S?.mode === 'host') return hostChat('host', S.hostSide, text);
    if (!net?.connected) return toast('연결이 끊겨 보낼 수 없어요');
    net.send({ t: 'chat', text });
  },
});

/** 방장: 받은 글을 검사해 기록하고 모두에게 보낸다 */
function hostChat(cid, seat, text) {
  if (!S || seat == null) return;
  const n = nickAt(seat);
  const m = chat.accept(cid, n || sideName(seat), text, n ? sideName(seat) : '');
  if (!m) return;
  chat.add(m);
  net?.broadcast({ t: 'chat', m });
  save();
}

function setStatus(text) {
  if (room) room.status = text;
  renderRoom();
}

async function onHostMessage(msg, id) {
  if (!S) return;
  const seat = S.seats?.[id];
  if (seat == null) return;
  const reply = (text) => net?.sendTo(id, { t: 'toast', text });
  if (msg.t === 'chat') return hostChat(id, seat, msg.text);
  if (msg.t === 'nick') { (S.nicks ||= {})[id] = cleanNick(msg.nick); sync(); render(); save(); return; }
  if (msg.t === 'move') {
    const mine = msg.move?.type === 'resign' || (S.state.game === 'baduk' && S.state.phase === 'score') || S.state.turn === seat;
    if (!mine || msg.ply !== S.ply || !msg.move || !commit(msg.move, seat)) sync();
  } else if (msg.t === 'req' && Object.hasOwn(ASK, msg.kind)) {
    if (nSeats() > 2 && msg.kind !== 'rematch') return;
    if (msg.kind === 'undo' && !canUndo(seat)) return reply('무를 수가 없어요');
    const ply = S.ply, game = S.game;
    const ok = await askMe(msg.kind);
    if (!S) return;
    if (ok && S.game === game && (S.ply === ply || msg.kind === 'rematch' || msg.kind === 'swap')) perform(msg.kind, seat);
    else reply(ok ? '그사이 판이 진행됐어요' : '상대가 거절했어요');
  } else if (msg.t === 'answer' && S.asking) {
    const { kind, ply } = S.asking;
    S.asking = null;
    if (!msg.ok) return toast('상대가 거절했어요');
    if (S.ply === ply || kind === 'rematch' || kind === 'swap') perform(kind, S.hostSide);
  }
}

async function onGuestMessage(msg) {
  if (msg.t === 'sync' && Object.hasOwn(RULES, msg.game)) {
    const before = S?.game === msg.game ? S.state : null;
    const fresh = !S || S.game !== msg.game || msg.ply === 0 || S.ply > msg.ply;
    const same = S && S.ply === msg.ply && S.game === msg.game;
    S = { mode: 'guest', game: msg.game, opts: msg.opts, hostSide: msg.hostSide, ply: msg.ply, state: msg.state, history: [], seat: msg.seat, here: msg.here, nicks: Array.isArray(msg.nicks) ? msg.nicks.map(cleanNick) : [] };
    waiting = false;
    if (same) return render(); // 거절된 수나 재접속: 화면만 다시
    ui.sel = null;
    ui.drag = null;
    ui.pend = null;
    if (fresh || (before?.over && !msg.state.over)) { resetUi(); closeModal?.(null); }
    showScreen('game');
    present(before, msg.anim && before && !document.hidden ? msg.anim : null);
  } else if (msg.t === 'ask' && Object.hasOwn(ASK, msg.kind)) {
    const ok = await askMe(msg.kind);
    net?.send({ t: 'answer', ok });
  } else if (msg.t === 'chat') {
    chat.add(msg.m);
  } else if (msg.t === 'chatlog') {
    chat.setLog(msg.log);
  } else if (msg.t === 'toast') {
    toast(String(msg.text).slice(0, 80));
  } else if (msg.t === 'full') {
    leave();
    modal('이 방은 자리가 모두 찼어요', [['확인', true, 'primary']]);
  } else if (msg.t === 'bye') {
    leave();
    modal('방장이 방을 닫았어요', [['확인', true, 'primary']]);
  }
}

const roomUrl = (code) => `${location.origin}${location.pathname}?room=${code}`;

/** 방장 화면에 보이는 연결 상태 */
function hostStatus(dropped = false) {
  const n = nSeats();
  if (n <= 2) return net?.connected ? '상대와 연결됨' : dropped ? '상대 연결이 끊겼어요 — 다시 들어오기를 기다려요' : '상대를 기다리는 중 — 링크를 보내 주세요';
  const here = 1 + (net?.ids().length || 0);
  return here >= n ? `${n}명 모두 연결됨` : `${here}/${n}명 연결됨 — 링크를 보내 주세요`;
}

function openRoom(code, resume) {
  if (!resume) chat.reset();
  room = { code, status: '방을 만드는 중…' };
  history.replaceState(null, '', `?room=${code}`);
  net = hostRoom(code, {
    resume,
    ready: () => { setStatus(hostStatus()); save(); },
    hello: (id) => !!S && assignSeat(id) != null,
    taken: () => {
      if (resume) { leave(); return toast('방을 다시 열지 못했어요. 새로 만들어 주세요'); }
      net.close();
      openRoom(makeCode(), false);
    },
    joined: (id) => { net.sendTo(id, { t: 'chatlog', log: chat.log }); setStatus(hostStatus()); toast(nSeats() > 2 ? `${sideName(S.seats[id])} 자리에 참가했어요` : '상대가 들어왔어요'); save(); sync(); render(); },
    left: () => { if (S) S.asking = null; setStatus(hostStatus(true)); sync(); render(); },
    message: onHostMessage,
    error: setStatus,
  });
}

function join(code) {
  net?.close();
  S = null;
  resetUi();
  chat.reset();
  room = { code, status: '방에 연결하는 중…' };
  history.replaceState(null, '', `?room=${code}`);
  net = joinRoom(code, clientId, {
    joined: () => { setStatus('상대와 연결됨'); if (myNick) net.send({ t: 'nick', nick: myNick }); render(); },
    left: () => { waiting = false; setStatus('연결이 끊겼어요 — 다시 연결하는 중…'); render(); },
    message: onGuestMessage,
    error: setStatus,
  });
  showScreen('game');
  render();
}

function leave() {
  closeModal?.(null);
  chat.reset();
  net?.close();
  net = null;
  room = null;
  S = null;
  resetUi();
  sessionStorage.removeItem('bg-host');
  history.replaceState(null, '', location.pathname);
  showScreen('home');
}

async function share() {
  const url = roomUrl(room.code);
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { return await navigator.share({ title: '보드게임 같이 하자', url }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('참가 링크를 복사했어요');
  } catch {
    modal(`이 주소를 보내 주세요\n${url}`, [['확인', true, 'primary']]);
  }
}

/* ───────────── 화면 ───────────── */
function showScreen(name) {
  $('home').hidden = name !== 'home';
  $('game').hidden = name !== 'game';
  $('back').hidden = name === 'home';
  if (name === 'home') { $('title').textContent = '보드게임 모음'; renderHome(); }
}

function showGame() {
  showScreen('game');
  render();
}

function renderHome() {
  $('cards').replaceChildren(...Object.values(RULES).map(({ meta }) => {
    const c = el('canvas', { width: 240, height: 240, 'aria-hidden': 'true' });
    icon(c.getContext('2d'), meta.id);
    return el('button', { class: `card${picked === meta.id ? ' on' : ''}`, 'aria-pressed': String(picked === meta.id), onclick: () => { picked = meta.id; renderHome(); } },
      c, el('b', {}, meta.name), el('span', {}, BLURB[meta.id]));
  }));

  const { meta } = RULES[picked];
  const saved = JSON.parse(localStorage.getItem(`bg-opt-${picked}`) || '{}');
  const vals = Object.fromEntries(meta.options.map((o) => [o.key, saved[o.key] ?? o.choices[0][0]]));
  const seatCount = meta.seats ? meta.seats(vals) : 2;
  const select = (key, label, choices) => el('label', {}, el('span', {}, label),
    el('select', { id: `opt-${key}`, onchange: (e) => { saved[key] = e.target.value; localStorage.setItem(`bg-opt-${picked}`, JSON.stringify(saved)); if (meta.seats) renderHome(); } },
      ...choices.map(([v, text]) => el('option', { value: v, selected: saved[key] === v }, text))));
  $('options').replaceChildren(...meta.options.map((o) => select(o.key, o.label, o.choices)));

  const opts = () => Object.fromEntries(meta.options.map((o) => [o.key, $(`opt-${o.key}`).value]));
  const actions = [];
  if (room && S?.mode === 'host') {
    actions.push(el('button', { class: 'primary', onclick: () => {
      S = { mode: 'host', game: picked, opts: opts(), hostSide: seatCount > 2 ? 0 : S.hostSide, state: newState(picked, opts()), history: [], ply: 0, seats: S.seats, order: S.order };
      reseat();
      resetUi();
      showGame();
      sync();
      save();
    } }, `이 방에서 ${meta.name} 시작`), el('button', { onclick: showGame }, '하던 판으로'), el('button', { onclick: leave }, '방 닫기'));
  } else {
    if (seatCount === 2) {
      const side = el('select', { id: 'opt-side' },
        el('option', { value: '0' }, `내가 ${meta.sides[0]} (먼저)`),
        el('option', { value: '1' }, `내가 ${meta.sides[1]}`),
        el('option', { value: 'r' }, '무작위'));
      $('options').append(el('label', {}, el('span', {}, '온라인 내 편'), side));
    } else {
      $('options').append(el('p', { class: 'hint' }, `온라인: 방장이 1번 자리에서 시작하고, 나머지 ${seatCount - 1}명이 링크로 들어오면 시작돼요. 한 기기에서는 ${seatCount}명이 돌아가며 해요.`));
    }
    actions.push(
      el('button', { class: 'primary', onclick: () => { history.replaceState(null, '', location.pathname); start('local', picked, opts()); } }, seatCount > 2 ? `이 기기에서 ${seatCount}명이 하기` : '이 기기에서 둘이 하기'),
      el('button', { class: 'primary alt', onclick: () => {
        if (!window.Peer) return toast('온라인 기능을 불러오지 못했어요');
        const v = $('opt-side')?.value ?? '0';
        const hostSide = v === 'r' ? crypto.getRandomValues(new Uint8Array(1))[0] % 2 : +v;
        room = { code: makeCode() };
        start('host', picked, opts(), hostSide);
        openRoom(room.code, false);
        render();
      } }, '참가 링크 만들기'),
    );
  }
  $('actions').replaceChildren(...actions);
  $('joinbox').hidden = !!(room && S?.mode === 'host');
}

function icon(g, id) {
  g.scale(2, 2);
  const stone = (x, y, r, black) => drawStone(g, x, y, r + 1, black, 1, x + y);
  const plank = () => { g.save(); g.scale(0.12, 0.12); wood(g, 1000, 1000); g.restore(); };
  const grid = () => { plank(); g.strokeStyle = '#4a2c10'; g.lineWidth = 2; for (let v = 20; v <= 100; v += 20) { g.beginPath(); g.moveTo(v, 0); g.lineTo(v, 120); g.moveTo(0, v); g.lineTo(120, v); g.stroke(); } };
  if (id === 'gomoku') { grid(); for (let i = 0; i < 5; i++) stone(20 + i * 20, 100 - i * 20, 9.5, true); stone(40, 40, 9.5); stone(60, 80, 9.5); }
  else if (id === 'baduk') { grid(); for (const [x, y] of [[40, 40], [60, 60], [40, 80]]) stone(x, y, 9.5, true); for (const [x, y] of [[80, 40], [80, 60], [60, 40], [80, 80]]) stone(x, y, 9.5); }
  else if (id === 'chess') { g.drawImage(chessBoard(), 0, 0, 800, 800, 0, 0, 120, 120); loadPieces(() => chessPiece(g, 'n', 14, 14, 92)); }
  else if (id === 'janggi') {
    grid();
    janggiPiece(g, 'k', 60, 57, false, 1.08);
  } else if (id === 'orbit') {
    g.fillStyle = '#1d2450'; g.fillRect(0, 0, 120, 120);
    g.strokeStyle = '#e6b566'; g.lineWidth = 5; g.strokeRect(22, 22, 76, 76);
    g.strokeStyle = '#6fd3c7'; g.strokeRect(47, 47, 26, 26);
    stone(22, 47, 12, true); stone(47, 98, 12, true); stone(73, 22, 12); stone(73, 73, 12);
  } else if (id === 'gomokuN') {
    grid();
    stone(40, 40, 9.5, true); stone(60, 40, 9.5, false); stone(80, 40, 9.5, 'red'); stone(100, 40, 9.5, 'blue');
    stone(60, 60, 9.5, true); stone(80, 60, 9.5, false); stone(100, 60, 9.5, 'red');
    stone(80, 80, 9.5, true); stone(100, 80, 9.5, false); stone(100, 100, 9.5, true); stone(60, 80, 9.5, 'blue'); stone(40, 60, 9.5, 'red');
  } else if (id === 'quoridor') {
    plank();
    for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(120,75,30,.55)'; g.beginPath(); g.roundRect(10 + (i % 3) * 34, 10 + ((i / 3) | 0) * 34, 28, 28, 4); g.fill(); }
    g.fillStyle = '#5a3516';
    g.beginPath(); g.roundRect(10, 38, 62, 6, 3); g.fill();
    g.beginPath(); g.roundRect(72, 44, 6, 62, 3); g.fill();
    stone(24, 92, 12, true); stone(58, 24, 12, false);
  } else if (id === 'alkkagiN') {
    plank();
    for (const [x, y, k] of [[34, 98, true], [60, 98, true], [18, 36, false], [18, 62, false], [86, 22, 'red'], [60, 22, 'red'], [102, 62, 'blue'], [102, 88, 'blue']]) stone(x, y, 9.5, k);
    stone(58, 60, 12, true);
    g.strokeStyle = '#c8412b'; g.lineWidth = 5; g.beginPath(); g.moveTo(58, 52); g.lineTo(58, 36); g.moveTo(58, 36); g.lineTo(52, 43); g.moveTo(58, 36); g.lineTo(64, 43); g.stroke();
  } else { plank(); stone(34, 88, 17, true); stone(78, 44, 17); g.strokeStyle = '#c8412b'; g.lineWidth = 6; g.beginPath(); g.moveTo(47, 75); g.lineTo(64, 58); g.moveTo(64, 58); g.lineTo(50, 61); g.moveTo(64, 58); g.lineTo(61, 72); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(94, 30); g.lineTo(108, 16); g.moveTo(99, 40); g.lineTo(114, 32); g.moveTo(84, 24); g.lineTo(90, 8); g.stroke(); }
}

const facingPref = (game) => (localStorage.getItem(`bg-facing-${game}`) ?? (game === 'chess' ? 'on' : 'off')) === 'on';

function renderRoom() {
  const bar = $('room');
  bar.hidden = !(room && online());
  chat.enable(!bar.hidden);
  if (bar.hidden) return;
  const ok = !!net?.connected;
  bar.className = ok ? 'ok' : '';
  $('room-code').textContent = room.code;
  $('room-status').textContent = room.status || '';
  $('share').hidden = ok && S?.mode === 'guest';
}

function playerInfo(side) {
  const s = S.state;
  if (s.game === 'chess') return captured(s.board, side);
  if (s.game === 'janggi') return `${janggiRules.score(s.board)[side]}점`;
  if (s.game === 'baduk') {
    if (s.phase === 'score' || s.over) { const r = badukRules.score(s); return `집 ${r.terr[side]} + 사석 ${r.caps[side]}${side === 1 ? ` + 덤 ${s.komi}` : ''} = ${r.total[side]}`; }
    return `따낸 돌 ${s.caps[side]}${side === 1 ? ` · 덤 ${s.komi}` : ''}`;
  }
  if (s.game === 'orbit') return `남은 구슬 ${8 - s.board.filter((c) => c === (side === 0 ? 'b' : 'w')).length}`;
  if (s.game === 'alkkagi' || s.game === 'alkkagiN') {
    const balls = ui.anim ? ui.anim.balls : s.pieces;
    const mine = balls.filter((p) => p.side === side && p.alive);
    const king = s.king && mine.some((p) => p.king) ? ' · 👑' : '';
    return `${s.team ? `${side % 2 ? '백' : '흑'} 팀 · ` : ''}남은 알 ${mine.length}${king}`;
  }
  if (s.game === 'gomokuN') return s.team ? `${side % 2 ? '백' : '흑'} 팀` : '';
  if (s.game === 'quoridor') return `남은 벽 ${s.walls[side]}`;
  return '';
}

/** 잡은 말을 작은 그림으로, 앞선 점수는 +n 으로 */
function captured(board, side) {
  const full = { q: 1, r: 2, b: 2, n: 2, p: 8 }, worth = { q: 9, r: 5, b: 3, n: 3, p: 1 };
  const theirs = (t) => (side === 0 ? t : t.toUpperCase());
  const taken = Object.entries(full).flatMap(([t, n]) => Array(Math.max(0, n - board.filter((c) => c === theirs(t)).length)).fill(theirs(t)));
  const material = (mine) => board.reduce((sum, c) => sum + ((c === c.toUpperCase()) === mine ? worth[c.toLowerCase()] || 0 : 0), 0);
  const lead = material(side === 0) - material(side !== 0);
  const pics = taken.map((p, i) => {
    const c = el('canvas', { width: 44, height: 44, class: `taken${i && taken[i - 1] === p ? ' same' : ''}`, 'aria-hidden': 'true' });
    loadPieces(() => chessPiece(c.getContext('2d'), p, 0, 0, 44));
    return c;
  });
  return lead > 0 ? [...pics, el('span', { class: 'lead' }, `+${lead}`)] : pics;
}

/** 3~4명 게임: 모두의 이름표를 한 줄에 */
function renderRoster(node) {
  node.className = 'roster';
  delete node.dataset.side;
  node.replaceChildren(...Array.from({ length: nSeats() }, (_, seat) => { const item = el('div'); renderPlayer(item, seat); return item; }));
}

function renderPlayer(node, side) {
  const s = S.state;
  const turn = !s.over && s.turn === side && !(s.phase === 'score');
  node.className = `player${turn ? ' turn' : ''}`;
  node.dataset.side = side;
  const color = s.cols?.[side];
  const nick = nickAt(side);
  const name = `${sideName(side)}${nick ? ` · ${nick}` : ''}${online() ? (side === mySide() ? ' (나)' : nick ? '' : ' (상대)') : ''}`;
  node.replaceChildren(
    el('i', { class: `chip ${S.game} s${side}${color ? ` c-${color === 'b' ? 'black' : color === 'w' ? 'white' : color === 'r' ? 'red' : color === 'u' ? 'blue' : color}` : ''}` }),
    el('b', {}, name),
    el('span', { class: 'info' }, ...[playerInfo(side)].flat()),
    el('em', {}, s.over ? (winnersOf(s.over).includes(side) && !ui.anim ? '승리' : '') : turn ? '차례' : s.phase === 'score' && s.accept[side] ? '계가 동의' : ''),
  );
}

function statusText() {
  const s = S.state;
  if (ui.anim) return VIEWS[S.game].busy;
  if (s.over) return `${!winnersOf(s.over).length ? '무승부' : `${s.over.label || sideName(s.over.winner)} 승리`} · ${s.over.reason}`;
  if (online() && !net?.connected) return S.mode === 'host' ? (nSeats() > 2 ? `참가자를 기다리는 중 (${1 + (net?.ids().length || 0)}/${nSeats()})` : '상대를 기다리는 중') : '다시 연결하는 중';
  if (online() && !hereAll()) return S.mode === 'host' ? `참가자를 기다리는 중 (${1 + net.ids().length}/${nSeats()})` : '다른 참가자를 기다리는 중';
  if (s.phase === 'setup') return `${sideName(s.turn)}의 상차림을 골라 주세요`;
  if (s.phase === 'score') return '계가: 죽은 돌을 눌러 표시한 뒤 둘 다 동의하세요';
  const whose = online() ? (s.turn === mySide() ? '내 차례' : nSeats() > 2 ? `${whoAt(s.turn)} 차례` : nickAt(s.turn) ? `${nickAt(s.turn)} 차례` : '상대 차례') : `${sideName(s.turn)} 차례`;
  if (s.bikjang) return `${whose} · 빅장! 풀거나 받아야 해요`;
  if (s.check) return `${whose} · ${S.game === 'janggi' ? '장군!' : '체크!'}`;
  if (S.game === 'janggi' && !s.last && s.passes) return `${whose} · 상대가 한 수 쉬었어요`;
  if (S.game === 'baduk' && s.passes) return `${whose} · 상대가 패스했어요`;
  if ((S.game === 'alkkagi' || S.game === 'alkkagiN') && (!online() || s.turn === mySide())) return `${whose} · 알을 당겼다가 놓으세요`;
  if (VIEWS[S.game].hint && mayAct()) return `${whose} · ${VIEWS[S.game].hint(s, ui)}`;
  return whose;
}

function controls() {
  const s = S.state, list = [];
  const btn = (label, fn, on = true, cls = '') => list.push(el('button', { class: cls, disabled: !on, onclick: fn }, label));
  const can = mayAct();
  const meGone = online() && !net?.connected;
  const multi = nSeats() > 2;

  for (const item of VIEWS[S.game].controls?.(s, ui, api, can) || []) btn(...item);
  if (ui.sel != null && VIEWS[S.game].grid && can) btn('여기에 두기', () => submit({ type: 'place', i: ui.sel }), true, 'primary');
  if (s.phase === 'setup') {
    for (const name of janggiRules.ARRANGE) btn(name, () => submit({ type: 'setup', name }), can, 'primary');
  } else if (s.phase === 'score') {
    const me = online() ? mySide() : s.turn;
    if (online()) btn(s.accept[me] ? '상대 동의 기다리는 중' : '계가 결과 동의', () => submit({ type: 'accept' }), can && !s.accept[me], 'primary');
    else btn('계가 확정', () => { commit({ type: 'accept' }, 0); commit({ type: 'accept' }, 1); }, !s.over, 'primary');
    btn('이어서 두기', () => submit({ type: 'resume' }), can);
  } else if (!s.over) {
    if (S.game === 'baduk') btn('패스', async () => { if (await confirmBox('이번 차례를 넘길까요?\n둘 다 패스하면 계가로 넘어가요', '패스')) submit({ type: 'pass' }); }, can);
    if (S.game === 'janggi') {
      if (s.bikjang) btn('빅장 받기 (비김)', () => submit({ type: 'bikjang' }), can, 'primary');
      btn('한 수 쉼', () => submit({ type: 'pass' }), can && !s.check && !s.bikjang);
      btn('점수 판정', () => request('judge'), !meGone);
    }
  }
  if (!s.over) {
    if (rules().meta.undo && !(multi && online())) btn('무르기', () => request('undo'), !meGone && !ui.anim && (S.mode === 'guest' || canUndo(online() ? mySide() : s.turn)));
    if (S.game !== 'alkkagi' && !multi && s.phase !== 'setup') btn('무승부', () => request('draw'), !meGone);
    if (!multi) btn('기권', async () => { if (await confirmBox('정말 기권할까요?', '기권')) submit({ type: 'resign' }); }, !meGone && !ui.anim);
  }
  btn('새 판', () => request('rematch'), true, s.over ? 'primary' : '');
  if (online() && !multi) btn('자리 바꿔 새 판', () => request('swap'));
  if (S.mode !== 'guest') btn('다른 게임', async () => {
    if (S.mode === 'host') { showScreen('home'); return; }
    if (!s.over && S.history.length && !(await confirmBox('지금 판을 버리고 나갈까요?', '나가기'))) return;
    leave();
  });
  $('controls').replaceChildren(...list);

  const toggles = [];
  const toggle = (label, key) => toggles.push(el('button', { class: ui[key] ? 'on' : '', 'aria-pressed': String(!!ui[key]), onclick: () => { ui[key] = !ui[key]; ui.sel = null; render(); } }, label));
  if (['chess', 'janggi'].includes(S.game)) toggle('판 뒤집기', 'turned');
  if (VIEWS[S.game].rotates) {
    toggles.push(el('button', { class: ui.quarter ? 'on' : '', 'aria-pressed': String(!!ui.quarter),
      onclick: () => { ui.quarter = (ui.quarter + (multi ? 1 : 2)) % 4; ui.sel = null; render(); } }, multi ? '판 돌리기' : '판 뒤집기'));
  }
  if (!online() && ['chess', 'janggi'].includes(S.game)) {
    toggles.push(el('button', { class: facingPref(S.game) ? 'on' : '', 'aria-pressed': String(facingPref(S.game)),
      onclick: () => { localStorage.setItem(`bg-facing-${S.game}`, facingPref(S.game) ? 'off' : 'on'); ui.sel = null; render(); } }, '마주 앉기 (말 돌리기)'));
  }
  if (VIEWS[S.game].grid || VIEWS[S.game].twoTap) toggle('두 번 눌러 착수', 'confirm');
  $('toggles').replaceChildren(...toggles);
}

function render() {
  if ($('game').hidden) return;
  renderRoom();
  if (!S) {
    $('title').textContent = '방 참가';
    $('board-wrap').hidden = true;
    for (const id of ['top', 'bottom', 'controls', 'toggles']) $(id).replaceChildren();
    $('bottom').hidden = false;
    $('top').className = $('bottom').className = 'player gone';
    $('status').textContent = '방장을 기다리는 중…';
    $('controls').replaceChildren(el('button', { onclick: leave }, '나가기'));
    return;
  }
  $('board-wrap').hidden = false;
  $('title').textContent = rules().meta.name;
  const flipBase = online() ? mySide() === 1 : false;
  ui.flip = ['chess', 'janggi'].includes(S.game) && flipBase !== ui.turned;
  // 자리마다 내 변이 아래로 오도록 판을 돌린다 (0=아래, 1=왼쪽, 2=위, 3=오른쪽)
  const n = nSeats(), edge = (seat) => (n === 2 ? seat * 2 : seat);
  ui.rot = VIEWS[S.game].rotates ? ((online() ? [0, 3, 2, 1][edge(mySide() ?? 0)] : 0) + ui.quarter) % 4 : 0;
  // 한 기기에서는 위쪽 사람의 말이 그 사람을 보도록 돌린다 (체스는 기본 켜짐)
  ui.facing = !online() && facingPref(S.game);
  // 온라인에서는 내 이름표가 항상 아래
  const bottom = online() ? mySide() : ui.flip ? 1 : 0;
  $('bottom').hidden = n > 2;
  if (n > 2) renderRoster($('top'));
  else {
    renderPlayer($('top'), 1 - bottom);
    renderPlayer($('bottom'), bottom);
  }
  $('status').textContent = statusText();
  controls();
  resize();
}

/* ───────────── 판 그리기와 입력 ───────────── */
const canvas = $('board');
const g = canvas.getContext('2d');

function resize() {
  if (!S) return;
  const [w, h] = VIEWS[S.game].dims(S.state);
  const wrap = $('board-wrap');
  const wide = matchMedia('(orientation: landscape) and (min-width: 700px)').matches;
  const maxW = wrap.clientWidth || window.innerWidth;
  // 가로 화면은 판 위에 실제로 남은 높이에 맞춘다
  const top = wrap.getBoundingClientRect().top + window.scrollY;
  const maxH = Math.max(280, window.innerHeight - (wide ? top + 12 : 260 + ($('room').hidden ? 0 : 50)));
  const scale = Math.min(maxW / w, maxH / h);
  const cssW = Math.floor(w * scale), cssH = Math.floor(h * scale);
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }
  redraw();
}

function redraw() {
  if (!S) return;
  const [w] = VIEWS[S.game].dims(S.state);
  g.setTransform(canvas.width / w, 0, 0, canvas.width / w, 0, 0);
  ui.canAct = mayAct();
  VIEWS[S.game].draw(g, S.state, ui);
  if (ui.anim && (S.game === 'alkkagi' || S.game === 'alkkagiN')) for (const node of document.querySelectorAll('.player[data-side]')) node.querySelector('.info').textContent = playerInfo(+node.dataset.side);
}

const api = {
  ui,
  get state() { return S.state; },
  get canAct() { return mayAct(); },
  submit,
  toast,
  redraw,
  refresh: render,
  promote: (side) => modal('어떤 말로 승진할까요?', [['퀸', 'q', 'primary'], ['룩', 'r'], ['비숍', 'b'], ['나이트', 'n'], ['취소', null]]),
};

function point(e) {
  const r = canvas.getBoundingClientRect();
  const [w, h] = VIEWS[S.game].dims(S.state);
  return { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * h };
}
let pressed = false;
canvas.addEventListener('pointerdown', (e) => {
  if (!S || !e.isPrimary) return;
  pressed = true;
  canvas.setPointerCapture(e.pointerId);
  VIEWS[S.game].down?.(point(e), api);
});
canvas.addEventListener('pointermove', (e) => {
  if (!S || !e.isPrimary) return;
  if (pressed) VIEWS[S.game].move?.(point(e), api);
  else if (e.pointerType === 'mouse') VIEWS[S.game].hover?.(point(e), api);
});
canvas.addEventListener('pointerup', (e) => {
  if (!S || !pressed || !e.isPrimary) return;
  pressed = false;
  const had = ui.sel;
  VIEWS[S.game].up(point(e), api);
  if (ui.sel != null && ui.sel !== had) play('select');
});
canvas.addEventListener('pointercancel', () => { pressed = false; ui.drag = null; redraw(); });

/* ───────────── 시작 ───────────── */
$('back').addEventListener('click', async () => {
  if (S?.mode === 'host' && !$('game').hidden) return showScreen('home');
  if (online() || S?.history.length || room) {
    if (!(await confirmBox(room ? '방에서 나갈까요?' : '지금 판을 버리고 나갈까요?', '나가기'))) return;
  }
  leave();
});
$('share').addEventListener('click', share);
$('join').addEventListener('submit', (e) => {
  e.preventDefault();
  const code = cleanCode($('code').value);
  if (code.length !== 4) return toast('방 코드 4글자를 입력해 주세요');
  if (!window.Peer) return toast('온라인 기능을 불러오지 못했어요');
  join(code);
});
const soundLabel = () => { $('sound').textContent = sound.on ? '🔊' : '🔇'; };
$('sound').addEventListener('click', () => { toggleSound(); soundLabel(); play('place'); });
soundLabel();
const root = document.documentElement;
const goFull = root.requestFullscreen || root.webkitRequestFullscreen;
if (!goFull) $('full').hidden = true;
$('full').addEventListener('click', () => {
  if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  else goFull.call(root)?.catch?.(() => {});
});
window.addEventListener('resize', resize);
window.addEventListener('beforeunload', (e) => { if (S?.mode === 'host' && net?.connected) e.preventDefault(); });
loadPieces(() => { if (S?.game === 'chess') redraw(); });

(function boot() {
  const code = cleanCode(new URLSearchParams(location.search).get('room'));
  if (code.length !== 4 || !window.Peer) return showScreen('home');
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem('bg-host')); } catch { /* 무시 */ }
  if (saved?.code === code && RULES[saved.S?.game]) {
    // 방장이 새로고침한 경우: 하던 판을 그대로 연다
    S = saved.S;
    chat.setLog(saved.chat);
    room = { code };
    openRoom(code, true);
    showGame();
  } else join(code);
})();
