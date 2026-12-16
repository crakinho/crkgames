# Perfect 90 — 0.9.0 Rhythm Playbook (Parte 1): relatório

Base: 0.8.0. Os números de simulação vêm de partidas sem tela com os agentes de
`tests/simulation/agents.ts`. Os de navegador vêm do Chrome sem tela (renderização por software,
sem GPU). Não havia celular real nem controle físico disponíveis: o que depende deles foi testado
com adaptadores simulados e está marcado assim.

## Decisões tomadas com o usuário
- **Arquitetura "frase primeiro":** o diretor escolhe uma frase autoral pelo contexto e os atletas executam nota a nota. Cada nota é revalidada no lance; se o lance muda, a frase termina num ponto seguro.
- **Duas partes:** esta entrega traz as 60 frases, o validador, o diretor, a antirrepetição, as assinaturas sonoras, o replay e o pós-partida. Editor e Training ficam para a Parte 2.
- **Editor (Parte 2):** fica no link publicado, escondido em `?editor=1`.

## 1. Catálogo de frases (`src/rhythm/playbook/`)
- **60 frases autorais**, versionadas como dados (`catalog.ts`, `CATALOG_VERSION = "0.9.0"`). São 10 de construção, 8 de dribles, 6 de contra-ataque, 8 de finalização, 10 de recuperação, 6 críticas, 8 especiais e 4 de bola parada.
- Cada frase tem: id, nome, categoria, família, versão, lado, compasso 4/4 em colcheias, pré-condições, cartas Fácil/Normal/Difícil, saídas de sucesso e de erro, assinatura sonora, peso, especial e fallback.
- **Notação** (`chart.ts`), passo a passo em colcheias:

  | Símbolo | Significado |
  |---|---|
  | `.` | pausa |
  | `P C CH D M PR CA DU DEF` | ações |
  | `P+CH` | acorde |
  | `C~3` | hold de 3 passos |
  | `!` | nota dourada |
  | `\|` | ponto seguro |

- O **compilador** traduz a carta em lances de futebol:
  - um passe "puxa" o domínio do receptor, que vem 2–4 passos depois;
  - um chute logo após um passe sem domínio vira finalização de primeira;
  - três notas seguidas de uma corrida viram RAJADA;
  - na defesa, as MARCAÇÕES antes de uma resposta são aproximação;
  - na bola parada, as notas antes da cobrança são a corrida do cobrador (AJEITA).
- O Fácil é derivado do Normal quando não há carta própria. Ele guarda a ação principal, o domínio, uma aproximação, os enfeites que deixam folga e rajadas de três.
- **Validador** (`validate.ts`): verifica a regra dos dois polegares no BPM de cada dificuldade, holds e acordes, compatibilidade de lado e ação, passe que chega ao receptor, finalização de primeira possível, notas douradas, assinatura existente e ids únicos. **Resultado: 0 erros, 0 padrões duplicados.**
- **Relatório de cobertura** (`coverage()`): mostra contagem por categoria, famílias, densidade e tipos de input por dificuldade, e duplicatas.

## 2. Diretor de frases (`PlaybookDirector.ts` + `MatchDirector.playbookStep`)
1. **Filtro:** fica só com as frases do lado certo (ataque, defesa ou crítica, esta última com o portador a até 24 m do nosso gol) e com pré-condições atendidas: zona, ponta, marcador, espaço, receptores, contra-ataque, chute plausível, bola parada e medidor cheio.
2. **Pesos:** levam em conta a situação (finalização perto do gol, contra-ataque, marcador colado…), a continuidade (saídas da frase anterior), o perfil rítmico do time e a diversidade.
3. **Sorteio** com o RNG determinístico da partida.

Funcionamento:
- **Antirrepetição:** a mesma frase é penalizada por 4 frases e a mesma família por 2. A penalidade some quando sobram poucas candidatas, para nunca bloquear a única válida.
- **Fallback:** se nada serve, entra uma frase segura do mesmo lado. Se o lance não permite a ação, a nota é desenhada do jeito da 0.8 (2–4% das notas).
- **Uma frase à frente:** os segmentos são publicados com a antecipação da pista. A frase começa em fronteira musical de meio tempo.
- **Revalidação por nota:**
  - passe precisa de receptor ao alcance antes da próxima nota;
  - chute precisa de distância e ângulo;
  - goleiro não conduz;
  - na defesa, a resposta escolhe o atleta que pode dá-la.
