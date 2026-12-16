# Perfect 90 — 0.11.0 "Team Identity", Parte 1

Escopo combinado: duas partes.

- **Parte 1 (este relatório):**
  - baseline;
  - oito seleções com dados, escudos, uniformes e elencos;
  - tela de seleção;
  - integração rítmica por seleção;
  - Treino por seleção;
  - replay com perfis.
- **Parte 2:**
  - nova regra da defesa (perfeito sem invulnerabilidade);
  - balanceamento e ajuste dos pesos;
  - matriz de 1.512 partidas;
  - regressão completa;
  - desempenho;
  - relatório final.

Todos os números foram medidos neste ambiente. Os dados brutos estão em `docs/audit/`.

## 1. Baseline (0.10)

- Cópia da 0.10 guardada antes de qualquer mudança.
- `npx vitest run` na cópia: **245 aprovados, 7 pulados**, igual ao relatório da 0.10.
- O Playwright da 0.10 (23/23) não foi refeito sobre a cópia. A suíte completa roda sobre a Parte 1 (seção 7).

## 2. Oito seleções

| Seleção | Sigla | Escolas (principal + segunda) | Motivo | Especial | Estilo da CPU (vertical / pressão / chute longo) |
|---|---|---|---|---|---|
| Brasil | BRA | TRICK + GROOVE | ginga | super-run | +0,02 / +2 m / +1 m |
| Argentina | ARG | PRECISION + RUSH | tabela | vision-pass | 0 / +5 m / 0 |
| Alemanha | ALE | POWER + BALANCE | canhao | power-shot | +0,04 / 0 / +3 m |
| Itália | ITA | WALL + PRECISION | muralha | monster-save | +0,12 / −10 m / 0 |
| Espanha | ESP | FLOW + PRECISION | triangulo | vision-pass | −0,08 / +8 m / 0 |
| França | FRA | POWER + RUSH | contra | super-run | +0,15 / 0 / +2 m |
| Japão | JPN | RUSH + FLOW | corredor | total-press | +0,05 / +10 m / 0 |
| Holanda | HOL | BALANCE + TRICK | inversao | cross | +0,03 / +4 m / +1 m |

- **Combinações:** oito pares de escolas diferentes e oito motivos diferentes (todos famílias que já existem).
- **Especiais:** os seis existentes, sem nenhum novo:
  - Brasil e França dividem o super-run;
  - Argentina e Espanha dividem o vision-pass;
  - a diferença está no motivo e no preparo (seção 4).
- **Migração:**
  - Brasil: era FLOW + RUSH com motivo saida; agora TRICK + GROOVE com ginga.
  - Argentina: era PRECISION + POWER; agora PRECISION + RUSH.
  - O campo `attributes`, que a simulação nunca lia, saiu dos dois arquivos.
- **Esquema:** versão 2 (`TEAM_SCHEMA_VERSION`). Campos novos:
  - `description` (uma linha);
  - `style` (inclinação tática quando a CPU joga com o time, somada à tática da dificuldade);
  - `alt` (uniforme reserva).
- **Elencos:** 11 atletas fictícios por seleção.
  - Mesmas funções da formação (GK, RB, CB, CB, LB, DM, CM, AM, ST, RW, LW).
  - Apelidos autorais com sabor da língua de cada país, até 12 letras, sem repetir entre seleções.
  - Variedade de corpo, cabelo e tom de pele.
- **Escudos:** seis novos em pixel art, no mesmo quadro de 17×20 e contorno dos dois originais. Só as cores nacionais; nenhum emblema oficial:
  - Alemanha: faixas e losango;
  - Itália: medalhão azul, estrela e faixa tricolor;
  - Espanha: diagonal vermelha e amarela com bola;
  - França: hexágono marinho com faixa tricolor e estrela;
  - Japão: sol vermelho em escudo marinho;
  - Holanda: laranja com cata-vento.
