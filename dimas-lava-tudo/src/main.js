// Boot: carrega dados, monta módulos e alterna dia/noite.
import { TUNING } from './config/tuning.js';
import { events } from './core/events.js';
import { createState } from './core/state.js';
import { createInput } from './core/input.js';
import { startLoop } from './core/loop.js';
import { loadMaterialTextures } from './render/textures.js';
import { createScene3D } from './render/scene3d.js';
import { createEconomy } from './systems/economy.js';
import { createDay } from './scenes/day.js';
import { createTutorial } from './scenes/tutorial.js';
import { createHud } from './ui/hud.js';
import { createShop } from './ui/shop.js';
import { createOfficeUI } from './ui/office.js';
import { storyFor } from './systems/story.js';
import { createOverlay } from './ui/overlay.js';
import { createVaral } from './ui/varal.js';
import { createSession } from './minigames/session.js';
import { createDialogue } from './ui/dialogue.js';
import { createTimeline } from './ui/timeline.js';
import { createSinuca3D, endSeries, seriesPrompt } from './minigames/sinuca3d.js';
import { createShift } from './scenes/shift.js';
import { playScene } from './ui/intro.js';
import { playCinema as playIntro } from './ui/cinema.js';
import { rollYard } from './systems/yard.js';
import { computeMods } from './systems/upgrades.js';
import { createCrowd } from './ui/crowd.js';
import { createVignette } from './ui/vignette.js';
import { createNight } from './ui/night.js';
import { createMenu } from './ui/menu.js';
import { createBarUI } from './ui/bar.js';
import { sfx } from './audio/sfx.js';
import { save as saveReal, load as loadSave, clearSave } from './core/save.js';
// modo teste do bar: #bar no link OU o botão de atalho (recarrega com uma marca na sessão)
const BAR_TEST = location.hash === '#bar' || sessionStorage.getItem('barTest') === '1';
// protótipo do expediente a pé (Osmazin): #turno ou botão de teste
const TURNO = location.hash === '#turno' || sessionStorage.getItem('turnoTest') === '1';
sessionStorage.removeItem('turnoTest');
sessionStorage.removeItem('barTest');
const save = (s) => { if (!BAR_TEST && !TURNO) saveReal(s); };

const load = (p) => fetch(p).then((r) => r.json());
const [carDefs, level, upgrades, days, materials, services, specials, supplies, traits, bar] = await Promise.all([
  load('data/cars.json'),
  load('data/levels/garage-01.json'),
  load('data/upgrades.json'),
  load('data/days.json'),
  load('data/materials.json'),
  load('data/services.json'),
  load('data/specials.json'),
  load('data/supplies.json'),
  load('data/traits.json'),
  load('data/bar.json'),
  document.fonts.load('112px "Titan One"').catch(() => {}),
  document.fonts.load('800 44px "Nunito"').catch(() => {}),
]);

const canvas = document.getElementById('game');
const state = createState();
const input = createInput();
const mats = await loadMaterialTextures(materials);
const view = createScene3D(canvas, level, mats, TUNING.camera);
state.rep = TUNING.rep.start;
const economy = createEconomy(state, upgrades, TUNING.pay, supplies, TUNING.rep);
const hud = createHud();
const canDo = (id) => Object.entries(services.find((s) => s.id === id).uses).every(([k, n]) => (state.stock[k] || 0) >= n);
const varal = createVaral(document.getElementById('varal'), { quote: (car, id) => day.quote(car, id), canDo, onChoose: (car, id) => day.choose(car, id), onSelect: (car) => (car.state === 'washing' ? startWash(car) : day.selectAt(car)) });
const overlay = createOverlay(document.getElementById('overlay'), {
  onSelect: (car) => day.selectAt(car),
  onWash: startWash,
  busy: () => !!session,
});

// minigame de lavagem: câmera aproxima, jogo continua rodando em volta
const mgRoot = document.getElementById('mg');
let session = null;
const NO_INPUT = {};
function startWash(car) {
  if (session || car.state !== 'washing' || car.byHelper) return;
  const steps = [...services.find((s) => s.id === car.service).steps, ...(car.extras || [])];
  car.handWashed = true;
  session = createSession(mgRoot, car, steps, { view, toScreen: view.toScreen, lift: view.lift, hangover: state.hangover });
  view.zoomTo(car, 0.2);
}
function updateSession(dt) {
  if (!session) return;
  if (session.car.state !== 'washing') { session.cancel(); view.setYaw(0); }
  else session.update(dt);
  if (session.done) {
    day.finishWash(session.car, session.quality);
    view.zoomTo(null); view.setYaw(0);
    session = null;
  }
}

