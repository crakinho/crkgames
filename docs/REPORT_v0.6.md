# Perfect 90 v0.6 — Football First (com o adendo de pênaltis e áudio)

Escopo visual aprovado sem mudança: UI Modern Arcade, menu, logo, estádio, HUD, pista, gradiente, cores das pistas, personagens, arte, tipografia, progressão e preferências salvas.

Medições, inventário e relatórios de áudio brutos ficam em `docs/audit/v0.6/`. O inventário de aleatoriedade está em `docs/RNG_INVENTORY_v0.6.md`.

## 1. Como foi medido

- **Teste A (acelerado):** 108 partidas antes e 108 depois. São 12 sementes × 3 perfis de jogador (intermediário, avançado, perfeito) × 3 dificuldades, 180 s cada (duração padrão).
  - O "antes" rodou numa cópia da versão anterior com o mesmo medidor.
  - Comando:
    ```
    $env:P90_MEASURE="saida.json"; $env:P90_SEEDS="12"; npx vitest run tests/simulation/football-first-run.test.ts
    node tests/simulation/ff-summary.mjs saida.json
    ```
- **Teste B (velocidade normal, Chrome):**
  - 3 partidas completas com jogador automático;
  - 1 partida com a CPU 4× mais lenta (simula celular) e 15% de notas perdidas;
  - 1 partida com todos os volumes em 100%;
  - 1 roteiro com pausa, retomada, gol, saída para o menu e nova partida sem recarregar.
  - Não houve intervalo: a partida não tem intervalo.
- **Teste C (30 min reais no aparelho do jogador):** **pendente**. As instruções estão na seção 6.

As metas da v0.6 são de calibração, não cotas. Nada força um placar.

## 2. Balanço antes × depois (Teste A)

Médias por partida, todas as dificuldades:

| | Antes | Depois | Meta (Normal) |
|---|---|---|---|
| Gols do jogador × CPU | 4,33 × 0,33 | 2,88 × 0,48 | — |
| Gols no total | 4,67 | 3,36 | 4–6 |
| Gols de pênalti (estimado: pênaltis × conversão) | 1,44 | 0,15 | — |
| **Gols com bola rolando** | **3,22** | **3,20** | — |
| Chutes do jogador × CPU | 8,4 × 0,8 | 6,5 × 4,1 | 5–10 cada |
| Grandes chances do jogador × CPU | 2,9 × 0,2 | 1,2 × 0,3 | 3–5 cada |
| Ataques ao último terço (jogador × CPU) | não medido | 7,4 × 4,4 | — |
| Posse do jogador | 70% | 68% | — |
| Trocas de posse | 19,3 | 16,6 | — |
| Faltas | 1,80 | 0,23 | — |
| **Pênaltis por partida** | **1,62** | **0,17** | — |
| **Partidas sem pênalti** | **18%** | **83%** | ≥ 70% |

Leitura: os gols com bola rolando ficaram iguais (3,22 → 3,20). A queda no total vem quase toda dos pênaltis, que antes davam 1,44 gol por partida. A CPU passou de 0,8 para 4,1 chutes por partida.

### Por dificuldade (depois)

| | Fácil | Normal | Difícil |
|---|---|---|---|
| Gols (jogador × CPU) | 2,72 × 0,33 | 2,67 × 0,44 | 3,25 × 0,67 |
| Chutes (jogador × CPU) | 5,2 × 3,7 | 7,5 × 3,5 | 6,8 × 5,1 |
| Grandes chances (jogador × CPU) | 0,6 × 0,2 | 1,2 × 0,1 | 1,7 × 0,5 |
| Ataques da CPU / movimentos de ataque | 3,8 / 4,7 | 3,8 / 6,1 | 5,7 / 7,7 |
| Posses da CPU / duração média | 5,8 / 10,1 s | 8,2 / 7,4 s | 10,5 / 6,4 s |
| Pênaltis por partida / sem pênalti | 0,06 / 94% | 0,19 / 81% | 0,25 / 75% |

