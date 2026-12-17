import { BOARD, R, MAXV, DT, createSim } from '../rules/alkkagi.js';
import { stone, wood, line, dot, ring, glow, cached, grain } from './draw.js';
import { burst } from '../fx.js';

const PAD = 70;
const PULL = 300; // 이만큼 당기면 최대 힘

const view = (x, y, flip) => (flip ? [PAD + BOARD - x, PAD + BOARD - y] : [PAD + x, PAD + y]);

function shotFrom(drag, flip) {
  let dx = drag.sx - drag.x, dy = drag.sy - drag.y;
  if (flip) { dx = -dx; dy = -dy; }
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 25) return null;
  const speed = (Math.min(len, PULL) / PULL) * MAXV;
  return { type: 'shot', i: drag.i, vx: (dx / len) * speed, vy: (dy / len) * speed, power: speed / MAXV };
}

/** 지금 가장 바짝 붙어 있는 두 알이 닿은 자리 */
function contact(balls) {
  let best = { x: -999, y: -999 }, gap = Infinity;
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i], b = balls[j];
      if (!a.alive || !b.alive) continue;
      const d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
      if (d < gap) { gap = d; best = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
    }
  }
  return best;
}

/** 탁자 위에 놓인 판 */
function table() {
  const size = BOARD + PAD * 2;
  return cached('alkkagi:table', size * 1.25, size * 1.25, (g) => {
    g.scale(1.25, 1.25);
    const bg = g.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size * 0.75);
    bg.addColorStop(0, '#3a2414');
    bg.addColorStop(1, '#150c05');
    g.fillStyle = bg;
    g.fillRect(0, 0, size, size);
    grain(g, size, size, 41, { dark: '0,0,0', light: '190,130,80', strength: 0.9 });
    g.translate(PAD, PAD);
    g.shadowColor = 'rgba(0,0,0,.75)';
    g.shadowBlur = 40;
    g.shadowOffsetY = 20;
    g.fillStyle = '#7a4f22';
    g.fillRect(0, 0, BOARD, BOARD + 14);
    g.shadowColor = 'transparent';
    wood(g, BOARD, BOARD);
    for (let i = 0; i < 19; i++) {
      const c = 50 + i * 50;
      line(g, 50, c, 950, c, 1);
      line(g, c, 50, c, 950, 1);
    }
    for (const x of [200, 500, 800]) for (const y of [200, 500, 800]) dot(g, x, y, 6, '#3a2108');
  });
}