const dialogue = createDialogue(document.getElementById('dialogue'), { toScreen: view.toScreen, lift: view.lift, dimas: level.dimas });
const timeline = createTimeline(document.getElementById('timeline'));
const cars = () => day?.cars || [];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const LINES = {
  arrive: ['Dá uma geral aí, chefe?', 'Fala, campeão! Tá imundo, né?', 'Vim da roça, tá feio o negócio.', 'Capricha que hoje tem encontro.', 'Quanto tá a lavagem?'],
  refused: ['Tá caro! Só a ducha mesmo.', 'Completa? Nem a pau. Ducha.', 'Mês apertado, só ducha.'],
  left: ['Demorou demais, vou embora!', 'Tô com pressa, fui!', 'Aqui não volto mais.'],
  paidGood: ['Ficou um brinco!', 'Tá brilhando, parabéns!', 'Agora sim, hein!'],
  paidMeh: ['Tá... dá pro gasto.', 'Ficou meio manchado, hein.'],
};
// o cliente chega, pensa e diz o que quer (é ele quem escolhe o serviço)
const PEDIDO = {
  basica: ['Só uma água pra tirar a poeira, chefe.', 'Faz a básica aí, que o mês tá apertado.', 'Uma básica, rapidinho.'],
  ducha: ['Uma ducha caprichada, por favor.', 'Dá uma ducha nele, que tá feio o negócio.', 'Ducha! Vim da roça.'],
  completa: ['Completa, com cera. Hoje tem encontro.', 'Faz a completa que eu pago bem.', 'Quero ver brilhar: completa!'],
};
events.on('customer:arrive', ({ car }) => { if (!car.special && (car.indicado || car.trait)) dialogue.customer(car, car.indicado ? 'O Tião me indicou!' : car.trait.line, cars); });
events.on('service:chosen', ({ car, id, byClient }) => { if (byClient && !car.special) { const ex = (car.extras || []); const tail = ex.includes('interna') ? ' E dá um trato por dentro, tá uma zona.' : ex.includes('cera') ? ' Passa uma cera, quero brilhando.' : ex.includes('pretinho') ? ' E passa o pretinho no pneu!' : ex.includes('secar') ? ' E seca direitinho, hein.' : ''; dialogue.customer(car, pick(PEDIDO[id] || PEDIDO.ducha) + tail, cars); } });
events.on('customer:declined', ({ car }) => dialogue.customer(car, 'Ah é? Vou lavar em outro lugar então.', cars));
events.on('trait:result', ({ car, ok }) => dialogue.customer(car,
  car.trait.id === 'pressa' ? (ok ? 'Rápido, hein! Tá aqui o dobro.' : 'Demorou! Vou pagar metade.') : 'Isso tá lavado? Não pago!', cars));
events.on('service:refused', ({ car }) => dialogue.customer(car, pick(LINES.refused), cars));
events.on('customer:left', ({ car }) => dialogue.customer(car, pick(LINES.left), cars));
events.on('car:exit', ({ car }) => !car.special && !car.trait && dialogue.customer(car, pick(car.tip > 0 || car.scrapes === 0 ? LINES.paidGood : LINES.paidMeh), cars));

// falas avulsas do Vô Dimas (clientes especiais etc.)
let bark = null, barkT = 0;
events.on('say', ({ line }) => { bark = line; barkT = 4.5; });
events.on('stock:out', ({ id }) => events.emit('say', { line: `Acabou o ${supplies.find((s) => s.id === id).label}! Vai na lavagem básica, só água. Compra mais à noite.` }));
events.on('gate:closed', () => events.emit('say', { line: 'Seis da tarde, fechei o portão! Termina os que tão aí.' }));
const shop = createShop({ state, upgrades, supplies, economy, onBack: () => { shop.hide(); view.setOfficeStock(state.stock, state.trophies); }, rent: () => rentInfo() });
// escritório 3D: salinha com ícones; computador/telefone abrem a lousa da loja
const officeUI = createOfficeUI(document.getElementById('office-ui'), {
  state, supplies, toScreen: (n) => view.officeToScreen(n),
  onPc: () => shop.show('list'), onPhone: () => { shop.show('phone'); document.getElementById('phone').click(); },
  onBoard: () => { const r = rentInfo(), T2 = TUNING.terreno, pct = Math.min(100, Math.round(100 * (state.cofre || 0) / T2.price));
    const quebra = state.broken ? '<br><b style="color:#ff8a7a">Máquina quebrada!</b> Conserto: R$ 300.' : '';
    return quebra + (state.terreno ? `Terreno próprio! Caixa: <b>R$ ${state.cash}</b>` : `Caixa: <b>R$ ${state.cash}</b> · aluguel R$ ${r.next} em ${r.days}d<br>Cofrinho do terreno: <b>R$ ${state.cofre || 0} / ${T2.price}</b> · prazo: dia ${T2.deadlineDay}<div class="cofre-bar"><i style="width:${pct}%"></i></div>${state.debtDue ? '<b style="color:#ff8a7a">Devendo! Paga até o prazo.</b>' : ''}`); },
  onConsertar: () => { if (state.cash < 300) return 'Não dá: o conserto é R$ 300.'; state.cash -= 300; state.broken = false; state.fixed = true; save(state); sfx.coin(); return 'Seu Zeca consertou. Amanhã a máquina tá voando!'; },
  onGuardar: (v) => { const need = TUNING.terreno.price - (state.cofre || 0); // se o caixa fecha o terreno, guarda só o que falta (sem aluguel pra separar)
    const amt = v === 'tudo' ? (state.cash >= need ? need : Math.max(0, state.cash - rentInfo().next)) : Math.min(v, state.cash, need); if (amt <= 0) return 'Não sobra nada pra guardar agora (separa o aluguel primeiro).';
    state.cash -= amt; state.cofre = (state.cofre || 0) + amt; sfx.coin(); save(state);
    if (state.cofre >= TUNING.terreno.price) { state.cash += state.cofre - TUNING.terreno.price; state.cofre = TUNING.terreno.price; state.terreno = true; save(state); return 'FECHOU! O terreno é seu. Acabou o aluguel. O Vô vai querer comemorar no Naldo!'; }
    return `Guardou R$ ${amt}. Cofrinho: R$ ${state.cofre} de ${TUNING.terreno.price}.`; },
  onLeave: () => fade(() => { save(state); shop.hide(); officeUI.hide(); view.setMode('garage'); night.showMenu(); }),
});