- **Uniformes:**
  - normal (clássico, tons suaves) e arcade (saturado), mais goleiro e reserva para cada seleção;
  - inspirados nas cores nacionais, com desenho próprio.

### 2.1 Contraste de uniformes

- **Como se mede:** diferença de cor perceptível, CIE ΔE76 em Lab.
- **Limites:**
  - camisas: ΔE ≥ 55 no arcade, ≥ 18 no clássico (que é suave por direção de arte);
  - goleiros contra as camisas: ΔE ≥ 40 no arcade.
- **Regra:** quando as camisas se confundem, o visitante veste a reserva. Se ainda assim houver confusão, troca o mandante.
- **Resultado:** 14 dos 56 confrontos usam reserva, por exemplo Itália × França, Japão × Itália, Espanha × Holanda e Brasil × Holanda.
- **Teste:** `tests/unit/teams.test.ts` confere os 56 confrontos: camisas, os dois goleiros contra o adversário e cada goleiro contra o próprio time.
- **Ajustes que ele forçou:**
  - os goleiros de Brasil, Argentina, Espanha e Holanda mudaram de cor (o do Brasil era vermelho e sumia contra a Espanha);
  - a reserva da Alemanha virou grafite (a verde se confundia com o goleiro da Argentina).
- **Na partida:** a troca é só visual. O ID do time, o perfil e o replay não mudam (teste).

## 3. Tela de seleção

- **Cada cartão mostra:**
  - escudo, nome e as duas escolas;
  - uma linha de estilo;
  - o atleta e o goleiro com o uniforme que vão usar nesse confronto (com "RESERVA" quando for o caso);
  - sete traços em barrinhas: FINTAS, PASSES, ACORDES, HOLDS, SÍNCOPE, VELOCIDADE e MARCAÇÃO.
- **De onde vêm os traços:** do que o time joga. É a média do traço nas frases, pesada pela frequência com que o estilo da seleção as escolhe. Nenhuma nota inventada.
  - 3 barrinhas = média do catálogo;
  - cada barrinha a mais ou a menos = ±10%.
- **Controles:** setas por toque, teclado e controle (navegação por foco já existente).
- **Adversário:** nunca é a própria seleção.
- **Ao trocar de time:** toca o motivo daquela seleção, num sintetizador próprio da tela (o motor da partida não é duplicado).
- **Persistência:** a escolha é salva. Um ID antigo ou inválido cai num time válido, e o adversário em outro diferente (teste "brazil" × "brazil").
- **Layout:** cabe nas duas orientações sem mexer nos seletores de dificuldade, duração e som, nem nos botões.

## 4. Ritmo por seleção

- **Ordem de escolha das frases:** a mesma de antes.
  1. Filtros de lado, fase, posição, pré-condições e viabilidade.
  2. Situação.
  3. Continuidade.
  4. Antirrepetição.
  5. Estilo da seleção (novo nesta etapa).
- **O estilo só muda a frequência relativa entre frases já elegíveis.** Teste: a lista de candidatas é idêntica para as oito seleções.
- **Pesos** (`PLAYBOOK.teamWeights` e `teamSpecial`):
  - ×1,5 para a escola principal;
  - ×1,25 para a segunda;
  - ×1,5 para as frases especiais do especial da seleção.
  - Cada peso é escalado por quanto a frase pertence à escola: 0 abaixo da média do catálogo, 1 no décimo superior.
  - São os valores iniciais do briefing; o ajuste por simulação fica para a Parte 2.
- **Escolas que agora também leem cartas defensivas:**
  - PRECISION: marcações simples;
  - WALL: marcações e carrinhos;
  - TRICK: disputas.
- **Frases defensivas:** seguem o estilo do adversário. Quem tem WALL soma o próprio jeito de defender.
- **Especial da seleção:**
  - Na jogada, o especial do time é escolhido quando o lance permite; senão, vale o que o lance pede.
  - O super-run é sempre possível. Por isso, o time do super-run só o prefere ao passe profundo; ainda cruza da ponta e chuta na faixa de chute.
