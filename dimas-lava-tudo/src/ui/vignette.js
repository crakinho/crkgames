// Vinhetas de personagem (estilo Dave the Diver): entrada antes da partida e reação exagerada no fim.
// Toque para pular; some sozinha. Retratos pixel do jogo, sem texto explicativo.
import { bustImg } from './busts.js';

const NAMES = { negoze: 'Nego Zé', marreco: 'Marreco', tiao: 'Tião' };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function show(html, cls, ms) {
  return new Promise((res) => {
    const el = document.createElement('div');
    el.className = `vig ${cls}`;
    el.innerHTML = html;
    document.body.append(el);
    let gone = false;
    const end = () => { if (gone) return; gone = true; el.classList.add('out'); setTimeout(() => { el.remove(); res(); }, 260); };
    el.addEventListener('pointerdown', end);
    setTimeout(end, ms);
  });
}

export function createVignette(rivais) {
  return {
    intro(opp, tag = '') {
      return show(`
        <div class="vig-band">
          <div class="vig-side l">${bustImg('osmazin', 'serio', 'vig-face')}<b>Osmazin</b></div>
          <div class="vig-x">×</div>
          <div class="vig-side r">${bustImg(opp, 'feliz', 'vig-face')}<b>${NAMES[opp]}</b></div>
          ${tag ? `<div class="vig-tag">${tag}</div>` : ''}
        </div>
        <p class="vig-line">“${pick(rivais[opp].intro)}”</p>`, 'intro', 2600);
    },
    react(opp, oppWon) {
      return show(`
        <div class="vig-band">
          <div class="vig-big ${oppWon ? 'happy' : 'mad'}">${bustImg(opp, oppWon ? 'feliz' : 'bravo', 'vig-face')}<b>${NAMES[opp]}</b></div>
        </div>
        <p class="vig-line">“${pick(rivais[opp][oppWon ? 'ganha' : 'perde'])}”</p>`, 'react', 2400);
    },
  };
}
