// Objetos do pátio que mudam a cada dia: pneus, tambores, aspirador, cones, pallet de galões, moto do vizinho.
// Sorteio com semente do dia (mesmo dia = mesmo pátio). Nunca bloqueia rampa, vaga, portão nem escritório,
// e só aceita o sorteio se ainda houver caminho de carro do portão até todas as vagas e rampas.
import { planPath } from './pathfind.js';

const KINDS = [
  { kind: 'pneus', w: 44, h: 44 }, { kind: 'tambor', w: 52, h: 30 }, { kind: 'aspirador', w: 42, h: 30 },
  { kind: 'cones', w: 46, h: 14 }, { kind: 'pallet', w: 44, h: 36 }, { kind: 'moto', w: 50, h: 22 },
];

function rng(seed) { let s = (seed * 2654435761) % 4294967296; return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296); }
const hit = (a, b, m = 0) => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;

export function rollYard(day, level) {
  const r = rng(day * 97 + 13);
  const gateIn = [325, 612];
  const keepOut = [
    ...level.bays.map((b) => ({ x: b.x - 140, y: b.y - 20, w: b.w + 160, h: b.h + 40 })), // rampa + entrada dela
    ...level.queueSlots.map((s) => ({ x: s.x - 50, y: s.y - 60, w: 100, h: 150 })),         // vaga + manobra
    { x: 240, y: 500, w: 180, h: 200 },                                                      // portão
    { x: level.office.x - 30, y: level.office.y - 30, w: level.office.w + 60, h: level.office.d + 60 },
    ...level.props.map((p) => ({ x: p.x - 30, y: p.y - 30, w: 60, h: 60 })),               // cadeira do avô, isopor, cachorro
  ];
  const count = Math.min(5, 3 + Math.floor(day / 4));
  for (let attempt = 0; attempt < 80; attempt++) {
    const picked = [];
    for (let k = 0; k < count * 6 && picked.length < count; k++) {
      const t = KINDS[Math.floor(r() * KINDS.length)];
      const rot = r() < 0.5;
      const o = { kind: t.kind, w: rot ? t.h : t.w, h: rot ? t.w : t.h, rot };
      o.x = Math.round(60 + r() * (600 - o.w)); o.y = Math.round(60 + r() * (580 - o.h));
      if (keepOut.some((z) => hit(o, z)) || picked.some((p) => hit(o, p, 70))) continue;
      picked.push(o);
    }
    // ainda dá pra chegar em toda vaga e toda rampa?
    const ok = [...level.queueSlots.map((s) => [s.x, s.y + 70]), ...level.bays.map((b) => [b.x - 95, b.y + b.h / 2])]
      .every((to) => planPath(gateIn, to, [...level.walls, ...picked, { x: level.office.x, y: level.office.y, w: level.office.w, h: level.office.d }], { clear: 36 }));
    if (ok && picked.length >= 3) return picked;
  }
  return level.pillars; // sem sorteio válido: fica o pátio de sempre
}
