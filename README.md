# Perfect 90

Futebol arcade de ritmo, precisão e antecipação. Você não controla os atletas: controla a **sintonia do time** com quatro botões fixos que mudam de sentido com o contexto — no ataque **PASSE · CONDUÇÃO · CHUTE · DRIBLE**, na defesa **MARCAÇÃO · PRESSÃO · CARRINHO · DISPUTA**, e **DEFESA** do goleiro nos momentos críticos — enquanto 22 jogadores autônomos disputam a partida em uma câmera 2.5D oblíqua no estilo dos jogos de futebol de 16 bits.

> A perfeição constrói a jogada. A jogada constrói o gol.

**0.14 — Sensação competitiva:**
- **CHUTE PERFEITO:** depois do CHUTE, uma barra acima do alvo do CHUTE; solte e aperte o mesmo botão quando o marcador passar pelo meio da zona, na batida. São 5 níveis de precisão, e nenhum chute é gol garantido.
- Dificuldades rebalanceadas: o Difícil já não dá mais gols que o Fácil, e passes e defesas que não sejam perfeitos custam mais no Normal e no Difícil.
- Na horizontal, a pista ficou mais longa.
- Relatório: `docs/REPORT_0.14.md`.

![Chute Perfeito](docs/screenshots/v014/chute-perfeito-retrato.png)

**0.13 — COPA:**
- torneio de 8 seleções: 2 grupos de 4 e mata-mata;
- prorrogação com gol de ouro e DUELO DE RITMO em morte súbita no lugar dos pênaltis;
- jogos das outras seleções simulados fora do campo;
- copa salva entre sessões e títulos por seleção.

Entra pelo botão COPA do menu. Relatório: `docs/REPORT_COPA.md`; telas em `docs/screenshots/copa/`.

![COPA: grupos](docs/screenshots/copa/grupos-retrato.png)

**0.12 — Game Feel & Readability:**
- movimento coletivo com funções fixas, marchas e intenções por atleta (visíveis em `?debug=1`);
- sinais de estado e da jogada combinada na interface B, desenhados sobre a pista;
- `?ui=a` e `?ui=c` mostram as propostas alternativas, e `?ui=off` a interface da v0.11.

Relatório: `docs/REPORT_0.12.md`.

**0.11 — Team Identity (Parte 1):** oito seleções com escolas, motivo, especial, estilo, elenco, escudo e uniformes próprios; tela de seleção com traços tirados do que cada time joga; Treino por seleção. Relatório: `docs/REPORT_0.11_PARTE1.md`.

**0.10 — Rhythm Mastery:**
- **Parte 1:** Treino, domínio por frase com selo dourado, 15 variações B, frases que mantêm o ritmo e acertos sem efeito praticamente zerados.
- **Parte 2:**
  - editor interno de frases (`?editor=phrases`);
  - relógio de áudio como referência (calibração e Bluetooth incluídos);
  - auditoria das 27 famílias sonoras e das 8 escolas;
  - tática da CPU por dificuldade com a defesa perfeita preservada.
- Relatórios: `docs/REPORT_0.10.md` e `docs/REPORT_0.10_PARTE1.md`. Dados e frases: `docs/PLAYBOOK.md`.

**0.9 — Rhythm Playbook (Parte 1):** 60 frases autorais escolhidas pelo contexto ("frase primeiro"), cada uma com cartas Fácil/Normal/Difícil, assinatura sonora e nome na pista; nota dourada que dispara o especial da frase; replay determinístico; rank D–S+, pontuação e recordes no resultado; perfis rítmicos por seleção. Relatório: `docs/REPORT_0.9.md`.

**0.8 — Arcade Rush:** tudo mais rápido (BPM 102 / 122 / 142, atletas, bola, condução e reposições), notas com símbolo e brilho que pulsam no beat, notas especiais douradas, marcos de combo (ESQUENTANDO, NO RITMO, INCENDIADO, LENDÁRIO), **especial** com medidor (chute potente, cruzamento na medida, corrida super, passe visionário, pressão total, defesa monstra), controle físico (LT/LB/RB/RT ou L2/L1/R1/R2), vibração no celular e no controle e configurações em três páginas. Relatório: `docs/REPORT_0.8.md`.

