// Dinheiro: cobra na saída, registra perdas, compra upgrades.
import { events } from '../core/events.js';

export function createEconomy(state, upgrades, T, supplies, R) {
  const rep = (d) => { state.rep = Math.max(0, Math.min(5, state.rep + d)); };
  for (const s of supplies) state.stock[s.id] ??= s.start;
  events.on('car:exit', ({ car }) => {
    let amount;
    const sp = car.special;
    if (sp) {
      const failed = sp.rule === 'noScrape' && car.scrapes > 0;
      amount = failed ? 0 : sp.price + car.tip;
      events.emit('say', { line: failed ? sp.lines.fail : sp.lines.win });
      rep(failed ? R.fail : R.good);
    } else {
      const factor = T.minFactor + (1 - T.minFactor) * Math.max(0, car.patience);
      amount = Math.max(0, Math.round(car.quoted * factor - (car.scrapeCost ?? car.scrapes * T.scrapePenalty) + car.tip));
      const q = car.quality ?? 0.5, tr = car.trait; // lavagem automática: serviço ok (sem gorjeta)
      if (tr?.id === 'exigente' && q < tr.minQuality) { amount = 0; events.emit('trait:result', { car, ok: false }); }
      if (tr?.id === 'pressa') { amount = Math.round(amount * (car.rushDone ? 2 : 0.5)); events.emit('trait:result', { car, ok: car.rushDone }); }
      rep(car.scrapes ? R.bad : q >= 0.7 ? R.good : R.ok);
      if (tr?.id === 'fiado' && amount > 0) {
        state.fiado.push({ amount, never: Math.random() < tr.neverPays });
        events.emit('money:fiado', { amount, x: car.x, y: car.y });
        state.stats.served++;
        return;
      }
    }
    state.cash += amount;
    state.stats.earned += amount;
    state.stats.served++;
    state.stats.tips = (state.stats.tips || 0) + (car.tip || 0);
    state.stats.byService = state.stats.byService || {};
    if (car.service) state.stats.byService[car.service] = (state.stats.byService[car.service] || 0) + 1;
    events.emit('money:earned', { amount, x: car.x, y: car.y });
  });

  events.on('customer:left', () => { state.stats.lost++; rep(R.left); });

  return {
    canBuy(id) {
      const u = upgrades.find((x) => x.id === id);
      return u && !state.owned.includes(id) && state.cash >= u.price;
    },
    buySupply(id) {
      const s = supplies.find((x) => x.id === id);
      if (!s || state.cash < s.price) return false;
      state.cash -= s.price;
      state.stock[id] = (state.stock[id] || 0) + s.pack;
      return true;
    },
    buy(id) {
      if (!this.canBuy(id)) return false;
      state.cash -= upgrades.find((x) => x.id === id).price;
      state.owned.push(id);
      events.emit('upgrade:bought', { id });
      return true;
    },
  };
}
