# Relatório — COPA (0.13.0)

Torneio de 8 seleções sobre o jogo existente. Não mudaram:
- o futebol simplificado;
- o placar, os botões e o degradê aprovados;
- a Partida rápida, o Treino e o editor.

Os números abaixo são medidos. Onde algo não foi testado, está escrito.

## 1. O que foi feito

| Parte | Onde |
|---|---|
| Sorteio com semente, 2 grupos de 4, turno único, 3/1/0 | `src/cup/Cup.ts` |
| Desempate: pontos → saldo → gols pró → confronto direto (minitabela dos empatados) → sorteio com semente | `src/cup/table.ts` |
| Semifinais 1ºA×2ºB e 1ºB×2ºA, final, sem 3º lugar | `src/cup/Cup.ts` (`advance`) |
| Jogos sem o jogador: Poisson com força de ataque/defesa por seleção, determinístico por semente e jogo | `src/cup/sim.ts`, `src/cup/strength.ts` |
| Prorrogação curta (1/3 da duração) com gol de ouro, no motor da partida | `MatchState`, `MatchSimulation`, `GoalSystem` |
| Duelo de Ritmo (morte súbita alternada) | `src/cup/duel.ts`, `src/scenes/DuelScene.ts` |
| Telas GRUPOS / RODADA / CHAVE, DUELO, CAMPEÃO (com hino) | `src/scenes/CupScene.ts`, `DuelScene.ts`, `ChampionScene.ts` |
| Save versionado, migração, descarte de save corrompido, abandono, títulos | `src/cup/CupStorage.ts` |
| Parâmetros | `src/config/cup.config.ts` |

### Duelo de Ritmo
- **Fonte das frases:** só frases de ataque de 1 compasso (até 4 tempos), tiradas do Playbook: bate-pronto, cavadinha, chute cruzado, finta e chute, falta direta, lateral rápido. Usam o mesmo motor de ritmo, pista, julgamento e áudio do Treino.
- **Turnos:** o jogador toca a frase e depois a CPU toca a dela. A CPU é demonstrada na pista; quando ela falha, uma nota sai errada.
- **Falha do jogador:** qualquer nota abaixo de BOM (erro, nota errada ou falha), a mesma regra de "frase completa" do Treino.
- **Decisão:** a rodada decide quando só um dos dois falha. Se os dois acertam ou os dois falham, segue a próxima rodada.
- **Dificuldade:**
  - a carta sobe a cada 3 rodadas (Fácil → Normal → Difícil);
  - depois da 10ª rodada, o andamento sobe 6% por rodada e a CPU também falha mais;
  - na 40ª rodada, um sorteio com semente decide. É só uma trava: não aconteceu em 337 duelos simulados.
- **Falha da CPU** (`CUP.duel`), média das 8 seleções:

| Rodada | 1 | 4 | 7 | 10 | 11 | 13 | 15 |
|---|---|---|---|---|---|---|---|
| Fácil | 0,30 | 0,375 | 0,45 | 0,525 | 0,584 | 0,60 | 0,60 |
| Normal | 0,20 | 0,275 | 0,35 | 0,425 | 0,53 | 0,597 | 0,60 |
| Difícil | 0,12 | 0,195 | 0,27 | 0,345 | 0,45 | 0,589 | 0,60 |

  - Cada seleção move esse valor em até ±12%, pelo índice de ataque: a França falha menos, a Holanda mais.
  - O teto de 0,60 foi acrescentado depois da primeira simulação. Sem ele, dois times da CPU que falhavam quase sempre levaram um duelo até a 40ª rodada. Com o teto, uma rodada entre duas CPUs decide em pelo menos 48% dos casos.

## 2. Simulação: 1.008 copas inteiras

`tests/simulation/cup-sim.test.ts`; dados completos em `docs/audit/copa-1000.json`.

