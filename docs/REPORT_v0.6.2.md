# Perfect 90 v0.6.2 — Hotfix de posse + diagnóstico leve

Incremental sobre a v0.6.1. Sem mudança de UI, fontes, assets, áudio musical, BPM, janelas de julgamento, direção das notas, gradiente, dificuldade ou proporção. Nada publicado.

## 1. Goleiro que retinha a bola (P0)

### Causa comprovada (rastreada antes de editar)

Partidas sem nenhuma entrada, registrando posse, notas, julgamentos, cancelamentos e execuções. O ciclo:

1. O goleiro do jogador está com a bola. O diretor planeja um passe dele para cerca de 2–4 s à frente.
2. Ninguém aperta: a nota é julgada como falha. Com a sequência de erros, o passe sai fraco, sem destinatário ("PASSE CURTO — DIVIDIDA"), e as notas seguintes da jogada saem da pista ("JOGADA INTERROMPIDA").
3. No passo seguinte (17 ms), a bola ainda está a 0,3 m do goleiro, dentro da área. A regra de recolhimento (`CollisionSystem.ts`) deixa o goleiro pegar qualquer bola solta na própria área a 1,3 m: ele recolhe o próprio passe.
4. O diretor planeja outro passe, e o ciclo volta ao passo 2. O relógio corre (fase "play"), e a CPU quase não recebe a bola.

Trecho real (Difícil, semente 1): o goleiro passa e recolhe a bola em 145,07 s → 145,08 s, 147,18 s → 147,20 s, 150,03 s → 150,05 s, 152,98 s → 153,00 s, e assim por diante.

Os pontos indicados no documento (`TeamAI.ts` 285–295, `MatchSimulation.ts` 21–45, `MatchDirector.ts` 1109–1174) fazem parte do caminho, mas a causa estava no recolhimento da bola. O mesmo ciclo explica as mensagens do relato ("JOGADA INTERROMPIDA" e a falha seguida) e um placar baixo contra quem não joga, como o 0–2 aos 80 minutos.

| Sem entrada nenhuma, 240 s, quadros irregulares | v0.6.1 | v0.6.2 |
|---|---|---|
| Maior sequência do goleiro (posse + próprio passe rolando) | 83 a 216 s | 4,6 a 5,6 s |
| Placar (Fácil 2 / Fácil 3 / Normal 6 / Difícil 1 / Difícil 3) | 0-6 / 0-5 / 0-3 / 0-1 / 0-2 | 0-10 / 0-10 / 0-10 / 0-9 / 0-12 |

O ciclo independe da taxa de quadros: a simulação já roda em passo fixo, e 60, 120 e 240 Hz deram o mesmo resultado.

### Correção (`AGENCY.keeperHold`, configurável)

1. **Trava de recolhimento:** por 500 ms (`releaseGuardMs`), o goleiro não recolhe o próprio passe nem a própria reposição. O passe falhado vira dividida de verdade. Só essa trava já desfaz o ciclo.
2. **Prazo de posse do goleiro** (rede de segurança):
   - Fácil 5 s, Normal 4 s, Difícil 3,5 s de jogo ativo (`maxMs`).
   - Conta só com a bola em jogo; a pausa não consome. Usa o tempo da simulação, não o minuto do placar.
   - Uma contagem por sequência: nota falhada, replanejamento ou o próprio passe recolhido não renovam o prazo.
   - A primeira nota da distribuição sempre tem sua chance: o limite vai até essa nota mais a janela de acerto (+150 ms).
   - Uma nota certa já julgada, ou um passe sendo segurado (HOLD), joga primeiro: o prazo espera até 1,5 s a mais.
   - Zera quando outro jogador toca na bola, ao mudar de fase e numa partida nova.
3. **Reposição ao vencer o prazo:**
   - bola longa, 38 m à frente, para o lado do companheiro mais adiantado (lido da jogada, sem sorteio);
   - sem dono: cai como dividida, pior que um passe certo;
   - acontece uma única vez, e a jogada em curso é desfeita pelo caminho normal (as notas já visíveis ficam, só para ritmo);
   - aparece a mensagem "REPOSIÇÃO DO GOLEIRO" no canal de mensagens que já existia;
   - nada de gol, falta, pênalti ou perda de posse automáticos.

Vale para os dois lados (jogador e CPU).

### Laterais, escanteios, faltas e tiro de meta

