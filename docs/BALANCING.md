# Balanceamento

Valores em `src/config/` (ver `docs/PARAMETERS.md`). Relatório completo, com os dois modos, em `docs/SIM_REPORT.md` (`npm run sim:report`). Números abaixo: Tactical Groove, partidas headless de 3 min, seeds 1–3.

## Placar médio (jogador × adversário)

| Agente | Fácil | Normal | Difícil |
|---|---|---|---|
| Perfeito | 3,7 × 0 | 5,7 × 0 | 5,7 × 0 |
| Bom (≈2/3 PERFEITO) | 4,0 × 0 | 3,3 × 0 | 3,7 × 0 |
| Intermediário | 1,7 × 0,3 | 3,0 × 0,3 | 0,3 × 2,7 |
| Ausente | 0 × 8,0 | 0 × 8,7 | 0 × 9,3 |
| Aleatório | 0 × 5,7 | 0 × 4,3 | 0 × 6,7 |
| Spam | 0 × 5,7 | 0 × 8,7 | 0 × 6,7 |

Na 0.3 o ausente sofria ~18 gols; agora 8–10, sem tirar a punição: o adversário espera 9 s entre finalizações e 24 s depois de marcar.

## Erros defensivos deliberados (6 seeds)
| | Chance clara no limiar | Gol se a defesa crítica falha | Gol com limiar − 1 | Gol com defesa crítica perfeita |
|---|---|---|---|---|
| Fácil (5) | 5/6 | 5/6 | 0/6 | 0 |
| Normal (3) | 6/6 | 5/6 | 0/6 | 0 |
| Difícil (2) | 6/6 | 5/6 | 0/6 | 0 |

Quando não vira chance ou gol dentro da janela, foi a situação espacial (a bola estava longe ou foi recuperada) — o gol não é marcado por contador.

## Movimento e ritmo
- Maior deslocamento de um atleta num passo de 1/60 s com bola rolando: 0,15–0,21 m (corrida normal; sem teletransporte).
- Atletas a até 10 m da bola: média 3,3–4,0, pico 8–10 (sem aglomeração permanente).
- Notas na grade musical: 98–100%.
- Rupturas de linha por partida (perfeito, Normal): ~10–13.

## 0.7: espaço, cobertura e frases
- `BALANCE.shot.pressure`: o chute do usuário e o do adversário são multiplicados por 0,7 para cada defensor a menos de 2,4 m do chutador (até 2), por 0,6 para cada corpo na linha do chute (até 2) e por 0,85 com o goleiro posicionado. O piso de três PERFEITOS só vale com espaço (≥ 0,85).
- `BALANCE.ai`: cobertura a menos de 32 m do gol (defensor 4,5 m à frente do portador); inclinação para a linha de passe (35%, até 16 m); transição de 3,5 s (+10 m para os homens de frente); ousadia do usuário entre 0,1 e 0,85; adversário com base 0,55, piso 0,5 e +0,25 na transição.
- `BALANCE.cpu.defenseGap`: MARCAÇÃO perfeita rouba a até 4,5 m do receptor, só apressa entre 4,5 e 9 m e acima disso vira imprecisão em metade dos passes; PRESSÃO e DISPUTA perfeitas alcançam o passador a até 6 m.
- `BALANCE.form.prepPerfect / prepMissed`: preparo antes do chute dá ×1,15 (PERFEITO) ou ×0,6 (errado).
- `TEMPO.*.prep / overlap`: chance do preparo e da finta durante a arrancada; holds do Normal com 2–3 tempos, toques do Difícil em 5–8 notas.

Auditoria de 130 partidas, gols por partida de 3 min: perfeito 3,81 × 0, bom 1,46 × 0, intermediário 0,69 × 0,63 (0.6.0 medida com o mesmo método: 4,76 × 0 / 2,18 × 0,03 / 0,91 × 0,44).

## Forma: a perfeição decide (0.6)
Gol e defesa dependem das **últimas 3 notas principais** (a nota da ação incluída), não de um toque isolado (`src/match/FormSystem.ts`, `BALANCE.form`).
- Peso de cada nota: PERFEITO 1 · ÓTIMO 0,45 · BOM 0,15 · RUIM/ERRO/FALHOU 0.
- Chute do jogador: chance × (0,05 + forma³). Três PERFEITOS em chance clara: mínimo 40%, 62% com momentum ≥ 80 (era gol garantido). PERFEITO depois de duas notas BOM: ~10%.
- Chute do adversário: sem PERFEITO nas últimas 3 → ×1,4 / ×1,8 / ×2,35 (Fácil / Normal / Difícil); com 2 ou mais PERFEITOS → ×0,5. Na defesa crítica sem PERFEITO, ÓTIMO passa a tomar gol em ~22% e BOM em ~45%.
- Só entra o chute decidido como gol; defesa, bloqueio ou trave que chegue à linha é salva ali.

Auditoria de 100 partidas (60 Reverse, 24 Groove, 16 Clássico; 3 min), gols por partida:

| Agente | 0.5.0 | 0.6.0 |
|---|---|---|
| Perfeito (robô, todo toque no centro) | 5,53 × 0 | 4,13 × 0 |
| Bom (≈2/3 PERFEITO) | 3,33 × 0 | 1,97 × 0 |
| Intermediário | 1,42 × 0,88 | 0,81 × 0,65 |
| Aleatório / ausente / spam | 0 × 5,9 / 8,3 / 7,7 | 0 × 5,9 / 8,7 / 7,8 |

## Leitura honesta
- **O robô perfeito ainda marca ~4 gols em 3 min**: ele cria ~9 finalizações por partida. Nenhuma pessoa acerta todo toque no centro da janela; o agente "bom" (2/3 PERFEITO) é a referência de jogador habilidoso. Pontos de ajuste: `form.flawlessHigh`, `form.shotGain`, `shot.clearChanceDistance`.
- **Intermediário no Normal ganha (3 × 0,3)**: com as linhas, o adversário chega pouco à área contra quem acerta 75% das defesas. No Difícil o intermediário perde.
- Aleatório e spam nunca são vantajosos.