let day = null;
let tutorial = null;
let time = 0;

function startDay() {
  state.day++;
  if (weekday() === 6) return startSunday();
  view.setGateHours(true); // abriu o expediente
  // depois do dia 12, os dias 4–12 voltam em ciclo (sempre com clientes especiais)
  const cfg = days.find((d) => d.day === state.day) || days[3 + ((state.day - 4) % (days.length - 3))];
  state.dayTime = TUNING.day.duration;
  state.stats = { earned: 0, served: 0, lost: 0 };
  state.today = state.tomorrow;
  // roteiro: fala do dia e efeitos (chuva, máquina quebrada, ajuda do doutor)
  const st = storyFor(state.day);
  if (st) {
    state.today = { ...(state.today || {}), spawnMul: (state.today?.spawnMul ?? 1) * (st.spawnMul ?? 1) };
    if (st.broken && !state.fixed) state.broken = true;
    if (st.doutor && !state.terreno) { state.cash += 500; }
    setTimeout(() => playScene([['avo', 'serio', st.say]]), 600);
  }
  state.rain = !!st?.rain;
  view.setOwned?.(!!state.terreno);
  view.setRain?.(state.rain);
  view.setNight(false);
  (inBarView = false, view.setMode('garage'));
  night.hide();
  sfx.setTheme(false);
  sfx.setRadio(true);
  view.setHangover(state.hangover);
  if (state.hangover) setTimeout(() => events.emit('say', { line: 'Ai, minha cabeça... Exagerei na cachaça.' }), 2500);
  // fiado de ontem: uns pagam, outros somem
  const due = state.fiado.splice(0);
  const got = due.filter((f) => !f.never).reduce((a, f) => a + f.amount, 0);
  const lostF = due.some((f) => f.never);
  state.cash += got;
  if (due.length) setTimeout(() => events.emit('say', { line: got ? `O pessoal do fiado acertou R$ ${got}.${lostF ? ' Mas teve um que sumiu...' : ''}` : 'O do fiado sumiu. Nunca mais vi.' }), 1500);
  const rIn = daysToSat() + 1;
  if (state.cash < 0 && state.debtDue) setTimeout(() => events.emit('say', { line: state.debtDue - state.day <= 0 ? `Último dia, Osmazin! Ou paga os R$ ${-state.cash} hoje, ou o Seu Ademar fecha o portão.` : `Tamo devendo R$ ${-state.cash} pro Seu Ademar. Ele deu até amanhã. Bora lavar!` }), 3500);
  else if (rIn === 1) { const falta = rentAmount() - state.cash; setTimeout(() => events.emit('say', { line: falta > 0 ? `Hoje vence o aluguel: R$ ${rentAmount()}. Tá faltando R$ ${falta}!` : `Hoje vence o aluguel, R$ ${rentAmount()}. Já tá separado, né?` }), 3500); }
  state.phase = 'day'; state.sunday = false;
  overlay.clear();
  dialogue.clear();
  session?.cancel(); session = null; view.zoomTo(null);
  tutorial?.dispose();
  tutorial = cfg.script === 'tutorial' ? createTutorial() : null;
  // pátio do dia: o tutorial usa o de sempre; depois, cada dia sorteia os objetos (sempre com passagem)
  level.basePillars ??= level.pillars;
  level.pillars = cfg.script ? level.basePillars : rollYard(state.day, { ...level, pillars: level.basePillars });
  view.setObstacles(level.pillars);
  day = createDay({ state, cfg, level, carDefs, upgrades, services, specials, traits, T: TUNING });
  state.indicacao = false;
  shop.hide();
}

