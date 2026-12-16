# Perfect 90 — Relatório comparativo 0.6.0 → 0.7.0

Todos os números saem de execuções reais neste ambiente, sempre com o mesmo método, as mesmas sementes e a mesma duração nas duas versões. A 0.6.0 foi medida a partir de uma cópia intacta do código dela, com o mesmo script de medição. Dados brutos em `docs/audit/`.

## Ambiente e limites
- Linux, Node 22, Google Chrome headless com WebGL por software (SwiftShader), **sem GPU**. Os FPS servem para comparar versões, não para prever um aparelho.
- Celular emulado: 390×844, toque, DPR 3, CPU 4× mais lenta. Desktop: 1280×720.
- **Bloqueado pelo ambiente:** `npx playwright install chromium` falhou porque a rede desta sessão não permite os servidores de download do Playwright (cdn.playwright.dev e playwright.download.prss.microsoft.com, HTTP 403 no proxy). Os testes de navegador rodaram no Google Chrome instalado (`PW_CHROMIUM_PATH=/usr/bin/google-chrome`).
- **Não executado:** aparelhos físicos (Android/iOS), Safari, Firefox, GPU real, teste com pessoas. Nada neste relatório vale para esses casos.
- **Áudio:** o AudioContext roda (estado "running"), mas não há alto-falante. A sincronia foi medida pelos relógios. A qualidade musical **não foi validada**.

## Erro encontrado no próprio harness da 0.6.0
O script de auditoria da 0.5/0.6 não ativava o Reverse Highway. As partidas "Reverse" do relatório anterior eram do Groove, então os números de Reverse publicados na 0.6.0 estavam errados. Corrigi o script e acrescentei uma errata ao relatório antigo. Todas as comparações abaixo usam o script corrigido nas duas versões.

## Testes executados (0.7.0)

| Comando | Resultado |
|---|---|
| `npm ci` | ok |
| `npm run typecheck` | ok |
| `npm run test` | 131 passaram, 2 pulados (relatórios longos, rodam com variável de ambiente) |
| `npm run sim` | 31 passaram, 2 pulados |
| `npm run sim:audit` | 130/130 partidas terminadas (0.6.0: 130/130) |
| `npm run build` | ok |
| `npm run test:e2e` | 15/15 na rodada final; histórico de duas falhas intermitentes em `docs/TESTING.md` |
| `npm run perf` | 2 rodadas por versão, alternadas |
| `npm run sync` (novo) | 1 rodada por versão |

Testes novos:
- **Unitários** (`tests/unit/phrases.test.ts`, 13 testes):
  - todo o catálogo de frases tem contexto, pré-condição, etapas, efeito e prazo;
  - passe com preparo, execução e recepção, e sem preparo sem a bola ou com marcador em cima;
  - o preparo atrasa a ação no máximo 1,5 passo, e não entra se não couber;
  - chute preparado, sem preparo no chute de primeira;
  - arrancada com finta na outra mão dentro do hold;
  - frases curtas no Fácil;
  - aproximação defensiva antes do desarme, nunca antes de a nota poder aparecer;
  - hold com toque em outra coluna sem quebrar o hold;
  - efeitos do preparo no passe e no chute;
  - cancelamento silencioso quando a posse muda (sem erro, sem sequência de erros, sem perder o combo).
- **Navegador:**
  - o teste de multitouch real (dois dedos via protocolo do Chrome) agora roda nas duas orientações;
  - teste novo: perder o foco e girar a tela no meio de um hold encerram o hold sem penalidade, e as frases continuam depois da rotação.
- **Medição:**
  - densidade por tipo de nota, ações efetivas, perdas de posse;
  - saltos da bola separando bola parada de bola rolando;
  - salvamentos artificiais na linha;
  - distância do goleiro à posição ideal;
  - orientação como dimensão da amostra (+30 partidas na horizontal).

