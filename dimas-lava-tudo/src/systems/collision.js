// Carro aproximado por 3 círculos contra retângulos sólidos (AABB).
import { events } from '../core/events.js';

export function carCircles(car) {
  const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
  const r = car.width / 2;
  const off = car.length / 2 - r;
  return [-off, 0, off].map((o) => ({ x: car.x + cos * o, y: car.y + sin * o, r }));
}

export function updateCollision(car, solids, dt, T) {
  car.scrapeCd = Math.max(0, car.scrapeCd - dt);
  let hit = false;

  for (const c of carCircles(car)) {
    for (const s of solids) {
      const px = Math.max(s.x, Math.min(c.x, s.x + s.w));
      const py = Math.max(s.y, Math.min(c.y, s.y + s.h));
      const dx = c.x - px, dy = c.y - py;
      const d = Math.hypot(dx, dy);
      if (d < c.r && d > 0.0001) {
        const push = c.r - d;
        car.x += (dx / d) * push; car.y += (dy / d) * push;
        c.x += (dx / d) * push; c.y += (dy / d) * push;
        hit = true;
      }
    }
  }

  if (hit) {
    const impact = Math.abs(car.speed);
    car.speed *= T.bounce;
    if (impact > T.scrapeMinSpeed && car.scrapeCd === 0) {
      car.scrapeCd = T.scrapeCooldown;
      car.scrapes++;
      // custo: carro caro e batida forte saem mais caro (R$ 5 a ~R$ 30)
      const cost = Math.max(5, Math.round((impact / 60) * 5 * (car.tier || 1)) * 5 / 5);
      car.scrapeCost = (car.scrapeCost || 0) + cost;
      events.emit('car:scrape', { car, cost });
    }
  }
}
