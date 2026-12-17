import { BOARD, R, MAXV, DT, createSim } from '../rules/alkkagi.js';
import { stone, wood, line, dot, ring } from './draw.js';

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

export const alkkagiView = {
  dims: () => [BOARD + PAD * 2, BOARD + PAD * 2],
  draw(g, s, ui) {
    g.fillStyle = '#23150b';
    g.fillRect(0, 0, BOARD + PAD * 2, BOARD + PAD * 2);
    g.save();
    g.translate(PAD, PAD);
    wood(g, BOARD, BOARD);
    for (let i = 0; i < 19; i++) {
      const c = 50 + i * 50;
      line(g, 50, c, 950, c, 1);
      line(g, c, 50, c, 950, 1);
    }
    for (const x of [200, 500, 800]) for (const y of [200, 500, 800]) dot(g, x, y, 6, '#3a2108');
    g.restore();

    const balls = ui.anim ? ui.anim.balls : s.pieces;
    balls.forEach((p, i) => {
      if (!p.alive) return;
      const [x, y] = view(p.x, p.y, ui.flip);
      stone(g, x, y, R, p.side === 0);
      if (!ui.anim && ui.canAct && p.side === s.turn && !s.over) ring(g, x, y, R + 7, ui.drag?.i === i ? '#e4572e' : 'rgba(255,255,255,.55)', 4);
    });
    if (ui.anim) {
      for (const f of ui.anim.falls) {
        const t = (performance.now() - f.at) / 450;
        if (t >= 1) continue;
        const [x, y] = view(f.x + f.vx * t * 0.06, f.y + f.vy * t * 0.06, ui.flip);
        stone(g, x, y, R * (1 - t * 0.6), f.side === 0, 1 - t);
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
    const anim = { balls: sim.balls, falls: [] };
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
        else sound('hit', e.power);
      }
      redraw();
      if (moving || anim.falls.some((f) => performance.now() - f.at < 450)) return requestAnimationFrame(frame);
      ui.anim = null;
      done();
    };
    requestAnimationFrame(frame);
  },
};
