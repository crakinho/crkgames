# Game Design — Perfect 90

## Fantasia
Comandar a sintonia de uma seleção. A partida acontece sozinha; a qualidade das ações coletivas depende do seu timing.

## Tactical Groove (0.4, padrão)
**Pebolim na organização, futebol na aparência.** Cada time tem três linhas invisíveis (defesa, meio, ataque) com âncora longitudinal, centro lateral, largura e velocidade limitada. A posição de referência de cada atleta vem da âncora e do seu slot; ele corre até lá com aceleração física, com uma pequena oscilação individual para ninguém andar em sincronia robótica.
- **Deslocamento coletivo:** linhas deslizam para o lado da bola (mais quando defendem) e sobem/descem com a posse; distância entre linhas entre 8 e 20 m. Atacantes nunca passam da última linha adversária. Perto da própria área a defesa se fecha no centro.
- **Exceções:** portador, receptor, marcador, pressão (1–2 atletas), disputa, carrinho e ultrapassagem pelo lado (a cada ~6,5 s um ala do meio passa à frente). Depois, o atleta volta gradualmente ao slot.
- **Defesa quebrada:** com integridade baixa, as linhas do jogador ficam mais espaçadas e mais largas e recompõem devagar — corredores reais para o adversário.
- **Setores:** saída (0–22%), meio próprio (22–50%), meio adversário (50–70%), linha ofensiva (70–84%), área (84–100%), relativos à direção de ataque. Um passe **rompe linha** só quando a recepção acontece depois dela.
- **Chance da defesa quebrada:** ao atingir o limiar, o adversário lança para quem já está à frente (até 42 m) ou arranca pelo espaço, e só finaliza em distância plausível, sempre com nota de defesa crítica. O estado espacial pode antecipar ou atrasar o desfecho; o gol nunca é marcado por contador.
- **Frases:** depois de uma finalização há ~1,1 s sem novas notas; depois de troca de posse, ~0,45 s; depois de romper linha, as duas ações seguintes vêm mais rápidas. As notas caem na grade musical (ver `docs/AUDIO_GUIDE.md`).
- **Antecipação no campo:** só para a próxima nota — ícone da ação sobre o atleta e anel no receptor (ataque) ou no adversário alvo (defesa), na cor da coluna.

## Comandos: oito ações em quatro botões
Posição, tecla e cor de cada coluna nunca mudam. O sentido muda com o contexto, e ícone + nome trocam juntos (de uma vez) no botão e no receptor da pista.

| Coluna | Tecla | Cor | Ataque | Defesa / Disputa | Defesa crítica |
|---|---|---|---|---|---|
| 1 | A | verde | PASSE | MARCAÇÃO | MARCAÇÃO |
| 2 | S | amarelo | CONDUÇÃO | PRESSÃO | PRESSÃO |
| 3 | D | vermelho | CHUTE | CARRINHO | CARRINHO |
| 4 | F | azul | DRIBLE | DISPUTA | DEFESA (goleiro) |

- **Marcação**: fecha a linha de passe / acompanha o receptor. Perfeita pode interceptar.
- **Pressão**: encurta no portador. Perfeita força passe ruim, bola solta ou recuo.
- **Carrinho**: corta passe na linha ou bloqueia chute. Alto risco: erro pode virar falta.
- **Disputa**: dividida de ombro (bola solta ou portador colado). Perfeita sempre ganha.
- **Defesa**: o goleiro contra a finalização perigosa (ver Defesa crítica).

## Contrato da nota
Cada nota carrega `id`, `action`, `lane`, `context`, momento ideal, escala da janela, `actorId`, `targetId`, plano e consequência. A coluna vem da ação (`ACTION_LANE`). Uma nota comprometida nunca muda de sentido: se a jogada muda, ela é **cancelada sem penalidade** (some suavemente; não conta como erro, não mexe em sequência nem momentum).

## Contextos
| Contexto | Entra quando | Rótulo no HUD |
|---|---|---|
| ATTACK | seu time tem a posse efetiva (dono ou passe protegido para ele) | ATAQUE / CONTRA-ATAQUE (3 ações após recuperar) |
| DEFENSE | o adversário tem a posse efetiva | DEFESA |
| CONTESTED | bola solta disputada (nota DISPUTA) | DISPUTA |
| SET_PIECE | saída, laterais, escanteios, tiros de meta, faltas, comemoração | BOLA PARADA |
| CRITICAL_SAVE | a próxima nota é a defesa do goleiro (ou pênalti contra) | DEFESA CRÍTICA |