export const alkkagiView = {
  dims: () => [BOARD + PAD * 2, BOARD + PAD * 2],
  draw(g, s, ui) {
    g.drawImage(table(), 0, 0, BOARD + PAD * 2, BOARD + PAD * 2);

    const balls = ui.anim ? ui.anim.balls : s.pieces;
    // 빠르게 미끄러지는 알의 꼬리
    if (ui.anim) {
      balls.forEach((p, i) => {
        const trail = (ui.anim.trails[i] ||= []);
        if (p.alive) trail.push([p.x, p.y]);
        if (trail.length > 9 || !p.alive) trail.shift();
        for (let k = 1; k < trail.length; k++) {
          const [x1, y1] = view(...trail[k - 1], ui.flip), [x2, y2] = view(...trail[k], ui.flip);
          if ((x2 - x1) ** 2 + (y2 - y1) ** 2 < 16) continue;
          g.strokeStyle = p.side === 0 ? `rgba(30,25,30,${k * 0.035})` : `rgba(255,252,240,${k * 0.055})`;
          g.lineWidth = R * 1.7 * (k / trail.length);
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(x1, y1);
          g.lineTo(x2, y2);
          g.stroke();
        }
      });
    }
    balls.forEach((p, i) => {
      if (!p.alive) return;
      const [x, y] = view(p.x, p.y, ui.flip);
      const mine = !ui.anim && ui.canAct && p.side === s.turn && !s.over;
      if (mine && ui.drag?.i === i) glow(g, x, y, R * 2.2, '255,120,60', 0.7);
      stone(g, x, y, R, p.side === 0, 1, i);
      if (mine) ring(g, x, y, R + 7, ui.drag?.i === i ? '#e4572e' : 'rgba(255,255,255,.6)', 4);
    });
    if (ui.anim) {
      for (const h of ui.anim.sparks) {
        const t = (performance.now() - h.at) / 300;
        const [x, y] = view(h.x, h.y, ui.flip);
        burst(g, x, y, t, 34 + Math.min(40, h.power / 25), '255,248,215', 10);
      }
      for (const f of ui.anim.falls) {
        const t = (performance.now() - f.at) / 450;
        if (t >= 1) continue;
        const [x, y] = view(f.x + f.vx * t * 0.06, f.y + f.vy * t * 0.06 + t * t * 26, ui.flip);
        stone(g, x, y, R * (1 - t * 0.6), f.side === 0, 1 - t);
        const [ex, ey] = view(f.x, f.y, ui.flip);
        ring(g, ex, ey, R + t * 60, `rgba(255,140,90,${0.8 * (1 - t)})`, 6 * (1 - t));
      }
    }
    const shot = ui.drag && shotFrom(ui.drag, ui.flip);
    if (shot) {
      const p = s.pieces[shot.i];
      const [x, y] = view(p.x, p.y, ui.flip);
      const sign = ui.flip ? -1 : 1;
      const ux = (sign * shot.vx) / (shot.power * MAXV), uy = (sign * shot.vy) / (shot.power * MAXV);
      const len = 60 + shot.power * 260;
      const ex = x + ux * len, ey = y + uy * len;
      const color = `hsl(${(1 - shot.power) * 110} 85% 45%)`;
      g.strokeStyle = color;
      g.fillStyle = color;
      g.lineWidth = 12;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x + ux * (R + 8), y + uy * (R + 8));
      g.lineTo(ex, ey);
      g.stroke();
      g.beginPath();
      g.moveTo(ex + ux * 34, ey + uy * 34);
      g.lineTo(ex - uy * 22, ey + ux * 22);
      g.lineTo(ex + uy * 22, ey - ux * 22);
      g.fill();
      g.setLineDash([10, 12]);
      g.lineWidth = 5;
      g.strokeStyle = 'rgba(255,255,255,.7)';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(ui.drag.x, ui.drag.y);
      g.stroke();
      g.setLineDash([]);
      // 힘 표시
      const label = `${Math.round(shot.power * 100)}%`;
      const ly = y > 140 ? y - 74 : y + 74;
      g.font = '800 34px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const w = g.measureText(label).width + 30;
      g.fillStyle = 'rgba(20,12,4,.8)';
      g.beginPath();
      g.roundRect(x - w / 2, ly - 25, w, 50, 25);
      g.fill();
      g.fillStyle = color;
      g.fillText(label, x, ly + 2);
    }
  },
  down(pt, api) {
    if (!api.canAct || api.ui.anim) return;
    const s = api.state;
    let best = -1, bd = (R * 2) ** 2;
    s.pieces.forEach((p, i) => {
      if (!p.alive || p.side !== s.turn) return;
      const [x, y] = view(p.x, p.y, api.ui.flip);
      const d = (x - pt.x) ** 2 + (y - pt.y) ** 2;
      if (d < bd) { bd = d; best = i; }
    });
    if (best >= 0) { api.ui.drag = { i: best, sx: pt.x, sy: pt.y, x: pt.x, y: pt.y }; api.refresh(); }
  },
  move(pt, api) {
    if (!api.ui.drag) return;
    api.ui.drag.x = pt.x;
    api.ui.drag.y = pt.y;
    api.redraw();
  },
  up(pt, api) {
    const drag = api.ui.drag;
    if (!drag) return;
    api.ui.drag = null;
    const shot = api.canAct && shotFrom({ ...drag, x: pt.x, y: pt.y }, api.ui.flip);
    if (shot) api.submit({ type: 'shot', i: shot.i, vx: shot.vx, vy: shot.vy });
    else api.refresh();
  },

  busy: '굴러가는 중…',
  animates: (move) => move.type === 'shot',

  /** 이전 배치에서 shot 을 다시 굴려 보여준다 */
  animate(prev, shot, ui, { redraw, sound, done }) {
    const sim = createSim(prev.pieces, shot);
    const anim = { balls: sim.balls, falls: [], sparks: [], trails: [] };
    ui.anim = anim;
    let start = null, stepped = 0, seen = 0, moving = true;
    const frame = (now) => {
      if (ui.anim !== anim) return; // 다른 화면으로 넘어감
      start ??= now;
      const target = document.hidden ? Infinity : Math.floor((now - start) / 1000 / DT);
      while (moving && stepped < target) { moving = sim.step(); stepped++; }
      for (; seen < sim.events.length; seen++) {
        const e = sim.events[seen];
        if (e.type === 'fall') { anim.falls.push({ ...e, at: performance.now() }); sound('fall'); }
        else {
          sound('hit', e.power);
          if (e.power > 120) anim.sparks.push({ ...contact(sim.balls), power: e.power, at: performance.now() });
        }
      }
      redraw();
      if (moving || [...anim.falls, ...anim.sparks].some((f) => performance.now() - f.at < 450)) return requestAnimationFrame(frame);
      ui.anim = null;
      done();
    };
    requestAnimationFrame(frame);
  },
};
