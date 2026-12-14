// Objetos soltos (balde, cadeira, isopor, cachorro): empurráveis e derrubáveis.
import { events } from '../core/events.js';
import { carCircles } from './collision.js';

const KIND = {
  // raios na escala real (≈23 unidades por metro)
  chair:  { r: 8, mass: 1.0, falls: true },
  cooler: { r: 8, mass: 1.6, falls: true },
  bucket: { r: 4.5, mass: 0.6, falls: true },
  jug:    { r: 4.5, mass: 0.8, falls: true },
  dog:    { r: 9, mass: 2.0, falls: false },
};

export function createProps(defs) {
  return defs.map((d, i) => ({
    ...d, id: i, ...KIND[d.type],
    rot: d.rot || 0, vx: 0, vy: 0, vr: 0,
    fallen: false, fall: 0, flee: 0, hitCd: 0,
  }));
}

function resolveSolids(p, solids) {
  for (const s of solids) {
    const px = Math.max(s.x, Math.min(p.x, s.x + s.w));
    const py = Math.max(s.y, Math.min(p.y, s.y + s.h));
    const dx = p.x - px, dy = p.y - py, d = Math.hypot(dx, dy);
    if (d < p.r && d > 0.0001) {
      const nx = dx / d, ny = dy / d;
      p.x += nx * (p.r - d); p.y += ny * (p.r - d);
      const vn = p.vx * nx + p.vy * ny;
      if (vn < 0) { p.vx -= 1.4 * vn * nx; p.vy -= 1.4 * vn * ny; }
    }
  }
}

export function updateProps(props, cars, solids, dt) {
  for (const p of props) {
    p.hitCd = Math.max(0, p.hitCd - dt);

    // cachorro acorda e sai correndo quando carro chega perto
    if (p.type === 'dog') {
      p.flee = Math.max(0, p.flee - dt);
      const c = cars.find((c) => Math.abs(c.speed) > 5 && Math.hypot(c.x - p.x, c.y - p.y) < 110);
      if (c && p.flee === 0) {
        const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy) || 1;
        p.vx = (dx / d) * 160; p.vy = (dy / d) * 160;
        p.rot = Math.atan2(dy, dx);
        p.flee = 1.4;
        events.emit('dog:bark', { x: p.x, y: p.y });
      }
    }

    for (const c of cars) {
      for (const k of carCircles(c)) {
        const dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy);
        const min = p.r + k.r;
        if (d >= min || d < 0.0001) continue;
        const nx = dx / d, ny = dy / d;
        p.x += nx * (min - d); p.y += ny * (min - d);
        const hit = Math.max(Math.abs(c.speed), 30);
        p.vx += (nx * hit * 1.1) / p.mass;
        p.vy += (ny * hit * 1.1) / p.mass;
        p.vr += (Math.random() - 0.5) * hit * 0.08;
        c.speed *= 0.93;
        if (p.falls && Math.abs(c.speed) > 60) p.fallen = true;
        if (p.hitCd === 0 && Math.abs(c.speed) > 25) {
          p.hitCd = 0.5;
          events.emit('prop:hit', { prop: p, x: p.x, y: p.y });
        }
      }
    }

    p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    const f = Math.max(0, 1 - (p.type === 'dog' ? 1.5 : 4) * dt);
    p.vx *= f; p.vy *= f; p.vr *= Math.max(0, 1 - 3 * dt);
    resolveSolids(p, solids);
    if (p.fallen) p.fall = Math.min(1, p.fall + dt * 6);
  }
}
