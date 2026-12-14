// Ciclo do cliente: paciência e passagem pelo portão.
export function updateCustomers(cars, exit, mods, dt, T) {
  const left = [], exited = [];
  const P = T.patience;

  for (const car of cars) {
    if (car.state === 'arriving' || car.state === 'leaving') continue;
    const rate =
      car.state === 'washing' ? P.waiting * P.washing :
      car.state === 'clean' ? P.clean : P.waiting;
    car.patience -= rate * mods.patienceMul * (car.patienceMul ?? 1) * dt;
    if (car.rushLeft != null) car.rushLeft -= dt;

    if (car.state === 'washing') car.patience = Math.max(P.washingFloor, car.patience);
    else if (car.patience <= 0) { left.push(car); continue; }

    if (car.state === 'clean' && car.y > exit.lineY) exited.push(car);
  }
  return { left, exited };
}

export function pickCarDef(defs) {
  const total = defs.reduce((s, d) => s + d.weight, 0);
  let r = Math.random() * total;
  for (const d of defs) if ((r -= d.weight) <= 0) return d;
  return defs[0];
}