### Por perfil (depois, todas as dificuldades)

| Perfil | Gols | Chutes | Pênaltis |
|---|---|---|---|
| Intermediário | 0,94 × 1,25 | 3,6 × 4,9 | 0,06 |
| Avançado | 2,97 × 0,19 | 7,8 × 3,7 | 0,22 |
| Perfeito | 4,72 × 0,00 | 8,1 × 3,8 | 0,22 |

Antes, a CPU quase não chutava contra os perfis bons: 0,3 e 0,1 chute por partida. Agora chuta cerca de 3,7 vezes, mesmo contra o jogador perfeito.

## 3. Pênaltis (adendo)

### Diagnóstico dos 5 pênaltis em 2 partidas

O rastreio de cada falta (`telemetry.fouls`: id, minuto, quem, em quem, lado, causa, posição, resultado) mostrou a origem:

- **100% dos pênaltis vinham de uma única regra:** um DRIBLE PERFEITO dentro da área, com qualquer marcador a menos de 1,6 m, era pênalti automático.
  - Era recompensa de ritmo, não infração.
  - 89 pênaltis na amostra, mais 28 barrados só pelo intervalo mínimo entre faltas.
- **Duplicidade e reentrada:** nenhuma falta duplicada (0 nas 108 partidas). Agora toda verificação é registrada, inclusive as barradas: "intervalo" ou "bola parada" (com a jogada parada, nenhuma falta nova é marcada).
- **Conversão:** 89% antes, com 152 de 152 pênaltis PERFEITOS convertidos. A janela de tempo do pênalti era 0,8 da janela normal.

### O que mudou

1. **Pênalti só de infração coerente.** O drible na área só gera pênalti quando o marcador:
   - é o último homem (nenhum outro defensor de linha, de pé, entre o driblador e o gol num raio de 9 m);
   - está no corredor central (até 11 m do meio);
   - ainda está no driblador (contato a menos de 1,1 m);
   - e o drible foi PERFEITO.
   - Causa registrada: "último homem derruba o driblador".
2. **Erro de ritmo isolado não é falta.** Nota não tocada ou coluna errada não é disputa. Só uma disputa ou um carrinho mal cronometrado (RUIM) com contato real pode ser falta: "carrinho por trás", "carrinho atrasado", "disputa atrasada".
3. **Cobrança explicável:**
   - janela 0,62 da normal (era 0,8);
   - PERFEITO é gol;
   - ÓTIMO é gol só no Fácil; no Normal e no Difícil, o goleiro espalma ("DEFENDIDO — FALTOU CANTO");
   - BOM é encaixado;
   - RUIM ou nota perdida vai para fora.
   - Nenhum sorteio decide a cobrança.
4. **Sem limite artificial por partida.** O intervalo entre faltas, que já existia, ficou como está.

### Resultado

| | Antes | Depois |
|---|---|---|
| Sem pênalti — Normal | 11% | **81%** |
| Sem pênalti — todas | 18% | 83% |
| Pênaltis por partida — Normal | 1,89 | 0,19 |
| Causas | 100% "drible perfeito na área" | 17 "último homem derruba o driblador", 1 "carrinho atrasado" (CPU), 7 faltas de "disputa atrasada" fora da área |
| Conversão por execução (jogador) | PERFEITO 152/152, ÓTIMO 3/4, RUIM 1/6, nota perdida 0/13 | PERFEITO 16/16, ÓTIMO 0/1 (Difícil: espalmado) |
| Pênaltis da CPU | 0 | 1 (Difícil, "carrinho atrasado" na área), encaixado por uma defesa PERFEITA |

## 4. RNG (P0)

Ver `docs/RNG_INVENTORY_v0.6.md`.

