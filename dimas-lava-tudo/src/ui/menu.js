// Tela de início (logo, continuar, novo jogo) e menu de pausa (Esc ou botão ‖ no canto).
// O mundo 3D continua desenhado atrás; na pausa a simulação para e o som congela.
const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

export function createMenu(root, { sfx }) {
  let paused = false, pauseCbs = null;
  const el = (html) => { root.innerHTML = html; root.hidden = false; return root; };
  const logo = '<div class="mn-logo"><b>DIMAS</b><span>L A V A T U D O</span></div>';
  const soundBtn = () => `<button class="mn-btn ghost" data-go="som">Som: ${sfx.muted ? 'desligado' : 'ligado'}</button>`;

  // tela de início
  function title({ saved, onContinue, onNew }) {
    document.body.classList.add('at-title');
    sfx.setTheme(true); addEventListener('pointerdown', () => { if (document.body.classList.contains('at-title')) sfx.setTheme(true); }, { once: true, capture: true });
    const cont = saved ? `<button class="mn-btn main" data-go="cont">Continuar <small>dia ${saved.day}, ${DIAS[(saved.day - 1) % 7]}</small></button>` : '';
    el(`<div class="mn title">${logo}<div class="mn-band"><div class="mn-list">${cont}<button class="mn-btn ${saved ? '' : 'main'}" data-go="new">Novo jogo</button>${soundBtn()}</div>
      </div><p class="mn-foot">o jogo salva sozinho toda noite</p>`);
    root.onclick = (e) => {
      const go = e.target.closest('[data-go]')?.dataset.go; if (!go) return;
      if (go === 'som') { sfx.toggleMute(); e.target.closest('button').outerHTML = soundBtn(); return; }
      if (go === 'cont') { hide(); onContinue(); }
      if (go === 'new') {
        if (saved && !root.querySelector('.mn-confirm')) {
          root.querySelector('.mn-list').insertAdjacentHTML('beforeend', '<div class="mn-confirm">Apagar o jogo salvo?<button class="mn-btn danger" data-go="new-ok">Apagar e começar</button></div>'); return;
        }
        if (saved) return;
        hide(); onNew();
      }
      if (go === 'new-ok') { hide(); onNew(); }
    };
  }

  // pausa
  function pause(on, cbs) {
    if (on === paused) return;
    paused = on; if (cbs) pauseCbs = cbs;
    sfx.pause(on);
    if (!on) { hide(); return; }
    el(`<div class="mn pause"><div class="mn-card"><h2>Pausado</h2><div class="mn-list">
      <button class="mn-btn main" data-go="back">Voltar pro jogo</button>${soundBtn()}
      <button class="mn-btn ghost" data-go="home">Menu inicial</button></div>
      <p class="mn-foot">${pauseCbs?.savedLine?.() || 'o jogo salva sozinho toda noite'}</p></div></div>`);
    root.onclick = (e) => {
      const go = e.target.closest('[data-go]')?.dataset.go;
      if (!go && e.target === root.firstElementChild) return pause(false);
      if (go === 'back') pause(false);
      if (go === 'som') { sfx.toggleMute(); e.target.closest('button').outerHTML = soundBtn(); }
      if (go === 'home') {
        if (!root.querySelector('.mn-confirm')) { root.querySelector('.mn-list').insertAdjacentHTML('beforeend', '<div class="mn-confirm">O dia de hoje não fica salvo, só até a última noite.<button class="mn-btn danger" data-go="home-ok">Sair mesmo</button></div>'); return; }
      }
      if (go === 'home-ok') location.reload();
    };
  }
  function hide() { document.body.classList.remove('at-title'); root.hidden = true; root.innerHTML = ''; root.onclick = null; }
  return { title, pause, hide, get paused() { return paused; } };
}