Fluxo: ação do adversário planejada → `chooseDefense` escolhe defensor e ação pela situação espacial → nota defensiva → avaliação → consequência no campo (`decideCpuPass`, `executeCpuCarry`, `executeCpuDribble`, `decideCpuShot`) → eventos (`DEFENSIVE_ACTION`, `POSSESSION_CHANGED`, `CONTEXT_CHANGED`, `DANGER`, `CRITICAL_SAVE`).

## Cadeia de erros
- **ErrorStreak**: erros seguidos (ERRO, botão errado, FALHOU). PERFEITO/ÓTIMO zeram; BOM reduz 1; cancelamentos e troca de posse não mexem.
- **Multiplicador de penalidade**: `min(1 + 0,5 × (n − 1), 3)` sobre perdas de momentum.
- **DefensiveIntegrity (0–100)**: cai a cada erro defensivo, sobe com acertos e com o tempo de posse; integridade baixa atrasa a recomposição dos seus defensores e abre espaço para os atacantes.
- **ThreatLevel (0–100)**: perigo imediato perto do seu gol (posição da bola, defensores atrás da linha da bola, integridade, sequência). Independe do momentum; acima de 70 a câmera enquadra o gol.

| Limiar | Fácil | Normal | Difícil |
|---|---|---|---|
| Erros ofensivos para perder a bola | 3 | 2 | 2 (FALHOU perde na hora) |
| Erros defensivos para chance clara | 5 | 3 | 2 |
| Erros defensivos para gol provável | 6 | 4 | 3 |

Ao atingir o limiar de chance, as notas defensivas ainda não travadas são retiradas e o adversário ataca direto: lançamento para quem está à frente (sem nota: a linha já foi quebrada), arrancada e finalização — sempre com nota de **DEFESA CRÍTICA**.

## Defesa crítica
| Avaliação | Resultado |
|---|---|
| PERFEITO | defesa segura, perigo encerrado |
| ÓTIMO | defesa com rebote ou espalmada para escanteio |
| BOM | defesa difícil, bola disputável (20% de gol; 65% se a sequência já está no limiar de gol) |
| ERRO / botão errado | gol provável (75%) |
| FALHOU | gol |

A bola sempre cruza a linha fisicamente; não há defesas críticas repetidas sem fim (intervalo mínimo entre finalizações). Pênalti contra usa o mesmo contrato.

## Ritmo e intensidade
Fases: construção (1,0×), contra-ataque (0,78× o intervalo), pressão (0,92×), disputa (0,85×), chance (1,05×). Telemetria registra intervalos entre notas, distribuição de ações, durações de posse, chances e defesas críticas (painel debug).

## Entrada e timing
Relógio monotônico; cada toque leva o timestamp nativo; feedback visual e sonoro imediato no toque (antes da avaliação); avaliação única por nota; acordes contam como um único botão errado (sem punição dupla); as faixas desenhadas nos receptores correspondem às janelas reais.

## Orientações
- **Vertical (principal):** placar + momentum 10%, campo 55% (viewport própria, a pista nunca cobre o jogo), pista opaca em perspectiva 25%, botões 10%. As notas descem por 4 colunas alinhadas aos botões e chegam aos receptores, que mostram a janela PERFEITO (contorno) dentro da janela aceitável.
- **Horizontal:** câmera lateral; as notas correm da direita para a esquerda numa faixa acima dos botões.
- Girar o aparelho troca o modo na hora: a partida pausa, a tela é remontada e a retomada tem contagem.

## Antecipação
A posição de cada nota vem só de `(momento ideal − agora) / antecipação`. Na pista vertical esse valor passa por uma curva de perspectiva (lenta no fundo, rápida perto da linha), mas o momento ideal e as janelas são os mesmos. Avaliações:

| Avaliação | Normal |
|---|---|
| PERFEITO | ±120 ms |
| ÓTIMO | ±185 ms |
| BOM | ±250 ms |
| ERRO | toque fora da janela (até ±400 ms) ou botão errado |
| FALHOU | nota sem toque |

