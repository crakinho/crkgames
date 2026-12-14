// Comandas no varal (topo da tela): cada cliente é um papel preso por prendedor.
// Riscar o quadradinho escolhe o serviço. Substitui a linha do tempo e o painel de baixo.
import { img, makeLook, moodOf } from './portraits.js';

const NAMES = { basica: 'Básica', ducha: 'Ducha', completa: 'Completa' };

export function createVaral(root, { quote, canDo, onChoose, onSelect }) {
  root.innerHTML = '<div class="varal-line"></div><div class="varal-row"></div>';
  const row = root.querySelector('.varal-row');
  const nodes = new Map();
  let cars = [];

  row.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('[data-uid]');
    if (!card) return;
    const car = cars.find((c) => c.uid === +card.dataset.uid);
    if (!car) return;
    const svc = e.target.closest('[data-svc]');
    if (svc && !svc.classList.contains('off')) { onChoose(car, svc.dataset.svc); return; }
    onSelect(car);
  });

  const short = (d) => (d.name || d.id).replace(/ \d+$/, '');

  function cardHTML(it) {
    const c = it.car, d = it.def;
    const look = makeLook(c ? c.seed : it.seed);
    const tag = it.special ? it.special.tag : it.indicado ? 'indicado' : it.trait ? it.trait.tag : '';
    let status = '', body = '';
    if (!c) status = it.in < 0.5 ? 'no portão' : `chega em ${Math.ceil(it.in)}s`;
    else if (c.state === 'arriving') status = 'entrando';
    else if (c.state === 'washing') { status = c.byHelper ? 'com o ajudante' : 'na rampa'; body = `<div class="stamp">${c.byHelper ? `${Math.round(100 * c.washT / c.washTotal)}%` : c.inSession ? 'lavando' : 'lavar!'}</div>`; }
    else if (c.state === 'waiting' && !c.service) {
      status = 'decidindo…';
      body = '<div class="deciding"><i></i><i></i><i></i></div>';
    } else if (c.state === 'waiting') {
      status = c.autoTo ? 'indo pra rampa' : 'toque numa rampa';
      body = `<div class="done pedido">${NAMES[c.service]}${(c.extras || []).map((x) => ` + ${x === 'secar' ? 'secagem' : x}`).join('')}${canDo(c.service) ? '' : ' <s>sem estoque</s>'} <b>R$ ${c.quoted}</b></div>`;
    }
    const pv = c && c.state === 'waiting' ? Math.max(0, c.patience) : null;
    const pat = pv != null ? `<i class="pat${pv < 0.35 ? ' low' : ''}" style="--p:${pv}"></i>` : '';
    const rush = c?.trait?.id === 'pressa' && c.rushLeft != null ? ` ${Math.max(0, Math.ceil(c.rushLeft))}s` : '';
    return `<i class="pin"></i><div class="cm-top">${img(look, c ? moodOf(c.patience) : 'serio')}<div><b>${short(d)}</b><span>${status}</span></div></div>
      ${tag ? `<em class="cm-tag">${tag}${rush}</em>` : ''}${body}${pat}`;
  }

  return {
    update({ active, upcoming, selected, show }) {
      root.hidden = !show;
      if (!show) return;
      cars = active;
      const items = [
        ...active.filter((c) => c.state !== 'leaving').map((c) => ({ key: `c${c.uid}`, car: c, def: c.def, trait: c.trait, special: c.special, indicado: c.indicado })),
        ...upcoming.slice(0, 3).map((u, i) => ({ key: `u${i}${u.def.id}`, def: u.def, trait: u.trait, special: u.special, indicado: u.indicado, in: u.in, seed: Math.round(u.in * 7) + i })),
      ];
      const alive = new Set();
      items.forEach((it, i) => {
        alive.add(it.key);
        let n = nodes.get(it.key);
        if (!n) { n = document.createElement('div'); nodes.set(it.key, n); n.dataset.tilt = (Math.random() * 6 - 3).toFixed(1); }
        const html = cardHTML(it);
        if (n._html !== html) { n.innerHTML = html; n._html = html; }
        const k = it.special ? 'sp' : it.trait?.id || '';
        n.className = `cmd ${it.car ? '' : 'up'} ${it.car && it.car === selected ? 'sel' : ''} ${k}`;
        n.style.setProperty('--tilt', `${n.dataset.tilt}deg`);
        if (it.car) n.dataset.uid = it.car.uid; else delete n.dataset.uid;
        if (row.children[i] !== n) row.insertBefore(n, row.children[i] || null);
      });
      for (const [k, n] of nodes) if (!alive.has(k)) { n.remove(); nodes.delete(k); }
    },
  };
}
