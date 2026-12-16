# Perfect 90 — Relatório de auditoria (0.5.0 → 0.6.0)

> **Errata (registrada na 0.7.0):** o script de auditoria desta versão não ativava a variante Reverse Highway. As 60 partidas marcadas como "Reverse" eram, na verdade, partidas do Groove. Os números do Reverse neste relatório não valem. A 0.7.0 corrigiu o script e mediu de novo a 0.6.0 com o mesmo método (`docs/AUDIT_REPORT_0.7.md`, `docs/audit/baseline-0.6.0.json`).

Todos os números abaixo vieram de execuções reais neste ambiente. Os dados brutos estão em `docs/audit/*.json`.

## Ambiente
- Linux, Node 22, Chrome headless (Playwright). WebGL por software (SwiftShader): **não há GPU**. Os FPS absolutos servem para comparar versões, não para prever um aparelho real.
- Celular emulado: 390×844, toque, DPR 3, CPU 4× mais lenta.
- Sem saída de áudio: a música foi verificada pelo agendamento, não ouvida.
- **Não testado, por limitação do ambiente:** aparelhos físicos (Android/iOS), Safari, Firefox, GPU real, latência real de toque e de áudio, uso por pessoas.

## Testes executados

| Conjunto | Comando | Resultado |
|---|---|---|
| Tipos | `npm run typecheck` | ok |
| Build de produção | `npm run build` | ok |
| Unitários + integração + simulação | `npm test` | 118 passaram, 2 pulados (relatórios longos) |
| Navegador (E2E, Chrome) | `npm run test:e2e` | 13/13 na rodada final (ver nota abaixo) |
| Auditoria de 100 partidas | `npm run sim:audit` | 100/100 terminadas |
| Desempenho no navegador | `npm run perf -- <url> <rótulo>` | desktop e celular emulado |

Cobertura dos testes:
- Unitários: janelas de tempo, motor de ritmo, holds, acordes, double e burst, sequência de erros, momentum, forma (nova), chute e defesa crítica com sorteios, física (linhas, posse), câmera e projeção.
- Integração: sessão completa, bolas paradas, pausa, determinismo, as mesmas avaliações a 30, 60, 90 e 120 FPS.
- E2E:
  - fluxo completo menu → partida → resultado → revanche;
  - bolas paradas forçadas;
  - vertical com rotação no meio da partida;
  - 4 tamanhos de tela;
  - contextos (ataque, defesa, defesa crítica) nas duas orientações;
  - calibração;
  - música agendada;
  - Reverse Highway com multitouch real (dois dedos via protocolo do Chrome);
  - qualidade LEVE/ALTA.
- Estados inválidos: horário de toque inválido ou fora do relógio (cai no relógio do jogo); nota cancelada nunca conta como erro; pausa e perda de foco soltam todas as colunas sem punição; spam nunca é recompensado.

Nota sobre o E2E: antes da rodada final limpa (13/13, 11,6 min), duas rodadas completas tiveram falhas, todas em testes:
1. **Auxiliares dos testes:** presumiam a tela em 2×, mas a qualidade AUTO baixa para 1× com WebGL por software. Os toques caíam fora da tela e a rotação dava 135 em vez de 270. Agora leem a escala real.
2. **Ação "carrinho" que não aparecia:** com o gol mais difícil, o robô perfeito fica muito tempo com a bola. Agora ele larga notas de ataque quando só faltam ações defensivas.
3. **Acorde cancelado pelo lance:** as duas notas viravam toques soltos. Isso deixou de contar como falha.
4. **Calibração:** mediu 34 ms contra tolerância de 25 ms, uma vez, logo depois dos testes mais pesados. Passou em todas as outras rodadas.

## Problemas encontrados e corrigidos

