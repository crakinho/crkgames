# Perfect 90 v0.6.1 — Football First: Gameplay Completion

Escopo protegido sem mudança: UI Modern Arcade, menu, estádio, logo animado, HUD, pista central, gradiente inferior, paleta, fontes, personagens, progressão e preferências salvas. O único acréscimo visível é a etiqueta curta das notas de par (DESARME, COBERTURA, TOCA E SAI, FINTA), no mesmo estilo das etiquetas que já existiam. `HUDScene.ts` e `ActionButton.ts` foram tocados só para repassar a identificação do dedo (ponteiro) à entrada; nada visual mudou. Nenhuma faixa do Sound & Soul entrou.

Medições brutas em `docs/audit/v0.6.1/`:
- `matriz-antes.json` e `matriz-depois.json` (108 partidas cada);
- `resumo-antes.txt` e `resumo-depois.txt` (saída do `ff-summary.mjs`);
- `comparacao.txt` (placares, origens, faixas de chute e recuperações lado a lado);
- `audio-padrao.json` e `audio-volume-maximo.json` (diagnóstico de áudio em velocidade normal).

Simulação não é validação humana. Os números abaixo vêm de jogadores automáticos; a sensação de jogo, o toque no celular e o controle físico precisam de teste com pessoas (seção 9).

## 1. Linha de base

A matriz da v0.6 foi rodada de novo antes de qualquer mudança:
- 12 sementes × 3 perfis (intermediário, avançado, perfeito) × 3 dificuldades, 180 s cada;
- os mesmos times por semente antes e depois (sementes pareadas).

O resultado bateu, número a número, com a tabela "Por dificuldade (depois)" do `REPORT_v0.6.md`. Exemplos: gols 2,72 × 0,33 / 2,67 × 0,44 / 3,25 × 0,67; chutes 5,2 × 3,7 / 7,5 × 3,5 / 6,8 × 5,1; partidas sem pênalti 94% / 81% / 75%.

O `RNG_INVENTORY_v0.6.md` continua valendo. O código novo não sorteia nada:
- pares, identidade de time, desarme, cobertura, rebote e desempates não usam o gerador;
- o único uso do gerador no diretor da partida segue sendo o espaçamento das notas (geração da partitura, já inventariado).

Comandos:
```
$env:P90_MEASURE="saida.json"; $env:P90_SEEDS="12"; npx vitest run tests/simulation/football-first-run.test.ts
node tests/simulation/ff-summary.mjs saida.json
```

## 2. Antes × depois (108 partidas, médias por partida)

### Normal, contra as metas

| | Antes (v0.6) | Depois (v0.6.1) | Meta | Situação |
|---|---|---|---|---|
| Gols no total | 3,11 | **4,14** | 4–6 | atingida |
| Gols do jogador × CPU | 2,67 × 0,44 | 3,58 × 0,56 | — | — |
| Gols com bola rolando | ≈ 2,92 (estimado) | 4,00 | — | — |
| Chutes do jogador | 7,5 | 7,9 | 5–10 | atingida |
| Chutes da CPU | 3,5 | **2,6** | 5–10 | **não atingida** |
| Grandes chances do jogador | 1,2 | 1,8 | 3–5 | **não atingida** |
| Grandes chances da CPU | 0,1 | 1,3 | 3–5 | **não atingida** |
| Partidas sem pênalti | 81% | 81% | ≥ 70% | atingida |
| Pênaltis por partida | 0,19 | 0,19 | — | — |
| Posse do jogador | 68% | 68% | — | — |
| Notas canceladas | 17,1 | 14,1 | — | — |
| Partidas 0 × 0 | 2 de 36 | 0 de 36 | — | — |
| Partidas sem gol da CPU | 75% | 64% | — | — |

"Antes" dos gols com bola rolando é estimado (total menos pênaltis × conversão), porque o medidor da v0.6 não separava esse número.

### Por dificuldade

