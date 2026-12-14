// Dia 1: o Vô Dimas guia o primeiro cliente. Só ouve eventos e expõe falas + alvo.
import { events } from '../core/events.js';

const LINES = {
  entering: 'Olha o primeiro cliente entrando!',
  arrive: 'Espera ele falar o que quer, Osmazin. Freguês é quem escolhe.',
  chosen: 'Agora toca na rampa acesa que ele vai sozinho. Ou dirige você mesmo.',
  washing: 'Toca em LAVAR e capricha. Serviço bem feito dá gorjeta.',
  clean: 'Pronto! O cliente pega o carro e sai sozinho.',
  done: 'Primeiro cliente pago! Amanhã o movimento aperta.',
  scrape: 'Ê, cuidado com o carro do homem!',
};

export function createTutorial() {
  const t = { line: null, guide: null, showHint: false };
  const offs = [];
  const on = (n, f) => offs.push(events.on(n, f));
  let scrapeTimer = null;

  const say = (key, guide = t.guide) => { t.line = LINES[key]; t.guide = guide; };

  on('customer:entering', () => say('entering', null));
  on('customer:arrive', () => say('arrive', null));
  on('service:chosen', () => { say('chosen', 'toBox1'); t.showHint = true; });
  on('wash:start', () => { say('washing', null); t.showHint = false; });
  on('wash:done', () => say('clean', null));
  on('car:exit', () => say('done', null));
  on('car:scrape', () => {
    const prev = t.line;
    t.line = LINES.scrape;
    clearTimeout(scrapeTimer);
    scrapeTimer = setTimeout(() => { if (t.line === LINES.scrape) t.line = prev; }, 1800);
  });

  t.dispose = () => { offs.forEach((off) => off()); clearTimeout(scrapeTimer); };
  return t;
}
