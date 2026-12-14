// Carro do cliente: só dados. Comportamento fica nos sistemas.
// state: 'waiting' (sujo) → 'washing' → 'clean' → sai pela SAÍDA
export function createCar(def, { x, y, angle }, uid) {
  return {
    uid, id: def.id,
    x, y, angle, speed: 0, steer: 0,
    length: def.length, width: def.width,
    color: def.color, model: def.model, roof: def.roof, plate: def.plate,
    price: def.price, dirt: def.dirt,
    state: 'waiting',
    isClean: false,
    service: null, quoted: 0, washMul: 1,
    tip: 0, spots: [], special: null,
    accept: def.accept ?? 0.5, tier: def.tier ?? 1,
    patience: 1,
    washT: 0, washTotal: 1,
    hold: 0, scrapes: 0, scrapeCd: 0, scrapeCost: 0, handling: def.handling || null,
    seed: uid * 7919,
  };
}

export function carCorners(c) {
  const cos = Math.cos(c.angle), sin = Math.sin(c.angle);
  const hl = c.length / 2, hw = c.width / 2;
  return [[hl, hw], [hl, -hw], [-hl, -hw], [-hl, hw]].map(([lx, ly]) => ({
    x: c.x + lx * cos - ly * sin,
    y: c.y + lx * sin + ly * cos,
  }));
}

// Caixa alinhada (para colisão entre carros).
export function carAABB(c) {
  const pts = carCorners(c);
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  // encolhe um pouco: a caixa de carro girado é mais gorda que o carro
  const pad = 6;
  return { x: x + pad, y: y + pad, w: Math.max(...xs) - x - pad * 2, h: Math.max(...ys) - y - pad * 2 };
}