**Como foi feito:**
- 3 modelos de jogador × 3 dificuldades × 8 seleções × 14 sementes.
- Os jogos do jogador usam os gols pró e contra medidos na matriz 0.12, ajustados pela força das duas seleções.
- No duelo, o jogador falha uma frase com probabilidade 0 (perfeito), 0,45 (intermediário) ou 0,97 (aleatório).
- O resto da copa usa a simulação do jogo.
- A simulação inteira levou 48 ms.

**Resultado:**
- Nenhuma copa travou: 1.008 de 1.008 terminaram com campeão.
- Todos os 337 duelos terminaram. Média de **2,74 rodadas** e máximo de 14. Só 4 passaram da 10ª rodada, e nenhum foi decidido pelo sorteio da 40ª.
- 23,5% dos 3.024 jogos de mata-mata foram para a prorrogação, e 52,5% das prorrogações terminaram em gol de ouro.

### Por dificuldade e jogador

| | títulos | vice | semi | grupos | duelos (média de rodadas / máx.) | duelos do jogador vencidos |
|---|---|---|---|---|---|---|
| Fácil / perfeito | 112 de 112 | 0 | 0 | 0 | 2,44 / 10 | 7 de 7 |
| Normal / perfeito | 112 de 112 | 0 | 0 | 0 | 3,47 / 9 | 6 de 6 |
| Difícil / perfeito | 112 de 112 | 0 | 0 | 0 | 3,08 / 6 | — (nenhum) |
| Fácil / intermediário | 63 (56%) | 20 | 18 | 11 | 1,78 / 4 | 34% de 53 |
| Normal / intermediário | 57 (51%) | 25 | 21 | 9 | 2,49 / 8 | 35% de 37 |
| Difícil / intermediário | 0 | 2 | 9 | 101 | 3,42 / 14 | 0 de 2 |
| Fácil / aleatório | 0 | 0 | 0 | 112 | 2,10 / 6 | — |
| Normal / aleatório | 0 | 0 | 0 | 112 | 2,96 / 9 | — |
| Difícil / aleatório | 0 | 0 | 0 | 112 | 4,05 / 13 | — |

### Campeões por seleção

| | BRA | ARG | ALE | ITA | ESP | FRA | JPN | HOL |
|---|---|---|---|---|---|---|---|---|
| Fácil (336 copas) | 34 | 49 | 42 | 48 | 33 | 52 | 44 | 34 |
| Normal (336) | 38 | 44 | 41 | 40 | 39 | 43 | 46 | 45 |
| Difícil (336) | 35 | 42 | 45 | 35 | 39 | 53 | 50 | 37 |
| Sem o jogador campeão (552) | 53 | 76 | 72 | 63 | 57 | 89 | 83 | 59 |

- **Força derivada dos elencos:**

  | Seleção | Ataque | Defesa |
  |---|---|---|
  | FRA | 1,13 | 1,05 |
  | JPN | 1,04 | 1,02 |
  | ARG | 1,02 | 0,99 |
  | ALE | 1,00 | 1,00 |
  | ITA | 0,98 | 1,05 |
  | HOL | 0,93 | 0,98 |
  | ESP | 0,94 | 0,97 |
  | BRA | 0,95 | 0,94 |

- Nenhuma seleção passa de 30% dos títulos da CPU (o teste exige isso). A maior foi a França, com 16%.

## 3. Testes

| Suíte | Resultado |
|---|---|
| `npx tsc --noEmit` | sem erros |
| `tests/unit/cup.test.ts` | **30 de 30** |
| `tests/simulation/cup-sim.test.ts` | **1 de 1** (1.008 copas) |
| Vitest completo | **38 arquivos e 322 testes passaram**; 73 pulados (auditorias longas desligadas por padrão, como antes) |
| `tests/e2e/cup.spec.ts` sozinho, repetido 3× por orientação | **6 de 6** (~58 s cada) |
| Playwright completo (31 testes, 16,5 min) | **30 passaram, 1 falhou**: "Reverse Highway (landscape)" estourou o tempo na linha 476 (espera todos os tipos de toque do nível) |
| Esse teste sozinho, repetido 2× | **2 de 2** (1,5 e 1,1 min) |

