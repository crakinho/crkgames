// Sinuca de 3 bolas (boteco): você contra o Nego Zé, alternando a vez.
// Derrubou bola, joga de novo. Quem derrubar a ÚLTIMA bola ganha.
// Mira: puxa da bola branca pra trás e solta (estilingue). Desenho em canvas 2D.
import { sfx } from '../audio/sfx.js';

export function createSinuca(root, { onEnd, level = 0, pot = 0 }) {
  // a cada rodada da escada o Nego Zé erra menos
  const ERR = [0.18, 0.11, 0.065, 0.035, 0.02][Math.min(4, level)];
  const el = document.createElement('div');
  el.className = 'sinuca';
  el.innerHTML = '<div class="sn-hint"></div><canvas></canvas><div class="sn-sub">puxa da bola branca pra trás e solta</div>';
  root.append(el);
  const cv = el.querySelector('canvas');
  const g = cv.getContext('2d');
  const hint = el.querySelector('.sn-hint');

  // mesa na vertical no celular em pé, na horizontal no resto
  const portrait = innerHeight > innerWidth;
  const LONG = 200, SHORT = 100;
  const W = portrait ? SHORT : LONG, H = portrait ? LONG : SHORT;
  const P = (a, c) => (portrait ? { x: c, y: LONG - a } : { x: a, y: c }); // a = ao longo da mesa, c = atravessado
  const R = 3.4, PR = 7, RAIL = 9;
  const pockets = [P(0, 0), P(LONG / 2, -1), P(LONG, 0), P(0, SHORT), P(LONG / 2, SHORT + 1), P(LONG, SHORT)];
  const ball = (p, color, n) => ({ ...p, vx: 0, vy: 0, in: false, color, n });
  const cueStart = P(50, 50);
  const cue = ball(cueStart, '#f4f1ea', 0);
  const objs = [ball(P(140, 50), '#e2b63a', 1), ball(P(146, 46.3), '#2f6aa3', 2), ball(P(146, 53.7), '#b8352b', 3)];
  const balls = [cue, ...objs];

  let turn = 'voce', aiming = null, moving = false, done = false, pottedThisShot = 0, scratched = false, shotsTotal = 0;
  let scale = 1;

  function fit() {
    const dpr = Math.min(devicePixelRatio, 2);
    const mw = Math.min(innerWidth - 24, 900), mh = innerHeight - 170;
    scale = Math.min(mw / (W + RAIL * 2), mh / (H + RAIL * 2));
    cv.width = (W + RAIL * 2) * scale * dpr; cv.height = (H + RAIL * 2) * scale * dpr;
    cv.style.width = `${(W + RAIL * 2) * scale}px`; cv.style.height = `${(H + RAIL * 2) * scale}px`;
    g.setTransform(scale * dpr, 0, 0, scale * dpr, RAIL * scale * dpr, RAIL * scale * dpr);
  }
  fit();
  addEventListener('resize', fit);

  const toTable = (e) => {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale - RAIL, y: (e.clientY - r.top) / scale - RAIL };
  };
  cv.addEventListener('pointerdown', (e) => {
    if (moving || done || turn !== 'voce') return;
    const p = toTable(e);
    if (Math.hypot(p.x - cue.x, p.y - cue.y) < 24) { aiming = p; cv.setPointerCapture(e.pointerId); }
  });
  cv.addEventListener('pointermove', (e) => { if (aiming) aiming = toTable(e); });
  cv.addEventListener('pointerup', () => {
    if (!aiming) return;
    const dx = cue.x - aiming.x, dy = cue.y - aiming.y;
    const pow = Math.min(60, Math.hypot(dx, dy));
    aiming = null;
    if (pow > 3) shoot(Math.atan2(dy, dx), pow / 60);
  });

  function shoot(ang, power) {
    const v = 90 + power * 300;
    cue.vx = Math.cos(ang) * v; cue.vy = Math.sin(ang) * v;
    sfx.ball(power + 0.3);
    moving = true; pottedThisShot = 0; scratched = false; shotsTotal++;
  }

  // Nego Zé: escolhe a bola e a caçapa com o corte mais fácil, erra um pouco
  function tonhao() {
    let best = null;
    for (const b of objs) {
      if (b.in) continue;
      for (const p of pockets) {
        const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy);
        const gx = b.x - (dx / d) * R * 2, gy = b.y - (dy / d) * R * 2;
        const sx = gx - cue.x, sy = gy - cue.y, sd = Math.hypot(sx, sy);
        const cut = (sx * dx + sy * dy) / (sd * d);
        const score = cut - d / 600 - sd / 900;
        if (!best || score > best.score) best = { score, ang: Math.atan2(sy, sx), dist: sd + d };
      }
    }
    const err = (Math.random() - 0.5) * ERR * 2;
    setTimeout(() => !done && shoot(best.ang + err, Math.min(1, 0.35 + best.dist / 260)), 900);
  }

  function physics(dt) {
    for (const b of balls) {
      if (b.in) continue;
      b.x += b.vx * dt; b.y += b.vy * dt;
      const f = Math.max(0, 1 - 2 * dt);
      b.vx *= f; b.vy *= f;
      if (Math.hypot(b.vx, b.vy) < 5) { b.vx = 0; b.vy = 0; }
      if (b.x < R) { b.x = R; b.vx *= -0.8; } if (b.x > W - R) { b.x = W - R; b.vx *= -0.8; }
      if (b.y < R) { b.y = R; b.vy *= -0.8; } if (b.y > H - R) { b.y = H - R; b.vy *= -0.8; }
      if (pockets.some((p) => Math.hypot(b.x - p.x, b.y - p.y) < PR)) {
        b.in = true; b.vx = b.vy = 0; sfx.pocket();
        if (b === cue) scratched = true;
        else { pottedThisShot++; lastPotter = turn; }
      }
    }
    for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i], b = balls[j];
      if (a.in || b.in) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= R * 2 || d === 0) continue;
      const nx = dx / d, ny = dy / d;
      const p = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (p > 0) { sfx.ball(p / 150); a.vx -= p * nx; a.vy -= p * ny; b.vx += p * nx; b.vy += p * ny; }
      const push = (R * 2 - d) / 2;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
    }
  }
  let lastPotter = null;

  function endOfShot() {
    moving = false;
    const left = objs.filter((b) => !b.in).length;
    if (left === 0) return finish(lastPotter === 'voce');
    if (scratched) { cue.in = false; Object.assign(cue, cueStart); }
    if (shotsTotal > 30) return finish(false);
    if (!pottedThisShot || scratched) turn = turn === 'voce' ? 'tonhao' : 'voce';
    if (turn === 'tonhao') tonhao();
  }

  function draw() {
    g.clearRect(-RAIL, -RAIL, W + RAIL * 2, H + RAIL * 2);
    g.fillStyle = '#5a3a22'; g.fillRect(-RAIL, -RAIL, W + RAIL * 2, H + RAIL * 2);
    g.fillStyle = '#2e6b3c'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#0d0d0d';
    for (const p of pockets) { g.beginPath(); g.arc(p.x, p.y, PR, 0, 7); g.fill(); }
    if (aiming) {
      const dx = cue.x - aiming.x, dy = cue.y - aiming.y, d = Math.hypot(dx, dy) || 1;
      g.strokeStyle = '#ffffff88'; g.lineWidth = 0.6; g.setLineDash([2, 2]);
      g.beginPath(); g.moveTo(cue.x, cue.y); g.lineTo(cue.x + (dx / d) * 70, cue.y + (dy / d) * 70); g.stroke();
      g.setLineDash([]);
      g.strokeStyle = '#c9a26b'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(aiming.x, aiming.y); g.lineTo(aiming.x - (dx / d) * 60, aiming.y - (dy / d) * 60); g.stroke();
    }
    for (const b of balls) {
      if (b.in) continue;
      g.fillStyle = b.color; g.beginPath(); g.arc(b.x, b.y, R, 0, 7); g.fill();
      if (b.n) { g.fillStyle = '#fff'; g.beginPath(); g.arc(b.x, b.y, 1.4, 0, 7); g.fill(); }
    }
    const left = objs.filter((b) => !b.in).length;
    hint.innerHTML = done ? '' : `${turn === 'voce' ? '<b>Sua vez</b>' : 'Vez do Nego Zé...'} · ${left} bola${left > 1 ? 's' : ''} · valendo <b>R$ ${pot * 2}</b>${level ? ` · rodada ${level + 1}` : ''}`;
  }

  let last = performance.now();
  function loop(now) {
    if (done) return;
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    for (let i = 0; i < 4; i++) physics(dt / 4);
    if (moving && balls.every((b) => b.in || (b.vx === 0 && b.vy === 0))) endOfShot();
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  function finish(win) {
    done = true;
    draw();
    el.insertAdjacentHTML('beforeend', `<div class="mg-grade">${win ? 'Derrubou a última!' : 'Nego Zé ganhou...'}</div>`);
    setTimeout(() => { removeEventListener('resize', fit); el.remove(); onEnd(win); }, 1400);
  }
}
