# Perfect 90 — Modern Arcade UI v1.0

Modernização das telas de navegação: menu principal, seleção de equipes, pausa, resultado, configurações e estatísticas (nova). O HUD da partida, a pista de 4 colunas, as cores das pistas, o degradê inferior, as notas, a câmera, o campo, os sprites, os controles, o áudio, a dificuldade, a IA, as regras e os saves não mudaram.

## Como rodar

```
npm install
npm run dev        # http://localhost:5173/?variant=reverse
npm run build      # gera dist/ (tsc --noEmit + vite build)
npx vitest run     # testes
node tools/capture-ui.mjs <pasta> [url]   # capturas das 6 telas em 360×640, 390×844, 844×390 e 1280×720
```

O build (`dist/`) abre em qualquer servidor estático; abrir o `index.html` direto do disco não funciona (módulos ES).

## Sistema visual

- Tokens em `src/ui/modern/ModernTheme.ts`:
  - cores: base #101A2D, superfície #263651, rodapé #0D1728, primária #F4D34B, texto #F4F1E8, apagado #A5B4C7, campo #426C49, perigo #E8A59E (só ações destrutivas) e assinatura das 4 pistas;
  - tipos: títulos na fonte display, texto na fonte de corpo, botões e rótulos na fonte condensada (as fontes rasterizadas que o jogo já usa);
  - medidas em px de CSS convertidas para a resolução lógica, com alvo de toque mínimo de 44 px.
- Componentes em `src/ui/modern/ModernUI.ts`:
  - CTA amarelo com o canto inferior direito chanfrado;
  - linha de menu, linha de perigo, voltar, segmentos, abas, slider, chave liga/desliga, passo ‹ ›;
  - modal de confirmação com CANCELAR como opção segura (foco inicial);
  - navegação por teclado/controle com foco visível e trava de modal.
- Sem vidro, sem efeito CRT, sem brilho excessivo.

## Telas

- **Menu principal:**
  - foto do estádio ao pôr do sol (aprovada) e logotipo animado em pixel art (`MenuLogo.ts`);
  - animação do logotipo: brilho contínuo recortado no formato do logotipo, as 4 barras acendendo em sequência e a bola girando de leve, com a tipografia estática;
  - tudo por código, sem GIF; parado com movimento reduzido; o brilho só é desenhado enquanto está visível;
  - JOGAR AGORA, Copa do Mundo (com "continuar" quando há copa em andamento), Treinamento, Estatísticas, Configurações e Como jogar;
  - rodapé com a campanha real (partidas, V, E, D) e a versão do `package.json`.
- **Seleção de equipes:**
  - uniformes reais (titular e goleiro), bandeiras, nomes, VOCÊ/CPU e VS amarelo;
  - setas independentes para cada lado, sem repetir a mesma seleção;
  - dificuldade e duração, e o CTA ENTRAR EM CAMPO (na Copa: INICIAR COPA);
  - a escolha de som saiu desta tela e foi para Configurações › Áudio.
- **Pausa:**
  - minuto e placar reais, "Pausado" e CONTINUAR PARTIDA;
  - Configurações, Reiniciar partida e Sair da partida (em vermelho claro), as duas últimas com confirmação;
  - Escape ou Voltar retoma a partida, ou fecha antes a confirmação aberta;
  - as Configurações abrem por cima e voltam à pausa sem retomar a partida.
- **Resultado (amistoso):**
  - Vitória!, Empate ou Fim de jogo, placar grande com bandeiras;
  - precisão, melhor combo, perfeitos, nota, pontos e recorde;
  - um retorno curto tirado das causas que a partida registrou;
  - barras de finalizações, posse e desarmes (vazias em 0 – 0);
  - JOGAR NOVAMENTE, Trocar equipes, Treinar a jogada que mais falhou (quando houver) e Menu principal;
  - a Copa continua voltando para a tela da Copa.
- **Configurações:**
  - abas Áudio, Controles, Vídeo e Acessibilidade, só com as opções que já existiam;
  - gravação na hora, como antes, e Restaurar padrões com confirmação;
  - abrem pelo menu e pela pausa e voltam para a origem.
- **Estatísticas (nova):**
  - Perfil do jogador › Sua evolução, com as partidas disputadas;
  - Visão geral: V, E, D, taxa de vitórias e Copa (títulos, copas concluídas);
  - Ritmo: melhor precisão, maior combo e domínio das frases por dificuldade;
  - Recordes: o melhor por modo e dificuldade, com data;
  - estado vazio com JOGAR UMA PARTIDA.

## Arquivos

Novos:
- `src/ui/modern/ModernTheme.ts`
- `src/ui/modern/ModernUI.ts`
- `src/ui/modern/PauseMenu.ts`
- `src/ui/modern/MenuLogo.ts`
- `src/ui/modern/adapters.ts`
- `src/ui/handledKeys.ts`
- `src/ui/theme/sentence.ts`
- `src/scenes/StatisticsScene.ts`
- `public/assets/sprites/menu_stadium.jpg`
- `public/assets/sprites/logo90.png`
- `public/assets/sprites/logo90_ball.png`
- `public/assets/sprites/logo90_key0.png` a `logo90_key3.png`
- `tests/unit/modern-adapters.test.ts`
- `tools/capture-ui.mjs`