## Densidade (notas por minuto de bola rolando)
Métrica documentada (`tests/simulation/density.test.ts`): notas individuais criadas (um acorde conta 2), agente perfeito, 2 sementes de 4 min.

| | Fácil | Normal | Difícil |
|---|---|---|---|
| 0.6.0 | 44 | 75 | 123 |
| 0.7.0 | 59 | 83 | 147 |
| Meta | 50–70 ✓ | 90–120 **✗** | 130–180 ✓ |

**Normal fica abaixo da meta (83).** As chances das frases já estão no máximo. Passar disso exigiria acelerar o relógio da partida ou criar notas sem função no lance, e o pedido proíbe as duas coisas. O limite vem do ritmo do futebol: cerca de 40 ações principais por minuto, por causa do tempo de viagem dos passes e das corridas.

Medição da auditoria (notas julgadas, um acorde conta 1), agentes perfeito e bom, Reverse:

| Reverse | Fácil | Normal | Difícil |
|---|---|---|---|
| Vertical 0.6.0 | 40,5 | 64,3 | 96,2 |
| Vertical 0.7.0 | 49,7 | 69,7 | 109,6 |
| Horizontal 0.6.0 (só taps) | 35,6 | 41,0 | 49,8 |
| Horizontal 0.7.0 | 49,3 | 69,4 | 102,1 |

Por minuto, Reverse vertical, todos os agentes:

| | 0.6.0 | 0.7.0 |
|---|---|---|
| Notas | 60,2 | 64,8 |
| Holds | 3,1 | 3,2 |
| Acordes | 1,2 | 1,5 |
| Etapas de frase | 21,3 | 26,5 |
| Ações efetivas (planos executados) | 39,4 | 38,7 |

A densidade sobe pelas etapas das frases, cada uma com efeito no lance, e não por mais ações aceleradas.

## Frases rítmicas
- **Catálogo explícito** (`src/rhythm/phrases/PhraseCatalog.ts`): 11 frases, cada uma com contexto, ação, etapas (preparo, execução, recepção, toque, finta, aproximação), pré-condição, efeito, prazo e a mesma política de cancelamento.
- **Planejador:** constrói a frase só quando o lance permite. O preparo pode atrasar a ação em até 1,5 passo, porque o toque de preparo leva tempo.
- **Revalidação a cada quadro:** antes de cada etapa, o jogo confere a posse, o receptor e o portador. Se o momento passou, a etapa e o resto da frase saem em silêncio. Um teste unitário confere isso: troca a posse no meio de uma frase e verifica que as etapas saem como canceladas, sem mexer na sequência de erros nem no combo.
- **Efeitos:**
  - passe: preparo errado deixa até um passe PERFEITO impreciso; preparo PERFEITO segura um passe BOM no alvo;
  - recepção boa deixa o receptor pronto na hora; recepção ruim custa tempo e deixa o marcador chegar;
  - chute: preparo PERFEITO dá ×1,15 na chance de gol, preparo errado dá ×0,6;
  - arrancada: o atleta acelera de forma contínua enquanto a coluna fica pressionada (até +30% em 0,5 s). Soltar antes encurta a corrida e volta ao trote, sem travar o jogador;
  - finta errada com o marcador em cima pode custar a bola (20% × escala de penalidade da dificuldade).
- **Hold + toque na outra mão:** CONDUÇÃO pressionada com a mão esquerda, DRIBLE com a direita durante a arrancada.

## Física e goleiro (130 partidas)

