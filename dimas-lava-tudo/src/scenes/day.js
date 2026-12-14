// Fase do dia: orquestra os sistemas. Não desenha.
import { events } from '../core/events.js';
import { createCar, carAABB } from '../entities/car.js';
import { updateDriving } from '../systems/driving.js';
import { updateCollision } from '../systems/collision.js';
import { updateWashing } from '../systems/washing.js';
import { updateCustomers, pickCarDef } from '../systems/customers.js';
import { computeMods } from '../systems/upgrades.js';
import { createProps, updateProps } from '../systems/props.js';
import { startPath, followPath } from '../systems/autodrive.js';
import { planPath } from '../systems/pathfind.js';

const NO_INPUT = {};
// só dá pra dirigir depois que o cliente disse o que quer
const controllable = (c) => c.state === 'waiting' && !!c.service && !(c.deciding > 0);
const auto = (c) => c.state === 'arriving' || c.state === 'leaving';

export function createDay({ state, cfg, level, carDefs, upgrades, services, specials, traits, T }) {
  const mods = computeMods(state.owned, upgrades);
  if (!cfg.patience) mods.patienceMul = 0;
  if (state.broken) mods.washTimeMul *= 1.7; // máquina quebrada: jato velho, bem mais lento

  const bays = level.bays.map((b) => ({ ...b, open: !b.lockedBy || mods.unlocked.has(b.lockedBy), car: null }));
  const o = level.office;
  const solids = [...level.walls, ...level.pillars, ...(o ? [{ x: o.x, y: o.y, w: o.w, h: o.d }] : [])];
  // batente no fim de cada rampa: o carro para em cima dela em vez de passar direto pela ponta
  for (const b of level.bays) solids.push({ x: b.x + b.w - 6, y: b.y + 20, w: 14, h: b.h - 40 });
  const cars = [];
  const props = createProps(level.props);
  const slots = level.queueSlots.slice(0, cfg.slots);
  const script = cfg.spawns ? cfg.spawns.map((s) => ({ ...s })) : null;
  const specialQueue = (cfg.specials || []).map((s) => ({ ...s }));
  // movimento cresce devagar: pela reputação (atender bem traz gente) e um pouco a cada semana
  const week = Math.floor((state.day - 1) / 7);
  const spawnEvery = Math.max(T.day.spawnMin, T.day.spawnBase - state.rep * T.day.spawnRep - week * T.day.spawnWeek);
  // agenda de chegadas (alimenta a linha do tempo)
  let closing = false;
  // pedido do cliente é sorteado na agenda, pra aparecer na linha do tempo
  function rollTrait() {
    const pool = traits.filter((t) => t.minDay <= state.day || t.id === state.today?.trait);
    const w = (t) => t.weight * (t.id === state.today?.trait ? state.today.traitMul : 1);
    if (!cfg.timed || !pool.length || Math.random() >= T.traitChance * (state.today?.trait ? 1.5 : 1)) return null;
    let r = Math.random() * pool.reduce((a, t) => a + w(t), 0);
    return pool.find((t) => (r -= w(t)) <= 0) || pool[0];
  }
  const plan = [];
  let nextT = T.day.firstSpawn;
  function topUp() {
    if (script || closing) return;
    while (plan.filter((p) => !p.special).length < 4 && nextT < T.day.duration - 8) {
      plan.push({ t: nextT, def: pickCarDef(carDefs), trait: rollTrait() });
      // reputação alta = mais clientes
      nextT += spawnEvery * (state.today?.spawnMul ?? 1) * (0.75 + Math.random() * 0.5);
    }
    for (const s of specialQueue) {
      if (s.queued) continue;
      const sp = specials.find((x) => x.id === s.id);
      plan.push({ t: s.at, def: carDefs.find((d) => d.id === sp.car), special: sp });
      s.queued = true;
    }
    plan.sort((a, b) => a.t - b.t);
  }
  if (state.indicacao && cfg.timed) plan.push({ t: 2, def: carDefs.find((d) => d.id === 'santana'), indicado: true });
  topUp();
  let clock = 0;
  let endT = null;
  let selected = null;
  let uid = 0;

  // ---------- rotas automáticas que desviam de tudo (A* no pátio) ----------
  const GATE_IN = [325, 612];
  function blockersFor(self, targetBay) {
    const list = [...level.walls, ...level.pillars, ...(o ? [{ x: o.x, y: o.y, w: o.w, h: o.d }] : [])];
    for (const b of level.bays) if (b !== targetBay && b.id !== targetBay?.id) list.push({ x: b.x + 10, y: b.y + 22, w: b.w - 20, h: b.h - 44 });
    for (const c of cars) if (c !== self && !auto(c)) list.push({ x: c.x - c.length / 2, y: c.y - c.width / 2, w: c.length, h: c.width });
    for (const p of props) list.push({ x: p.x - 6, y: p.y - 6, w: 12, h: 12 });
    return list;
  }
  // caminho planejado de `from` até `to`; se não achar, vai reto (nunca trava o jogo)
  function route(car, from, to, bay = null) {
    const bl = blockersFor(car, bay);
    // folga generosa (a quina do carro varre na curva); se o pátio estiver apertado, tenta com menos
    return planPath(from, to, bl, { clear: 36 }) || planPath(from, to, bl, { clear: 28 }) || planPath(from, to, bl, { clear: 22 }) || [to];
  }

  const slotFree = (s, i) =>
    !cars.some((c) => c.slot === i && c.state === 'arriving') &&
    !cars.some((c) => !auto(c) && Math.hypot(c.x - s.x, c.y - s.y) < 60);

  // carro aparece na rua e entra pelo portão até a vaga
  function spawn(def, slotIndex, special = null, indicado = false, trait = null) {
    const i = slotIndex ?? slots.findIndex(slotFree);
    if (i < 0 || !slots[i] || !slotFree(slots[i], i)) return false;
    const s = slots[i];
    const [sx, sy] = level.paths.arrive[0];
    const car = createCar(special ? { ...def, color: special.color } : def, { x: sx, y: sy, angle: 0 }, ++uid);
    if (state.today?.dirtMul) car.dirt = Math.min(1.5, (car.dirt ?? 1) * state.today.dirtMul);
    if (trait) { car.trait = trait; if (trait.patienceMul) car.patienceMul = trait.patienceMul; }
    if (indicado) { car.indicado = true; car.accept = 1; car.tier *= 1.2; car.patienceMul = 0.6; }
    if (special) {
      car.special = special;
      car.patienceMul = special.patienceMul;
      setService(car, special.service);
    }
    car.state = 'arriving';
    car.slot = i;
    startPath(car, [...level.paths.arrive, ...route(car, level.paths.arrive[level.paths.arrive.length - 1], [s.x, s.y + 70]), [s.x, s.y]], 130);
    cars.push(car);
    events.emit('customer:entering', { car });
    return true;
  }

  const round5 = (v) => Math.max(5, Math.round(v / 5) * 5);
  // extras pedidos junto (secagem, pretinho): somam no preço e viram passos a mais na lavagem
  const EXTRA = { secar: { price: 5, label: 'secagem' }, pretinho: { price: 8, label: 'pretinho' }, cera: { price: 15, label: 'cera' }, interna: { price: 20, label: 'interna' } };
  const quote = (car, id) => round5((services.find((s) => s.id === id).price + (car.extras || []).reduce((a, x) => a + EXTRA[x].price, 0)) * car.tier);
  function setService(car, id) {
    const s = services.find((x) => x.id === id);
    car.service = id;
    car.washMul = s.timeMul;
    car.quoted = quote(car, id);
  }

  // o cliente escolhe: carro melhor e cliente exigente pedem mais; apressado pede o rápido
  function decide(car) {
    const r = Math.random(), t = car.trait?.id;
    let id;
    // extras: quem pede ducha/completa às vezes quer secar; com o kit, o pretinho no pneu
    car.extras = [];
    if (t !== 'pressa' && mods.extras.has('secar') && Math.random() < 0.4) car.extras.push('secar');
    if (mods.extras.has('pretinho') && Math.random() < 0.35) car.extras.push('pretinho');
    // história: cera chega na semana 3, limpeza interna na semana 5
    if (!state.rain && state.day >= 15 && Math.random() < 0.3) car.extras.push('cera');
    if (!state.rain && state.day >= 29 && Math.random() < 0.25) car.extras.push('interna');
    if (state.rain) id = r < 0.85 ? 'basica' : 'ducha'; // chuva: ninguém quer pagar completa
    else if (t === 'pressa') id = r < 0.75 ? 'ducha' : 'basica';
    else if (t === 'exigente') id = r < 0.7 ? 'completa' : 'ducha';
    else if (t === 'fiado' || t === 'pao-duro') id = r < 0.6 ? 'basica' : 'ducha';
    else { const pc = Math.min(0.75, car.accept * 0.55 + (car.tier - 1) * 0.12); id = r < pc ? 'completa' : r < pc + 0.5 ? 'ducha' : 'basica'; }
    setService(car, id);
    events.emit('service:chosen', { car, id, byClient: true });
  }

  // (legado) oferta pelo jogador — não é mais usada pela interface: quem escolhe é o cliente
  function choose(car, id) {
    if (car.service) return;
    if (id === 'recusar') {
      events.emit('customer:declined', { car });
      leave(car, true);
      return;
    }
    if (id === 'completa' && Math.random() > car.accept) {
      id = 'ducha';
      events.emit('service:refused', { car, x: car.x, y: car.y });
    }
    setService(car, id);
    events.emit('service:chosen', { car, id });
  }

  // minigame terminou: carro limpo, gorjeta pela qualidade (0..1)
  function finishWash(car, quality) {
    car.inSession = false;
    car.quality = quality;
    car.dirtView = null;
    car.foamLevel = 0;
    if (car.state !== 'washing') return;
    car.washT = car.washTotal;
    car.tip += Math.round(car.quoted * T.minigame.tipMax * quality);
    events.emit('wash:graded', { car, quality, x: car.x, y: car.y });
  }

  // corredor do portão: uma pista só (quem entra e quem sai passam no mesmo lugar). Um sentido por vez,
  // e na fila do mesmo sentido cada um espera o da frente andar.
  const COR = { x0: 225, x1: 425, y0: 585, y1: 870 };
  const inCor = (x, y) => x > COR.x0 && x < COR.x1 && y > COR.y0 && y < COR.y1;
  const dirOf = (c) => (c.state === 'arriving' ? 1 : 2);
  function gateWait(car, all = false) {
    const next = car.path?.[car.pathI];
    const inside = inCor(car.x, car.y);
    const entering = !inside && next && inCor(next.x, next.y) && Math.hypot(next.x - car.x, next.y - car.y) < 220;
    car._gw = false;
    for (const o of cars) {
      if (o === car || (!all && !auto(o) && !inCor(o.x, o.y))) continue;
      if (inside && o._gw && !inCor(o.x, o.y)) continue; // quem já está no corredor passa; quem espera pra entrar aguarda
      const dx = o.x - car.x, dy = o.y - car.y, d = Math.hypot(dx, dy);
      // alguém na frente, perto: espera (vale pra fila na rua e no corredor)
      const fwd = (Math.cos(car.angle) * dx + Math.sin(car.angle) * dy) * (next?.rev ? -1 : 1);
      const room = all && (o.state === 'washing' || o.state === 'clean' || (o.state === 'leaving' && o.pathI < 2)) ? 95 : 0; // espaço pra ele dar ré e sair da rampa
      if (d < (car.length + o.length) / 2 + 26 + room && fwd > d * 0.35) { car._gw = !inside; return true; }
      // sentido contrário ocupando o corredor: não entra
      if (entering && inCor(o.x, o.y) && (!auto(o) || dirOf(o) !== dirOf(car))) { car._gw = true; return true; }
    }
    return false;
  }

  function leave(car, angry) {
    car.state = 'leaving';
    const pts = car.y < 640 ? [...route(car, [car.x, car.y], GATE_IN), ...level.paths.leave] : level.paths.leave;
    startPath(car, pts, 150);
    if (selected === car) selected = pickNext();
  }

  function pickNext() {
    const free = cars.filter(controllable);
    free.sort((a, b) => (b.state === 'clean') - (a.state === 'clean') || a.patience - b.patience);
    return free[0] || null;
  }

  function remove(car) {
    cars.splice(cars.indexOf(car), 1);
    for (const b of bays) if (b.car === car.uid) b.car = null;
    if (selected === car) selected = pickNext();
  }

  function updateSpawns(dt) {
    if (closing) return;
    if (script) {
      for (const s of script) {
        if (!s.done && clock >= s.at) { s.done = true; spawn(carDefs.find((d) => d.id === s.car), s.slot); }
      }
      return;
    }
    // chega quando der a hora e tiver vaga; senão espera no portão
    if (plan[0] && clock >= plan[0].t && spawn(plan[0].def, undefined, plan[0].special, plan[0].indicado, plan[0].trait)) plan.shift();
    if (state.indicacao && cfg.timed) plan.push({ t: 2, def: carDefs.find((d) => d.id === 'santana'), indicado: true });
  topUp();
  }

  function checkEnd(dt) {
    if (cfg.timed) {
      state.dayTime -= dt;
      if (state.dayTime > 0) return false;
      state.dayTime = 0;
      if (!closing) {
        closing = true;
        plan.length = 0;
        events.emit('gate:closed');
      }
      // só fecha o dia quando o último carro sair
      if (cars.length) return false;
      endT = endT ?? 1.5;
      endT -= dt;
      return endT <= 0;
    }
    if (script.every((s) => s.done) && cars.length === 0) {
      endT = endT ?? 2;
      endT -= dt;
      return endT <= 0;
    }
    return false;
  }

  function update(dt, input) {
    clock += dt;
    if (checkEnd(dt)) { events.emit('day:end'); return; }
    updateSpawns(dt);

    if (input.cycle) {
      input.cycle = false;
      const pool = cars.filter(controllable);
      if (pool.length) selected = pool[(pool.indexOf(selected) + 1) % pool.length];
    }
    // o carro na rampa continua selecionado até o serviço acabar (você termina o que começou)
    if (!selected || !(controllable(selected) || selected.state === 'washing')) selected = pickNext();

    for (const car of [...cars]) {
      if (car.deciding > 0) {
        car.deciding -= dt;
        if (car.deciding <= 0) { decide(car); if (!selected || !controllable(selected)) selected = car; }
      }
      if (car.state === 'washing') { car.speed = 0; continue; }
      if (car.payOnExit && car.y > level.exit.lineY) { car.payOnExit = false; events.emit('car:exit', { car }); }
      if (auto(car)) {
        if (gateWait(car)) { car.speed = 0; continue; }
        const done = followPath(car, dt);
        if (done && car.state === 'arriving') {
          car.state = 'waiting';
          if (car.trait?.limit) car.rushLeft = car.trait.limit;
          car.angle = slots[car.slot].angle;
          car.slot = null;
          // o cliente desce, olha a placa e decide (quem escolhe o serviço é ele)
          if (!car.service) car.deciding = 1.4;
          events.emit('customer:arrive', { car });
          if (car.special) events.emit('say', { line: car.special.lines.arrive });
        } else if (done) remove(car);
        continue;
      }
      if (car.autoTo) {
        // qualquer comando manual assume o volante
        if (car === selected && (input.up || input.down || input.left || input.right)) car.autoTo = null;
        else {
          if (gateWait(car, true)) { car.speed = 0; continue; } // espera quem está saindo da rampa (ou ainda lavando)
          if (followPath(car, dt)) { car.autoTo = null; car.angle = 0; car.speed = 0; }
          continue;
        }
      }
      updateDriving(car, car === selected ? input : NO_INPUT, dt, T.driving);
      rampAssist(car, dt);
      const gate = car.state === 'clean' ? [] : [level.exit.gate];
      const others = cars.filter((o) => o !== car && !auto(o)).map(carAABB);
      updateCollision(car, solids.concat(gate, others), dt, T.collision);
    }

    updateProps(props, cars.filter((c) => !auto(c)), solids, dt);

    const started = updateWashing(cars, bays, mods, dt, T, state.stock, services);

    // lavado: o próprio cliente dá ré na rampa e sai pelo portão
    for (const car of cars) {
      if (car.state !== 'clean') continue;
      if (car.trait?.id === 'pressa') car.rushDone = car.rushLeft > 0;
      car.state = 'leaving';
      car.payOnExit = true;
      const bx = car.bayX ?? car.x - 120, by = car.bayY ?? car.y;
      const out = Math.cos(car.angle) > 0
        ? [[bx - 20, by, 'r'], [bx - 75, by, 'r']]   // entrou de frente: ré reta até sair da rampa
        : [[bx - 20, by], [bx - 75, by]];              // entrou de ré: sai de frente, reto
      const from = out[out.length - 1];
      startPath(car, [...out, ...route(car, [from[0], from[1]], GATE_IN), ...level.paths.leave], 140);
      if (selected === car) selected = pickNext();
    }

    const { left, exited } = updateCustomers(cars, level.exit, mods, dt, T);
    for (const car of left) { events.emit('customer:left', { car, x: car.x, y: car.y }); leave(car, true); }
    for (const car of exited) { events.emit('car:exit', { car }); leave(car, false); }
  }

  // entrando na rampa dirigindo: um "trilho" invisível endireita o carro e centraliza na pista,
  // mais forte quanto mais rápido (parado não mexe). Só ajuda quem já está quase alinhado (até ~35°).
  function rampAssist(car, dt) {
    // só ajuda quem já embicou: centro do carro em cima da rampa, quase reto e subindo.
    // Chegou torto ou de lado: sem ajuda, tem que manobrar.
    if (Math.abs(car.speed) < 3) return;
    const b = bays.find((q) => q.open && !q.car && car.x > q.x + 5 && car.x < q.x + q.w && car.y > q.y && car.y < q.y + q.h);
    if (!b) return;
    const tgt = Math.cos(car.angle) >= 0 ? 0 : Math.PI;
    const da = Math.atan2(Math.sin(tgt - car.angle), Math.cos(tgt - car.angle));
    if (Math.abs(da) > 0.25) return;
    const k = Math.min(1, Math.abs(car.speed) / 60) * dt;
    car.angle += da * Math.min(1, k * 1.6);
    car.y += (b.y + b.h / 2 - car.y) * Math.min(1, k * 0.8);
  }

  // tocar na rampa: o carro vai sozinho (desvia entre os pilares e sobe de frente)
  function sendToBay(car, bay) {
    if (!car || car.state !== 'waiting' || !car.service || !bay.open || bay.car) return false;
    const cy = bay.y + bay.h / 2;
    const pts = [...route(car, [car.x, car.y], [bay.x - 95, cy], bay), [bay.x - 35, cy], [bay.x + 115, cy]];
    startPath(car, pts, 110);
    car.autoTo = bay.id;
    return true;
  }
  function bayAt(p) { return bays.find((b) => b.open && p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h); }

  function selectAt(p) {
    let best = null, bestD = T.select.radius;
    for (const c of cars) {
      if (!controllable(c)) continue;
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < bestD) { best = c; bestD = d; }
    }
    if (best) selected = best;
  }

  return {
    EXTRA, cfg, level, cars, bays, props, slots, update, selectAt, sendToBay, bayAt, choose, finishWash, quote,
    get selected() { return selected; },
    get closing() { return closing; },
    get upcoming() { return plan.map((p) => ({ in: Math.max(0, p.t - clock), def: p.def, special: p.special, trait: p.trait, indicado: p.indicado })); },
    get focus() { return selected || null; }, // não segue carro chegando/saindo
  };
}