- Ponto de partida: 125 ocorrências em 22 arquivos.
- Resultado: nenhuma resolução (sucesso de ação, defesa, especial, recuperação, vencedor do duelo) usa mais o gerador.
- Corrigidos todos os pontos pedidos:
  - `stealChance` da PRESSÃO TOTAL;
  - `keep` da DEFESA MONSTRA;
  - o `chance(.6)` de encaixe ou rebote;
  - rebotes vindos da jogada;
  - `cpuWillFail` e `cpuMissNote` do duelo.
- Testes: invariância por semente, replay reproduzível e áudio isolado do gerador da partida.

## 5. Iniciativa da CPU, recuperações e HOLD (P0)

- **CPU constrói ataques.**
  - Depois de um tempo com a bola (3,2 s no Normal; 5 s no Fácil; 2,4 s no Difícil), a CPU parte para uma jogada de penetração até chutar ou perder a bola.
  - O tempo diminui quando ela perde no placar (×0,8, e ×0,64 no fim) e aumenta quando ganha no fim (×1,6).
  - Uma defesa certa do jogador durante essa jogada aumenta a pressão no chute, que fica pior; ela não rouba a bola sem causa.
- **Sem roubo arbitrário.** Sem uma chance de interceptação lida das posições, a nota certa do jogador faz o passe da CPU sair ruim, mas não o corta.
- **Toda recuperação tem causa registrada.** Por partida, depois:
  - **Jogador:** defesa do goleiro 3,71 · passe interceptado 1,63 · defesa certa contra o drible 1,06 · DISPUTA certa 0,99 · bola solta 0,68 · reinício 0,67 · CARRINHO certo 0,07.
  - **CPU:** reinício 4,16 · passe interceptado 1,64 · bola solta 1,56 · desarme após erros seguidos 1,44 · SUPER CORRIDA perdida 0,07 · defesa do goleiro 0,06.
- **HOLD nas 4 pistas, determinístico, sem sorteio.**
  - Notas livres viram HOLD enquanto a pista está abaixo de 20%.
  - Toques de frase viram HOLD abaixo de 17%.
  - HOLDs de frase voltam a toque acima de 22%.
  - Cada HOLD tem função de futebol:
    - passe: o passador ajeita o corpo;
    - condução: arrancada;
    - marcação: acompanha o homem;
    - pressão: ombro a ombro;
    - chute: mira;
    - drible: protege a bola;
    - disputa: segura o marcador;
    - carrinho (novo): levanta rápido ("CARRINHO — DE PÉ RÁPIDO").

| HOLD por pista | Azul | Amarela | Verde | Rosa |
|---|---|---|---|---|
| Antes, todas as notas | 3,2% | 48,4% | 3,7% | 5,4% |
| Depois, notas elegíveis | 18,5% | 22,6% | 18,6% | 20,2% |
| Depois, todas as notas | 17,1% | 18,1% | 16,7% | 10,8% |

As notas elegíveis estão na faixa de 15–25% nas 4 pistas. Na rosa, sobre todas as notas, fica em 10,8%: muitas notas da rosa são defesas do goleiro e lances críticos, que continuam toque (um HOLD ali atrasaria a defesa).

## 6. Áudio (adendo): estalo aos 54 minutos

### Instrumentação

`src/debug/AudioDiagnostics.ts` só abre no servidor de desenvolvimento, com `?diag=1`, e o build público não o contém.

- **A cada segundo, registra:**
  - vozes do sintetizador ativas, iniciadas e cortadas;
  - automações de volume;
  - efeitos duplicados descartados;
  - sons do Phaser vivos;
  - pico e amostras ≥ escala cheia da soma de tudo (antes da curva de segurança);
  - estado e latências do AudioContext;
  - passos musicais atrasados;
  - tempo médio e pior de quadro;
  - tarefas longas;
  - memória JS.
- **Marca eventos:** gols, pausas, especiais, fim, cenas.
- **Exporta** JSON e CSV, sem dado pessoal.

### O que foi medido