// semana: dia 1 = segunda. Sábado (5) paga o aluguel; domingo (6) é folga, só bar e campeonato.
const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const weekday = (d = state.day) => (d - 1) % 7;
const daysToSat = (d = state.day) => (5 - weekday(d) + 7) % 7; // 0 = hoje é sábado
function startSunday() {
  // domingo: portão fechado, dia de folga. Energia cheia e o campeonato rolando no Naldo's.
  state.phase = 'night'; state.sunday = true; state.energy = bar.energy; state.stats = { earned: 0, served: 0, lost: 0 };
  view.setGateHours(false); view.setNight(true); night.hide(); shop.hide(); overlay.clear(); dialogue.clear();
  day = null; save(state);
  hud.update(state, { closing: true, supplies, rentIn: daysToSat() + 1, weekday: 'Dom', timed: false, duration: TUNING.day.duration });
  night.showMenu();
  setTimeout(() => events.emit('say', { line: 'Domingo é folga, Osmazin. Hoje tem campeonato no Naldo\'s!' }), 600);
}
const rentAmount = (d = state.day) => Math.min(TUNING.rent.max, TUNING.rent.base + TUNING.rent.step * Math.floor((d - 1) / 7));
const rentInfo = () => { const n = daysToSat(state.day + 1) + 1; return { next: rentAmount(state.day + n), days: n }; };

// transição de tela (escurece, troca, clareia)
const fadeEl = document.getElementById('fade');
function fade(fn) {
  fadeEl.classList.add('on');
  setTimeout(() => { fn(); setTimeout(() => fadeEl.classList.remove('on'), 60); }, 380);
}

// ---------- noite ----------
const night = createNight(document.getElementById('night'), {
  state, bar, toScreen: (x, y, h) => view.toScreen(x, y, h),
  places: { bar: { x: level.bar.x - 20, y: level.road.walkNear[0] - 30, h: 130 }, office: { x: level.office.x + level.office.w / 2, y: level.office.y + level.office.d, h: 110 }, home: { x: level.houses[1].x + 70, y: level.road.walkNear[0] - 40, h: 120 } },
  onOffice: () => fade(() => { view.setOfficeStock(state.stock, state.trophies); view.setMode('office'); officeUI.show(); }),
  onMenu: () => save(state),
  onBar: () => fade(() => { (inBarView = true, view.setMode('bar')); sfx.setRadio(false); sfx.setBarMusic(true);
    // comprou o terreno: festa no Naldo, uma vez
    if (state.terreno && !state.festa) { state.festa = true; state.energy = bar.energy + 2; save(state); barUI.show('Ó ELE! O dono do terreno chegou! Hoje a primeira rodada é por conta da casa, e o Vô não para de contar pra todo mundo.'); }
    else barUI.show(bar.lines.chegada); }),
  onSleep: () => {
    // noite do prazo (domingo do dia 28) sem o terreno: o Seu Ademar vende pra construtora
    if (!state.terreno && !state.freeMode && state.day >= TUNING.terreno.deadlineDay) { state.over = true; state.overWhy = 'construtora'; clearSave(); night.showMenu(); night.ending('ruim'); return; }
    fade(() => startDay());
  },
});
const barUI = createBarUI(document.getElementById('bar-ui'), {
  state, bar, toScreen: (n) => view.barToScreen(n), onAction: barAction,
  onLeave: () => fade(() => { if (BAR_TEST) { state.energy = bar.energy; state.cash = Math.max(state.cash, 500); barUI.show('Copos cheios de novo. (modo teste)'); return; } save(state); barUI.hide(); sfx.setRadio(false); sfx.setBarMusic(false); (inBarView = false, view.setMode('garage')); night.showMenu(); }),
});

