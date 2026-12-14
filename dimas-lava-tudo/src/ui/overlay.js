// Sinais curtos presos aos carros: paciência, etiqueta de pedido, "!" (precisa atender),
// "lavar" (na rampa esperando você) e textos flutuantes. As escolhas ficam no painel de baixo.
import { events } from '../core/events.js';

export function createOverlay(root, { onSelect, onWash, busy }) {
  const els = new Map(); // chave → elemento
  const floats = [];

  const get = (key, make) => {
    let el = els.get(key);
    if (!el) { el = make(); root.append(el); els.set(key, el); }
    return el;
  };
  const div = (cls) => () => { const d = document.createElement('div'); d.className = cls; return d; };
  const btn = (cls, txt, fn) => () => {
    const b = document.createElement('button'); b.className = cls; b.textContent = txt;
    b.addEventListener('pointerdown', (e) => { e.stopPropagation(); fn(); });
    return b;
  };
  const put = (el, p) => { el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-100%)`; };

  const addFloat = (text, color, x, y) => {
    const el = document.createElement('div');
    el.className = 'float'; el.textContent = text; el.style.color = color;
    root.append(el);
    floats.push({ el, x, y, life: 1.6, max: 1.6 });
  };
  events.on('money:earned', ({ amount, x, y }) => addFloat(`+R$ ${amount}`, '#b6e486', x, y));
  events.on('wash:graded', ({ car, x, y }) => car.tip && addFloat(`gorjeta +R$ ${car.tip}`, '#b6e486', x, y));
  events.on('money:fiado', ({ amount, x, y }) => addFloat(`fiado R$ ${amount}`, '#ffd76a', x, y));
  events.on('car:scrape', ({ car, cost }) => addFloat(cost ? `ralou! -R$ ${cost}` : 'ralou!', '#ff9a6a', car.x, car.y));

  function update({ cars, selected, showPatience, toScreen, dt, lift }) {
    const alive = new Set();
    const keep = (k) => { alive.add(k); return k; };

    for (const c of cars) {
      const top = 72 + lift(c);
      const waiting = c.state === 'waiting';
      const head = toScreen(c.x, c.y, top);

      // barra: paciência (ou progresso da lavagem)
      if ((showPatience && waiting) || c.state === 'washing') {
        const el = get(keep(`bar${c.uid}`), () => { const d = div('bar')(); d.append(document.createElement('i')); return d; });
        const washing = c.state === 'washing';
        const v = washing ? c.washT / c.washTotal : Math.max(0, c.patience);
        el.className = 'bar' + (washing ? ' wash' : v < 0.25 ? ' low' : v < 0.5 ? ' mid' : '');
        el.firstChild.style.width = `${Math.min(1, v) * 100}%`;
        put(el, head);
      }

      // "!" = cliente esperando você combinar o serviço (toque para atender)
      if (waiting && !c.service && c !== selected) {
        put(get(keep(`need${c.uid}`), btn('need', '!', () => onSelect(c))), toScreen(c.x, c.y, top + 26));
      }

      // na rampa esperando o minigame
      if (c.state === 'washing' && !c.inSession && !c.byHelper && !busy()) {
        put(get(keep(`wash${c.uid}`), btn('wash-btn', 'Lavar', () => onWash(c))), toScreen(c.x, c.y, top + 30));
      }

      // etiqueta de pedido / especial
      if ((c.special || c.trait) && c.state !== 'leaving') {
        const el = get(keep(`tag${c.uid}`), div('tag'));
        const txt = c.special ? c.special.tag : c.trait.id === 'pressa' && c.rushLeft != null ? `pressa ${Math.max(0, Math.ceil(c.rushLeft))}s` : c.trait.tag;
        if (el.textContent !== txt) el.textContent = txt;
        el.dataset.k = c.special ? 'sp' : c.trait.id;
        put(el, toScreen(c.x, c.y, top + 10));
      }
    }
    for (const [k, el] of els) if (!alive.has(k)) { el.remove(); els.delete(k); }

    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.life -= dt;
      if (f.life <= 0) { f.el.remove(); floats.splice(i, 1); continue; }
      const k = 1 - f.life / f.max;
      const p = toScreen(f.x, f.y, 110 + k * 50);
      f.el.style.left = `${p.x}px`; f.el.style.top = `${p.y}px`;
      f.el.style.opacity = Math.min(1, f.life * 2);
    }
  }

  function clear() {
    for (const el of els.values()) el.remove();
    els.clear();
    floats.splice(0).forEach((f) => f.el.remove());
  }

  return { update, clear };
}