**0.7.1 — Dois polegares:** notas espaçadas para quem joga com dois dedos (mesmo polegar pede mais tempo que polegares alternados), menus com a arte da partida, torcida estática e narrador anos 90.

**0.7 — Frases, pressão e paridade:** frases rítmicas com etapas que mudam o lance (AJEITA, DOMÍNIO, fintas durante a arrancada), IA que cobre e fecha linhas, chute que depende de espaço, bola e goleiro sem teletransporte, feedback de pixel por resultado e a pista horizontal com holds e acordes. Relatório: `docs/AUDIT_REPORT_0.7.md`.

**0.6 — Auditoria:** o gol depende da construção da jogada (as 3 últimas notas, não só o chute), a defesa vaza sem PERFEITO, gols "fantasmas" eliminados, desempenho do celular ~2,6× maior, qualidade AUTO/ALTA/LEVE, alvos redondos, nível RUIM e horizontal com a arte arcade. Relatório completo com testes, bugs e números em `docs/AUDIT_REPORT.md`.

**0.5 — Reverse Highway (padrão na vertical):** a câmera fica atrás do time que ataca para cima e o campo ocupa a tela inteira; as notas nascem nos quatro botões e **sobem** por uma pista translúcida até os receptores, logo abaixo da jogada. Cinco tipos de toque — tap, hold, double tap, acorde (dois dedos) e sequência — cada um com sentido no lance (arrancada, pressão coletiva, finalização de primeira, dobra de marcação, finta dupla, toques de drible). O andamento sobe com a dificuldade: 95, 115 e 135 BPM.

![Reverse Highway](docs/screenshots/reverse/rv-390-b.png)

**0.4 — Tactical Groove:** os times se organizam em linhas elásticas, como no pebolim (3-4-3 para o Brasil, 4-4-2 para a Argentina), mas com cara de futebol: sem barras, com acelerações e exceções naturais. A bola atravessa cinco setores e rompe linhas de verdade. Uma trilha original de samba-rock/funk a 110 BPM é construída pelas jogadas: as notas caem na grade musical, cada acerto adiciona uma frase e o arranjo muda com o setor do campo. A simulação 0.3 continua disponível para comparação: Configurações → MODO: CLÁSSICO, ou `?groove=0` na URL.

Joga-se de pé (principal) ou deitado. Na vertical, as notas descem por uma pista em perspectiva, estilo Guitar Hero, até a linha logo acima dos botões; na horizontal, correm numa faixa da direita para a esquerda. Girar o celular troca o modo no meio da partida (o jogo pausa e retoma com contagem).

![Defesa na vertical](docs/screenshots/30-portrait-defense.png)

## Requisitos

- Node.js 20 ou superior (testado com 22)
- Navegador moderno (Chrome, Edge, Safari, Firefox)

## Instalar e executar

```bash
npm install
npm run dev        # servidor de desenvolvimento em http://localhost:5173
```

Outros comandos:

| Comando | O que faz |
|---|---|
| `npm run build` | checa tipos e gera a build estática em `dist/` |
| `npm run preview` | serve a build de `dist/` em http://localhost:4173 |
| `npm run test` | testes unitários + simulação headless (Vitest) |
| `npm run test:e2e` | testes no navegador com Playwright (gera prints em `docs/screenshots/`) |
| `npm run sim:audit` | auditoria de 100 partidas headless → `docs/audit/<rótulo>.json` (`AUDIT_LABEL=rotulo`) |
| `npm run perf -- <url> <rótulo>` | desempenho no navegador (desktop e celular emulado) com `npm run preview` rodando |
| `npm run sync -- <url> <rótulo>` | sincronia áudio / render / toque no navegador |
| `npm run typecheck` | checagem de tipos TypeScript |
| `npm run sim` | apenas os cenários de simulação, com detalhes |
| `npm run sim:report` | gera `docs/SIM_REPORT.md` (todos os perfis × dificuldades, Groove e Clássico) |
| `npm run assets` | regenera sprites, fontes, texturas e sons (ver `docs/ASSET_GUIDE.md`) |

