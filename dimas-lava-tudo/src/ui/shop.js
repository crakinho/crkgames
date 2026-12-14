// Escritório: mesa com caderno (melhorias) e telefone de disco (fornecedor de material).
import { img } from './portraits.js';
import { sfx } from '../audio/sfx.js';

const ZECA = { skin: '#e4b083', hair: '#8c8c86', shirt: '#3f8a44', style: 'careca', stache: true, glasses: 'grau' };

export function createShop({ state, upgrades, supplies, economy, onBack, rent }) {
  const root = document.getElementById('shop');
  const sum = document.getElementById('shop-sum');
  const list = document.getElementById('shop-list');
  const phone = document.getElementById('phone');
  const call = document.getElementById('call');
  const back = document.getElementById('btn-open');
  back.addEventListener('click', onBack);

  // caderno: melhorias
  list.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-id]');
    if (btn && !btn.disabled && economy.buy(btn.dataset.id)) { sfx.coin(); render(); }
  });

  // telefone: chama, Seu Zeca atende, você pede material
  phone.addEventListener('click', () => {
    if (!call.hidden) return;
    phone.classList.add('ringing'); sfx.ring();
    call.hidden = false; root.classList.add('calling'); call.innerHTML = '<p class="dialing">trrrim... trrrim...</p>';
    setTimeout(() => { phone.classList.remove('ringing'); renderCall('Alô, Osmazin! Vai querer o quê hoje?'); }, 1300);
  });
  call.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sup]');
    if (b && !b.disabled && economy.buySupply(b.dataset.sup)) {
      sfx.coin();
      const s = supplies.find((x) => x.id === b.dataset.sup);
      renderCall(`Fechado! ${s.name.toLowerCase()} chega amanhã cedo. Mais alguma coisa?`);
      render();
    }
    if (e.target.closest('[data-hang]')) { call.hidden = true; root.classList.remove('calling'); }
  });

  function renderCall(msg) {
    call.innerHTML = `<div class="zeca">${img(ZECA, 'feliz')}<div><b>Seu Zeca · Fornecedor</b><p>${msg}</p></div></div>
      <div class="sup">${supplies.map((s) => `<button data-sup="${s.id}" ${state.cash < s.price ? 'disabled' : ''}><b>${s.name}</b><small>+${s.pack} · tem ${state.stock[s.id] ?? 0}</small><span>R$ ${s.price}</span></button>`).join('')}</div>
      <button class="hang" data-hang>Desligar</button>`;
  }

  function render() {
    const r = rent();
    sum.textContent = `caixa R$ ${state.cash} · aluguel R$ ${r.next} em ${r.days}d`;
    list.innerHTML = '';
    if (state.known && state.tomorrow) {
      const k = document.createElement('div'); k.className = 'note-rent'; k.style.color = '#2f5f8a';
      k.textContent = `amanhã: ${state.tomorrow.short}`; list.append(k);
    }
    const ups = upgrades.filter((x) => x.minDay <= state.day);
    const h = document.createElement('div'); h.className = 'note-head'; h.textContent = ups.length ? 'Pra comprar' : 'Nada pra comprar ainda'; list.append(h);
    for (const u of ups) {
      const owned = state.owned.includes(u.id);
      const row = document.createElement('div'); row.className = 'row' + (owned ? ' owned' : '');
      row.innerHTML = `<div><b></b><small></small></div><button class="buy" data-id="${u.id}" ${owned || state.cash < u.price ? 'disabled' : ''}>${owned ? 'Comprado' : `R$ ${u.price}`}</button>`;
      row.querySelector('b').textContent = u.name; row.querySelector('small').textContent = u.desc;
      list.append(row);
    }
  }

  return {
    show(mode = 'list') { render(); call.hidden = true; root.classList.remove('calling'); root.dataset.mode = mode; root.hidden = false; },
    hide() { root.hidden = true; },
  };
}