events.on('day:end', () => {
  state.phase = 'night';
  state.rentPaid = 0;
  state.rentLate = 0;
  // sábado: salário dos ajudantes sai do caixa antes do aluguel
  state.wagesPaid = 0;
  if (weekday() === 5) { const w = computeMods(state.owned, upgrades).wages; if (w) { state.cash -= w; state.wagesPaid = w; } }
  if (weekday() === 5) {
    const amt = rentAmount();
    if (state.terreno) { /* terreno próprio: acabou o aluguel */ }
    else if (state.cash >= amt) { state.cash -= amt; state.rentPaid = amt; }
    else {
      // não deu: o Seu Ademar (dono do ponto) espera 2 dias, com 10% de multa. O caixa fica no vermelho.
      const multa = Math.round(amt * 0.1);
      state.cash -= amt + multa; state.rentPaid = amt; state.rentLate = multa;
      state.debtDue = state.day + 2;
    }
  }
  if (state.cash >= 0) state.debtDue = null;
  else if (state.debtDue && state.day >= state.debtDue) state.over = true; // prazo venceu devendo: despejo
  // meta do terreno: fala do Seu Ademar (apresenta no dia 2; comenta todo sábado); prazo estourado = vendeu pra construtora
  state.cofre ||= 0;
  const T2 = TUNING.terreno, falta = T2.price - state.cofre, semanas = Math.max(0, Math.ceil((T2.deadlineDay - state.day) / 7));
  if (!state.terreno) {
    if (!state.ademarMet && state.day >= 2) { state.ademarMet = true; state.ademarSay = `Ô Osmazin, papo reto: a construtora quer meu terreno pra fazer um posto. Te dou preferência: R$ ${T2.price} em ${semanas} semanas e o terreno é seu, acabou aluguel. Guarda no cofrinho do escritório.`; }
    else if (state.ademarMet && weekday() === 5) state.ademarSay = falta <= T2.price * 0.35 ? `Tá chegando, hein! Faltam R$ ${falta}. A construtora ligou de novo, mas segurei.` : falta > T2.price * 0.7 && semanas <= 4 ? `Tá devagar, Osmazin. Faltam R$ ${falta} e só ${semanas} semanas. Os homens do posto tão rondando.` : `Aluguel recebido. Faltam R$ ${falta} pro terreno, ${semanas} semanas.`;
    if (state.day >= T2.deadlineDay) { state.over = true; state.overWhy = 'construtora'; }
  }
  state.energy = bar.energy;
  state.tomorrow = pick(bar.tomorrow);
  state.known = false;
  state.hangover = false;
  state.indicacao = false;
  view.setNight(true);
  view.zoomTo({ x: 420, y: 700 }, 1.15);
  sfx.setRadio(false);
  overlay.clear();
  dialogue.clear();
  if (state.over) clearSave(); else save(state);
  night.showSummary(rentInfo());
});

let sinucaOn = false;
const vignette = createVignette(bar.rivais);
// quem fala na plateia reage com o corpo; quem é do contra (você errou) comemora, quem torce lamenta
const BAD = ['erro', 'branca', 'perdeu'];
const crowd = createCrowd({ lines: bar.plateia, toScreen: (n) => view.barToScreen(n),
  onSpeak: (id, kind) => view.pool.cast[id]?.userData.react(BAD.includes(kind) || kind === 'opp' ? 'frustra' : 'celebra') });