| Execução | Pico máx. | Seg. com clipping | Vozes máx. | Passos atrasados | Pior quadro | Memória início → fim |
|---|---|---|---|---|---|---|
| Antes, volumes padrão, 3 partidas, 7 min | 0,77 | 0 | 71 | 0 | 283 ms (carga) | 89 → 77 MB |
| Antes, CPU 4×, 15% de erros, 4 min | 0,68 | 0 | 62 | 0 | 644 ms | 76 → 105 MB |
| **Depois, volumes 100%, 4 min** | **1,28 antes da curva** | **13 (agora arredondados pela curva)** | 63 | 0 | 297 ms | 89 → 69 MB |
| Depois, roteiro do Teste B | 0,68 | 0 | 54 | 0 | 284 ms | 89 → 85 MB |

- Ao longo da partida, nenhum contador cresce:
  - as vozes oscilam entre 26 e 42 de média por faixa de 10 minutos, sem tendência;
  - os sons do Phaser ficam em até 7;
  - a memória não sobe;
  - o AudioContext ficou "running" o tempo todo.
- A pausa zera as vozes. Sair para o menu e começar outra partida não deixa som nem timer preso (o ciclo de vida de fontes, loops, timers e listeners foi auditado: tudo é liberado no fim da cena).

### Causa

**Comprovado:** com volumes altos, a soma de música, torcida, efeitos e narração passa da escala cheia.

- Com tudo em 100%, a soma chegou a 1,28 em 13 segundos de uma partida: nos gols e também com a bola rolando (minutos 38, 40, 51 e 66).
- Até esta versão, cada parte ia direto para a saída, sem proteção na soma. O excesso virava corte digital, que soa como estalo.
- Nos volumes padrão (geral 90%, música 50%, torcida 60%, efeitos 80%) o máximo foi 0,77, sem corte.

**Comprovado (custo sem efeito):** o volume da música era reagendado 40 vezes por segundo, mesmo parado. Eram 3 automações a cada 25 ms, cerca de 120 por segundo durante a partida inteira. Depois da correção: 3 a 6 por partida.

**Não reproduzido:** o estalo exatamente aos 54 minutos, que some depois de um gol.

- Nenhuma das 6 partidas medidas mostrou crescimento de recurso nem atraso do agendador.
- As configurações de volume e o aparelho do relato não são conhecidos.
- O padrão relatado combina com duas possibilidades:
  - corte na soma (pico em jogo corrido com volume alto);
  - sobrecarga da linha de áudio do aparelho num trecho denso. Ataque longo e combo alto dão de 60 a 71 vozes; o gol troca o arranjo por um mais leve.

### Correção (sem baixar o volume e sem enfraquecer a resposta dos comandos)

1. **Saída única com curva de segurança** (`src/audio/OutputBus.ts`):
   - efeitos, torcida, narração e música agora se somam num só ponto;
   - até 0,9 da escala cheia o som passa inalterado; acima disso é arredondado até 0,985, sem corte seco;
   - é um modelador de onda: sem compressor, sem atraso e sem mudança de nível no uso normal;
   - margem até 2× a escala cheia.
2. **Volume só quando muda** (`Synth.setLevels`).
3. **Limite de polifonia por categoria:**
   - com 56 vozes soando, as camadas de textura (chimbal, chocalho, tamborim, pad, teclado, guitarra) esperam espaço;
   - a resposta do jogador, bumbo, caixa, baixo, melodia e as deixas sempre tocam;
   - com volume 100%: 158 vozes de textura cortadas em 4 minutos, em 57 dos 240 segundos.
4. **Efeito duplicado no mesmo instante toca uma vez:**
   - um efeito igual repetido dentro de 30 ms (os dois dedos de um acorde, dois eventos de um mesmo contato) só dobrava o nível da mesma onda;
   - no roteiro do Teste B houve 1 descarte.
5. Nada reinicia o áudio no gol.

### Teste C (pendente: 30 min reais no aparelho)