Para os testes de navegador, instale o Chromium do Playwright uma vez: `npx playwright install chromium`. Se preferir um Chrome já instalado: `PW_CHROMIUM_PATH=/caminho/do/chrome npm run test:e2e`.

## Testar no computador

Teclado e mouse (posição e cor nunca mudam; o sentido muda com o contexto mostrado no HUD):

| Comando | Cor | Ataque | Defesa | Defesa crítica |
|---|---|---|---|---|
| A | verde | PASSE | MARCAÇÃO | MARCAÇÃO |
| S | amarelo | CONDUÇÃO | PRESSÃO | PRESSÃO |
| botão esquerdo do mouse | vermelho | CHUTE | CARRINHO | CARRINHO |
| botão direito do mouse | azul | DRIBLE | DISPUTA | DEFESA (goleiro) |

Os botões do mouse valem com o ponteiro em qualquer lugar do jogo, menos sobre o pausa e o especial. **Espaço** (configurável) ativa o especial. **Esc/P** pausa.
Menus: setas + Enter, Esc volta, ou mouse.

Controle (Gamepad API; padrão "standard" — Xbox, PlayStation, 8BitDo em modo X-input):

| Pista | Xbox | PlayStation |
|---|---|---|
| 1 (azul) | LT | L2 |
| 2 (amarela) | LB | L1 |
| 3 (verde) | RB | R1 |
| 4 (rosa) | RT | R2 |
| Especial | Y | Triângulo |
| Pausa | Menu | Options |

Nos menus: direcional ou analógico esquerdo, A/Cross confirma, B/Circle volta. Os analógicos nunca movem atletas. Controles fora do padrão: Configurações → CONTROLE → REMAPEAR.

Modo debug: abra `http://localhost:5173/?debug=1`. Na partida, `` ` `` ou F2 mostra/esconde o painel; as teclas **1–9** forçam eventos (1 gol, 2 escanteio, 3 lateral, 4 tiro de meta, 5 falta, 6 pênalti, 7 troca de posse, 8 momentum máximo, 9 momentum mínimo). Sem o parâmetro, nada disso fica ativo.

## Testar no celular (mesma rede)

1. `npm run dev` (o servidor já escuta em todas as interfaces).
2. Descubra o IP do computador na rede local (ex.: `ipconfig` no Windows, `ipconfig getifaddr en0` no macOS, `hostname -I` no Linux).
3. No celular, abra `http://SEU_IP:5173` (de pé ou deitado).
4. Para a versão de produção: `npm run build && npm run preview` e acesse `http://SEU_IP:4173`.

Dica: no celular, "Adicionar à tela inicial" abre o jogo em tela cheia (manifesto PWA incluído).

## Gerar a build

```bash
npm run build
```

O resultado fica em `dist/` (HTML, JS e todos os assets locais). Pode ser hospedado em qualquer servidor estático, com caminhos relativos.

## Como alterar o jogo

Todos os números de balanceamento ficam em `src/config/`. Nenhum módulo de gameplay tem constantes espalhadas.

### Adicionar uma seleção
1. Crie `src/data/teams/<id>.json` copiando `brazil.json` (11 jogadores na ordem GK, RB, CB, CB, LB, DM, CM, AM, ST, RW, LW).
2. Registre o arquivo em `src/data/index.ts` (uma linha no array `TEAMS`).
3. Para um escudo novo, desenhe o sprite `crest_<id>` em `tools/generate-assets/ui.px.js` e rode `npm run assets`.
Nada no código da partida precisa mudar.

### Alterar um jogador
No JSON da seleção: `name`, `number`, `role`, `speed` (m/s em sprint) e `appearance` (`body`: normal | tall | stocky; `hair`: short | buzz | afro | long | topete | curly | bigode; `skin` e `hairColor` em hexadecimal).