Proteções: cada nota é avaliada uma única vez; vários botões pressionados juntos (≤50 ms) contam como botão errado; toques sem nota próxima são "toques soltos" (−1 de momentum; acima de 4 por segundo viram spam: −3 e quebram o combo).

## MatchDirector (geração contextual)
O diretor lê posse, posição da bola e dos atletas, distância ao gol, linhas de passe e eventos ativos, e planeja a próxima ação de quem tem a bola **prevendo onde a jogada estará** quando o comando vencer (encadeia até 3 ações: passe → domínio do receptor → próxima ação).

- Com a bola: passes (alvo pontuado por progressão, espaço livre e linha limpa), conduções quando há espaço, cruzamento pelos lados no terço final seguido de finalização de primeira, chute só com chance razoável (distância ≤ 26 m e ângulo mínimo).
- Sem a bola: toda ação do adversário recebe uma resposta defensiva (marcação, pressão, carrinho, disputa ou defesa do goleiro) — a defesa nunca fica parada.
- Revalidação: se a jogada muda (perda de bola, bola fora, falta, gol) as notas restantes desaparecem suavemente **sem penalidade**; o próximo plano sempre começa com a antecipação completa.

## Consequências no campo
- Passe perfeito/ótimo: bola percorre a trajetória até o receptor, que corre para o ponto de encontro. Bom: passe impreciso e domínio lento. Erro/Falhou: passe fraco (bola dividida), para fora (lateral do adversário) ou interceptado.
- Condução perfeita: o marcador cai e pode cometer falta; ótima: avanço; boa: avanço curto; erro: dividida; falhou: desarme do adversário.
- Drible perfeito: finta e o marcador fica para trás. Ações defensivas: ver Comandos e Defesa crítica.
- A trajetória da bola é planejada para produzir fisicamente o resultado (defesa, trave, bloqueio, gol, para fora) — não há sorte escondida depois do chute.

## Combo, momentum e posse
- **Combo**: perfeito e ótimo somam; bom mantém; erros quebram. Sequência de perfeitos registrada à parte.
- **Momentum** (0–100, barra compartilhada): perfeito +6, ótimo +4, bom +1, erro −8, falhou −12, botão errado −8; a cada 5 perfeitos seguidos +3. O combo aumenta ganhos (+10% a cada 10, até +50%) e a dificuldade aumenta perdas. Momentum alto deixa o time mais ousado; baixo deixa o adversário mais agressivo e eficiente.
- **Posse** é outra coisa: quem controla a bola.

## Gols
- Gol do jogador: com posse, chance clara (≤ 20 m, central, ângulo bom), momentum ≥ 80 e CHUTE PERFEITO = gol garantido. Em outras situações o resultado depende de distância, ângulo, qualidade e momentum: defesa, rebote para escanteio, trave, bloqueio, para fora.
- Gol adversário: só acontece pela jogada construída — o adversário precisa avançar e finalizar; cada etapa tem uma nota defensiva.
- Após o gol: placar, comemoração, reposicionamento, saída de bola de quem sofreu, momentum volta a 50, notas pendentes limpas.

## Eventos
Lateral, escanteio, tiro de meta, falta, pênalti e saída de bola têm causa, local, equipe beneficiada, preparação (relógio parado e comandos suspensos), comando específico de reinício e volta ao jogo. Faltas só ocorrem em disputas reais e têm intervalo mínimo; pênalti só por falta dentro da área. Pênalti: enquadramento próprio e janela 20% mais estreita (CHUTE para cobrar, DEFESA para defender).

## Dificuldades
| | Fácil | Normal | Difícil |
|---|---|---|---|
| Antecipação | 2,0 s | 1,4 s | 0,9 s |
| Perfeito | ±180 ms | ±120 ms | ±80 ms |
| Janela máxima | ±350 ms | ±250 ms | ±160 ms |
| Comandos/min (com bola rolando) | 35–45 | 50–65 | 70–90 |
| Escala de penalidade | 0,7 | 1,0 | 1,3 |

A dificuldade nunca altera o resultado de um comando bem executado.

## Partida
Durações reais de 2, 3 ou 5 minutos; o relógio mostra 90' proporcionalmente ao tempo de bola rolando.
