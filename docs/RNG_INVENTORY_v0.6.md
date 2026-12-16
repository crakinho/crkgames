# Inventário de aleatoriedade — Football First v0.6

Regra: o gerador com semente da partida (`ctx.rng`, mulberry32) pode **escolher situações**: frases, variantes de jogada, táticas plausíveis da CPU, cadência, som e cosméticos. Ele **não pode decidir resultados**: sucesso de comando, defesa, especial, recuperação de posse ou vencedor.

Antes da v0.6 a varredura encontrou 125 ocorrências (`Math.random`, `rng.chance/range/int/pick/weighted/next`) em 22 arquivos. A tabela mostra cada uso que decidia ou deformava um resultado e o que ficou no lugar dele.

## Resolução (proibido sortear) — corrigido

| Onde (antes) | O que o sorteio fazia | Agora (regra legível) |
|---|---|---|
| `SpecialSystem` powerShot `rng.chance(PS.chance[tier])` + `weighted` | Gol ou não do CHUTE POTENTE e o tipo de defesa | Mesmo juízo de qualquer finalização: `shotOpportunity` × `executionOf(tier, potência)` contra o goleiro do nível (`decideFinish`). Auditado em `telemetry.audit` (`power-shot`) |
| `SpecialSystem` totalPress `rng.chance(stealChance[tier])` | Roubo da PRESSÃO TOTAL | Alcance do nível (`reach`) contra a distância ao portador + custo de vir por trás (`behindCost`) + custo de ele ter apoio a 3 m (`supportCost`). Alcançou: desarme. Ficou a menos de 0,6 m: bola dividida. Senão, nada (`total-press`) |
| `SpecialSystem` monsterSave `rng.chance(keep[tier])` | Se a DEFESA MONSTRA segurava o gol | Mantém fora quando a qualidade da chance é menor que o limite do nível (`keepBelow`: perfeito 0,80 · ótimo 0,56 · bom 0,34) |
| `SpecialSystem` `rng.chance(.6) ? "parry" : "catch"` | Encaixe ou rebote | Pela trajetória: bola forte (> 22 m/s) ou cruzando a linha fora do alcance do goleiro (> 1,2 m) só pode ser espalmada; encaixa quando a chance é limpa (< 0,45) e o nível não é BOM |
| `SpecialSystem` cross offset `rng.range(0, 2π)` | Direção do erro do cruzamento especial | Direção lida da jogada (`playUnit`), distância fixa pelo nível |
| `ShotAction` `sgn = rng.chance(.5)` e alvos `rng.range` | Lado e ponto do chute; podia transformar uma defesa em bola para fora no contato com o goleiro | Lado pela jogada: gol e trave no lado que o goleiro deixou aberto, defesa na direção do goleiro, para fora a partir do lado do chutador. Só o ponto exato dentro desse lado varia (`playRange`); o resultado já estava decidido e não muda |
| `CollisionSystem` bloqueio `rng.chance(.5)` → escanteio | Se o bloqueio ia para escanteio | Escanteio quando o chute é forte (≥ 18 m/s) a até 18 m do próprio gol; mais longe, a bola fica em jogo |
| `CollisionSystem` vetores de rebote `rng.range` | Para onde a bola voltava | Do próprio chute: parte da velocidade de entrada, para longe do ponto de contato no corpo |
| `MatchSimulation` trave / tirada em cima da linha `rng.range(vy)` | Direção do rebote | Da trave para o meio, mantendo parte da linha da bola; da linha para longe do corpo do goleiro |
| `DefenseActions.popLoose` ângulo e força | Para onde a bola dividida espirrava | Para longe do jogador de quem saiu (ou à frente dele, no sentido do movimento); dispersão lida da jogada |
| `CarryAction` toque longo `rng.range` | Velocidade e desvio da bola | Segue a linha do condutor; dispersão lida da jogada |
| `PassAction` passe ruim / fraco `rng.range` | Erro de direção e fração do passe | Distância de erro fixa pelo nível; direção e fração lidas da jogada |
| `DribbleAction` knockBack `rng.chance(.5)` | Lado para onde o marcador caía | Para o lado em que ele já estava |
| `cup/duel.ts` CPU `cpuWillFail` / `cpuMissNote` + `chance(.5)` no empate | Falha da CPU no duelo e vencedor por sorteio | Execução simulada reproduzível: perfil de habilidade (`cpuFailChance`) × exigência da frase (número de notas) × erro por nota de chave fixa (`keyUnit(seed, partida/rodada/nota)`). Empate após as rodadas: vence a maior precisão acumulada, sem sorteio; empate exato segue em morte súbita |
| `cup/sim.ts` duelo simulado | Mesma lógica do sorteio acima | `simulateTurn` por lado e rodada; no limite, o perfil mais forte |