A falha do "Reverse Highway (landscape)" já tinha aparecido na 0.12 (`docs/REPORT_0.12.md`), e a causa não foi isolada. Ela não conta como aprovada: na rodada completa, o teste falhou.

**Os testes de unidade cobrem:**
- pontos;
- desempates por saldo, gols pró e confronto direto;
- três seleções empatadas em tudo, decididas pelo sorteio (o mesmo para a mesma semente, diferente entre sementes);
- sorteio e calendário;
- semifinais 1ºA×2ºB / 1ºB×2ºA;
- final e campeão;
- mata-mata sem vencedor, que é recusado;
- jogador eliminado, com a copa simulada até o campeão;
- determinismo dos jogos simulados;
- gol de ouro no motor da partida: empate → prorrogação → gol encerra; prorrogação sem gol; partida sem prorrogação; vitória no tempo normal;
- duelo: frases de 1 compasso, carta e andamento, CPU por dificuldade e rodada, morte súbita, contagem de acertos, trava da 40ª rodada, 2.000 duelos simulados que terminam;
- save e restauração exatos, duelo pendente salvo;
- 8 tipos de save corrompido descartados;
- versão desconhecida, campos ausentes, títulos, abandono e recordes corrompidos.

**E2E** (`?debug=1&cupseed=31`, em retrato 390×844 e paisagem 844×390):
- menu → COPA → seleção → tela da copa;
- jogo 1 em campo com o bot. A tecla 0 encerra o tempo, o resultado é gravado e o resto da rodada é simulado;
- recarregar a página: o menu mostra COPA: CONTINUAR e a copa volta igual;
- jogos 2 e 3 **forçados** (3–0, entregues à tela da copa);
- semifinal em campo: empate no fim do tempo, prorrogação, **gol de ouro** pela tecla 1;
- final em campo: empate, prorrogação sem gol, **duelo de ritmo** jogado pelo bot com eventos reais de teclado (A, S) e mouse (botões esquerdo e direito), até a decisão;
- tela do campeão, com o título contado;
- nenhum erro de página.

**Problema encontrado pelo E2E e corrigido:**
- Às vezes, em ↓ + Enter rápidos no menu, o Phaser entregava o mesmo evento de tecla duas ou três vezes, e o jogo abria COMO JOGAR em vez de COPA. O navegador tinha enviado só 2 eventos.
- O menu principal e a `FocusNav` agora ignoram um evento já tratado.
- Antes da correção, o teste falhava em 1 de 3 a 4 execuções em paisagem. Depois dela, passou em 6 de 6.

**Falha vista uma vez antes da correção:** em uma execução em paisagem, o bot perdeu o duelo. Ela não se repetiu em 9 execuções seguintes. O teste agora registra cada nota do jogador no duelo que não foi acerto e mostra a lista se falhar. Num diagnóstico à parte, 93 notas do bot em um duelo longo foram todas acerto.

## 4. Telas

`docs/screenshots/copa/`, em retrato e paisagem, geradas por `node tools/perf/cup-shots.mjs <url>`:
- `menu`, `selecao`;
- `grupos-inicio`, `grupos`, `rodada`, `chave`, `chave-final`;
- `duelo` (turno do jogador);
- `campeao`.

## 5. Não feito ou não medido
- **Teste com pessoas:** ninguém jogou a COPA. Os valores de falha da CPU no duelo vêm só da simulação.
- **Sair no meio do duelo** recomeça o duelo na volta (veja `KNOWN_ISSUES.md`).
- **Sem print próprio da prorrogação** em campo.
- **Desempenho:** não foi medido de novo. As telas novas são estáticas, e o duelo usa a pista do Treino.
