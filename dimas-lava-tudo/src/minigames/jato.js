// Minigame do jato, de perto: o barro está pintado na lataria e o jato apaga onde bate (deixando molhado).
// Primeiro um lado; limpou (ou deu metade do tempo), a câmera dá a volta e mostra o outro.
import { sfx } from '../audio/sfx.js';

const META = 0.8;
const sideScore = (p) => (p >= 0.97 ? 1 : p >= META ? 0.6 + 0.35 * (p - META) / (0.97 - META) : 0.6 * p / META);

export function createJato(root, car, ctx) {
  const { view } = ctx;
  const TIME = 22, RAD = 0.12, GOAL = 0.8;
  const sh = view.carView(car)?.shell;
  const el = document.createElement('div');
  el.className = 'mg mg-jato';
  el.innerHTML = '<div class="mg-timer"><i></i></div><div class="mg-hint">passa o jato no barro</div><div class="nozzle" hidden></div>';
  root.append(el);
  const bar = el.querySelector('.mg-timer i'), nozzle = el.querySelector('.nozzle'), hint = el.querySelector('.mg-hint');

  let side0 = view.viewSide(car), start0 = sh ? sh.stats(side0).mud : 0;
  let prog = start0 < 0.01 ? 1 : 0, idle = 0; const sc = [0, 0];
  let t = 0, holding = false, done = false, started = false, rx = 0, ry = 0, side = 1, turned = false, check = 0, sideT = 0;
  const move = (e) => { rx = e.clientX; ry = e.clientY; };
  const down = (e) => { holding = true; started = true; nozzle.hidden = false; move(e); };
  const up = () => { holding = false; nozzle.hidden = true; };
  addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up);

  function update(dt) {
    if (done) return;
    if (!sh) { done = true; return; }
    if (started) { t += dt; sideT += dt; }
    const wob = ctx.hangover ? 30 : 0;
    const px = rx + Math.sin(t * 3.1) * wob, py = ry + Math.cos(t * 2.3) * wob;
    nozzle.style.transform = `translate(${px}px,${py}px)`;
    bar.style.width = `${Math.max(0, 1 - t / TIME) * 100}%`;
    const turning = !view.yawDone();
    if (holding && !turning) {
      const h = view.hitCar(car, px, py);
      if (h) {
        const got = sh.brush(h.u, h.v, RAD, "wash", Math.min(1, dt * 8));
        ctx.fx?.spawn(px, py, 'splash', 2);
        if (got > 0.05) ctx.fx?.spawn(px, py + 10, 'mud', Math.min(4, 1 + Math.round(got * 2)));
      }
    }
    ctx.fx?.setStream(holding && !turning ? { x: px, y: py, kind: 'water' } : null);
    el.classList.toggle('spraying', holding);
    sfx.spray(holding && !turning);
    if (!holding) idle += dt; else idle = 0;
    if ((check += dt) > 0.25) {
      check = 0;
      prog = start0 < 0.01 ? 1 : 1 - sh.stats(side0).mud / start0;
      // lado pronto: caprichou (tirou tudo) ou bateu a meta e soltou o dedo
      if (prog >= 0.97 || (prog >= META && idle > 1.0)) {
        sc[turned ? 1 : 0] = sideScore(prog);
        if (!turned) { turned = true; view.flipYaw(); ctx.flash?.(prog >= 0.97 ? 'Caprichado! Agora o outro lado' : 'Agora o outro lado'); side0 = -side0; start0 = sh.stats(side0).mud; prog = 0; idle = 0; }
        else done = true;
      }
    }
    if (t >= TIME && !done) { sc[turned ? 1 : 0] = sideScore(prog); done = true; }
  }

  return {
    update,
    get done() { return done; },
    get progress() { return Math.min(1, prog); },
    get meta() { return META; },
    needAt: (u, v) => sh.sample(u, v).mud > 0.02,
    get label() { return turned ? 'lado 2 de 2' : 'lado 1 de 2'; },
    get score() { return (sc[0] + sc[1]) / 2; },
    dispose() { sfx.spray(false); removeEventListener('pointerup', up); removeEventListener('pointerdown', down); removeEventListener('pointermove', move); el.remove(); },
  };
}