| | 0.6.0 | 0.7.0 |
|---|---|---|
| Partidas sem terminar / NaN / bola fora em jogo | 0 / 0 / 0 | 0 / 0 / 0 |
| Saltos da bola > 1,2 m num passo de 1/60 s, bola rolando | **3.579** | **6** |
| Maior salto com bola rolando | 3,72 m | 1,58 m |
| Salvamentos artificiais na linha | 89 | 26 |
| Goleiro fora da área sem a bola por perto (amostras) | 1.293 | 0 |
| Distância média do goleiro à posição ideal | 1,79 m | 1,49 m |
| Dono da bola a mais de 2,2 m dela, bola rolando (amostras) | 11 | 20 |
| Sucessos sem efeito visível por partida | 1,08 (1,4%) | 1,13 (1,5%) |
| Maior passo de um atleta | 0,236 m | 0,232 m |

Causas encontradas e corrigidas:
- **A bola saltava de um lado para o outro do pé** quando o portador virava; a pegada do goleiro também a teletransportava até 3,6 m. Agora a bola se move até o pé ou a mão a no máximo 9 m/s além da corrida do atleta. Fora de bola rolando, continua sendo posicionada direto.
- **Defesas e bloqueios fisicamente impossíveis:** o chute "defendido" era mirado no meio do gol com o goleiro fora dele, e o bloqueio era decidido com o defensor longe demais. Agora a defesa é mirada ao alcance do goleiro. Se nem goleiro nem defensor chegam a tempo, o chute vira chute para fora, fisicamente coerente. A pegada além do alcance normal vira espalmada.
- **Goleiro fora de posição:**
  - o planejador o mandava correr até o chutador;
  - com a bola, ele saía conduzindo como jogador de linha;
  - voltava devagar depois de sair.

  Agora ele defende do gol, distribui da área e volta em velocidade máxima.
- **Dono longe da bola (11 → 20):** são quadros isolados logo depois de um jogador ganhar a bola a cerca de 2,2 m. A bola desliza até ele em 1–2 quadros, sem salto. Antes, as bolas paradas também entravam nessa conta; agora o script separa bola parada (legítima) de bola rolando.
- **Saltos restantes:** os 6 saltos e os 26 salvamentos na linha que sobraram são raros (cerca de 1 a cada 5 partidas) e estão listados nas pendências.

## IA adversária e equilíbrio
Mudanças táticas (`TeamAI`, `aggressionFor`, `shotPressure`, `decideCpuPass`):
- **Cobertura:** com o portador a menos de 32 m do gol, um defensor fica entre ele e o centro do gol.
- **Linhas de passe:** os defensores que não pressionam se inclinam para a linha do atacante mais próximo.
- **Transições:** quem ganha a bola empurra os homens de frente para o espaço por 3,5 s; o outro time recua.
- **Vantagem acumulada removida:** na 0.6.0, a ousadia do adversário caía com o momentum do usuário. Contra um jogador perfeito, ele só tocava a bola para o lado e nunca passava do meio-campo (a 50 m ou mais do gol do usuário em todas as posses medidas). Agora o adversário tem um piso de ousadia e mais ímpeto nas transições, e a ousadia do usuário tem teto.
- **Ritmo ≠ vantagem tática:**
  - um chute perfeito vale menos com defensor colado (×0,7 cada, até 2), corpos na linha do chute (×0,6 cada, até 2) e goleiro posicionado (×0,85);
  - a garantia de 40–62% em três PERFEITOS só vale com espaço;
  - uma MARCAÇÃO perfeita é o melhor que o defensor consegue de onde está: colado ele rouba, longe só apressa o passe. Mesma regra para PRESSÃO e DISPUTA.

Gols por partida de 3 min (pró × contra), 130 partidas:

| Agente | 0.6.0 | 0.7.0 |
|---|---|---|
| Perfeito | 4,76 × 0 | 3,81 × 0 |
| Bom | 2,18 × 0,03 | 1,46 × 0 |
| Intermediário | 0,91 × 0,44 | 0,69 × 0,63 |
| Aleatório | 0 × 6,07 | 0 × 6,07 |
| Ausente | 0 × 8,83 | 0 × 9,00 |
| Spam | 0 × 6,83 | 0 × 7,42 |

