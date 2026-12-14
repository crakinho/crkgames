import { TUNING } from '../config/tuning.js';
// Noite: recibo da maquininha → rua escura, você toca no lugar aceso (bar, escritório, casa).
import { sfx } from '../audio/sfx.js';

const NAMES = { basica: 'Básica', ducha: 'Ducha', completa: 'Completa' };

import { playScene } from './intro.js';
import { CASA, ESCRITORIO, BAR } from './pixelPlaces.js';
export function createNight(root, { state, bar, places, toScreen, onOffice, onBar, onSleep }) {
  let mode = null, startCbs = null, printing = null;
  const money = (v) => `R$ ${v}`.padStart(9, ' ');
  const line = (l, r = '') => `${l}${' '.repeat(Math.max(1, 26 - l.length - r.length))}${r}`;

  // ---------- recibo (bobina da maquininha) ----------
  function showSummary(rentInfo) {
    mode = 'receipt';
    const s = state.stats, by = s.byService || {};
    const rows = [
      '   DIMAS LAVATUDO', ' LAVA-JATO · DESDE ONTEM', '--------------------------',
      line(`FECHAMENTO DIA ${state.day}`), '',
      ...Object.keys(NAMES).filter((k) => by[k]).map((k) => line(`${by[k]}x ${NAMES[k]}`)),
      line('CARROS LAVADOS', String(s.served)),
      line('GORJETAS', money(s.tips || 0)),
      line('TOTAL DO DIA', money(s.earned)),
      ...(s.lost ? [line('FORAM EMBORA', String(s.lost))] : []),
      ...(state.rentPaid && !state.over ? [line(state.rentLate ? 'ALUGUEL (FIADO)' : 'ALUGUEL PAGO', `-${money(state.rentPaid).trim()}`)] : []),
      ...(state.wagesPaid ? [line('SALÁRIOS', `-${money(state.wagesPaid).trim()}`)] : []),
      ...(state.rentLate ? [line('MULTA 10%', `-${money(state.rentLate).trim()}`)] : []),
      '--------------------------',
      line('CAIXA', money(state.cash)),
      ...(state.terreno ? [line('TERRENO', 'PRÓPRIO')] : state.ademarMet ? [line('COFRINHO', `${state.cofre || 0}/${TUNING.terreno.price}`)] : []),
      line('REPUTAÇÃO', '★'.repeat(Math.round(state.rep)) + '☆'.repeat(5 - Math.round(state.rep))),
      '',
      state.over ? (state.overWhy === 'construtora' ? ' VENDIDO PRA CONSTRUTORA' : '   *** NÃO PAGOU ***') : state.cash < 0 && state.debtDue ? `  DEVENDO! PRAZO: ${Math.max(0, state.debtDue - state.day)}D` : line(`ALUGUEL EM ${rentInfo.days}D`, money(rentInfo.next)),
      '', '  obrigado, volte sempre',
    ];
    root.className = 'night receipt-mode'; root.hidden = false;
    root.innerHTML = `<div class="receipt"><pre></pre>${state.over ? '<div class="despejo">DESPEJADO</div>' : ''}</div>
      <button class="tear" data-go="${state.over ? 'restart' : 'menu'}" hidden>${state.over ? 'Recomeçar' : 'Rasgar o recibo'}</button>`;
    const pre = root.querySelector('pre'), btn = root.querySelector('.tear');
    let i = 0;
    clearInterval(printing);
    printing = setInterval(() => {
      if (i >= rows.length) { clearInterval(printing); btn.hidden = false; sfx.jingle(!state.over); if (state.over && state.overWhy === 'construtora') ending('ruim'); else if (state.terreno && !state.endShown) ending('bom'); return; }
      pre.textContent += (i ? '\n' : '') + rows[i++];
      sfx.print();
    }, 110);
  }

  // ---------- rua à noite: lugares acesos para tocar ----------
  function showMenu() {
    mode = 'map';
    root.className = 'night map-mode'; root.hidden = false;
    const copos = '<span class="copo on"></span>'.repeat(state.energy) + '<span class="copo"></span>'.repeat(bar.energy - state.energy);
    const card = (go, art, t, sub, extra = '') => `<button class="place-card" data-go="${go}"><span class="pc-art">${art}</span><span class="pc-txt"><b>${t}</b><small>${sub}</small>${extra}</span></button>`;
    root.innerHTML = `<p class="map-title">${state.sunday ? 'Domingo de folga.' : 'Fechou o portão. Pra onde?'}</p><div class="place-cards">
      ${card('home', `<img src="${CASA()}">`, 'Casa', state.sunday ? 'dormir, segunda tem serviço' : 'dormir e abrir amanhã')}
      ${card('office', `<img src="${ESCRITORIO()}">`, 'Escritório', 'material e melhorias')}
      ${card('bar', `<img src="${BAR()}">`, "Naldo's Bar", 'sinuca, cachaça, prosa', `<span class="copos">${copos}</span>`)}</div>`;
    if (state.ademarSay) { const l = state.ademarSay; state.ademarSay = null; playScene([['ademar', 'serio', l]]); }
    if (state.terreno && !state.endShown) ending('bom'); // fechou o terreno no escritório: o final vem na hora
    update();
  }

  // finais da história (o bom libera o modo livre)
  function ending(kind) {
    const e = document.createElement('div'); e.className = 'ending ' + kind;
    e.innerHTML = kind === 'bom'
      ? `<b>O terreno é seu.</b><p>O Seu Ademar assinou o papel no balcão do Naldo. O Vô tirou a chave do bolso, a mesma de 1987, e colocou na sua mão: "Agora é LavaTudo de verdade, Osmazin."</p><small>Fim da história. O lava-jato continua: sem aluguel, com campeonatos e o Opala do Vô esperando reforma.</small><button>Continuar no modo livre</button>`
      : `<b>Vendido pra construtora.</b><p>Na segunda cedo chegou a retroescavadeira. No lugar do LavaTudo vai subir um posto. O gerente até ofereceu vaga de frentista pro Osmazin...</p><small>Faltou pouco. Tenta de novo: guarda mais cedo no cofrinho.</small><button>Recomeçar</button>`;
    e.querySelector('button').onclick = () => { if (kind === 'bom') { state.endShown = true; state.freeMode = true; e.remove(); } else location.reload(); };
    root.append(e);
  }

  function showStart(saved, onContinue, onNew) {
    mode = 'start';
    root.className = 'night'; root.hidden = false;
    root.innerHTML = `<div class="receipt start"><pre>   DIMAS LAVATUDO\n--------------------------\n${line('JOGO SALVO', `DIA ${saved.day}`)}\n${line('CAIXA', money(saved.cash))}\n--------------------------</pre></div>
      <div class="start-btns"><button class="tear" data-go="continue">Continuar</button><button class="tear ghost" data-go="new">Novo jogo</button></div>`;
    startCbs = { onContinue, onNew };
  }

  // posiciona os botões dos lugares sobre o mundo 3D
  function update() {
    if (mode !== 'map' || root.hidden || !root.querySelector('.spot-place')) return;
    for (const b of root.querySelectorAll('.spot-place')) {
      const pl = places[b.dataset.go], p = toScreen(pl.x, pl.y, pl.h);
      const hw = b.offsetWidth / 2 + 8;
      const x = Math.max(hw, Math.min(innerWidth - hw, p.x)), y = Math.max(200, Math.min(innerHeight - 40, p.y));
      b.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
    }
  }

  root.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]')?.dataset.go;
    if (!go) return;
    if (go === 'restart') location.reload();
    if (go === 'menu') { root.querySelector('.receipt')?.classList.add('torn'); setTimeout(showMenu, 350); }
    if (go === 'continue') { root.hidden = true; startCbs.onContinue(); }
    if (go === 'new') { root.hidden = true; startCbs.onNew(); }
    if (go === 'office') { root.hidden = true; mode = null; onOffice(); }
    if (go === 'bar') { root.hidden = true; mode = null; onBar(); }
    if (go === 'home') { root.hidden = true; mode = null; onSleep(); }
  });

  return { showSummary, showMenu, showStart, update, ending, hide() { root.hidden = true; mode = null; clearInterval(printing); } };
}