1. `npm run dev` e abrir no aparelho: `http://<ip-do-pc>:5173/?variant=reverse&diag=1&auto=1`.
   - Opções: `&miss=0.15` para errar 15% das notas, `&vol=max` para volumes em 100% só nesta sessão.
2. Tocar uma vez na tela: o navegador só libera o áudio depois de um gesto.
3. O jogador automático joga partidas seguidas no Normal, sem recarregar. O painel no canto mostra minuto, vozes, pico, clipping, atrasos, quadro e memória.
4. Depois de 30 minutos, tocar em **JSON** ou **CSV** para baixar o relatório e em **Parar**.
   - No PC dá para rodar sem acompanhar:
     ```
     $env:PW_CHROMIUM_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"; node tools/audio-diag-run.mjs relatorio.json 1800
     ```
   - `P90_THROTTLE=4` simula CPU de celular.
5. No relatório: `resumo.anomaliasPorTipo`, `anomalias` (com o minuto) e `serie` (segundo a segundo).

Se o estalo voltar com o mesmo padrão e sem clipping na soma, a próxima suspeita é a linha de áudio do aparelho. Nesse caso, baixar `maxLiveVoices` em `music.config.ts` e repetir.

## 7. Testes

- `npx tsc --noEmit`: sem erros.
- `npx vitest run`: **44 arquivos e 364 testes passaram**; 75 testes em 12 arquivos são medições opcionais, puladas por padrão.
- `npm run build`: ok. O aviso de pacote acima de 1,6 MB já existia.
- **Novos testes:**
  - `tests/unit/v06-rng.test.ts` (7 testes);
  - `tests/unit/v06-football.test.ts` (9 testes):
    - pênalti só com último homem, corredor e contato;
    - nota não tocada não é falta;
    - registro de toda verificação de falta;
    - cobrança por execução;
    - passe da CPU sem corte arbitrário;
    - causa de recuperação;
    - tempo de construção da CPU por nível, placar e relógio;
    - faixa de HOLD por pista;
    - HOLD em excesso volta a toque;
  - `tests/unit/v06-audio.test.ts` (3 testes): curva inalterada até 0,9, nunca chega à escala cheia, limites.
- **Testes ajustados, com o motivo no próprio arquivo:**
  - `v2-consequences`: chance OU gol após erros seguidos; jogador ausente sofre até 16 gols, antes 13 (a CPU agora ataca);
  - `shot-bar`: barra aberta no apito final conta;
  - `mastery`: frase íntegra acima de 0,68, antes 0,75 (o HOLD na frase muda a duração de alguns passos);
  - `arcade-rush`: DEFESA MONSTRA por limiar, sem sorteio.

## 8. Limitações e pendências

- **Metas de gols e chances não atingidas.**
  - CPU: 4,1 chutes (meta 5–10) e 0,3 grande chance (meta 3–5).
  - Jogador: 1,2 grande chance.
  - Total: 3,36 gols (meta 4–6).
  - Os gols com bola rolando são os mesmos de antes; o total caiu porque os pênaltis automáticos acabaram.
  - O próximo passo seria dar à jogada de ataque da CPU mais finalizações de dentro da área (corridas de 10–14 m hoje) e revisar o limiar de "grande chance".
- **P1 não feito:**
  - combinações HOLD+TAP, TAP+TAP e HOLD+HOLD (só medimos os acordes: 6,8 por partida);
  - variedade de finalização;
  - identidade tática por time.
  - Feito em parte: a dificuldade muda o tempo e a frequência dos ataques da CPU.
- **HOLD da pista rosa:** 10,8% sobre todas as notas (20,2% sobre as elegíveis).
- **Áudio:** o estalo relatado não foi reproduzido. A causa comprovada é o corte na soma com volume alto. O Teste C no aparelho do relato está pendente.
- **Teste B:** em Chrome no PC, com jogador automático. Não houve avaliação humana de sensação (P2).