Contra o agente perfeito (sonda de 4 partidas de Normal, mesmas sementes), o adversário passou a completar passes limpos (14 de 117; antes 0 de 88). Também mantém a bola por mais notas defensivas antes de perdê-la. **Meta parcialmente atingida:** contra defesa perfeita, o adversário ainda não chega à zona de chute. Desarmes e carrinhos perfeitos continuam vencendo, como o pedido manda preservar. A pressão aparece contra o agente bom (chutes contra: 0,2 → 0,3 por partida) e no ataque do usuário, que marca menos.

Cada célula por modo e agente tem 3 a 18 partidas, então as diferenças entre modos são ruidosas. Exemplo: o bom marca 1,89 na vertical e 0,78 na horizontal com a mesma lógica e sementes diferentes.

Dois testes de equilíbrio antigos foram ajustados para essa intenção, e documentados:
- o perfeito marca ≥ 2 gols por partida (era ≥ 3), sempre vence e não sofre gols;
- a média do bom é ≥ 1,2 (era ≥ 1,5), e ele nunca perde.

Também foi corrigida a semântica do teste "N−1 erros não bastam": o agente agora comete exatamente N−1 erros (antes falhava também a defesa crítica, o que somava um erro).

## Game feel e arte
- **Feedback por resultado** (partículas de pixel de um pool fixo, sem alocar por quadro), igual nas duas orientações:
  - PERFEITO: explosão de partículas e anel branco;
  - ÓTIMO e BOM: explosões menores;
  - RUIM: fumaça cinza que cai;
  - ERRO: X vermelho e o alvo tremendo;
  - hold completo: faíscas subindo pela cauda;
  - hold solto: fumaça apagada;
  - acorde: faixa de luz entre os alvos.
- **Destaques no campo:** gol, defesa, linha quebrada e desarme ganham flashes curtos onde acontecem, sem mover a zona de acerto. No gol do usuário, confete sobre a arquibancada. A torcida pula no gol e se levanta nas grandes chances. Tudo respeita "reduzir efeitos".
- **Animação:**
  - o ciclo de corrida segue a distância percorrida (2,6 m por ciclo), então os pés não deslizam quando o atleta acelera ou freia;
  - o chutador ou passador assume a pose de preparação nos últimos 160 ms antes da nota.
- **Assets aprovados não foram redesenhados.**
- **Degradê vertical intocado:** o bloco de código é idêntico ao da 0.6.0 (cor, opacidades 0 → 78% → 97%, extensão, posição, camada 3). No mesmo instante do pontapé inicial, 98,95% dos pixels da faixa do degradê ficam a até 2 níveis da 0.6.0. O perfil de cor na borda da tela, fora das colunas, é idêntico linha a linha. Comparativo em `docs/screenshots/v0.7/{before-0.6.0,after-0.7.0}/kickoff-gradient.png`.

## Paridade horizontal
- A pista horizontal deixou de converter holds e acordes em taps. O diretor usa as mesmas frases nas duas orientações; só mudam layout e projeção.
- **Hold:** cauda neon que esvazia enquanto a coluna fica pressionada; a cabeça fica acesa na zona.
- **Acorde:** duas gemas empilhadas no mesmo instante.
- **Receptor:** acende na cor da coluna pressionada. As partículas são as mesmas da vertical.
- O combo da horizontal foi para a direita da barra de momentum, porque a palavra do resultado cobria o "COMBO".
- **Verificado no navegador:** multitouch real com acorde e hold mantido ou solto cedo na horizontal; perda de foco e rotação no meio do hold sem penalidade.

## Desempenho (mesmo script, 40 s de partida com robô, duas rodadas alternadas)