Alterados:
- `src/scenes/MainMenuScene.ts`, `TeamSelectScene.ts`, `ResultsScene.ts`, `SettingsScene.ts`, `HUDScene.ts` (só a pausa), `MenuBackdrop.ts` (foto), `PreloadScene.ts` (carga das imagens), `MatchScene.ts` (dados da pausa e causas para o resultado)
- `src/app/SceneRegistry.ts`
- `src/input/MenuPad.ts`, `src/input/KeyboardInput.ts`
- `src/ui/FocusNav.ts`, `src/ui/theme/Typography.ts`

## Testes executados

- `npx tsc --noEmit`: sem erros.
- `npx vitest run`: 341 aprovados, 74 ignorados (os mesmos 74 de antes; 3 testes novos dos adaptadores).
- `npm run build`: concluído (só o aviso de tamanho do pacote, que já existia).
- Capturas automáticas (Playwright + Chrome) das telas em 360×640, 390×844, 844×390 e 1280×720, sem erros no console:
  - menu, equipes (amistoso e Copa), configurações (4 abas), estatísticas (vazia e com dados, 3 abas), HUD, pausa, confirmação, configurações pela pausa e resultado;
  - estão em `perfect-90-captures/depois/` (antes: `perfect-90-captures/antes/`).
- HUD antes × depois: idêntico na captura.
- Pausa → Configurações → Escape: volta à pausa com a partida parada, nas 4 resoluções.
- Logotipo: barras acendendo na ordem 1→2→3→4, bola girando até ~13° e voltando, brilho visível durante a passagem; com movimento reduzido, tudo parado.
- Não foram feitos testes manuais em celular físico nem com controle físico nesta rodada.

## Bug corrigido durante a validação

- Com a pausa aberta, o Escape dentro das Configurações retomava a partida. Isso acontecia porque o teclado da partida também recebia a tecla.
- Agora uma tecla já usada por um menu não chega ao teclado da partida.

## Limitações

- Não há histórico partida a partida, gols por partida nem domínio por ação salvos no aparelho. Por isso a aba "Histórico" virou "Recordes", que usa só o que já é salvo.
- Na pausa, Qualidade e Pista do ritmo ficam desativadas (exigem reiniciar a cena). Latência, movimento reduzido e tecla do especial alterados na pausa valem na próxima partida.
- O brilho do logotipo exige WebGL; no modo Canvas o logotipo aparece com as barras e a bola animadas, sem o brilho.
- O resultado da Copa continua na tela própria da Copa (sem redesenho).

## UI Fidelity Pass

Comparação com `P90_Preview.html`, capturado em 390×844 e 1280×720. As imagens lado a lado (protótipo × jogo) estão em `perfect-90-captures/comparacao/`; as capturas do jogo estão em `perfect-90-captures/fidelidade/` (4 resoluções).

| Tela | Divergência encontrada | Correção |
|---|---|---|
| Menu | Em paisagem baixa (844×390), o logotipo ficava à direita da coluna | Logo, frase, assinatura, CTA e lista num bloco único à esquerda, em todas as orientações; o estádio fica livre à direita |
| Menu | Resumo de carreira no rodapé | Rodapé com "FOOTBALL MEETS RHYTHM." e a versão real |
| Menu | "Como jogar" competia com os 4 modos da lista | Virou ação secundária no cabeçalho (ícone + COMO JOGAR, alvo de 44 px) |
| Menu | Em retrato, a frase ficava difícil de ler sobre o céu claro | Escurecimento local só atrás do bloco da marca, com a frase em cor de texto |
| Menu | Em telas muito baixas não cabem a frase e um logotipo legível | A frase vai para o rodapé nesses casos (em 844×390) |
| Seleção | Rótulo acima dos segmentos | Uma linha por opção (rótulo à esquerda, escolhas à direita, separador leve), como no protótipo |
| Resultado | Sem os títulos "Seu desempenho" e "A partida"; nomes curtos | Títulos de seção quando há altura; nome completo em colunas ao lado do placar (curto se não couber) |
| Resultado | Em paisagem, as ações ficavam presas ao rodapé | As ações vêm logo abaixo dos números da partida |
| Estatísticas | A aba se chamava "Recordes" | Aba "Histórico": mostra o melhor resultado salvo de cada modo e dificuldade, com data; não há registro partida a partida no aparelho |
| Pausa / Configurações | Sem divergência de composição | Sem mudança |

Mantido de propósito, diferente do protótipo:
- os uniformes são os sprites reais (jogador de linha e goleiro), não a camisa ilustrada do protótipo;
- os números da partida no resultado são barras, como pede o `P90_Modern_Arcade.docx`;
- as Configurações não têm botão SALVAR: o jogo grava na hora, como antes, e o CTA é CONCLUIR / VOLTAR À PAUSA;
- não há opção "Dispositivo": o dispositivo em uso é detectado e mostrado em "Em uso";
- os dados de gols e "últimos resultados" do protótipo não são salvos pelo jogo e foram omitidos.

Testes deste passe:
- tsc sem erros; vitest com 341 aprovados e 74 ignorados; build concluído;
- capturas das telas nas 4 resoluções sem erros de console;
- resultado conferido como vitória, empate e derrota (vitória e empate trocando só o placar da partida real simulada);
- fluxo da Copa em execução: seleção → Copa → partida simulada → volta à tela da Copa, sem erros;
- a fonte é a aprovada: Jersey 25, Barlow Medium e Barlow Condensed Bold, de arquivos locais.

Não testado nesta rodada: celular físico, controle físico, leitor de tela.