- **Ajuste de tempo:** se o lance atrasa, a frase inteira desliza na grade e o ritmo interno fica igual. Num ponto seguro muito atrasado, ela termina.
- **Troca de posse, bola parada ou jogada desfeita:** a frase termina e as notas pendentes somem sem penalidade.
- **Nota dourada `!`:** se o medidor está cheio, a jogada especial da frase acontece naquela nota. Chute potente, cruzamento e passe visionário substituem a ação; corrida super, pressão total e defesa monstra somam a ela. Sem medidor, é uma nota especial normal e dá carga.
- **Bola parada nossa:** a frase de bola parada começa com a própria cobrança.

## 3. Assinaturas sonoras e nome na pista
- 27 famílias têm motivo próprio (`motifs.ts`): instrumento mais oito colcheias em graus da escala. Ele toca por um compasso sobre o groove a partir do primeiro tempo da frase; a defesa fica uma oitava abaixo (`MusicTransport.motif`).
- O nome da frase sobe com o primeiro tempo dela: uma linha fina mais o nome em fonte pequena, que some antes dos receptores. Funciona na pista vertical e na horizontal.

## 4. Replay determinístico (`src/match/MatchReplay.ts`)
- A partida grava cada input com o instante da simulação em que chegou, o tempo no relógio musical e a latência aplicada. O registro inclui semente, opções, versão do catálogo e um hash dos ajustes (tempo, balance, playbook, especiais).
- `replay(record)` refaz a partida e compara uma impressão digital: placar, julgamentos, notas, frases e tempo.
- Teste: Fácil, Normal e Difícil voltam **idênticos**. Sem os inputs, a partida diverge. Catálogo ou ajustes diferentes geram aviso.

## 5. Avaliação pós-partida (`src/match/Evaluation.ts`, `src/config/evaluation.config.ts`)
- **Precisão ponderada:** PERFEITO vale 1, ÓTIMO 0,8, BOM 0,5. Só entram notas julgadas; as canceladas pelo diretor nunca contam.
- **Ranks:**

  | Rank | Precisão mínima |
  |---|---|
  | S+ | 98%, sem nenhum erro |
  | S | 95% |
  | A | 90% |
  | B | 80% |
  | C | 65% |
  | D | abaixo de 65% |

- **Pontuação:**
  - 300 / 200 / 100 por julgamento;
  - etapas de frase valem metade;
  - multiplicador de combo de +10% a cada 10, até 2×;
  - hold completo +150;
  - especial +500.
- **Recordes** separados por modo, dificuldade e versão das cartas (`reverse/normal/0.9.0`): só pontuação maior substitui.
- **Migração do save:** `perfect90.stats.v1` → `v2`. A carreira é preservada e o v1 fica intacto; saves corrompidos não travam.
- **Tela de resultado:** rank grande que entra com um pulo, pontos, NOVO RECORDE! piscando (ou o recorde atual), precisão com uma casa, julgamentos, maior combo, holds, especiais, posse e finalizações.

## 6. Perfis rítmicos e adaptadores
- **8 escolas** (`profiles.ts`): Groove (síncope), Power (acordes), Flow (holds), Precision (passes e domínios), Rush (alternância rápida), Wall (defesa), Trick (fintas) e Balance.
- A afinidade de cada frase com cada escola é **lida das cartas**, então acompanha o catálogo.
- Um time combina duas escolas. Isso muda **quais frases aparecem mais** (peso de 0,5× a 2×), nunca o que um botão faz.
- Perfis atuais (escolha autoral, não retrato de país):
  - Brasil: Flow + Rush;
  - Argentina: Precision + Power.
- O perfil do usuário pesa nas frases de ataque dele; o perfil do adversário, no que ele precisa defender.
- O esquema já tem motivo, especial favorito e atributos para os 32 times futuros. Os atributos ainda não são usados.
- **Adaptadores de plataforma** (`src/platform/`):
  - armazenamento (`KeyValueStore`): opções e estatísticas já passam por ele;
  - vibração: `HapticsManager` e áudio;
  - ciclo de vida: aba escondida, perda de foco e `pagehide` pausam.
- Os três têm versão de teste (memória, gravação, manual), prontos para um empacotamento nativo.

## 7. Medições
**Ritmo e futebol** (agente bom, 3 sementes × 3 min por nível; `docs/audit/pace-0.8.0.json` → `pace-0.9.0.json`):

| Medida | Fácil 0.8 → 0.9 | Normal 0.8 → 0.9 | Difícil 0.8 → 0.9 |
|---|---|---|---|
| Notas por minuto de bola rolando | 58 → 66 | 85 → 87 | 148 → 145 |
| Tempo ocioso da pista (%) | 22,2 → 26,5 | 21,1 → 21,0 | 21,0 → 19,6 |
| Duração média do passe (ms) | 787 → 674 | 670 → 577 | 585 → 515 |
| Velocidade média dos atletas (m/s) | 3,95 → 4,07 | 4,57 → 4,62 | 5,19 → 5,34 |
| Trocas de posse por minuto | 5,56 → 7,55 | 7,11 → 7,67 | 9,67 → 9,89 |
| Finalizações por minuto | 3,33 → 3,00 | 3,67 → 3,22 | 2,89 → 2,78 |