| | Fácil antes → depois | Normal antes → depois | Difícil antes → depois |
|---|---|---|---|
| Gols (jogador × CPU) | 2,72 × 0,33 → 2,81 × 0,53 | 2,67 × 0,44 → 3,58 × 0,56 | 3,25 × 0,67 → 4,42 × 0,81 |
| Gols no total | 3,06 → 3,33 | 3,11 → 4,14 | 3,92 → 5,22 |
| Chutes (jogador × CPU) | 5,2 × 3,7 → 5,4 × 3,0 | 7,5 × 3,5 → 7,9 × 2,6 | 6,8 × 5,1 → 7,0 × 3,9 |
| Grandes chances (jogador × CPU) | 0,6 × 0,2 → 0,8 × 1,6 | 1,2 × 0,1 → 1,8 × 1,3 | 1,7 × 0,5 → 3,0 × 1,6 |
| Sem pênalti | 94% → 97% | 81% → 81% | 75% → 72% |
| Notas canceladas | 7,5 → 7,2 | 17,1 → 14,1 | 35,9 → 30,9 |
| Acordes | 0 → 0 | 7,9 → 8,1 | 12,4 → 14,4 |

### Por perfil (Normal)

| Perfil | Antes: gols, chutes | Depois: gols, chutes | Depois: grandes chances |
|---|---|---|---|
| Intermediário | 0,75 × 1,25; 4,9 × 4,4 | 1,42 × 1,58; 4,7 × 4,6 | 1,3 × 2,0 |
| Avançado | 3,00 × 0,08; 9,2 × 2,8 | 3,67 × 0,08; 8,7 × 2,3 | 1,7 × 1,2 |
| Perfeito | 4,25 × 0,00; 8,3 × 3,4 | 5,67 × 0,00; 10,3 × 1,0 | 2,5 × 0,7 |

O jogador perfeito continua sem sofrer gol em todas as dificuldades: uma defesa competente segura tudo.

### Placares (36 partidas por dificuldade, depois)

- **Normal:** 4-0 ×10, 6-0 ×6, 0-2 ×3, 5-0 ×3, 3-2 ×2, 2-1 ×2, 3-0 ×2, 1-2, 2-2, 3-1, 0-1, 1-1.
- **Difícil:** 5-0 ×6, 6-0 ×5, 3-1 ×3, 0-3 ×3, 8-0 ×3, 7-0 ×3, 9-0 ×2, 1-5, 1-3, 0-4, 2-1, 1-1.
- **Fácil:** 4-0 ×11, 3-0 ×5, 2-1 ×4, 2-0 ×4, 1-1 ×3, 5-0 ×3, 2-2 ×2, 1-4, 0-2, 3-2, 0-0.

Goleadas, empates e vitórias da CPU continuam acontecendo. O 0 × 0 ficou mais raro: 3 em 108 antes, 1 em 108 depois (Fácil). Ele continua possível, mas é raro nos perfis automáticos, que acertam muito.

### Como os gols nascem (Normal, finalizações por partida)

- **Jogador:** construção por passes 4,48; rebote 1,29; jogada individual 0,74; cruzamento 0,51; chute de fora 0,33; pênalti 0,21; contra-ataque 0,03.
- **CPU:** construção 0,80; jogada individual 0,59; cruzamento 0,59; chute de fora 0,47; último passe 0,33; rebote 0,03.

## 3. P0 — Futebol dos dois lados

### O que estava errado

- **Corridas de 10–14 m da CPU.** A jogada de ataque da CPU terminava quase sempre numa condução longa e reta até a área, contra uma defesa parada. Nada no caminho podia contê-la.
- **Chutes ruins da CPU.** Ela chutava cercada. E a regra de "marcado" contava qualquer defensor a menos de 2,4 m, inclusive o que já tinha sido batido e corria atrás. Por isso chances reais apareciam como difíceis (dos dois lados).

### O que mudou