const NEGOZE_TAUNT = ['Sorte de principiante. Dobra?', 'Agora eu tô aquecido. Vai encarar?', 'Tá ficando sério, Osmazin...', 'Última chance de sair rico. Ou pobre.'];
// uma partida contra `opp`; o resto (escada, amistoso, campeonato) decide o que fazer com o resultado
async function match(opp, { level = 0, pot = 0, label = '', tally = null, keep = false }, done) {
  barUI.hide(); sinucaOn = true;
  await vignette.intro(opp, label === 'amistoso' ? '' : label || (pot ? `R$ ${pot * 2}` : ''));
  createSinuca3D(document.body, { pool: view.pool, gfx: view.gfx, opp, level, pot, label, tally, keep,
    onEvent: (kind) => crowd.react(kind, { opp }),
    async onEnd(win) { view.pool.cast[opp]?.userData.react(win ? 'frustra' : 'celebra'); view.pool.cast.dimas?.userData.react(win ? 'celebra' : 'frustra'); await vignette.react(opp, !win); if (!keep) { sinucaOn = false; barUI.show(); } done(win); } });
}
// fim de série: volta a câmera e o bar
const leaveSeries = () => { endSeries(view.pool, view.gfx); sinucaOn = false; barUI.show(); };
// desafio do Nego Zé: escada, cada vitória dobra o pote e ele fica mais difícil
// aposta de verdade: R$ 20 = uma partida; R$ 50 = melhor de 3 (placar riscado de giz na tabela).
// Quem perde dinheiro fica liso: depois de 2 derrotas valendo na semana, só volta a apostar na outra semana.
const weekOf = (d = state.day) => Math.floor((d - 1) / 7);
function lisoAte(opp) { const r = state.liso?.[opp]; return r && r.week === weekOf() && r.losses >= 2; }
function bet(opp, value) {
  state.cash -= value;
  const bo3 = value >= 50, need = bo3 ? 2 : 1, tally = { me: 0, opp: 0 };
  const next = () => match(opp, { level: opp === 'negoze' ? 1 : 0, pot: value, label: bo3 ? `melhor de 3 · R$ ${value * 2}` : `R$ ${value * 2}`, tally, keep: bo3 }, (win) => {
    tally[win ? 'me' : 'opp']++;
    if (tally.me < need && tally.opp < need) {
      seriesPrompt(`${tally.me} a ${tally.opp}. Risca no giz e bora de novo.`, next, () => { leaveSeries(); save(state); barUI.reply(opp, `Saiu no meio? Então os R$ ${value} ficam comigo.`); });
      return;
    }
    if (bo3) leaveSeries();
    if (tally.me >= need) {
      state.cash += value * 2;
      state.liso ??= {}; const r = state.liso[opp]?.week === weekOf() ? state.liso[opp] : { week: weekOf(), losses: 0 };
      r.losses++; state.liso[opp] = r;
      save(state);
      barUI.reply(opp, r.losses >= 2 ? `Pronto, me deixou liso. Só semana que vem, Osmazin.` : `Leva teus R$ ${value * 2}. Mas eu volto.`);
    } else { save(state); barUI.reply(opp, `Hahaha! Os R$ ${value} são meus.`); }
  });
  next();
}
const AMISTOSO = { negoze: ['Boa partida. Na próxima vale dinheiro.', 'Treino é treino, jogo é jogo.'], marreco: ['Sem aposta não tem graça, Dimas.', 'Tá, tá. Agora valendo?'], tiao: ['Rapaz, joguei bem hoje, né?', 'Ganhei ou perdi? Esqueci de contar.'] };
// campeonato da casa: semifinal contra Tião ou Marreco, final contra o Nego Zé
function campeonato() {
  // domingo da semana 3: final contra o Paulista, de fora, valendo R$ 1.000
  const grande = state.day >= 15 && state.day <= 21 && !state.paulistaDone;
  const prize = grande ? 1000 : bar.campeonato.prize;
  const semi = Math.random() < 0.5 ? 'tiao' : 'marreco';
  match(semi, { level: 1, label: 'semifinal', keep: true }, (win) => {
    if (!win) { leaveSeries(); save(state); barUI.reply('lucia', 'Caiu na semifinal. Ano que vem tem mais.'); return; }
    seriesPrompt(grande ? 'Passou! A final é contra o Paulista, o homem que veio de fora. Valendo mil!' : 'Passou! A final é contra o Nego Zé. Respira e vai.', () => {
      match('negoze', { level: grande ? 3 : 2, label: grande ? 'FINAL · PAULISTA · R$ 1000' : 'FINAL', keep: true }, (w) => {
        leaveSeries();
        if (grande) state.paulistaDone = true;
        if (w) { state.cash += prize; state.trophies = (state.trophies || 0) + 1; save(state); barUI.reply('lucia', grande ? 'Desbancou o Paulista! R$ 1.000 e troféu pra estante!' : `Campeão da casa! R$ ${prize}, troféu e teu nome na lousa.`); }
        else { save(state); barUI.reply('lucia', 'Vice-campeão. Já é muita coisa nesse bar.'); }
      });
    }, () => { leaveSeries(); if (grande) state.paulistaDone = true; save(state); barUI.reply('lucia', 'Desistiu da final? Fica pra próxima.'); });
  });
}
function barAction(id, value) {
  if (state.energy <= 0) return;
  state.energy--;
  if (id === 'sinuca') { bet('negoze', value); return; }
  if (id === 'amistoso') { match(value, { label: 'amistoso' }, () => barUI.reply(value, pick(AMISTOSO[value]))); return; }
  if (id === 'marreco') { bet('marreco', value); return; }
  if (id === 'campeonato') { state.cash -= bar.campeonato.entry; campeonato(); return; }
  if (id === 'cachaca') {
    state.known = true; state.hangover = true; sfx.glass();
    barUI.reply('naldo', `${pick(bar.lines.cachaca)} ${state.tomorrow.line}`);
  } else if (id === 'fofoca') {
    if (!state.known && Math.random() < 0.5) { state.known = true; barUI.reply('tiao', state.tomorrow.line); }
    else if (!state.indicacao) { state.indicacao = true; barUI.reply('tiao', bar.lines.indicacao); }
    else barUI.reply('tiao', pick(bar.lines.fofocaNada));
  }
}

// bar: zoom de leve na roda do mouse / pinça
let inBarView = false;
canvas.addEventListener('wheel', (e) => { if (inBarView) { e.preventDefault(); view.barZoomBy(e.deltaY > 0 ? 1.06 : 0.94); } }, { passive: false });
const pinch = new Map(); let pinchD = 0;
canvas.addEventListener('pointerdown', (e) => { pinch.set(e.pointerId, e); });
canvas.addEventListener('pointerup', (e) => { pinch.delete(e.pointerId); pinchD = 0; });
canvas.addEventListener('pointermove', (e) => {
  if (!inBarView || !pinch.has(e.pointerId)) return; pinch.set(e.pointerId, e);
  if (pinch.size !== 2) return;
  const [a, b] = [...pinch.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  if (pinchD) view.barZoomBy(pinchD / d); pinchD = d;
});
// toque = selecionar/mandar pra rampa; arrastar = mover a câmera
let drag = null;
canvas.addEventListener('pointerdown', (e) => { if (TURNO) return; drag = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId }; });
canvas.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (inBarView) { // no bar: arrasta a câmera (a sinuca bloqueia sozinha)
    if (!drag.moved && Math.hypot(dx, dy) < 10) return;
    drag.moved = true; view.barPanBy(dx, dy); drag.x = e.clientX; drag.y = e.clientY; return;
  }
  if (state.phase !== 'day' || session) return;
  if (!drag.moved && Math.hypot(dx, dy) < 10) return;
  drag.moved = true;
  view.panBy(dx, dy);
  drag.x = e.clientX; drag.y = e.clientY;
});
canvas.addEventListener('pointerup', (e) => {
  const d = drag; drag = null;
  if (!d || d.moved || state.phase !== 'day' || session) return;
  const p = view.toWorld(e.clientX, e.clientY);
  const bay = day.bayAt(p);
  if (bay && day.sendToBay(day.selected, bay)) { view.setFollow(true); return; }
  const before = day.selected;
  day.selectAt(p);
  if (day.selected !== before) view.setFollow(true);
});