A velocidade da 0.8 foi mantida: passes mais curtos, atletas um pouco mais rápidos e densidade
igual (Normal +2%, Difícil −2%). Para isso:
- várias cartas Normal/Difícil foram adensadas (a primeira versão do catálogo dava 70 / 113 notas por minuto);
- a fronteira de início caiu para meio tempo;
- a última ação de uma frase não se estende pelas pausas finais.

**Frases** (`docs/audit/playbook-0.9.0.json`):

| Medida (agente bom, 3 × 3 min) | Fácil | Normal | Difícil |
|---|---|---|---|
| Frases por partida | 49 | 56 | 69 |
| Frases diferentes por partida | 28 | 33 | 35 |
| Tamanho médio (tempos) | 6,4 | 6,5 | 6,3 |
| Notas que vêm de frases | 96% | 97% | 98% |
| Mesma família duas vezes seguidas | 3% | 0% | 1% |

**Auditoria física** (130 partidas, `docs/audit/0.9.0.json`):

| | 0.8.0 | 0.9.0 |
|---|---|---|
| NaN | 0 | 0 |
| Saltos da bola em jogo (> 1,2 m por passo) | 2 | **0** |
| Maior passo da bola em jogo (m) | 1,33 | 0,84 |
| Maior velocidade da bola (m/s) | 79,9 | 50,5 |
| Bola longe do pé do condutor (amostras) | 74 | 64 |
| Acerto sem efeito em campo | 1,3% | 2,3% |

Correção encontrada pela auditoria: uma DISPUTA vencida a até 1,6 m da bola colocava a bola no pé
do vencedor de uma vez. As frases têm mais disputas, então o salto aparecia mais (8 saltos na
primeira medição). Agora o vencedor domina a bola na velocidade de domínio, sem salto.

**Desempenho** (Chrome sem GPU; celular emulado com CPU 4× mais lenta, 40 s de partida):

| | Desktop | Celular vertical |
|---|---|---|
| 0.8.0, medido hoje (2 rodadas) | 60 / 60 FPS | 45,8 / 47,4 FPS |
| 0.9.0 (3 rodadas) | 59,9 / 59,9 / 59,5 FPS | 46,9 / 42,3 / 45,7 FPS |

A máquina estava mais lenta que no dia da medição da 0.8 (51–52 FPS então). Na mesma condição, a
0.9 fica dentro da variação da 0.8 (média 45,0 contra 46,6). Nenhum erro de página.

## 8. Testes
- **Vitest: 197 aprovados, 4 opcionais pulados.** Novos testes:
  - `playbook.test.ts` (18): catálogo, notação, compilador, diretor, antirrepetição, determinismo;
  - `evaluation.test.ts` (9): ranks, precisão, pontuação, recordes, migração;
  - `profiles-platform.test.ts` (7);
  - `simulation/replay.test.ts` (4);
  - `simulation/playbook.test.ts`: jogadores perfeito, intermediário e aleatório nas três dificuldades.
- **Playwright: 17/17** (menus, partida, gol, pausa, resultado, layouts, contextos, calibração, música, Reverse com multitoque, holds, controle simulado, opções).
- Teste de cadência das notas especiais ajustado para não contar defesas críticas e disputas, que não recebem nota especial desde a 0.8.

## 9. Limitações e pendências
- **Parte 2 não incluída:** editor (`?editor=1`) e modo Training.
- No **Fácil** o tempo ocioso subiu (22 → 26,5%): as frases têm respiro entre si, e as cartas Fácil são mais vazias. A densidade subiu (58 → 66), mas há mais pausas longas.
- Com as frases há **mais trocas de posse no Fácil** (5,6 → 7,6 por minuto) e um pouco mais de bolas paradas; o tempo de bola rolando caiu de 1 a 4 pontos percentuais. O futebol ficou mais "cortado".
- **Acerto sem efeito** subiu de 1,3% para 2,3%: são notas acertadas cujo lance foi desfeito (posse perdida ou bola parada) antes da execução.
- Os motivos de família **não foram ouvidos por uma pessoa**: volume (0,5) e timbres podem precisar de ajuste de ouvido.
- Os pesos de escolha, a antirrepetição e a pontuação são valores iniciais (`playbook.config.ts`, `evaluation.config.ts`).
- Perfis rítmicos: só Brasil e Argentina; os atributos do esquema ainda não afetam a simulação.
- Adaptadores nativos (Capacitor etc.) não existem ainda; só as interfaces e as versões web e de teste.
