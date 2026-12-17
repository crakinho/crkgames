# Perfect 90 Reborn v0.7.1 — Clarity, Comfort & Football Readability

Refinamento sobre a v0.7.0 (branch `reborn-v071`). Sound & Soul, ritmo, timing, julgamento, especiais, física da bola, personagens, torcida, modos e equipes não foram alterados.

## P0 — Nitidez no celular
### Causa
- **Escala fixa em 2×:** o canvas tinha sempre 540 px no lado menor. Num celular com densidade 3× (390×844 pontos, 1170×2532 pixels), o navegador ampliava a imagem cerca de 2,2×.
- **Ampliação serrilhada:** a ampliação usava `image-rendering: pixelated`, herança da direção em pixel art.
- **Filtro de pixel art:** o Phaser rodava com `pixelArt: true`, que força o filtro NEAREST em toda textura; o que não era desenhado exatamente 1:1 ficava em blocos.

### O que mudou
- **Três resoluções separadas** (`RenderScale.ts`):
  - **layout:** 270 px lógicos no lado menor, sem mudança;
  - **render:** o canvas usa RS × layout, e RS agora segue a densidade real da tela, arredondada para 2 ou 3, dentro de um orçamento de 1,6 milhão de pixels no canvas;
  - **assets:** estádio, atletas, gol e notas já eram pintados em RS × detalhe e acompanham a nova escala.
- **Pixel art desligada** (`GameApp.ts`, `index.html`):
  - `pixelArt: false` retira o modo pixel art. O filtro linear do atlas de comandos é aplicado explicitamente no fechamento desta entrega;
  - `roundPixels` continua ligado, para manter os sprites em pixels inteiros;
  - a configuração do contexto WebGL foi preservada. A suavização global de texturas continua desligada, e cada textura pode selecionar seu filtro;
  - o canvas passou para `image-rendering: auto`.
- **Atlas dos botões, notas e alvos:**
  - o `ui_reverse.png` (2×) ganhou uma cópia 4× feita com Scale2x, que mantém as bordas (`tools/upscale-ui-atlas.mjs`);
  - com RS 3, o jogo carrega a cópia e mantém as coordenadas dos quadros do atlas (`hiResSource` em `PreloadScene.ts`), então nenhuma escala do jogo mudou.
- **Textos:** a camada de texto já desenha na resolução da tela, e as fontes bitmap são rasterizadas em 4×. Nada mudou ali, e a repintura integral a cada toque não voltou (medições abaixo).
- **AUTO:** com fps baixo, desce de 3× para 2× (fica lembrado); se continuar baixo, desce para 1× nesta sessão. LEVE continua 1×.

### Medições
| | v0.7.0 | v0.7.1 |
|---|---|---|
| Canvas, celular 3× em retrato (390×844) | 540×1168 (0,63 Mpx) | 810×1752 (1,42 Mpx) |
| Canvas, celular 3× em paisagem | 1168×540 | 1752×810 |
| Canvas, celular 2× (375×812) | 540×1170 | 810×1755 (a tela reduz, nítido) |
| Atlas da interface na GPU | 580×382 | 1160×764 |

**Toques em celular 3× emulado** (`tools/touch-jank-probe.mjs`, CPU 4× mais lenta, 40 toques):

| | v0.7.0 | v0.7.1 |
|---|---|---|
| Quadros acima de 25 ms perto dos toques | 0 | 0 |
| Tempo de quadro, mediana / p95 | 7 / 7,1 ms | 7 / 7,1 ms |
| Repinturas da camada de texto | 420 | 306 |

**Ressalva:** o canvas 3× tem 2,25× mais pixels. A emulação no PC limita a CPU, mas não reproduz a GPU do celular. Se o aparelho não sustentar, o AUTO volta para 2× sozinho. Abrir `?variant=reverse&diag=1` no aparelho mostra fps e RS.

### Capturas (DPR 3, recortes em pixels reais)
Em `docs/audit/v0.7.1/capturas/`, com v0.7.0 à esquerda e v0.7.1 à direita:
- `cmp-retrato-botoes.png`: bordas dos ícones e linhas da pista lisas (antes serrilhadas);
- `cmp-retrato-campo.png`: atletas nítidos e menores, campo mais aberto;
- `cmp-retrato-pista.png`;
- `cmp-paisagem-campo.png`: o enquadramento em paisagem.