### Críticos
1. **"Tudo que eu aperto dá erro"** (relato do jogador). Não foi reproduzido com toques reais no 0.5.0 (CDP), mas três causas prováveis foram medidas e atacadas:
   - **Pista lenta:** o Reverse rodava a 15 FPS no celular emulado. As notas pulavam na tela e o jogador não conseguia mirar o tempo.
   - **Janelas apertadas:** só havia acerto ou ERRO.
   - **Horário do toque:** alguns navegadores marcam o toque em outro relógio.

   Correções:
   - janelas ÓTIMO/BOM maiores, com PERFEITO igual;
   - novo nível RUIM;
   - CEDO/TARDE embaixo do resultado;
   - validação do horário do toque;
   - área de toque maior;
   - alvos redondos que acendem;
   - qualidade automática.
2. **Bola teletransportada para as mãos do goleiro** (até 23 m num quadro): a defesa decidida puxava a bola até o goleiro mesmo longe. Agora ele sai na trajetória do chute e só segura na linha a até 3,6 m. Salto máximo da bola por quadro: **23,0 m → 3,7 m**.

### Altos
3. **Gol fácil demais.** O gol vinha de um único toque perfeito; três PERFEITOS mais momentum ≥ 80 eram gol garantido. Agora a **forma** (últimas 3 notas, a da ação incluída) decide o ataque e a defesa (`FormSystem`, `BALANCE.form`). Gols por partida de 3 min:
   - jogador bom: 3,33 → 1,97;
   - intermediário: 1,42 → 0,81.
4. **Gols "fantasmas".** Chutes decididos como defesa, bloqueio ou trave entravam por física: 1 em 4 gols do jogador bom numa sonda de 6 partidas. Agora só entra o chute decidido como gol.
5. **Reverse 3× mais lento que o Groove** (21,7 contra 58,7 FPS).
   - O campo era redesenhado com camadas sobrepostas: preenchimento de tela inteira, gramado duas vezes, estilos de linha trocados ~130 vezes, placas com 6 formas.
   - Alvos, caudas de hold e barra de momentum eram re-triangulados a cada quadro.
   - Correções: uma camada por região; triângulos diretos; barra redesenhada só quando muda; qualidade AUTO/ALTA/LEVE (o AUTO baixa para 1× se ficar abaixo de 42 FPS por 6 s e retoma com contagem).
6. **Sem tensão contra quem joga bem:** o jogador bom sofria 0 gols. Chutes do adversário de dentro da área viram nota DEFESA (Normal e Difícil). Sem PERFEITO nas últimas 3 notas, o adversário converte mais.
7. **Teletransporte na DISPUTA** (3–10 m): o vencedor recebia a bola nos pés. Agora a bola rola até ele.
8. **Horizontal e menus fora da arte aprovada:** atletas HD, notas redondas, HUD e botões arcade, gramado saturado.

### Médios
- Nota certa que esperava uma bola solta próxima expirava antes da hora.
- Faixa escura retangular e bandeirinhas atrás dos alvos: removidas a pedido. O perigo agora é um halo vermelho suave por alvo.
- Degradê inferior fraco: agora escurece logo abaixo dos alvos (0 → 78% → 97%).
- Faixas e feixes das colunas fortes demais: suavizados.

### Baixos
- Resultado da nota sobre os alvos: desceu para baixo da faixa.
- Código morto removido (`msToPx`, variáveis sem uso, imagens de bandeirinha).

## Simulação: 100 partidas (60 Reverse, 24 Groove, 16 Clássico; 3 dificuldades; 3 min)

| Métrica | 0.5.0 | 0.6.0 |
|---|---|---|
| Partidas sem terminar / NaN / bola fora em jogo | 0 / 0 / 0 | 0 / 0 / 0 |
| Maior salto da bola num quadro | 23,0 m | 3,7 m |
| Maior velocidade da bola | 1.383 m/s (teletransporte) | 223 m/s (reposição de bola parada) |
| Dono da bola longe dela (amostras) | 82 | 3 |
| Goleiro fora de posição (amostras) | 1.099 | 821 |
| Sucessos desperdiçados por partida | 1,23 (1,7%) | 1,10 (1,5%) |
| Atletas parados / pares aglomerados | 7,2% / 0,19 | 8,1% / 0,21 |
| Opções de passe / distância de marcação | 2,26 / 4,0 m | 2,26 / 4,0 m |
| Simulação por passo (média / p99) | 0,024 / 0,35 ms | 0,025 / 0,41 ms |