- **Motivo da seleção:** toca nos pontapés iniciais e nos gols daquele time, pelo mesmo motor dos motivos das frases, no compasso seguinte. Nada é somado ao groove.
- **Treino:**
  - o filtro passou a ser "SELEÇÃO OU ESCOLA": TODAS, as oito seleções e as oito escolas;
  - a lista de uma seleção traz as frases que o estilo dela mais escolhe;
  - o domínio é da frase: o mesmo em qualquer filtro, sem reaprender.
- **Replay:**
  - versão 2: grava o esquema das seleções e um hash do perfil e do estilo dos dois times;
  - um replay da 0.10 roda com aviso claro ("os perfis de Brasil e Argentina mudaram, o resultado pode divergir");
  - perfis diferentes da gravação também são avisados.

### 4.1 Medição: o estilo aparece no que se joga?

- **Como medi** (`IDENTITY=… npx vitest run tests/simulation/identity.test.ts` → `docs/audit/identidade-0.11.0-p1.json`):
  - cada seleção como mandante, agente perfeito, Reverse, Normal, 4 sementes, ~140 frases de ataque;
  - mede quanto do que ela jogou pertence às suas escolas, com o estilo e sem ele.

| Seleção | Escola principal (sem → com estilo) | Segunda escola (sem → com) |
|---|---|---|
| Brasil | TRICK 0,400 → 0,413 (+3%) | GROOVE 0,190 → 0,264 (+39%) |
| Argentina | PRECISION 0,253 → 0,336 (+33%) | RUSH 0,168 → 0,221 (+32%) |
| Alemanha | POWER 0,095 → 0,138 (+45%) | BALANCE 0,307 → 0,295 (−4%) |
| Itália | WALL (só defesa; nesta medição de ataque, 0) | PRECISION 0,285 → 0,297 (+4%) |
| Espanha | FLOW 0,232 → 0,230 (−1%) | PRECISION 0,344 → 0,378 (+10%) |
| França | POWER 0,138 → 0,126 (−9%) | RUSH 0,167 → 0,168 (+1%) |
| Japão | RUSH 0,174 → 0,196 (+13%) | FLOW 0,200 → 0,217 (+9%) |
| Holanda | BALANCE 0,232 → 0,324 (+40%) | TRICK 0,362 → 0,344 (−5%) |

**Leitura honesta:**

- **Onde funciona:** com os pesos iniciais, a identidade aparece em Argentina, Alemanha, Holanda e na síncope do Brasil.
- **Onde não aparece:** nas fintas do Brasil, nos holds da Espanha e nos acordes da França a diferença some.
- **Por quê:** os filtros de contexto (zona, finalização perto do gol, contra-ataque) pesam mais que ×1,5. Com 4 sementes, há também ruído de alguns pontos.
- **O que vem na Parte 2:** é o caso previsto no briefing ("ajuste com simulações e registre os valores finais"). A calibragem dos pesos, medida em todos os confrontos e com a defesa separada, entra lá. Os traços da tela de seleção acompanham automaticamente, porque são calculados com os mesmos pesos.

## 5. Mudanças de comportamento que mexem em resultados

- **Teste "o jogador bom vence a maioria" (modo clássico, Brasil × Argentina):**
  - com 5 sementes deu 3 vitórias e 2 empates 0×0;
  - **sem nenhuma derrota**;
  - sem o estilo da Argentina, 5 vitórias, com o mesmo total de gols.
  - O teste passou para 10 sementes: 8 vitórias, 2 empates, 0 derrotas.
  - A meta (≥ 66% de vitórias, nunca perder) não mudou.
- **Tática da CPU:** o estilo do time adversário agora entra nela. O Fácil continua sem chute longo.
- **Balanceamento por confronto:** entra na matriz da Parte 2.

