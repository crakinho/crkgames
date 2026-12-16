# Arquitetura

TypeScript + Phaser 3 + Vite. A simulação não depende do Phaser: roda e é testada sem navegador.

## Fluxo de dados

```
Toque / tecla (timestamp nativo)
  → InputManager (src/input)
  → RhythmEngine: INPUT_PRESSED (feedback imediato) → InputBuffer por coluna (acordes, debounce) → TimingEvaluator
  → MatchDirector (resolver: escolhe a consequência)
  → ações (src/football/actions) → MatchSimulation (passo fixo)
  → MatchState (fonte única da verdade)
  → EventBus tipado (GameEvents)
  → renderização (src/rendering), áudio (src/audio), HUD (src/ui)
```

`MatchSession` (src/match/MatchSession.ts) é a raiz de composição de uma partida: cria estado, RNG com seed, motor de ritmo, gerenciador de eventos, simulação e diretor. O mesmo objeto roda no navegador (`frame(realNow)`) e nos testes (`advance(ms)`).

## Tempo
- `GameClock`: tempo de partida derivado de `performance.now()`; parado na pausa. Timestamps de entrada são convertidos com `toMatch`.
- `SimulationClock`: passo fixo de 1/60 s; a renderização interpola posições (`alpha`), então 60/90/120 Hz dão o mesmo resultado.
- `GameLifecycle`: pausa e retomada com contagem de 3 s. Perda de foco/aba oculta pausa automaticamente.

## Módulos
| Pasta | Responsabilidade |
|---|---|
| `config/` | todos os números de jogo, câmera, áudio, visual |
| `core/` | EventBus, relógios, RNG determinístico, máquina de estados, matemática |
| `match/` | estado, sessão, simulação, diretor, momentum, posse, gols, estatísticas |
| `rhythm/` | fila de comandos, avaliação, combo, gerador e validador de comandos, latência |
| `football/entities` | Player, Ball, Team |
| `football/ai` | formação dinâmica, pressão, apoio, goleiro, seleção de passe |
| `football/actions` | passe, condução, drible, chute, ações defensivas, falta (resultado → trajetória) |
| `football/physics` | movimento com aceleração limitada, física da bola, linhas, contatos |
| `football/tactics` | formação (dados), zonas do campo, papéis |
| `events/` | laterais, escanteios, tiros de meta, faltas, pênaltis, saídas de bola |
| `rendering/` | projeção 2.5D, gramado, estádio, jogadores, bola, recoloração de sprites |
| `camera/` | câmera com zona morta, antecipação, mola amortecida e enquadramentos |
| `animation/` | estado de animação (gameplay) e escolha de quadro (apresentação) |
| `ui/` | componentes do HUD e dos menus |
| `scenes/` | Boot, Preload, MainMenu, TeamSelect, Settings, Calibration, Tutorial, Match, HUD, Results |
| `audio/` | gerenciador de som e diretor de torcida |
| `storage/` | configurações e estatísticas locais |
| `debug/` | painel, inspetor e comandos de desenvolvimento |
| `data/` | seleções e formações em JSON |

Desvios do esboço inicial: os eventos de bola parada estão agrupados em `MatchEventManager.ts` + `SetPieceLayouts.ts` (em vez de um arquivo por evento), pois compartilham quase toda a lógica; `Goalkeeper` é um `Player` com papel GK; o resolver de comandos está em `MatchDirector.execute`.

## Orientações
`WorldProjection` recebe `landscape` ou `portrait` e trabalha com profundidade/lateral; o resto da renderização (gramado, estádio, traves, atletas, bola, câmera) é igual para as duas. `hudLayout(w, h)` (src/ui/layout) é a fonte única da geometria do HUD e da faixa de tela usada pela câmera. `RhythmTrack` (faixa horizontal) e `RhythmHighway` (pista em perspectiva) leem o mesmo `RhythmEngine`. Ao girar o aparelho, `MatchScene` pausa a sessão e remonta mundo e HUD sem tocar no estado da partida; menus reiniciam com o novo layout.