### Modificar a dificuldade
`src/config/difficulty.config.ts`: antecipação (`leadMs`), janelas (`perfectMs`, `greatMs`, `maxMs`), comandos por minuto (`cpm`), escala de penalidades e espaçamento.

### Alterar o timing
Mesmo arquivo acima. A avaliação é feita em `src/rhythm/TimingEvaluator.ts` usando apenas timestamps. Latência: Configurações → CALIBRAR (teste guiado: toque no ritmo 8 vezes; o atraso médio é salvo) ou ajuste manual em ms (`src/rhythm/LatencyCalibration.ts`, `src/scenes/CalibrationScene.ts`).

### Ajustar as consequências dos erros
`difficulty.config.ts` → `consequences` (erros seguidos para perder a bola, abrir chance clara e virar gol provável; perda/ganho de integridade defensiva; atraso de recomposição). `balance.config.ts` → `streak` (multiplicador 1 + 0,5 × (n − 1), teto 3), `integrity`, `threat`, `criticalSave` e `intensity` (ritmo por fase).

### Modificar o momentum
`src/config/balance.config.ts` → `momentum` (ganhos/perdas por avaliação, bônus a cada 5 perfeitos, efeito do combo, valor após gol) e `shot.guaranteedMomentum` (padrão 80).

### Substituir sprites
Os atletas usam modelos com cores-marcadoras que o jogo recolore por jogador (`src/rendering/SpriteFactory.ts`). Mantenha os nomes de quadro (`side_run0`, `front_idle`, ...) listados em `src/animation/AnimationRegistry.ts` e substitua os PNG/JSON em `public/assets/players/`. Detalhes em `docs/ASSET_GUIDE.md`.

### Alterar a pista de notas ou o HUD
Posições de botões, pista e barras em `src/ui/layout/HudLayout.ts` (um bloco por orientação). A pista vertical fica em `src/ui/components/RhythmHighway.ts` (`PERSPECTIVE` controla o quanto as notas aceleram ao chegar).

### Alterar a câmera
`src/config/camera.config.ts` (zona morta, antecipação, rigidez, velocidade máxima, enquadramentos especiais). O enquadramento contextual está em `src/camera/CameraFollow.ts`.

### Adicionar eventos
Eventos de bola parada vivem em `src/events/`. Um evento novo precisa de: tipo em `SetPieceKind` (`src/types/match.ts`), local de cobrança e posicionamento em `SetPieceLayouts.ts`, início em `MatchEventManager.ts` e o plano de reinício em `MatchDirector.planRestart`. Veja `docs/ARCHITECTURE.md`.

### Modificar a direção de arte
Paleta e escala visual em `src/config/visual.config.ts`; projeção 2.5D em `PROJECTION` no mesmo arquivo (uma configuração para vertical, outra para horizontal). Sprites, fontes, gramado, logotipo e sons são gerados por arquivos de código em `tools/generate-assets/` (ver `docs/ART_DIRECTION.md` e `docs/ASSET_GUIDE.md`).

## Configurações
Três páginas. **SOM:** volumes geral, música, efeitos e torcida; dica sonora; narrador. **JOGO:** modo (REVERSE/GROOVE/CLÁSSICO), qualidade, efeitos visuais (completos/reduzidos: flashes, partículas e tremores), vibração, intensidade (leve/normal/forte) e TESTAR. **CONTROLE:** dispositivo em uso, latência desse dispositivo (manual ou CALIBRAR), tecla do especial, ícones do controle (auto/Xbox/PlayStation), sensibilidade do gatilho (com leitura ao vivo) e REMAPEAR. **PADRÕES** restaura as opções (dois toques); seleção, adversário, dificuldade e progresso ficam. Pela URL: `?variant=reverse|groove|classic`.