Nenhum bloqueio parecido foi encontrado:
- nas mesmas partidas sem entrada, a maior parada foi a saída de bola no Fácil (5,5 s, o lead da nota), e o relógio fica parado nas bolas paradas;
- o tiro de meta sem entrada não retém a bola (teste abaixo, para o jogador e a CPU).

### Achado não corrigido (mesmo mecanismo, fora do escopo comprovado)

Jogadores de linha também recolhem o próprio passe fraco: em 12 partidas sem entrada, 83 de 88 vezes (goleiro: 130 de 153). Nessas partidas não houve retenção do jogador de linha: a CPU disputa a bola em campo. Mudar isso altera o balanço geral (erros de passe virariam perdas de bola com mais frequência), o que o documento proíbe nesta rodada. Fica para o lote de balanceamento.

### Como reproduzir e verificar numa partida real

1. `npm run dev` e abrir `http://localhost:5173/?variant=reverse`. Começar uma partida no Normal e não tocar em nada.
2. **Na v0.6.1:** depois de uma defesa ou de um tiro de meta, o goleiro fica com a bola. A cada 2–3 s aparecem "JOGADA INTERROMPIDA" e "PASSE CURTO — DIVIDIDA", a bola não sai da área e o relógio corre.
3. **Na v0.6.2:** em até cerca de 4 s, o passe falhado sai para a dividida (a CPU costuma ganhar), ou aparece "REPOSIÇÃO DO GOLEIRO" com uma bola longa. Se você tocar a nota do passe na hora, o passe sai normalmente.
4. Para ver a contagem: abrir com `?variant=reverse&diag=1`, pegar o JSON no fim da partida e procurar o evento "REPOSIÇÃO DO GOLEIRO" nos eventos. O contador `keeperReleases` fica na telemetria da partida.

## 2. Testes (P0)

### Novos testes: `tests/simulation/keeper-hold.test.ts` (7, determinísticos)

1. Sem entrada, nos casos que travavam, o goleiro não passa do prazo (jogador e CPU, três dificuldades). Na v0.6.1 dava de 83 a 216 s.
2. O passe falhado do goleiro é dividida: ele não o recolhe nos primeiros 500 ms.
3. Prazo vencido: uma reposição longa, sem dono, para a frente, uma vez só (jogador e CPU, três dificuldades).
4. Passe certo antes do prazo mantém a vantagem, mesmo com um prazo menor que o tempo até a nota.
5. Nota falhada e replanejamento não renovam o prazo.
6. Pausa e retomada não consomem o prazo (mesmo instante de simulação com e sem 6 s de pausa); troca de posse zera a contagem, sem reposição dupla.
7. Tiro de meta sem entrada não retém a bola (jogador e CPU).

**Prova contra a versão antiga:** com a trava e o prazo desligados, 5 dos 7 testes falham. Os dois que passam conferem o que não deve mudar: o passe certo mantém a vantagem e o tiro de meta sai.

### Executados nesta entrega

| Comando | Resultado |
|---|---|
| `npx tsc --noEmit` | sem erros |
| 16 arquivos de teste diretamente afetados (abaixo) | 114 passaram, 2 pulados (só rodam com variável de ambiente) |
| `npm run build` | ok, uma vez no fim |

Arquivos de teste:
- **novo:** `keeper-hold`;
- **unitários:** `v06-football`, `v05-acceptance`, `v06-rng`, `match-systems`, `v2-systems`, `defense-opportunity`, `session`, `shot-bar`;
- **simulação:** `tactics`, `defense-chance`, `pairs-possession`, `v2-consequences`, `replay`, `replay-file`, `reverse-qa` (inclui a invariância por taxa de quadros).

Nenhuma expectativa existente foi alterada. A suíte completa, a matriz de 108 partidas e o teste de 30 minutos não foram rodados, como pede o documento.

## 3. P1 — Medição PC × celular (sem mudar nada do jogo)

### Diagnóstico

O diagnóstico existente (`?diag=1`, só no servidor de desenvolvimento, fora do build público) ganhou a instrumentação mínima, no JSON exportado:

- **`desempenho`:**
  - tempo de quadro com a partida rodando (mediana, p95 e p99, em faixas de 0,25 ms, sem guardar os quadros);
  - FPS medido pelo Phaser (mediano e mínimo) e frequência estimada da tela;
  - escalas de renderização usadas.