| | 0.6.0 (r1 / r2) | 0.7.0 (r1 / r2) |
|---|---|---|
| Celular: FPS médio | 52,6 / 47,9 | 52,2 / 50,4 |
| Celular: quadro p50 / p95 / p99 | 16,7 / 33,4 / 50 ms | 16,7 / 33,4 / 50 ms |
| Celular: quadros > 50 ms | 6 / 14 | 10 / 10 |
| Celular: memória JS no fim | 14,4 / 16,4 MB | 14,8 / 18,6 MB |
| Celular: toque → quadro | 12,8 / 12,3 ms | 15,9 / 10,1 ms |
| Desktop: FPS médio | 60 / 59,7 | 60 / 60 |
| Desktop: memória JS no fim | 11,7 / 12,6 MB | 16,3 / 18,0 MB |
| Erros no console | 0 | 0 |

Não há regressão de FPS. A memória no desktop sobe 4–6 MB (pools de partículas, registros de frase, mais notas). Os números do celular neste ambiente são maiores que os 41 FPS do relatório da 0.6.0 porque a carga da máquina varia entre sessões; por isso as duas versões foram medidas lado a lado, agora.

Também foram tiradas do caminho de cada quadro duas triangulações de polígono:
- alvos redondos e caudas de hold passam a ser desenhados com triângulos diretos;
- a barra de momentum só redesenha quando muda.

## Sincronia áudio / input / render (`npm run sync`, 45 s, vertical)

| | 0.6.0 | 0.7.0 |
|---|---|---|
| Deriva relógio da partida × AudioContext | −0,4 ms | +2,7 ms |
| Jitter (p95) | 4,9 ms | 5,1 ms |
| Eventos de música agendados atrasados | 0 de 1.106 | 0 de 1.168 |
| Nota na tela × instante ideal (média / p95) | 8,1 / 17,0 ms | 8,6 / 16,7 ms |
| Toques reais (CDP) no quadro de chegada | 12 PERFEITO, erro médio 14,7 ms | 17 PERFEITO, erro médio 12,1 ms |

O erro médio de cerca de meio quadro é a quantização de 60 Hz mais o envio do toque depois de o script detectar a chegada.

## Pendências
- **Teste de multitouch intermitente:** falhou 2 vezes em cerca de 13 execuções completas ou repetidas, por espera esgotada. Não se reproduziu depois; o diagnóstico agora sai automático (`docs/TESTING.md`).
- **Densidade do Normal:** 83 notas por minuto, contra a meta de 90–120.
- **Defesa perfeita:** contra ela, o adversário mantém a bola mais tempo mas ainda não chega à zona de chute.
- **Restos raros de física:**
  - 26 salvamentos na linha em 130 partidas, com mergulho do goleiro;
  - 6 saltos de bola entre 1,2 e 1,6 m;
  - 20 amostras de bola deslizando até o novo dono.
- **Robô perfeito:** marca 3,8 gols em 3 min (4,8 na 0.6.0).
- **Etapas de frase:** usam a mesma gema da nota principal, diferenciadas pelo rótulo (AJEITA, DOMÍNIO) e pela linha que liga as notas. Ainda não há um formato próprio.
- **Arte:** os sprites dos atletas não foram redesenhados (são assets aprovados); o fundo dos menus continua o estádio da 0.4.
- **Limites do ambiente** listados no início.

## Como rodar localmente
```
npm ci
npx playwright install chromium          # ou PW_CHROMIUM_PATH=/caminho/do/chrome
npm run typecheck
npm run test
npm run sim
AUDIT_LABEL=minha-rodada npm run sim:audit
npm run build
npm run test:e2e
npm run preview                          # em outro terminal:
npm run perf -- http://localhost:4173 minha-rodada
npm run sync -- http://localhost:4173 minha-rodada
```
Para medir a 0.6.0 do mesmo jeito, sirva a build dela e rode `perf`/`sync` com a URL. Para a auditoria da 0.6.0, use o mesmo `tests/simulation/audit.ts` com `AUDIT_LEGACY_LANDSCAPE=1`, que reproduz a horizontal da 0.6.0, só com taps.