Nenhuma dessas funções lê mais `ctx.rng`. O teste `tests/unit/v06-rng.test.ts` verifica isso no código: os módulos de resolução não contêm `Math.random` nem `rng.*(`.

## Contexto (permitido) — mantido

| Onde | Uso | Por que é permitido |
|---|---|---|
| `CommandGenerator` (`draftActions`, `draftPenetration`, `draftKind`) | Escolha entre passe, condução e drible, comprimento de corridas, alvo de cruzamento | Gera a situação (o que a jogada pede); o resultado sai da execução |
| `PassTargetSelector` | Ruído na escolha do receptor da CPU | Tática plausível da CPU |
| `MatchDirector` cadência `rng.range(cpm)` | Espaço entre notas | Ritmo da geração |
| `PhrasePlanner`, `PlaybookDirector` | Frases, variações e rajadas | Geração de frases |
| `SpecialSystem.notesToSpecial` `rng.int` | Quantas notas até a próxima nota especial | Geração |
| `cup/Cup.ts` sorteio dos grupos | Embaralhamento dos grupos | Sorteio de competição (contexto) |
| `cup/sim.ts` Poisson de jogos CPU × CPU | Placar de partidas que o jogador não joga | Simulação de partidas alheias, não resultado de comando |
| `cup/table.ts` `lotOf` | Desempate final da tabela, depois de todos os critérios | Regra de competição, exceção documentada |
| `CrowdAudio` `Math.random` (boot / boot_b) e `Synth` deslocamento do ruído | Variação de som | Áudio isolado: usa `Math.random`, nunca o gerador da partida |

## Variação determinística: `PlayVariation`

`src/match/PlayVariation.ts` dá um número entre 0 e 1 calculado a partir do tempo de jogo, da posição da bola e de uma chave fixa por uso. Ele **não depende da semente**: a mesma situação gera a mesma variação, e só decide a forma (o ponto exato, o ângulo dentro de um lado), nunca o resultado.

## Testes

`tests/unit/v06-rng.test.ts` (7 testes):

1. Linha do chute (velocidade, contato, resultado) idêntica com 4 sementes diferentes, para os 6 resultados possíveis.
2. Bola dividida vai para o mesmo lado com qualquer semente.
3. DEFESA MONSTRA: manter ou não, encaixar ou espalmar, igual com qualquer semente (3 níveis × 3 posições).
4. PRESSÃO TOTAL: desarme, dividida ou nada segue o alcance contra a distância (4 distâncias) e é igual com qualquer semente.
5. Coerência: uma execução melhor nunca termina pior na mesma chance.
6. Mesma semente e mesmas entradas reproduzem a partida; outra semente gera outras situações.
7. Inventário: módulos de resolução sem sorteio; `SpecialSystem` só com os dois `rng.int` de geração; áudio sem o gerador da partida.

Mais `tests/unit/cup.test.ts` (duelo: desempate por precisão nos dois sentidos, empate exato continua, turno da CPU reproduzível, calibração de 0,03 em 4.000 turnos, perfil mais forte com mais precisão, duelos simulados terminam) e `tests/unit/arcade-rush.test.ts` (DEFESA MONSTRA mantém fora exatamente quando a qualidade fica abaixo do limite).
