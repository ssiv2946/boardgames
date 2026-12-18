// 방 안의 채팅. 방장이 메시지를 받아 모두에게 다시 보내는 방식이라 순서가 모두 같다.
const MAX_LOG = 100;
export const MAX_TEXT = 200;
export const QUICK = ['👍', '좋은 수!', '잠시만요', '아쉽다 ㅠㅠ', 'ㅋㅋ', '한 판 더?'];

/** 메시지 한 줄로 정리한다 (공백 정리, 길이 제한). 비면 null */
export function cleanText(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
  return t || null;
}

/**
 * deps: { myId(): 내 구분값, send(text): 보내기, toast(text) }
 * 화면 요소는 index.html에 있다: #chatbtn #chatbadge #chat #chatlog #chatform #chatinput #chatquick #chatclose
 */
export function createChat(deps) {
  const $ = (id) => document.getElementById(id);
  const state = { log: [], unread: 0, open: false, enabled: false };
  const lastSeen = new Map(); // 보낸 사람별 마지막 시각 (방장이 도배를 막는 데 쓴다)

  const fmt = (ts) => new Date(ts).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });

  function line(m) {
    const li = document.createElement('li');
    const mine = m.cid === deps.myId();
    li.className = mine ? 'mine' : '';
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = mine ? `${m.name} (나)` : m.name;
    const time = document.createElement('time');
    time.textContent = fmt(m.ts);
    const body = document.createElement('p');
    body.textContent = m.text; // 항상 글자로만 넣는다
    const head = document.createElement('div');
    head.append(who, time);
    li.append(head, body);
    return li;
  }

  function paint() {
    const ul = $('chatlog');
    ul.replaceChildren(...state.log.map(line));
    if (!state.log.length) {
      const empty = document.createElement('li');
      empty.className = 'empty';
      empty.textContent = '아직 대화가 없어요';
      ul.append(empty);
    }
    ul.scrollTop = ul.scrollHeight;
  }

  function badge() {
    const b = $('chatbadge');
    b.hidden = !state.unread;
    b.textContent = state.unread > 9 ? '9+' : String(state.unread);
  }

  function setOpen(open) {
    state.open = open && state.enabled;
    $('chat').hidden = !state.open;
    $('chatbtn').classList.toggle('on', state.open);
    if (state.open) {
      state.unread = 0;
      badge();
      paint();
      if (!matchMedia('(pointer: coarse)').matches) $('chatinput').focus();
    }
  }

  const api = {
    get log() { return state.log; },
    get open() { return state.open; },
    /** 온라인 방에서만 버튼을 보여 준다 */
    enable(on) {
      state.enabled = !!on;
      $('chatbtn').hidden = !on;
      if (!on) setOpen(false);
    },
    reset() { state.log = []; state.unread = 0; lastSeen.clear(); badge(); setOpen(false); },
    /** 방장이 보내 준 지난 대화 */
    setLog(log) {
      state.log = Array.isArray(log) ? log.slice(-MAX_LOG).filter((m) => m && typeof m.text === 'string') : [];
      if (state.open) paint();
    },
    /** 새 메시지 하나 */
    add(m) {
      if (!m || typeof m.text !== 'string') return;
      state.log.push(m);
      if (state.log.length > MAX_LOG) state.log.shift();
      if (state.open) return paint();
      if (m.cid !== deps.myId()) {
        state.unread++;
        badge();
        deps.toast(`${m.name}: ${m.text.length > 30 ? m.text.slice(0, 30) + '…' : m.text}`);
      }
    },
    /** 방장이 받은 글을 검사해서 기록할 메시지로 만든다. 거절이면 null */
    accept(cid, name, text, now = Date.now()) {
      const t = cleanText(text);
      if (!t) return null;
      if (now - (lastSeen.get(cid) ?? 0) < 350) return null;
      lastSeen.set(cid, now);
      return { cid, name, text: t, ts: now };
    },
    toggle() { setOpen(!state.open); },
    close() { setOpen(false); },
  };

  $('chatbtn').addEventListener('click', () => api.toggle());
  $('chatclose').addEventListener('click', () => setOpen(false));
  $('chatform').addEventListener('submit', (e) => {
    e.preventDefault();
    const t = cleanText($('chatinput').value);
    if (!t) return;
    $('chatinput').value = '';
    deps.send(t);
  });
  $('chat').addEventListener('keydown', (e) => { if (e.key === 'Escape') { setOpen(false); $('chatbtn').focus(); } });
  const quick = $('chatquick');
  for (const q of QUICK) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = q;
    b.addEventListener('click', () => deps.send(q));
    quick.append(b);
  }
  return api;
}