## 6. Degradê e visual

- **Placar, botões e pista:** não foram tocados.
- **Degradê da pista:** luminância de uma faixa de referência, mesma semente (Brasil × Argentina) na 0.10 e na 0.11.

| Orientação | 0.10 | 0.11 |
|---|---|---|
| retrato | 35,59 | 35,60 |
| paisagem | 83,6 | 83,6 |

- Imagens lado a lado: `0.11-comparacao-degrade-*.png`.
- **Atlas da interface:** ganhou os seis escudos (`tools/generate-assets/ui.px.js`). As fontes e o atlas dos ícones saíram idênticos, byte a byte.

## 6b. Controles no computador (pedido durante a Parte 1)

- **A** e **S**: colunas 1 e 2. **Botão esquerdo** e **botão direito do mouse**: colunas 3 e 4. D e F deixaram de jogar.
- O clique vale com o ponteiro em qualquer lugar do jogo, com o horário nativo do evento, e o soltar encerra o hold.
- Clique sobre o pausa e o especial (partida) ou sobre os menus (Treino) continua sendo clique de interface. Medido: 0 apertos de coluna nesses botões.
- Clique de mouse sobre o botão da coluna na tela não conta duas vezes: as zonas de toque ignoram o mouse.
- O menu do botão direito não abre sobre o jogo.
- Rótulos: A e S como antes; nas colunas 3 e 4, um mouse de 8 × 11 pixels com o botão da coluna preenchido. O tutorial escreve MOUSE ESQ e MOUSE DIR.
- Calibração: clique de mouse conta como controle de computador, junto do teclado.
- Prints: `0.11-controles-horizontal.png`, `0.11-controles-vertical.png`.

## 7. Testes

- **Vitest: 254 aprovados, 8 pulados** (tabelas sob demanda, agora incluindo a de identidade). Novos ou mudados:
  - `teams.test.ts`: esquema, elencos, fallback de IDs, contraste nos 56 confrontos;
  - `team-rhythm.test.ts`: filtros antes dos pesos, fórmula dos pesos, traços, Treino por seleção, replay com perfis e aviso de replay antigo, uniforme reserva sem efeito no replay;
  - `profiles-platform.test.ts`: oito perfis diferentes; os pesos só sobem;
  - `tactics.test.ts`: estilo do time somado à dificuldade;
  - `v2-consequences.test.ts`: 10 sementes.
- **Playwright:** `teams.spec.ts`, com 4 testes:
  - seleção por toque nas duas orientações, as oito alcançadas, adversário sempre diferente;
  - persistência após recarregar;
  - partida Itália × França com a França de reserva;
  - fallback de IDs inválidos;
  - filtro de seleção no Treino.
- **Playwright, suíte completa: 27 de 27 aprovados.**
  - Na rodada completa, 26 passaram e 1 falhou: o robô do teste soltava o botão do mouse 30 ms depois de toda nota, inclusive nos holds, e a partida de semente fixa terminou sem gol.
  - Corrigido o robô (solta no fim do hold, como um dedo); o teste passou isolado em seguida.
  - Os robôs dos testes jogam as colunas 3 e 4 com o mouse.
  - O teste de áudio segura o `resume` do contexto durante o segundo plano simulado, porque o Phaser retoma o áudio ao recuperar o foco.

## 8. Pendências para a Parte 2

- Nova regra da defesa (PRESSÃO, DISPUTA e CARRINHO perfeitos dependem da oportunidade), com sinal antes da nota.
- Calibrar os pesos de escola por simulação e registrar os valores finais.
- Matriz de 8 × 7 × 3 × 3 × 3 = 1.512 partidas.
- FPS, p95 e memória contra a baseline.
- Prints e evidências da defesa.
- Relatório final.
- **Não verificado:** ninguém ouviu os motivos das seleções nem a prévia sonora da tela de seleção. Aparelho físico e áudio real continuam obrigatórios antes de lançar.
