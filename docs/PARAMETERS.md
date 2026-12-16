# Parâmetros

Todos os números ficam em `src/config/` (nenhuma constante de jogo espalhada no código).

| Arquivo | O que controla |
|---|---|
| `difficulty.config.ts` | antecipação, janelas de timing, notas por minuto, escala de penalidade, limiares de consequência (perda de bola, chance clara, gol provável), integridade |
| `balance.config.ts` | momentum, combo, chute e chance clara, passe, condução, adversário (incl. intervalo entre finalizações), sequência de erros, integridade, ameaça, defesa crítica, intensidade, frases (respiro e aceleração), faltas |
| `formation.config.ts` | formações em linhas (slots por linha, profundidade, largura), distâncias entre linhas, deslocamento lateral, velocidade das âncoras, efeito da defesa quebrada, oscilação individual, ultrapassagem, setores |
| `music.config.ts` | BPM, compasso, grade por dificuldade, tolerância de encaixe, lookahead, limite de vozes, dica sonora, progressão, escala, ganhos de cada instrumento e dos canais |
| `camera.config.ts` | zona morta, antecipação, rigidez, enquadramentos (pênalti, comemoração, bola parada, perigo, receptor), zoom discreto |
| `visual.config.ts` | projeção por orientação, HUD (inclui fatia do campo na vertical), escala de profundidade dos atletas |
| `game.config.ts` | resolução interna, passo fixo, durações, contagem de retomada |
| `audio.config.ts` | sons de efeito e torcida |

Formação de cada seleção: campo `lineFormation` em `src/data/teams/*.json`.

Seleção do modo: `MatchOptions.groove` (padrão `true`), ajuste `groove` nas configurações salvas, ou `?groove=0` / `?groove=1` na URL.

## Reverse Highway — tempo por dificuldade (`src/config/tempo.config.ts`)

| Parâmetro | Fácil | Normal | Difícil |
|---|---|---|---|
| BPM | 95 | 115 | 135 |
| Grade das notas | colcheias | colcheias | semicolcheias |
| Ações principais / min (base) | 46–56 | 62–76 | 80–98 |
| Velocidade dos atletas | 1× | 1,2× | 1,4× |
| Antecipação da nota | 2000 ms | 1500 ms | 1150 ms |
| Janela PERFEITO / ÓTIMO / BOM | ±150 / 220 / 290 ms | ±120 / 175 / 235 ms | ±95 / 140 / 185 ms |
| Hold | 45% das conduções com espaço | 40% | 35% |
| Chord | — | 70% quando o lance permite | 80% |
| Double | — | 30% dos dribles | 40% |
| Burst | — | 70%, 3–5 notas | 85%, 4–6 notas |
| Domínio / aproximação | 55% / 40% | 85% / 85% | 95% / 95% |
| Meta inicial (notas/min) | 50–70 | 90–120 | 130–180 |
| Medido (média de 2 seeds, jogador perfeito) | ~45 | ~75 | ~120 |

Limites fixos: um hold ocupa um polegar até a cauda (nenhuma nota até lá); acordes sempre usam uma coluna de cada polegar; nunca duas notas separadas a menos de 60 ms; mesma coluna nunca abaixo de 90 ms. O teste `tests/simulation/density.test.ts` mede tudo isso.