- **`percursoDaNota`:** tempo real de cada nota desde o nascimento na pista até a linha de acerto (p5, mediana, p95). Só conta notas vistas no início da pista.
- **`pista`:** um retrato a cada mudança de layout ou escala, com:
  - orientação, qualidade e RS;
  - canvas, CSS e DPR;
  - lead, janelas de julgamento, `hitY` e `bottomY`;
  - distância em px lógicos, CSS e físicos, e proporção da tela;
  - velocidade em px/s.
- **Na série por segundo:** `fps`, `rs`, `canvasW` e `canvasH`, `cssW` e `cssH`, `dpr`.
- **No painel:** uma linha com fps, RS, tela e pista.

O custo é um laço curto por quadro sobre as notas pendentes. Não há profiling pesado.

### Medido neste PC (navegador do app, Normal, jogador automático)

| | Vertical 475×844 | Horizontal 1280×720 | Celular emulado 375×812 (DPR 2) |
|---|---|---|---|
| Canvas (RS) | 270×480 (1) | 480×270 (1) | 270×585 (1) |
| Lead | 1400 ms | 1400 ms | 1400 ms |
| Janelas (perfeito / ótimo / máx.) | 120 / 250 / 340 ms | igual | igual |
| Distância da pista (lógica → CSS → física) | 175 → 308 → 308 px | 109 → 291 → 291 px | 216 → 300 → 600 px |
| Proporção da altura | 36,5% | 40,4% | 36,9% |
| Velocidade (CSS / física) | 220 / 220 px/s | 208 / 208 px/s | 214 / 428 px/s |

- **Percurso real da nota:** mediana de 1398 ms para um lead de 1400 ms (p5 1396, p95 1405; 18 notas).
- **Quadros:** mediana de 7,0 ms, p95 de 8,0 ms, p99 de 8,75 ms. O FPS mediano do Phaser foi 143, com mínimo de 64 na carga, numa tela de cerca de 143 Hz.
- **Qualidade:** este navegador está em AUTO com a troca automática para LEVE já gravada (RS 1). Ela foi ativada antes, provavelmente sob carga de testes, e não foi mexida (preferências protegidas).

### Leitura

- **O tempo de percurso da nota é o mesmo em qualquer aparelho:** a nota leva o lead (1,4 s no Normal) do nascimento à linha, e o tempo real medido confirma (1398 ms).
- **O que muda é a distância na tela:**
  - em CSS ela é parecida entre as orientações (291–308 px), mas a pista ocupa uma fração diferente da tela (36,5% contra 40,4%);
  - num monitor grande em tela cheia a pista fica bem maior: em 1920×1080 a estimativa é de cerca de 436 px CSS;
  - no celular, o DPR dobra ou triplica os pixels físicos.
- **A fluidez muda com a taxa de quadros:** um celular a 120 Hz mostra o dobro de posições intermediárias de um monitor a 60 Hz.

Hipótese, ainda não validada: a diferença de sensação entre o Flip7 e o desktop vem do tamanho da pista na tela e da taxa de quadros, não da velocidade da nota em tempo.

### Pendente (manual)

Não executados, sem o hardware:
- o Galaxy Z Flip7 real, em vertical e horizontal;
- 60, 120 e 240 Hz;
- desktop em tela cheia com RS 2.

Como medir:
1. Abrir `http://<ip-do-pc>:5173/?variant=reverse&diag=1&auto=1` no aparelho.
2. Tocar uma vez na tela e jogar 2–3 minutos em cada orientação.
3. Exportar o JSON e comparar `desempenho`, `percursoDaNota` e `pista`.

A meta de 60 FPS estáveis segue em aberto e não está declarada como atingida.

## 4. Arquivos alterados

- **`src/config/agency.config.ts`:** `keeperHold` (prazo, trava, reposição).
- **`src/football/physics/CollisionSystem.ts`:** trava de recolhimento do goleiro.
- **`src/football/actions/PassAction.ts`:** `executeKeeperRelease` (reposição longa sem dono).
- **`src/match/MatchDirector.ts`:** `keeperClock` (prazo por sequência, uma reposição só).
- **`src/match/MatchState.ts`:** telemetria `keeperReleases`.
- **`src/debug/AudioDiagnostics.ts`:** desempenho, percurso da nota e geometria da pista (opt-in, `?diag=1`).
- **`tests/simulation/keeper-hold.test.ts`:** novo.
- **`CHANGELOG.md`** e este relatório.
