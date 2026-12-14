// Balões de fala presos a quem fala (Vô Dimas, da cadeira de praia, ou o carro do cliente), com avatar.
import { NALDO_PX as NALDO, customerPx } from './avatars.js';
import { moodOf } from './portraits.js';
import { bustImg } from './busts.js';

export function createDialogue(root, { toScreen, lift, dimas }) {
  const bubbles = new Map(); // key → { el, anchor, until }
  let t = 0;

  function say(key, line, { avatar, name, anchor, dur = 3.5 }) {
    let b = bubbles.get(key);
    if (!b) {
      const el = document.createElement('div');
      el.className = 'bubble';
      el.innerHTML = `<div class="av">${avatar}</div><div><div class="who"></div><div class="txt"></div></div>`;
      root.prepend(el);
      b = { el };
      bubbles.set(key, b);
    }
    b.anchor = anchor;
    b.until = dur ? t + dur : Infinity;
    b.el.querySelector('.who').textContent = name;
    b.el.querySelector('.txt').textContent = line;
    b.el.classList.remove('pop'); void b.el.offsetWidth; b.el.classList.add('pop');
  }

  const dimasAnchor = () => ({ x: 490, y: 612, h: 70 }); // o avô fica na cadeira de praia, perto do portão

  return {
    dimas(line, dur) {
      if (!line) { this.clear('dimas'); return; }
      if (bubbles.get('dimas')?.el.querySelector('.txt').textContent === line) return;
      say('dimas', line, { avatar: bustImg('avo', 'serio'), name: 'Vô Dimas', anchor: dimasAnchor, dur });
    },
    customer(car, line, cars) {
      say(`car${car.uid}`, line, {
        avatar: customerPx(car.seed, moodOf(car.patience)), name: car.special ? car.special.tag : 'Cliente',
        anchor: () => (cars().includes(car) ? { x: car.x, y: car.y, h: 80 + lift(car) } : null),
      });
    },
    naldo(line) { say('naldo', line, { avatar: NALDO, name: 'Naldo', anchor: () => ({}), dur: 4.5 }); },
    clear(key) {
      if (key) { bubbles.get(key)?.el.remove(); bubbles.delete(key); return; }
      for (const b of bubbles.values()) b.el.remove();
      bubbles.clear();
    },
    update(dt, hidden) {
      t += dt;
      root.hidden = hidden;
      for (const [k, b] of bubbles) {
        const a = b.anchor();
        if (!a || t > b.until) { b.el.remove(); bubbles.delete(k); continue; }
        // falas ficam empilhadas no topo, longe da ação
      }
    },
  };
}