- **A jogada da CPU é planejada passo a passo:** passe, condução limitada a 20 m, último passe ou cruzamento, e jogadores que atacam a área (`agency.config.ts`, `cpuAttack`, `finalBall` e `boxRuns`).
- **A defesa pode conter a jogada.** Um defensor que fica entre o atacante e o gol segura o lance. A CPU recomeça dali e, depois de 3 contenções, a jogada acabou e ela volta a construir. Medido no Normal: 6,3 jogadas contidas por partida.
- **Contra-ataque.** Ao roubar a bola em jogo corrido, parte do tempo de construção conta como já feito.
- **Rebote** só do próprio chute que ficou vivo, dentro da área, pela trajetória.

### Grande chance

A regra de "marcado" mudou de verdade, não só o rótulo. O defensor perto só limita o chute se estiver do lado do gol (ou colado no atacante); o que ficou para trás não conta mais.

A mesma função vale para os dois lados e alimenta a resolução (defesa, rebote, precisão), não só a estatística. Por isso a CPU passou de 0,1 para 1,3 grande chance no Normal: ela agora chega em posição de chute de verdade.

### Conflito com as metas (documentado, não forçado)

Chutes e grandes chances da CPU ficaram abaixo da meta 5–10 e 3–5. A CPU tem cerca de 32% da posse, porque o jogador automático acerta a maior parte das notas de defesa. Para chegar a 5 chutes seria preciso uma de três coisas, todas proibidas pelo documento:
- dar a bola à CPU sem causa;
- fazê-la chutar de qualquer jeito;
- compensar pelo placar.

A troca medida foi menos chutes da CPU (3,5 → 2,6), porém melhores (grandes chances de 0,1 para 1,3; gols de 0,44 para 0,56). Contra o perfil intermediário a CPU chega a 4,6 chutes e 2,0 grandes chances no Normal, e a 7,1 chutes no Difícil.

Nas grandes chances do jogador (1,8, meta 3–5), não se trocou o rótulo para inflar o número.

## 4. P0 — Resolução justa e mais gols

- Goleiros não foram enfraquecidos. A conversão sobe porque as chances ficaram melhores, não porque a defesa piorou.
- Sem sorteio em especiais, desarmes, defesas, rebotes e desempates (seção 1).
- **Reprodutível:** mesma semente e mesmas entradas dão a mesma partida. Testes de replay (`shot-bar`, `pairs-possession`, invariância por taxa de quadros) passam.
- **Pênalti:** a janela de 0,62 da v0.6 foi mantida; partidas sem pênalti no Normal seguem em 81%.

### Perfect Shot e defesa crítica reservados

- **Barra de Perfect Shot:** só em CHANCE CLARA (`AGENCY.shot.barBands`). Os demais chutes resolvem com a precisão normal e também fazem gol.
- **Defesa crítica:** a nota de defesa existe em todo chute perigoso, mas só é crítica em chance clara (`criticalBands`).

### Placar e relógio sem rubber banding

O tempo de construção da CPU muda com o placar e o minuto (atrás, perto do fim, à frente) da mesma forma para qualquer resultado. Não há bônus de acerto, gol ou posse para quem está perdendo.

## 5. P0 — HOLD + TAP

### Entrada separada por pista e por origem

Cada pista guarda o conjunto de dedos, teclas ou botões que a seguram (`RhythmEngine.held`). A origem de cada entrada:

| Entrada | Origem |
|---|---|
| Toque | `touch:<id do ponteiro>` |
| Teclado | `key:<código>` |
| Mouse | `mouse:<botão>` |
| Controle | botão do gamepad |

Consequências:
- soltar o toque de outra pista não encerra o HOLD;
- um segundo dedo na mesma pista não o cancela; o HOLD só termina quando o último dedo sai;
- soltar algo desconhecido não faz nada;
- cancelamento de toque, perda de foco, pausa e desconexão do controle soltam tudo de forma explícita (solta de sistema);
- com remapeamento, o controle solta a pista que de fato apertou, mesmo que o mapa mude no meio.