// o que acender no chão para o carro selecionado
function highlights() {
  const sel = day?.selected;
  const bays = new Set();
  if (sel?.state === 'waiting' && sel.service) for (const b of day.bays) if (b.open && !b.car) bays.add(b.id);
  return { bays, exit: sel?.state === 'clean' };
}

// início: continua o jogo salvo (na noite em que parou) ou começa do dia 1
// #bar abre direto no Naldo's Bar, sem história e sem mexer no save (modo de teste)
const saved = BAR_TEST || TURNO ? null : loadSave();
const menu = createMenu(document.getElementById('menu'), { sfx });
// pausa: botão ❚❚ ou Esc (não pausa na tela de início)
const togglePause = () => { if (!document.getElementById('menu').hidden && !menu.paused) return; menu.pause(!menu.paused, { savedLine: () => (loadSave() ? `último save: noite do dia ${loadSave().day}` : 'o jogo salva sozinho toda noite') }); };
document.getElementById('pause-btn').addEventListener('click', togglePause);
addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === 'p') togglePause(); });
let shift = null;
if (TURNO) {
  document.body.classList.add('turno');
  shift = createShift({ view, level, carDefs, sfx, onEnd: () => location.reload() });
  window.__shift = shift; window.__toScreen = view.toScreen;
} else if (BAR_TEST) {
  day = createDay({ state, cfg: days[0], level, carDefs, upgrades, services, specials, traits, T: TUNING });
  Object.assign(state, { phase: 'night', cash: 500, energy: bar.energy, tomorrow: state.tomorrow || { line: 'Amanhã vem um Monza todo enlameado.' } });
  view.setNight(true); (inBarView = true, view.setMode('bar')); addEventListener('pointerdown', () => sfx.setBarMusic(true), { once: true }); barUI.show(bar.lines.chegada);
} else if (location.hash === '#debug') startDay(); // testes pulam a abertura
else {
  // tela de início por cima do pátio, de dia (como o mar no Dave)
  menu.title({
    saved,
    onContinue: () => {
      day = createDay({ state, cfg: days[0], level, carDefs, upgrades, services, specials, traits, T: TUNING });
      Object.assign(state, saved, { phase: 'night' });
      view.setNight(true);
      view.zoomTo({ x: 420, y: 700 }, 1.15);
      night.showMenu();
    },
    onNew: () => { clearSave(); playIntro(startDay, view); },
  });
}

// dirigindo na mão (ou indo sozinho pra rampa): câmera chega mais perto e volta a seguir
function isDriving() {
  const c = state.phase === 'day' && !session ? day.selected : null;
  if (!c || c.state !== 'waiting') return false;
  const pressing = input.up || input.down || input.left || input.right;
  if (pressing || c.autoTo) view.setFollow(true);
  return pressing || !!c.autoTo || Math.abs(c.speed) > 8;
}

