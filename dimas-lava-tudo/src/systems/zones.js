// Utilitário: carro inteiro dentro de uma área retangular.
import { carCorners } from '../entities/car.js';

const inside = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

export const isInZone = (car, zone) => carCorners(car).every((p) => inside(p, zone));

// Conta tempo parado dentro da zona; true quando completou.
export function stoppedIn(car, zone, dt, T, key = 'hold') {
  const ok = isInZone(car, zone) && Math.abs(car.speed) < T.maxSpeed;
  car[key] = ok ? car[key] + dt : 0;
  return car[key] >= T.hold;
}
