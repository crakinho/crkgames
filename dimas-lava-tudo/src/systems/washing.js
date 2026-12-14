// Rampas: carro sujo parado em cima de rampa livre começa a lavar sozinho.
// Tolerante: basta o centro estar sobre a rampa e o carro apontar mais ou menos para frente.
import { events } from '../core/events.js';

export function onRamp(car, bay) {
  // centro em cima da rampa e alinhado com ela (de frente ou de ré)
  return car.x > bay.x + 25 && car.x < bay.x + bay.w - 10 &&
    car.y > bay.y + 14 && car.y < bay.y + bay.h - 14 &&
    Math.abs(Math.cos(car.angle)) > 0.82;
}

const has = (stock, uses) => Object.entries(uses).every(([k, n]) => (stock[k] || 0) >= n);

export function updateWashing(cars, bays, mods, dt, T, stock, services) {
  const started = [];

  // em qual rampa livre cada carro está parado (e há quanto tempo)
  for (const car of cars) {
    if (car.state !== 'waiting' || !car.service) { car.onBay = null; continue; }
    const bay = bays.find((b) => b.open && !b.car && onRamp(car, b));
    const still = bay && Math.abs(car.speed) < T.zones.maxSpeed;
    car.hold = still && car.onBay === bay.id ? car.hold + dt : 0;
    car.onBay = still ? bay.id : null;
  }

  for (const bay of bays) {
    if (!bay.open) continue;
    const occupant = bay.car && cars.find((c) => c.uid === bay.car);

    if (occupant) {
      if (!occupant.inSession) occupant.washT += dt;
      if (occupant.washT >= occupant.washTotal) {
        occupant.state = 'clean';
        occupant.isClean = true;
        bay.car = null;
        events.emit('wash:done', { car: occupant });
      }
      continue;
    }
    bay.car = null;

    for (const car of cars) {
      if (car.state !== 'waiting' || !car.service) continue;
      // o contador de "parado na rampa" é por carro (calculado uma vez, antes): uma rampa não zera o da outra
      if (car.onBay !== bay.id) continue;
      if (car.hold >= T.zones.hold) {
        let uses = services.find((s) => s.id === car.service).uses;
        if (!has(stock, uses)) {
          const miss = Object.keys(uses).find((k) => (stock[k] || 0) < uses[k]);
          const basic = services.find((s) => s.id === 'basica');
          car.service = 'basica';
          car.washMul = basic.timeMul;
          car.quoted = Math.max(5, Math.round((basic.price * car.tier) / 5) * 5);
          events.emit('stock:out', { id: miss, car });
          uses = basic.uses;
        }
        for (const [k, n] of Object.entries(uses)) stock[k] -= n;
        car.noStock = null;
        events.emit('stock:used', { uses });
        car.state = 'washing';
        car.bayX = bay.x; car.bayY = bay.y + bay.h / 2;
        car.speed = 0;
        car.hold = 0;
        car.washT = 0;
        // rampa com ajudante (Tião, Juninho): ele lava sozinho, no ritmo de gente, sem minigame
        car.byHelper = !!bay.lockedBy;
        car.washTotal = T.wash.baseTime * (car.byHelper ? T.wash.helperMul : T.wash.autoMul) * car.dirt * mods.washTimeMul * car.washMul;
        bay.car = car.uid;
        started.push(car);
        events.emit('wash:start', { car });
        break;
      }
    }
  }
  return started;
}