As telas inteiras estão em `antes/` e `depois/`, com retrato e paisagem, 3 momentos cada.

## P0 — Toque em toda a pista
- **Superfície de toque** (`bindLaneSurface` em `TouchInput.ts`, geometria em `LaneSurface.ts`):
  - um toque que não cai em nenhum objeto interativo e cai dentro de uma coluna aperta aquela coluna;
  - a coluna segue a perspectiva: em cada altura, a pista vai de cx − meia-largura a cx + meia-largura, dividida em quatro;
  - a superfície vai de um pouco acima dos receptores até o fim da pista, logo acima dos botões.
- **Mesma rota dos botões:** chama o mesmo `press` do HUD e usa o mesmo mapa ponteiro → coluna. Soltar e `pointercancel` passam pelo caminho que já existia, sem um segundo sistema de julgamento.
- **Pausa e especial:** como são objetos interativos, ficam com o toque. Com a pausa aberta, a pista não responde.
- **Mouse, teclado e controle:** sem mudança (o mouse continua ignorado nas zonas de toque).
- **Treino:** usa a mesma superfície.

### Verificação com toques reais (CDP, celular 3×, `tools/lane-touch-probe.mjs`)
Os mesmos casos passaram em retrato e paisagem (`docs/audit/v0.7.1/lane-touch-*.json`):

| Caso | Resultado |
|---|---|
| Toque em cada coluna, em 3 alturas | 12 de 12 na coluna certa, 1 aperto e 1 soltura cada |
| HOLD por 700 ms | nenhuma soltura durante, soltura ao levantar |
| Dois dedos ao mesmo tempo (colunas 1 e 4) | os dois apertos e as duas solturas |
| Dedo desliza da coluna 1 até a 3 | continua na coluna 1 até levantar |
| `touchcancel` | solta a coluna presa |
| Botões de baixo | 4 de 4, 1 aperto cada |
| Fora da pista (margem, topo) | nada |
| Botão de pausa | pausa; toque na pista pausada não aperta nada |

O botão especial não estava presente nessa partida (dificuldade normal). Ele é um objeto interativo como a pausa, então segue a mesma regra, mas não foi testado com toque.

## P1 — Enquadramento
`SideProjection.ts`:
- o campo visível passou de 38 para 44 m no retrato e de 58 para 66 m na paisagem;
- o atleta ficou cerca de 12% menor (retrato 0,135 → 0,119 da largura; paisagem 0,31 → 0,273 da faixa do campo);
- as dimensões físicas do campo não mudaram;
- a câmera continua centrando a bola (com avanço de 7% no sentido do ataque) e parando 3,5 m atrás de cada gol.

As capturas de retrato e paisagem estão em `capturas/depois/`, e o layout da pista foi verificado pelo e2e de paisagem.

## P1 — Aglomeração perto do goleiro
### Investigação (antes de mudar a IA)
Uma sonda em 4 partidas sem tela (sementes 3, 11, 19 e 27) mostrou o seguinte com o goleiro de posse:
- isso acontece em 72% das vezes num tiro de meta, e quase sempre dura menos de 2 s;
- havia em média 5,1 atletas a menos de 12 m dele, e pelo menos 3 em 93% do tempo.

Quem estava lá:
1. **O próprio time** (`support/hold`): zagueiros e volante. A linha defensiva ancorava a 16,8 m, estreita e no centro, logo à frente do goleiro.
2. **Adversários:**
   - pressionando o goleiro (`press`), até durante o tiro de meta, dentro da área;
   - marcadores livres (`formation/mark`) também dentro da área.
3. **Disputas planejadas** (`contest`): os duelos e a pressão em `MatchDirector` usam a distância desses atletas para resolver a ação, então foram mantidos.

### O que mudou (`TeamAI.ts`, só atletas livres)
- **Saída de bola:** com o goleiro de posse na própria área, o time dele abre.
  - zagueiros abertos a 12 m da linha, a 21 m do centro (as quinas da área);
  - o zagueiro central em profundidade, a 21 m;
  - meio e ataque mantêm as linhas, pelo menos 10 m e 22 m além dele;
  - quem ainda está a menos de 18 m do goleiro sai correndo, não andando.
- **Adversários:** pressionadores e marcadores livres esperam fora da área, na linha dela mais 1,5 m. Os atletas de duelos, disputas e ações planejadas não mudam.

### Resultado (as mesmas 4 partidas)
Média de atletas a menos de 12 m do goleiro, por segundo de posse:

| Segundo de posse | 0 | 1 | 2 | 3+ |
|---|---|---|---|---|
| v0.7.0 | 5,58 | 4,56 | 4,90 | 5,90 |
| v0.7.1 | 5,22 | 3,86 | 3,24 | 2,83 |

- **Comportamento:** antes o grupo crescia; agora ele se desfaz.
- **Primeiro segundo:** o número segue alto, porque é quem chegou com o ataque e ainda não teve tempo de sair.
- **Placares** (usuário × CPU, finalizações): v0.7.0 6-0, 60/10; v0.7.1 5-1, 56/12. Mesma faixa; as partidas divergem por causa da aleatoriedade.
- **Teste de regressão:** `tests/simulation/keeper-buildup.test.ts`.

## Testes executados
| Verificação | Resultado |
|---|---|
| `tsc --noEmit` | sem erros |
| Testes de unidade (37 arquivos, 340 testes) | 339 passam |
| `mastery.test.ts` "most phrases keep their rhythm intact" | falha, mas **já falhava na v0.7.0** (0,571; agora 0,591; mínimo 0,6). Não vem desta versão. |
| Novos: `lane-surface.test.ts` (5), `keeper-buildup.test.ts` (1) | passam |
| Simulações de IA (keeper-hold, tactics, defense-chance, reverse-qa, football-first-run, pace) | passam; 4 arquivos são pulados por padrão |
| e2e `landscape-a.spec.ts` | 4 passam |
| `npm run build` | ok |

**Não verificado:** nada disso foi testado num aparelho real. A nitidez e o fps vieram de emulação de celular 3× no Chrome do PC.

## Fechamento incremental no Codex

O checkout local já estava em 0.7.1, no branch reborn-v071, limpo no commit 917cee4. A revisão preservou o renderizador lateral, os atletas procedurais, a câmera de 44/66 m e a abertura das linhas na posse do goleiro. Os ZIPs originais ficaram em D:/JOBS/code.

- A área invisível dos botões termina abaixo da pista Reverse. O toque nas divisões inferiores segue o trapézio desenhado. Os botões continuam com a margem de toque disponível abaixo da pista.
- Um cancelamento encerra somente o contato afetado e usa a rota de liberação do sistema. Os ouvintes das zonas são removidos quando a HUD é recriada. O treino usa a mesma identificação de contato e liberação.
- O atlas uirev usa filtro linear no WebGL. Em uma tela compatível, a versão de maior detalhe é carregada mesmo quando o aplicativo abre em Leve, para que a troca posterior para Alta reutilize o atlas. O canvas volta a obedecer ao image-rendering da página. Nenhuma configuração do contexto WebGL, escala de render ou regra da camada de texto foi modificada.

### Sonda complementar

Chrome headless com dispositivo móvel emulado, DPR 3, qualidade Alta, limitação de CPU de 4× e 24 toques por orientação. A coluna “antes” é a v0.7.1 local já implementada. As capturas históricas v0.7.0 → v0.7.1 acompanham as duas novas imagens do build final.

| Medida | Retrato — antes → final | Paisagem — antes → final |
|---|---:|---:|
| Toques na coluna esperada | 23/24 → 24/24 | 23/24 → 24/24 |
| Mediana entre quadros | 16,7 → 16,7 ms | 16,7 → 16,7 ms |
| P95 entre quadros | 17,1 → 17,1 ms | 17,1 → 17,0 ms |
| Quadros acima de 25 ms | 2 → 1 | 0 → 0 |
| Repinturas da camada de texto | 13 → 9 | 4 → 4 |

O teste manteve dois contatos em colunas diferentes. Na base, o cancelamento de um liberou ambos. No final, só o contato cancelado foi liberado pelo sistema. O segundo encerrou no levantamento normal. Deslizar entre colunas preservou a coluna inicial. O clique do mouse manteve a coluna de desktop, o toque especial teve uma única tentativa, a pausa bloqueou a pista e uma HUD reiniciada emitiu um único par de eventos por contato.

Typecheck e 15 testes direcionados passaram, incluindo pista, treino, projeção e saída do goleiro. A prévia de produção entrou na partida em Leve com o atlas maior e registrou um aperto e uma soltura via gamepad simulado. O Vite manteve o aviso de tamanho do bundle principal. As medidas são amostras curtas e a GPU de um celular físico segue pendente.