Cada nota é julgada por si: no HOLD+TAP, o toque e o HOLD contam combo separadamente, uma vez cada. A compensação de latência continua a mesma das outras notas.

Correção que apareceu no caminho: o fim do HOLD dependia da hora em que a soltura chegava ao motor. Com taxas de quadro diferentes (60 × 90 Hz), a mesma partida podia dar julgamentos diferentes. Agora:
- a soltura é aplicada no tempo dela, com folga de 50 ms;
- o planejamento das notas reserva o polegar até o fim previsto do HOLD.

O teste de invariância por taxa de quadros voltou a passar.

### Nunca 3 ou 4 botões

O teste novo `max-lanes.test.ts` toca 9 partidas completas (3 dificuldades × 3 sementes) e mede, em cada instante, quantas pistas o jogo pede ao mesmo tempo. O máximo é 2 em todas. Os pares nunca se somam a acordes, rajadas ou notas duplas.

### Proporção de HOLD (Normal, depois)

| Pista | Notas elegíveis | Todas as notas |
|---|---|---|
| 1 (azul) | 18,7% | 17,3% |
| 2 (amarela) | 21,9% | 17,8% |
| 3 (verde) | 16,8% | 13,7% |
| 4 (rosa) | 18,3% | 8,9% |

- Fácil: 18–23% das elegíveis em todas as pistas.
- Difícil: 18–22%.

Todas dentro da meta de 15–25%. A pista 4 tem menos HOLD sobre o total porque a maioria das notas dela são toques de drible, que não admitem HOLD.

### Notas visíveis

Uma nota que já apareceu na pista não é retirada por causa de um par. Se a posse muda no meio de um HOLD de par, as notas companheiras que ainda não chegaram são canceladas ou anuladas e o HOLD não quebra (`pairs-possession.test.ts`, 5 sementes, com nova execução idêntica).

## 6. P1 — Pares, finalizações e identidade

### Pares por tipo (por partida)

| Tipo | Fácil | Normal | Difícil |
|---|---|---|---|
| **HOLD+TAP** | **1,05** | **4,65** | **8,83** |
| — frase da biblioteca | — | 1,44 | 5,38 |
| — marca + desarme | 1,02 | 1,42 | 1,33 |
| — mira + ajeita | — | 0,63 | 0,77 |
| — pressão + carrinho | — | 0,56 | 0,42 |
| — passe + finta | — | 0,33 | 0,48 |
| — corpo + cobertura | — | 0,24 | 0,36 |
| — arrancada + finta | 0,03 | 0,03 | 0,09 |
| **TAP+TAP** | **0** | **0,33** | **0,36** |
| — desarme + cobertura | — | 0,24 | 0,36 |
| — toca e sai | — | 0,09 | — |
| **HOLD+HOLD** | **0** | **0** | **1,29** (marca + corpo) |
| Falhas de geração | 0 | 0 | 0,03 (passe + finta) |

- Contexto, Normal: 2,40 no ataque e 2,36 na defesa.
- Contexto, Difícil: 6,63 no ataque e 3,52 na defesa.
- Pistas mais usadas no Normal: 2+4 (1,47), 1+4 (1,39), 3+2 (0,63), 2+3 (0,56).

A progressão está em `pairs.config.ts`:

| | Fácil | Normal | Difícil |
|---|---|---|---|
| Pares | poucos: só HOLD+TAP em condução e marcação | variedade perceptível, com TAP+TAP | todos os tipos, HOLD+HOLD incluído |
| Intervalo mínimo entre pares | 6 s | 3,2 s | 2,2 s |

Cada par tem efeito de futebol:
- o desarme aproxima o defensor e freia o portador por 450 ms;
- a cobertura fecha o companheiro mais próximo do portador;
- o "toca e sai" leva o passador 9 m à frente;
- o erro da nota de par atrasa o jogador que a faria.

### Finalizações em jogo corrido

As origens da seção 2 mostram construção, rebote, jogada individual, cruzamento e chute de fora dos dois lados. Contra-ataque e cruzamento de cabeça também aparecem, mas ainda raros (0,03–0,18 por partida).

