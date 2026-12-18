// PeerJS(WebRTC)로 방장 ↔ 참가자를 직접 연결한다. 방장이 게임 상태의 기준이다.
const PREFIX = 'ssivbg1-';
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BEAT = 2500, DEAD = 12000;

export const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => CHARS[n % CHARS.length]).join('');
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);

const newPeer = (id) => new window.Peer(id, { debug: 0, ...(window.__PEER_OPTIONS__ || {}) });

/** 연결 하나에 살아있는지 확인하는 신호를 붙인다 */
function wrap(conn, onData, onGone) {
  let seen = Date.now(), gone = false;
  const link = {
    send(msg) { if (!gone && conn.open) conn.send(msg); },
    close() { drop(false); },
    get alive() { return !gone && conn.open && Date.now() - seen < DEAD; },
  };
  const timer = setInterval(() => {
    if (Date.now() - seen > DEAD) return drop(true);
    link.send({ t: 'ping' });
  }, BEAT);
  function drop(notify) {
    if (gone) return;
    gone = true;
    clearInterval(timer);
    try { conn.close(); } catch { /* 이미 닫힘 */ }
    if (notify) onGone();
  }
  conn.on('data', (msg) => {
    seen = Date.now();
    if (!gone && msg && typeof msg === 'object' && msg.t !== 'ping') onData(msg, link);
  });
  conn.on('close', () => drop(true));
  conn.on('error', () => drop(true));
  return link;
}

/**
 * 방 만들기. 참가자는 최대 3명까지 연결된다.
 * on: ready(), taken(), hello(id)->받을지 여부, joined(id), left(id), message(msg, id), error(text)
 */
export function hostRoom(code, on) {
  let peer = null, closed = false, tries = 0;
  const links = new Map(); // 참가자 id → 연결
  const open = () => {
    peer = newPeer(PREFIX + code);
    peer.on('open', () => { tries = 0; on.ready(); });
    peer.on('connection', (conn) => {
      let link = null, id = null;
      link = wrap(conn, (msg) => {
        if (msg.t === 'hello') {
          const hid = String(msg.id || '').slice(0, 20);
          if (!hid || (id && id !== hid)) return;
          if ((!links.has(hid) && links.size >= 3) || on.hello(hid) === false) {
            link.send({ t: 'full' });
            setTimeout(() => link.close(), 500);
            return;
          }
          const old = links.get(hid);
          if (old && old !== link) old.close();
          id = hid;
          links.set(id, link);
          on.joined(id);
        } else if (id && links.get(id) === link) on.message(msg, id);
      }, () => { if (id && links.get(id) === link) { links.delete(id); on.left(id); } });
    });
    peer.on('disconnected', () => { if (!closed && !peer.destroyed) setTimeout(() => !closed && !peer.destroyed && peer.reconnect(), 1500); });
    peer.on('error', (e) => {
      if (closed) return;
      if (e.type === 'unavailable-id') {
        peer.destroy();
        // 새로고침 직후에는 서버가 이전 연결을 잠시 붙들고 있다
        if (on.resume && tries++ < 20) setTimeout(() => !closed && open(), 3000);
        else on.taken();
      } else if (peer.destroyed) {
        on.error('연결 서버에 접속하지 못했어요. 다시 시도하는 중…');
        setTimeout(() => !closed && open(), 4000);
      }
    });
  };
  open();
  return {
    sendTo(id, msg) { links.get(id)?.send(msg); },
    broadcast(msg) { for (const link of links.values()) link.send(msg); },
    kick(id) { const link = links.get(id); if (!link) return; link.send({ t: 'full' }); links.delete(id); setTimeout(() => link.close(), 500); },
    ids() { return [...links.keys()]; },
    get connected() { return links.size > 0; },
    close() { closed = true; for (const link of links.values()) link.send({ t: 'bye' }); setTimeout(() => peer?.destroy(), 200); },
  };
}

/**
 * 방 참가.
 * on: joined(), left(), message(msg), error(text)
 */
export function joinRoom(code, clientId, on) {
  let peer = null, link = null, closed = false, timer = null;
  const retry = (ms = 2500) => {
    if (closed) return;
    clearTimeout(timer);
    timer = setTimeout(connect, ms);
  };
  const connect = () => {
    if (closed) return;
    link?.close();
    link = null;
    peer?.destroy();
    peer = newPeer();
    const mine = peer;
    // 일정 시간 안에 열리지 않으면 처음부터 다시
    retry(9000);
    peer.on('open', () => {
      if (mine !== peer) return;
      const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      conn.on('open', () => {
        if (mine !== peer) return;
        clearTimeout(timer);
        link = wrap(conn, (msg) => on.message(msg), () => { link = null; on.left(); retry(); });
        link.send({ t: 'hello', id: clientId });
        on.joined();
      });
    });
    peer.on('error', (e) => {
      if (mine !== peer || closed || link) return;
      on.error(e.type === 'peer-unavailable' ? '방을 찾는 중… 방장이 화면을 켜 두었는지 확인해 주세요' : '연결 중 문제가 생겨 다시 시도해요');
      retry(3000);
    });
  };
  connect();
  return {
    send(msg) { link?.send(msg); },
    get connected() { return !!link; },
    close() { closed = true; clearTimeout(timer); link?.close(); peer?.destroy(); },
  };
}