### Ajustar a COPA (0.13)
- Tudo fica em `CUP`, em `src/config/cup.config.ts`:
  - pontos;
  - simulação dos jogos sem o jogador (`sim`: gols médios, peso da força, limites);
  - prorrogação (`extraTime`);
  - duelo (`duel`: falha da CPU por dificuldade, aumento por rodada, efeito da seleção, subida de carta e de andamento, teto).
- Lógica, sem tela:
  - `src/cup/Cup.ts`: sorteio, rodadas, chave;
  - `src/cup/table.ts`: classificação e desempates;
  - `src/cup/sim.ts`: placar simulado, gol de ouro e duelo fora do campo;
  - `src/cup/duel.ts`: duelo jogado;
  - `src/cup/CupStorage.ts`: save, versão, migração, títulos.
- Telas: `CupScene` (grupos, rodada, chave), `DuelScene` e `ChampionScene`, em `src/scenes/`.
- Medição: `COPA_AUDIT=saida.json npx vitest run tests/simulation/cup-sim.test.ts` (1.008 copas em menos de 1 s).
- Uma copa com sorteio fixo pela URL: `?cupseed=N`.
- Com `?debug=1`, a tecla 0 encerra o período atual (o tempo normal, ou a prorrogação).

### Adicionar ou ajustar uma seleção (0.11)
1. Crie `src/data/teams/<nome>.json` no formato dos outros oito:
   - `id`, `name`, `short`, `crest`, `description`, `formation`, `lineFormation`;
   - `rhythm` (duas escolas, motivo, especial) e `style`;
   - `kit`, `keeperKit`, `arcade`, `alt`;
   - 11 atletas.
2. Registre a seleção em `src/data/index.ts`.
3. Desenhe o escudo em `tools/generate-assets/ui.px.js` e gere o atlas com a ferramenta de pixel art (`pxl build ui.px.js`). Copie `ui_atlas.*` para `public/assets/sprites/`.
4. Rode `npx vitest run tests/unit/teams.test.ts`. Ele acusa confronto de cores, goleiro parecido com o adversário, nome repetido e campo faltando.
5. Pesos das escolas: `PLAYBOOK.teamWeights` e `teamSpecial` (`src/config/playbook.config.ts`). Medição: `IDENTITY=saida.json npx vitest run tests/simulation/identity.test.ts`.

### Ajustar o domínio e o Treino (0.10)
- Regras de domínio (janela, mínimo de conclusões, média, dispersão): `MASTERY` em `src/rhythm/playbook/Mastery.ts`.
- Variações: campo `b` de cada frase em `src/rhythm/playbook/catalog.ts` (o validador confere a assinatura).
- Treino: `src/training/TrainingSession.ts` (lógica, sem tela) e `src/scenes/TrainingScene.ts`.
- Matriz de 270 partidas: `MATRIX=saida.json npx vitest run tests/simulation/matrix.test.ts`.
- Editor de frases: abra o jogo com `?editor=phrases` (passo a passo em `docs/PLAYBOOK.md`).
- Editor visual temporário: abra o jogo com `?editor=1`, inicie uma partida voxel e abra **Ajustes visuais**. O JSON exportado inclui os perfis de retrato e paisagem.
- Tática da CPU por dificuldade: `src/config/tactics.config.ts`.
- Relógio de áudio: `src/audio/AudioClockSync.ts`. A voz das famílias no acorde fica em `src/audio/music/MotifVoicing.ts`.

### Ajustar o Rhythm Playbook (0.9)
- Frases (cartas, pré-condições, saídas, especial): `src/rhythm/playbook/catalog.ts`; notação e compilador: `chart.ts`; validação e cobertura: `validate.ts` (rode `npx vitest run tests/unit/playbook.test.ts` depois de editar).
- Escolha das frases (fronteira, antirrepetição, pesos, tolerância de atraso): `src/config/playbook.config.ts`; lógica em `PlaybookDirector.ts` e `MatchDirector.playbookStep`. `PLAYBOOK.enabled = false` volta ao desenho de notas da 0.8.
- Motivos de família: `src/rhythm/playbook/motifs.ts` (volume em `MUSIC.motifVel`).
- Perfis rítmicos: `src/rhythm/playbook/profiles.ts`; perfil de cada seleção no JSON (`rhythm`).
- Ranks e pontuação: `src/config/evaluation.config.ts`; recordes: `src/storage/StatisticsStorage.ts`; replay: `src/match/MatchReplay.ts`.
- Adaptadores (armazenamento, vibração, ciclo de vida): `src/platform/`.

