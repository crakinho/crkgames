// Plateia da sinuca: frases curtas com o rostinho de quem fala. Se a pessoa aparece na tela, o balão
// fica sobre ela; se não, entra pela borda de cima, do lado em que ela está. Some sozinho.
import { bustImg } from './busts.js';

const WHO = { naldo: 'naldo', lucia: 'lucia', tiao: 'tiao', negoze: 'negoze', domino: 'marreco' };

export function createCrowd({ lines, toScreen, onSpeak = () => {} }) {
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  let last = 0;
  return {
    react(kind, { opp }) {
      const now = performance.now();
      const big = kind === 'ganhou' || kind === 'perdeu' || kind === 'dupla';
      if (document.querySelector('.vig')) return;
      if (!big && (now - last < 2500 || Math.random() < 0.35)) return;
      last = now;
      const spot = pick(Object.keys(WHO).filter((s) => WHO[s] !== opp));
      const el = document.createElement('div');
      el.className = 'crowd-say';
      el.innerHTML = `<span class="cs-av">${bustImg(WHO[spot], kind === 'perdeu' || kind === 'branca' || kind === 'erro' ? 'feliz' : 'feliz')}</span><span>${pick(lines[kind] || lines.voce)}</span>`;
      document.body.append(el);
      onSpeak(WHO[spot], kind);
      const p = toScreen(spot);
      const onScreen = p.x > 80 && p.x < innerWidth - 80 && p.y > 150 && p.y < innerHeight - 60;
      if (onScreen) el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-100%)`;
      else {
        el.classList.add('edge');
        const x = Math.max(110, Math.min(innerWidth - 110, p.x));
        el.style.transform = `translate(${x}px,${innerWidth < 600 ? 122 : 128}px) translate(-50%,0)`;
      }
      setTimeout(() => el.classList.add('out'), 2300);
      setTimeout(() => el.remove(), 2700);
    },
  };
}