Gols por partida (pró × contra):

| Agente | 0.5.0 | 0.6.0 |
|---|---|---|
| Perfeito (robô) | 5,53 × 0 | 4,13 × 0 |
| Bom (≈2/3 PERFEITO) | 3,33 × 0 | 1,97 × 0 |
| Intermediário | 1,42 × 0,88 | 0,81 × 0,65 |
| Aleatório | 0 × 5,91 | 0 × 5,91 |
| Ausente | 0 × 8,33 | 0 × 8,67 |
| Spam | 0 × 7,67 | 0 × 7,78 |

Física da bola, IA e ritmo × ação:
- Nenhum atleta anda mais de 0,21 m por passo de 1/60 s.
- As avaliações não mudam com o FPS.
- Toda nota certa gera a ação correspondente; os 1,5% desperdiçados vêm de perda de posse ou reinício no meio do lance.

## Desempenho (navegador, 40 s de partida com robô)

| | 0.5.0 | 0.6.0 |
|---|---|---|
| Celular emulado: FPS médio | 15,5 | 41,0 |
| Celular: quadro p50 / p95 | 66,6 / 83,4 ms | 16,7 / 50 ms |
| Celular: quadros acima de 50 ms | 467 | 61 |
| Celular: toque → quadro na tela | 49,6 ms | 14,0 ms |
| Celular: memória JS no fim | 27,6 MB | 13,9 MB |
| Desktop: FPS médio | 59,6 | 48–58 (3 rodadas; variação do ambiente) |
| Desktop: toque → quadro | 17,8 ms | 10,8 ms |
| Erros no console | 0 | 0 |

No celular emulado, a qualidade AUTO baixa para 1× nos primeiros segundos. Em ALTA (2×) o mesmo ambiente roda o Reverse a ~31 FPS (era ~22). Os objetos na tela crescem de ~163 para ~190 nos primeiros segundos: é o pool de notas sendo preenchido. A contagem estabiliza; não é vazamento (verificado comparando a lista de objetos ao longo da partida).

## Prints reais
`docs/screenshots/v0.6/`:
- vertical: `a-portrait-attack.png`, `a-portrait-defense.png`, `a-portrait-critical.png`, `a-portrait-menu.png`, `a-portrait-teams.png`;
- horizontal: os mesmos com `a-landscape-*`.

Os testes de navegador também gravam prints em `docs/screenshots/`.

## Problemas pendentes
- O robô perfeito ainda marca ~4 gols em 3 min, porque cria ~9 finalizações por partida. Reduzir isso mexe no ritmo de criação de jogadas.
- Salvamento na linha: quando a física leva ao gol um chute decidido como defesa, ele volta da linha com mergulho do goleiro, às vezes com o goleiro a alguns metros (~1 vez a cada 1–2 partidas).
- Goleiro fora de posição: ainda 821 amostras, quando ele sai para uma bola e o lance muda.
- Densidade de notas abaixo da meta original do prompt (ver `docs/KNOWN_ISSUES.md`).
- A pista horizontal só tem taps.
- O fundo dos menus ainda é o estádio da 0.4.
- Falta VFX de acerto, erro e combo; faltam animações próprias do goleiro além de mergulho e queda.
- Todos os limites do ambiente listados acima.

## Como rodar localmente
```
npm install
npx playwright install chromium      # uma vez, para os testes de navegador
npm run typecheck
npm test                             # unitários + integração + simulação
npm run test:e2e                     # navegador (usa a build de produção)
AUDIT_LABEL=minha-rodada npm run sim:audit
npm run build && npm run preview     # em outro terminal:
npm run perf -- http://localhost:4173 minha-rodada
```
Para usar um Chrome já instalado: `PW_CHROMIUM_PATH=/caminho/do/chrome npm run test:e2e`.