### Ajustar o Arcade Rush (0.8)
- Velocidade por dificuldade (bola, aceleração, condução, reposições, animações): `pace` em `src/config/tempo.config.ts`.
- Especiais (carga, notas especiais, chance de cada jogada, duração, recarga, nomes): `src/config/special.config.ts`; lógica em `src/match/SpecialSystem.ts`.
- Vibração (padrões, intensidade, prioridade): `src/config/haptics.config.ts`; serviço em `src/haptics/HapticsManager.ts`, eventos da partida em `src/haptics/MatchHaptics.ts`.
- Controle: `src/input/GamepadAdapter.ts` (pistas, gatilhos com histerese, desconexão), `src/input/MenuPad.ts` (menus), `src/input/InputManager.ts` (funil único).

### Ajustar o Reverse Highway
- Andamento, densidade, velocidade dos atletas, janelas e chance de cada tipo de input por dificuldade: `src/config/tempo.config.ts`.
- Regra dos dois polegares (intervalos por dificuldade em `thumb`, mesmo arquivo): `src/rhythm/ThumbRules.ts`, aplicada em `PhrasePlanner` e no `MatchDirector` (`decorated`).
- Narrador: falas e quando tocam em `src/audio/Announcer.ts`; gerar as vozes de novo com `tools/generate-assets/announcer.sh` (espeak-ng + mbrola-br3 + ffmpeg).
- Escolha do tipo de input pelo lance: `src/rhythm/PhrasePlanner.ts`; efeitos no futebol: `MatchDirector` (`applySub`, `holdStarted`, `onHoldEnded`, `doubleTeam`).
- Câmera, perspectiva, tamanho dos atletas, gol arcade e cores das faixas: `src/config/reverse.config.ts`.
- Pista ascendente: `src/ui/components/ReverseHighway.ts`; mundo em perspectiva: `src/rendering/chase/`.

### Ajustar linhas e música
- Linhas, setores e exceções: `src/config/formation.config.ts` (formação de cada seleção no JSON: `lineFormation`).
- Música e grade: `src/config/music.config.ts`; guia completo em `docs/AUDIO_GUIDE.md`.

## Documentação

- `docs/GAME_DESIGN.md` — regras, comandos, momentum, gols e eventos
- `docs/ARCHITECTURE.md` — módulos, fluxo de dados e extensões
- `docs/ART_DIRECTION.md` — identidade visual
- `docs/BALANCING.md` — valores e resultados medidos; `docs/SIM_REPORT.md` — relatório completo
- `docs/AUDIO_GUIDE.md` — trilha adaptativa, sincronização e mixagem
- `docs/PARAMETERS.md` — onde fica cada parâmetro
- `docs/TESTING.md` — o que foi testado e como
- `docs/REPORT_0.10_PARTE1.md` — Rhythm Mastery parte 1: baseline, acertos sem efeito, identidade, domínio, Treino
- `docs/REPORT_0.10.md` — Rhythm Mastery: editor, relógio de áudio, auditoria sonora, tática, matriz, desempenho e pendências
- `docs/PLAYBOOK.md` — catálogo, formato dos dados, criar frases no editor, reproduzir uma partida
- `docs/REPORT_0.9.md` — Rhythm Playbook: frases, diretor, replay, avaliação, medições e limitações
- `docs/REPORT_0.8.md` — Arcade Rush: medições, testes, pendências e limitações
- `docs/ASSET_GUIDE.md` — pipeline de assets
- `docs/KNOWN_ISSUES.md` e `docs/ROADMAP.md`
- `CHANGELOG.md`
