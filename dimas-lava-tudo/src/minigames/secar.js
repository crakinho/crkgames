// Minigame da secagem, de perto: a lataria está molhada (brilho e gotas escorrendo). A flanela só seca
// em movimento, vai e volta. Seca o lado que está na frente, a câmera vira, seca o outro.
import { sfx } from '../audio/sfx.js';

const META = 0.8;
const sideScore = (p) => (p >= 0.97 ? 1 : p >= META ? 0.6 + 0.35 * (p - META) / (0.97 - META) : 0.6 * p / META);

export function createSecar(root, car, ctx) {
  const { view } = ctx;
  const TIME = 20, RAD = 0.12, GOAL = 0.8;
  const sh = view.carView(car)?.shell;
  const el = document.createElement('div');
  el.className = 'mg mg-secar';
  el.innerHTML = '<div class="mg-timer"><i></i></div><div class="mg-hint">esfrega a flanela, vai e volta</div><div class="flanela" hidden></div>';
  root.append(el);
  const bar = el.querySelector('.mg-timer i'), cloth = el.querySelector('.flanela'), hint = el.querySelector('.mg-hint');
  // sem jato antes (só secar): molha pra ter o que secar
  if (sh && sh.stats().wet < 0.2) sh.wetAll(0.8);
  let side0 = view.viewSide(car), start0 = sh ? sh.stats(side0).wet : 0;
  let prog = start0 < 0.01 ? 1 : 0, idle = 0; const sc = [0, 0];
  let t = 0, holding = false, started = false, done = false, rx = 0, ry = 0, lx = 0, ly = 0, speed = 0, check = 0, sideT = 0, turned = false, side = 1;
  const move = (e) => { rx = e.clientX; ry = e.clientY; };
  const down = (e) => { holding = true; started = true; cloth.hidden = false; move(e); lx = rx; ly = ry; };
  const up = () => { holding = false; cloth.hidden = true; };
  addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up);
  function update(dt) {
    if (done) return;
    if (!sh) { done = true; return; }
    if (started) { t += dt; sideT += dt; }
    const v = Math.hypot(rx - lx, ry - ly) / Math.max(dt, 1e-3); lx = rx; ly = ry;
    speed += (v - speed) * Math.min(1, dt * 12);
    cloth.style.transform = `translate(${rx}px,${ry}px) rotate(${Math.sin(t * 20) * 12 * Math.min(1, speed / 600)}deg)`;
    bar.style.width = `${Math.max(0, 1 - t / TIME) * 100}%`;
    const rub = holding && view.yawDone() ? Math.min(1, speed / 700) : 0;
    if (rub > 0.15) { const h = view.hitCar(car, rx, ry); if (h) { const got = sh.brush(h.u, h.v, RAD, 'dry', Math.min(1, rub * dt * 6)); if (got > 0.02) ctx.fx?.spawn(rx, ry, 'drop', 1); } }
    if (rub > 0.3 && Math.random() < dt * 6) sfx.click?.();
    if (!holding) idle += dt; else idle = 0;
    if ((check += dt) > 0.25) {
      check = 0;
      prog = start0 < 0.01 ? 1 : 1 - sh.stats(side0).wet / start0;
      // lado pronto: caprichou (tirou tudo) ou bateu a meta e soltou o dedo
      if (prog >= 0.97 || (prog >= META && idle > 1.0)) {
        sc[turned ? 1 : 0] = sideScore(prog);
        if (!turned) { turned = true; view.flipYaw(); ctx.flash?.(prog >= 0.97 ? 'Caprichado! Agora o outro lado' : 'Agora o outro lado'); side0 = -side0; start0 = sh.stats(side0).wet; prog = 0; idle = 0; }
        else done = true;
      }
    }
    if (t >= TIME && !done) { sc[turned ? 1 : 0] = sideScore(prog); done = true; }
  }
  return {
    update, get done() { return done; },
    get progress() { return Math.min(1, prog); },
    get meta() { return META; },
    needAt: (u, v) => sh.sample(u, v).wet > 0.02,
    get label() { return turned ? 'lado 2 de 2' : 'lado 1 de 2'; },
    get score() { return (sc[0] + sc[1]) / 2; },
    dispose() { removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); el.remove(); },
  };
}
