// Teclado e toque viram ações abstratas.
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Tab: 'cycle', Space: 'cycle',
};
const EDGE = new Set(['cycle']); // ações de um toque só, consumidas pela cena

export function createInput() {
  const actions = { up: false, down: false, left: false, right: false, cycle: false };

  addEventListener('keydown', (e) => {
    const a = KEYMAP[e.code];
    if (!a) return;
    e.preventDefault();
    if (EDGE.has(a) && e.repeat) return;
    actions[a] = true;
  });
  addEventListener('keyup', (e) => {
    const a = KEYMAP[e.code];
    if (a && !EDGE.has(a)) actions[a] = false;
  });

  for (const btn of document.querySelectorAll('[data-action]')) {
    const a = btn.dataset.action;
    const set = (v) => (e) => { e.preventDefault(); actions[a] = v; btn.classList.toggle('on', v); };
    btn.addEventListener('pointerdown', set(true));
    btn.addEventListener('pointerup', set(false));
    btn.addEventListener('pointercancel', set(false));
    btn.addEventListener('pointerleave', set(false));
  }

  // volante: segura o lado esquerdo pra virar à esquerda, o direito pra direita (como os botões antigos)
  const steer = document.getElementById('steer');
  if (steer) {
    const press = new Map(); // dedo → lado
    const apply = () => {
      const sides = [...press.values()];
      actions.left = sides.includes(-1); actions.right = sides.includes(1);
      const r = actions.left && !actions.right ? -40 : actions.right && !actions.left ? 40 : 0;
      steer.querySelector('svg').style.transform = `rotate(${r}deg)`;
      steer.dataset.side = r < 0 ? 'l' : r > 0 ? 'r' : '';
    };
    const side = (e) => { const b = steer.getBoundingClientRect(); return e.clientX < b.left + b.width / 2 ? -1 : 1; };
    steer.addEventListener('pointerdown', (e) => { e.preventDefault(); steer.setPointerCapture(e.pointerId); press.set(e.pointerId, side(e)); apply(); });
    steer.addEventListener('pointermove', (e) => { if (press.has(e.pointerId)) { press.set(e.pointerId, side(e)); apply(); } });
    const end = (e) => { press.delete(e.pointerId); apply(); };
    steer.addEventListener('pointerup', end);
    steer.addEventListener('pointercancel', end);
  }
  return actions;
}
