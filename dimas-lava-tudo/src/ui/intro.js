// Abertura do jogo novo: o Vô Dimas passa o lava-jato pro neto. Três falas, toque pra seguir.
import { bustImg } from './busts.js';

const FALAS = [
  ['osmazin', 'serio', '(trim trim) ...Alô? Vô? São sete da manhã, rapaz.'],
  ['avo', 'feliz', 'Bom dia, Osmazin! Desce aqui no lava-jato que eu tenho um negócio pra te falar.'],
  ['avo', 'serio', 'Quarenta anos lavando carro nessa esquina, Osmazin. As costas não aguentam mais.'],
  ['avo', 'feliz', 'O Dimas LavaTudo agora é teu. Cuida bem, que esse bairro inteiro passou por aquela rampa.'],
  ['osmazin', 'serio', 'Pode deixar, vô. Vou fazer o senhor ter orgulho.'],
  ['avo', 'feliz', 'Orgulho eu tenho. Quero ver é o carro brilhando. Abre o portão!'],
];

export function playIntro(done) {
  document.body.classList.add('at-title'); // sem painel de dinheiro/relógio vazio durante a abertura
  const el = document.createElement('div');
  el.className = 'vig intro cine';
  document.body.append(el);
  let i = 0;
  const show = () => {
    const [who, mood, line] = FALAS[i];
    el.innerHTML = `${i < 2 ? '<p class="cine-tag">' + (i === 0 ? 'Casa do Osmazin · 7h' : 'Lava-jato · 7h') + '</p>' : ''}<div class="vig-band"><div class="vig-big ${who === 'avo' ? 'happy' : ''}">${bustImg(who, mood, 'vig-face')}<b>${who === 'avo' ? 'Vô Dimas' : 'Osmazin'}</b></div></div><p class="vig-line">“${line}”</p><p class="intro-tap">toque para continuar</p>`;
  };
  el.addEventListener('pointerdown', () => { i++; if (i < FALAS.length) show(); else { el.classList.add('out'); setTimeout(() => { el.remove(); document.body.classList.remove('at-title'); done(); }, 260); } });
  show();
}

// Cena da história no mesmo formato da abertura (busto grande, fala, toque pra seguir)
const NAMES = { avo: 'Vô Dimas', osmazin: 'Osmazin', ademar: 'Seu Ademar', lucia: 'Dona Lúcia', naldo: 'Naldo', tiao: 'Tião', negoze: 'Nego Zé', marreco: 'Marreco' };
export function playScene(falas, done = () => {}) {
  const el = document.createElement('div'); el.className = 'vig intro'; document.body.append(el);
  let i = 0;
  const show = () => { const [who, mood, line] = falas[i]; let face = ''; try { face = bustImg(who, mood, 'vig-face'); } catch { face = bustImg('avo', mood, 'vig-face'); }
    el.innerHTML = `<div class="vig-band"><div class="vig-big">${face}<b>${NAMES[who] || who}</b></div></div><p class="vig-line">“${line}”</p><p class="intro-tap">toque para continuar</p>`; };
  el.addEventListener('pointerdown', () => { i++; if (i < falas.length) show(); else { el.classList.add('out'); setTimeout(() => { el.remove(); done(); }, 260); } });
  show();
}