startLoop(
  (dt) => {
    if (menu.paused) return; // pausa: nada anda, só desenha
    // ícones do bar/escritório presos ao 3D: sempre, antes de qualquer retorno antecipado
    try { barUI.update(); officeUI.update(); } catch { /* ignore */ }
    time += dt;
    if (shift) { shift.update(dt); view.update(shift.viewState(time, dt)); return; }
    if (!day) {
      // tela de início: o pátio de fundo, câmera passeando devagar
      const cine = document.body.classList.contains('in-cinema');
      if (!document.getElementById('menu').hidden || cine) {
        if (!cine) view.zoomTo({ x: 480 + Math.sin(time * 0.05) * 120, y: 520 }, 1.05);
        view.update({ cars: [], defs: carDefs, props: [], slots: 0, bays: level.bays.map((b) => ({ ...b, open: true })), highlight: { bays: new Set() }, time, dt, dayP: cine ? (window.__cineP ?? 0.2) : 0.75 });
      }
      return; // abertura na tela: o dia ainda não começou
    }
    barkT = Math.max(0, barkT - dt);
    if (state.phase === 'day') day.update(dt, session ? NO_INPUT : input);
    updateSession(dt);
    view.update({
      dayP: state.phase === 'day' && day.cfg.timed ? 1 - state.dayTime / TUNING.day.duration : 0.35,
      driving: isDriving(),
      cars: day.cars, defs: carDefs, props: day.props, slots: day.slots.length, selected: state.phase === 'day' ? day.selected : null,
      bays: day.bays, guide: tutorial?.guide, highlight: highlights(), time, dt,
    });
    document.getElementById('overlay').hidden = state.phase !== 'day';
    for (const c of day.cars) c.def ||= carDefs.find((d) => d.id === c.id);
    varal.update({ active: day.cars, upcoming: day.cfg.timed ? day.upcoming : [], selected: day.selected, show: state.phase === 'day' && !session });
    overlay.update({ selected: day.selected, cars: day.cars, showPatience: day.cfg.patience, toScreen: view.toScreen, lift: view.lift, dt });
    dialogue.dimas(state.phase === 'day' ? (barkT > 0 ? bark : tutorial?.line) : null, barkT > 0 ? barkT : 0);
    dialogue.update(dt, !!session || state.phase !== 'day');
    night.update();
    document.body.classList.toggle('driving-ui', state.phase === 'day' && !session);
    document.body.classList.toggle('steering', isDriving());
    document.body.classList.toggle('can-drive', state.phase === 'day' && !session && day.selected?.state === 'waiting');
    sfx.engine(state.phase === 'day' && day.selected ? day.selected.speed : 0);
    hud.update(state, {
      closing: day.closing,
      supplies, rentIn: daysToSat() + 1, weekday: DIAS[weekday()],
      timed: day.cfg.timed, duration: TUNING.day.duration,
      hint: tutorial?.showHint,
    });
  },
  () => view.render(),
);

// acesso de teste: abra com #debug
if (location.hash === '#debug') window.__g = { get day() { return day; }, view, startWash, state, endDay: () => events.emit('day:end'), startDay: () => startDay(), events };

// clique em qualquer botão faz "tic"; botão de som no canto
document.addEventListener('click', (e) => { if (e.target.closest('button')) sfx.click(); });
const muteBtn = document.getElementById('mute');
const paintMute = () => { muteBtn.classList.toggle('off', sfx.muted); muteBtn.setAttribute('aria-label', sfx.muted ? 'Som desligado' : 'Som ligado'); };
paintMute();
muteBtn.addEventListener('click', () => { sfx.toggleMute(); paintMute(); });


// robô de teste (só com #debug): joga N segundos de dia em passo fixo, sem esperar o relógio
if (location.hash === '#debug') window.__g.sim = (secs, quality = 0.8) => {
  const NO = {};
  for (let t = 0; t < secs && state.phase === 'day'; t += 1 / 30) {
    for (const c of day.cars) {
      if (c.state === 'waiting' && !c.service) day.choose(c, canDo('completa') ? 'completa' : canDo('ducha') ? 'ducha' : 'basica');
      if (c.state === 'washing' && !c.inSession) { c.inSession = true; day.finishWash(c, quality * (0.85 + Math.random() * 0.3)); }
    }
    const w = day.cars.find((c) => c.state === 'waiting' && c.service && !c.autoTo && !day.bayAt(c));
    const bay = day.bays.find((b) => b.open && !b.car && !day.cars.some((c) => c.autoTo === b.id));
    if (w && bay) day.sendToBay(w, bay);
    day.update(1 / 30, NO);
  }
  return state.phase;
};

if (location.hash.includes('dev') || sessionStorage.getItem('dev')) { document.body.classList.add('dev'); sessionStorage.setItem('dev', '1'); }
document.getElementById('bartest').onclick = () => { sessionStorage.setItem('barTest', '1'); location.reload(); };

// presets gráficos (A pixel original · B Hybrid Pixel 3D, padrão · C limpo): tecla G alterna; window.__gfx('A'|'B'|'C') nos testes
window.__gfx = (k) => (k ? view.gfx.set(k) : view.gfx.get());
window.__pal = (n) => view.gfx.palette(n);
window.__sfx = sfx;
window.__liso = (o) => lisoAte(o);
addEventListener('keydown', (e) => { if (e.key === 'g' || e.key === 'G') { const o = ['A', 'B', 'C']; view.gfx.set(o[(o.indexOf(view.gfx.get()) + 1) % 3]); } });
document.getElementById('turnotest').onclick = () => { sessionStorage.setItem('turnoTest', '1'); location.reload(); };
window.__match = match;

// boca mexendo no bar enquanto o personagem fala
const talkT = {};
events.on('char:talk', ({ who, dur }) => { const c = view.pool?.cast?.[who]; if (!c) return; c.userData.talking = true; clearTimeout(talkT[who]); talkT[who] = setTimeout(() => { c.userData.talking = false; }, dur * 1000); });
