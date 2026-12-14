// Minigame da espuma, de perto: o canhão pinta espuma na lataria. Tem que cobrir por igual: barro sem espuma
// sai mal no jato. Insistir no mesmo ponto escorre e é desperdício. Um lado, a câmera vira, o outro.
import { sfx } from '../audio/sfx.js';

const META = 0.75;
const sideScore = (p) => (p >= 0.97 ? 1 : p >= META ? 0.6 + 0.35 * (p - META) / (0.97 - META) : 0.6 * p / META);

export function createEspuma(root, car, ctx) {
  const { view } = ctx;
  const TIME = 20, RAD = 0.13, GOAL = 0.7;
  const sh = view.carView(car)?.shell;
  const el = document.createElement('div');
  el.className = 'mg mg-espuma2';
  el.innerHTML = '<div class="mg-timer"><i></i></div><div class="mg-hint">cobre o carro de espuma</div><div class="canhao" hidden></div>';
  root.append(el);
  const bar = el.querySelector('.mg-timer i'), gun = el.querySelector('.canhao'), hint = el.querySelector('.mg-hint');
  let idle = 0, side0 = 1, sideSet = false, prog = 0, t = 0, holding = false, started = false, done = false, rx = 0, ry = 0, side = 1, turned = false, check = 0, sideT = 0, waste = 0, cov = [0, 0]; const sc = [0, 0];
  const move = (e) => { rx = e.clientX; ry = e.clientY; };
  const down = (e) => { holding = true; started = true; gun.hidden = false; move(e); };
  const up = () => { holding = false; gun.hidden = true; };
  addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up);

  function update(dt) {
    if (done) return;
    if (!sh) { done = true; return; }
    if (!sideSet) { side0 = view.viewSide(car); sideSet = true; }
    if (started) { t += dt; sideT += dt; }
    gun.style.transform = `translate(${rx}px,${ry}px)`;
    bar.style.width = `${Math.max(0, 1 - t / TIME) * 100}%`;
    const turning = !view.yawDone();
    if (holding && !turning) {
      const h = view.hitCar(car, rx, ry);
      if (h) { waste += sh.brush(h.u, h.v, RAD, 'foam', Math.min(1, dt * 3.5)); if (Math.random() < 0.6) ctx.fx?.spawn(rx, ry, 'foam', 1); }
    }
    ctx.fx?.setStream(holding && !turning ? { x: rx, y: ry, kind: 'foam' } : null);
    el.classList.toggle('spraying', holding);
    sfx.spray(holding && !turning);
    if (!holding) idle += dt; else idle = 0;
    if ((check += dt) > 0.25) {
      check = 0;
      prog = sh.stats(side0).covered / 0.9;
      // lado pronto: caprichou (tirou tudo) ou bateu a meta e soltou o dedo
      if (prog >= 0.97 || (prog >= META && idle > 1.0)) {
        sc[turned ? 1 : 0] = sideScore(prog);
        if (!turned) { turned = true; view.flipYaw(); ctx.flash?.(prog >= 0.97 ? 'Caprichado! Agora o outro lado' : 'Agora o outro lado'); side0 = -side0; void 0; prog = 0; idle = 0; }
        else done = true;
      }
    }
    if (t >= TIME && !done) { sc[turned ? 1 : 0] = sideScore(prog); done = true; }
  }
  return {
    update,
    get done() { return done; },
    // cobertura dos dois lados, menos o desperdício
    get progress() { return Math.min(1, prog); },
    get meta() { return META; },
    needAt: (u, v) => sh.sample(u, v).foam < 0.35,
    get label() { return turned ? 'lado 2 de 2' : 'lado 1 de 2'; },
    get score() { return Math.max(0, (sc[0] + sc[1]) / 2 - waste * 0.0003); },
    dispose() { sfx.spray(false); removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); el.remove(); },
  };
}