## Simulação
- 22 atletas sempre simulados (inclusive fora da câmera). IA simples: formação dinâmica que desliza com a bola, 1–2 pressionadores (nunca todos), apoio buscando espaço, perseguição de bola solta pelos dois mais próximos, goleiro na linha bola–gol.
- Bola independente: posse, passe rasteiro/aéreo, chute, solta, dividida, fora, dentro do gol; gravidade, quique, atrito, sombra.
- Voos protegidos: enquanto um passe bem executado viaja, só o receptor pode dominá-lo — nada de roubo por sobreposição acidental.

## Determinismo
Todo sorteio usa `SeededRandom` (mulberry32) com a seed da partida, mostrada no debug. Mesma seed + mesmas entradas = mesma partida (coberto por teste).

## Extensões previstas
- Nova seleção: JSON + registro em `data/index.ts`.
- Novo estádio: criar outro `buildStadium` e escolher por dado.
- Nova ação: adicionar em `ActionId` com sua coluna em `ACTION_LANE` e nome em `ACTION_LABEL` (`src/types/commands.ts`), ícone e notas em `ui.px.js` e tratamento no diretor.
- Modos de desafio/campeonato: novas cenas que criam `MatchSession` com outras opções.

## Defesa ativa e consequências (V2)
- `types/commands.ts`: colunas (`Lane`), ações (`ActionId`), mapa ação → coluna e o sentido de cada coluna por contexto (`LANE_ACTIONS`).
- `rhythm/ActionContextResolver.ts`: contexto explícito a partir da posse efetiva, disputa, bola parada e defesa crítica; emite `CONTEXT_CHANGED`.
- `rhythm/CommandGenerator.ts`: `draftActions` (ataque), `chooseDefense` (resposta defensiva espacial), `draftPenetration` (defesa quebrada: lançamento/arrancada + finalização).
- `match/ErrorStreakSystem.ts`, `DefensiveIntegritySystem.ts`, `ThreatSystem.ts`: estado das consequências, atualizado pela sessão a cada avaliação e a cada passo.
- `match/MatchDirector.ts`: escalada (retira notas defensivas não travadas quando a sequência atinge o limiar), disputa de bola solta, intensidade, telemetria e resolução de cada ação.
- `football/actions/DefenseActions.ts`, `CarryAction.ts`, `DribbleAction.ts`: consequências físicas das 8 ações.
- HUD: `ActionButton` (coluna fixa, ícone + nome por contexto), `RhythmHighway` (receptores com janelas reais), `HUDScene` decide o sentido das colunas pela primeira nota pendente.

## Tactical Groove (0.4)
Fluxo: contexto tático → proposta de ação (diretor) → janela musical válida (`MusicalCommandScheduler`) → nota publicada → entrada avaliada → ação física → estado → eventos para câmera, HUD e áudio. Nenhum módulo musical altera placar ou posse.

| Módulo | Papel |
|---|---|
| `football/tactics/LineFormation.ts` | slots e base de cada formação em linhas |
| `football/tactics/LineCoordinator.ts` | estado das linhas por time, deslocamento coletivo, ultrapassagem, alvo de cada atleta |
| `football/tactics/TacticalProgression.ts` | setores e confirmação de ruptura de linha |
| `rhythm/MusicalCommandScheduler.ts` | grade musical no tempo da partida |
| `audio/music/HarmonicEngine.ts`, `GroovePatterns.ts`, `MusicDirector.ts`, `ActionSonification.ts` | harmonia, padrões, arranjo e respostas (puros, testados sem navegador) |
| `audio/music/BeatClock.ts`, `MusicTransport.ts`, `Synth.ts`, `MatchMusic.ts` | relógio de áudio, agendamento com lookahead, síntese e ligação com a partida |

A simulação continua pura (sem Phaser). `MatchState.lines` é `null` no modo clássico; `TeamAI` usa `lineTarget` quando há linhas e o `formationTarget` antigo quando não há. O áudio lê um snapshot (`musicSnapshot`) e os eventos; listeners são removidos ao sair da partida.