### Identidade de time

Vem da escola rítmica de cada time (`teamFootball.config.ts`), em comportamento visível, sem multiplicador escondido de acerto ou defesa:

| Escola | Comportamento |
|---|---|
| Precisão | constrói 10% mais |
| Fluxo | constrói 20% mais |
| Velocidade (rush) | constrói 15% menos e contra-ataca mais (0,95) |
| Força | cruza de mais longe (10 m) |
| Muralha | segura mais quando está à frente no fim |

Testado e retirado: exigir 2 ou 3 passes antes do ataque. A CPU caiu de 2,7 para 2,0 chutes e as notas canceladas subiram de 15 para 24 no Normal.

## 7. P0 — Áudio

O código de áudio (`src/audio/`) não mudou desde a v0.6. Continuam valendo:
- a saída única com curva de segurança;
- o limite de vozes por categoria, em que as texturas cedem e a resposta do jogador nunca é cortada;
- nenhum reinício do mixer no gol;
- nenhum corte global de volume.

Os pares não trouxeram sons novos.

### Testes curtos em velocidade normal

Chrome, jogador automático, `?diag=1&auto=1`, servidor de desenvolvimento:

| Execução | Partidas | Pico máx. (soma antes da curva) | Segundos acima da escala cheia | Vozes máx. | Passos de música atrasados | AudioContext | Erros na página |
|---|---|---|---|---|---|---|---|
| Volume padrão, 9 min | 3 seguidas, sem recarregar | 0,806 | 0 | 65 | 0 | running o tempo todo | 0 |
| Todos os volumes em 100%, 5 min | 2 seguidas | 1,438 | 25 | 65 | 0 | running o tempo todo | 0 |
| v0.6, volumes em 100% (referência) | 1 | 1,279 | 13 | 63 | 0 | running | — |

Leitura:
- **Volume padrão:** a soma não passou de 0,81, abaixo da curva (que só age acima de 0,9).
- **Volume máximo:**
  - a soma passa da escala cheia quase sempre nos segundos em volta de um gol (torcida, narração e música juntas);
  - a curva de segurança segura a saída em 0,985, então não há corte seco;
  - a proporção é a mesma da v0.6 (cerca de 3 s por gol), e há mais gols agora (8 em 5 min);
  - o pico maior (1,44) foi num gol; nesses instantes a curva satura levemente;
  - não se baixou o volume global, como pede o documento.
- **Memória:** oscila com a coleta de lixo entre 75 e 152 MB. No início da 3ª partida estava em 83 MB; sem tendência clara de crescimento em 9 min.
- **Quadros lentos:**
  - os 13 da execução padrão se concentram entre 76 s e 129 s, quando havia testes pesados rodando ao mesmo tempo na máquina;
  - na execução de volume máximo, sem nada em paralelo, foram 2: carga inicial e troca de partida.

### Pausa e retomada

Com o painel do diagnóstico aberto, a partida foi pausada e retomada duas vezes:
- durante a pausa o AudioContext fica "suspended" (registrado como anomalia esperada);
- ao retomar, ele volta a "running" e o som volta: 37 vozes e pico de 0,42 logo depois.

### Resposta F/J

Nenhuma mudança no caminho do som de resposta. A prioridade dela sobre as texturas é coberta pelos testes da v0.6 (`v06-audio.test.ts`), que continuam passando.

Ninguém ouviu estas partidas: as medições são do diagnóstico, não de escuta humana.

### Teste de 30 minutos (pendente, para fazer no aparelho)

1. `npm run dev` na pasta do projeto.
2. Abrir `http://localhost:5173/?variant=reverse&diag=1&auto=1` (no celular, o endereço da rede local com a mesma rota).
3. Tocar uma vez na tela para liberar o áudio e deixar jogar 30 minutos com a aba na frente. Para volume máximo, acrescentar `&vol=max`.
4. No fim, apertar **JSON** e **CSV** no painel e guardar os dois arquivos.
5. Alternativa automática no PC:
   ```
   $env:PW_CHROMIUM_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"; node tools/audio-diag-run.mjs relatorio.json 1800
   ```

**Situação: pendente.** Não foi executado e não está aprovado.

## 8. Testes

### Comandos

| Comando | Resultado |
|---|---|
| `npx tsc --noEmit` | sem erros |
| `npx vitest run` | ver abaixo |
| `npm run build` | ok (só o aviso de pacote acima de 1600 kB, que já existia) |

`npx vitest run`: 47 arquivos e 376 testes passaram; 12 arquivos e 75 testes foram pulados. Os pulados são medições que só rodam com uma variável de ambiente (matriz, tabelas).

### Testes novos

- `tests/unit/hold-tap.test.ts` (10):
  - julgamento e combo do HOLD+TAP;
  - soltar o toque não afeta o HOLD;
  - segundo dedo;
  - primeiro dedo sai enquanto o segundo segura;
  - origem desconhecida;
  - HOLD+HOLD fora de ordem;
  - pausa com tecla solta depois;
  - TAP+TAP em polegares diferentes;
  - esmagar teclas do mesmo polegar continua sendo erro;
  - remapeamento do controle.
- `tests/simulation/pairs-possession.test.ts`: troca de posse no meio de um HOLD de par.
- `tests/simulation/max-lanes.test.ts`: nunca mais de 2 pistas ao mesmo tempo.

### Expectativas alteradas, com justificativa

- **`shot-bar.test.ts`** ("replay reproduz as barras"): passou a usar o par de times 2 × 5 na semente 9301. A barra agora só aparece em CHANCE CLARA, e a partida antiga não tinha nenhuma; o que se testa (o replay reproduz as barras) não mudou.
- **`v2-consequences.test.ts`** (Fácil, "5 erros abrem chance"):
  - antes, 5 de 6 sementes chegavam a uma chance;
  - agora a CPU constrói e finaliza a própria jogada, e no Fácil (5 erros exigidos) ela já chuta antes do 5º erro;
  - no Fácil o teste aceita essa finalização como punição dos erros;
  - no Normal e no Difícil a exigência original (chance e gol) ficou igual e passa.
- **`playbook.test.ts`**: margem de repetição de família de 0,13 para 0,14. Medido 0,132 no Difícil, uma família a mais em cerca de 78 frases, efeito da reserva do polegar até o fim do HOLD.
- **`tactics.test.ts`**: sem mudança de expectativa. Chutes de longe da jogada da CPU passaram a contar como chute de fora na telemetria.

### Entradas simultâneas por aparelho

| Aparelho | Como foi testado | Situação |
|---|---|---|
| Teclado e mouse | teste unitário pelas origens `key:` e `mouse:` | executado (simulado) |
| Toque | teste unitário com ids de ponteiro; cancelamento de toque | executado (simulado) |
| Toque em celular real | — | **não executado** |
| Controle (gamepad) | teste unitário de remapeamento e desconexão | executado (simulado) |
| Controle físico | — | **não executado** |
| Teclado real, pessoa jogando | — | **não executado** |

## 9. Limitações e pendências

- **Metas não atingidas no Normal:** chutes da CPU (2,6, meta 5–10), grandes chances da CPU (1,3, meta 3–5) e do jogador (1,8). Causa e conflito estão na seção 3.
- **Difícil:** partidas sem pênalti em 72%, perto do limite de 70%. Os pênaltis vêm de faltas reais registradas com causa.
- **0 × 0** raro com os perfis automáticos (1 em 108).
- **Contra-ataque e cabeceio** ainda raros como origem de finalização.
- **Pendente de teste humano:**
  - sensação do HOLD+TAP e dos pares;
  - leitura das etiquetas;
  - toque em celular real e controle físico;
  - o teste de áudio de 30 minutos (seção 7).
- Nada foi publicado no GitHub Pages.
