# Perfect 90 v0.7.0 — Reborn (renderização 2D nativa)

Branch `reborn-v070`. A base v0.6.6 continua na `main`, intocada. **Nada foi publicado.**

## O que mudou

### Arquivos novos
| Arquivo | Papel |
|---|---|
| `src/rendering/side/SideProjection.ts` | Projeção lateral fixa (trapézio leve, sem rotação). Escala dos atletas e metros por pixel são definidos uma vez por formato. |
| `src/rendering/side/CartoonAthletes.ts` | Atletas procedurais em cartum: esqueleto de 21 poses, contorno escuro, uniformes, três tipos físicos, pele e cabelos. Gera atlas por time no carregamento; cada cabeça tem seu quadro. |
| `src/rendering/side/SideStadium.ts` | Estádio, campo, gols, bola, sombras e seta, pintados uma vez em Canvas 2D (blocos ≤ 2048 px). Inclui a imagem da torcida comemorando. |
| `src/rendering/side/SideWorldRenderer.ts` | Renderizador da partida: lê o motor, escolhe a pose de cada atleta e move a câmera. Mesma interface do renderizador anterior. |
| `tests/unit/side-projection.test.ts` | Testes da projeção lateral (retrato e paisagem). |
| `tools/reborn-capture.mjs` | Gera as capturas de uma partida real nos dois formatos. |

### Arquivo alterado
`src/scenes/MatchScene.ts`:
- a variante Reverse usa o renderizador lateral;
- o enquadramento de ação e a câmera de perseguição antigos não são criados;
- destaques e depuração usam a nova projeção;
- `?render=chase` volta ao renderizador anterior, para comparação.

### O que não mudou
- **Sistemas protegidos:** motor, física, IA, playbook rítmico, julgamento, HOLDs, simultâneos, especiais, Perfect Shot, pênaltis, Copa, Treinamento, progresso e Sound & Soul.
- **HUD e pista de ritmo:** quatro colunas, perspectiva, direção das notas, linha de acerto (50% em retrato, 40% em paisagem) e botões.

## Como o renderizador funciona
- **Por quadro:** só posições, troca de quadro de atlas e o deslocamento da câmera. Não há Graphics redesenhado a cada quadro (o renderizador anterior redesenhava o gramado em perspectiva sempre que a câmera andava). Os únicos Graphics por quadro são o anel do alvo e o rastro da bola, os mesmos de antes.
- **No carregamento:**
  - os blocos do estádio, as duas texturas de gol, os atlas dos dois times e a textura de bola/sombra/seta;
  - leva cerca de 250 ms no PC, uma vez por partida;
  - as texturas da partida anterior são removidas.
- **Poses a partir do estado do motor:**

| Estado do motor | Pose |
|---|---|
| corrida | ciclo de 6 quadros, que avança pela distância percorrida (sem pé deslizando) |
| passe, chute | 2 quadros cada |
| domínio | trap |
| carrinho/desarme | slide |
| cabeceio | header, com salto |
| mergulho do goleiro | dive, com voo |
| queda | fall |
| comemoração | braços erguidos, com pulo |
| espera, marcação, goleiro atento | idle, guard, ready |

A animação só representa o evento: nada aqui decide resultado.
- **Câmera:** mola criticamente amortecida, que segue a bola na horizontal com um pouco de espaço à frente de quem ataca. Limitada às pontas do estádio e sem saltos (na saída de bola, desliza).

## Validação em partida real
Brasil × Argentina, Normal, jogador automático (`?diag=1&auto=1`), retrato 390×844 e paisagem 844×390.
- **Observado nas capturas e no navegador:**
  - movimentação e corrida;
  - passes, com o marcador e o anel no recebedor;
  - chute com a barra do Perfect Shot;
  - gol, com placar 1–0, "GOOOL!" e a torcida comemorando;
  - bola parada e saída de bola.
- **Defesa do goleiro:** a pose de mergulho está ligada ao estado `dive` do motor, mas **nenhuma defesa ficou registrada nas capturas**. Pendente de conferência visual.

Capturas em `docs/audit/v0.7.0/capturas/`: `retrato-1..3.png` e `paisagem-1..3.png`.

## Desempenho
Mesma build, Chrome com CPU 4× mais lenta (perfil de celular), qualidade Alta, 75 s de partida, jogador automático.

| | Lateral v0.7.0 | Anterior (`?render=chase`) | v0.6.5 (medição anterior) | v0.6.6 (medição anterior) |
|---|---|---|---|---|
| Quadro, mediana | 16,75 ms | 16,75 ms | — | — |
| Quadro, p95 | 18 ms | 18,25 ms | — | — |
| Quadro, p99 | 21 ms | 21 ms | 20,5 ms | 20,75 ms |
| FPS mediano / mínimo | 60 / 39 | 60 / 42 | — | — |
| Heap início → fim | 31,6 → 54,8 MB | 31,6 → 73,1 MB | — | — |

- **Tarefas longas:** só no carregamento (cerca de 0,6 s nos dois), mais um pico isolado de 112 ms no minuto 22 do lateral. Nenhum evento de jogo ocorreu nesse instante; a causa provável é coleta de lixo, não confirmada.
- **Trabalho de CPU por quadro** (PC, sem limitação, 12 s de jogo): mediana 0,7 ms, p95 1,4 ms, p99 2,2 ms.
- **Leitura:** com a CPU 4× mais lenta, o lateral iguala o anterior no ritmo de quadros e termina com menos memória. O ganho maior esperado, no custo de GPU de redesenhar o gramado a cada movimento de câmera, **não foi medido em celular real**.

Dados brutos: `docs/audit/v0.7.0/side-throttle4.json` e `chase-throttle4.json`.

## Microtravadas nos comandos (investigação separada)
Teclas A/S simuladas, 40 toques por rodada, comparando os quadros até 40 ms depois do toque com os quadros longe de toques:

| | Handler do toque | Trabalho (perto / longe) | Intervalo entre quadros (perto / longe) |
|---|---|---|---|
| Áudio desligado (contexto suspenso) | mediana 0 ms, máx. 0,4 ms | 0,6 / 0,6 ms, máx. 1,4 / 1,8 | 16,7 / 16,7 ms, máx. 17,5 / 17,6 |
| Áudio ligado | mediana 0 ms, máx. 0,1 ms | 0,6 / 0,6 ms, máx. 1,1 / 1,6 | 16,7 / 16,7 ms, máx. 17,4 / 17,5 |

- **No PC não há microtravada** ligada ao toque, com ou sem áudio. A entrada, os eventos de jogo, o julgamento e o feedback do HUD (texto em bitmap) não somam custo mensurável.
- A correção de áudio da v0.6.6 (frases que se perdiam) continua valendo.
- **Não reproduzido em celular.** Se a travada aparece só no aparelho, os suspeitos que sobram são:
  - o caminho de toque (eventos de ponteiro do navegador);
  - a vibração (`navigator.vibrate` em cada acerto);
  - o custo de GPU do renderizador anterior, que o lateral remove.
- Próximo passo sugerido: testar no celular com Vibração desligada nas Configurações e com `?render=chase`, para separar as causas.

## Testes executados
- `npx tsc --noEmit`: ok.
- Unitários diretamente afetados: `side-projection`, `chase-projection` e `v066-sound`, 3 arquivos e 20 testes aprovados.
- e2e `tests/e2e/landscape-a.spec.ts` (composição em paisagem): 4 aprovados.
- `npm run build`: ok (só o aviso de tamanho de bloco, que já existia).
- **Não executados:** a suíte completa e os demais e2e, por economia, como pedido no prompt.

## Pendências
### Técnicas
- Medir em celular real: ritmo de quadros, toques e GPU.
- Medir a memória entre várias partidas seguidas (só uma partida por rodada foi medida).
- Conferir visualmente uma defesa do goleiro.
- **Escala do canvas:** o jogo renderiza a 2× da resolução lógica (lado curto de 270) e o navegador amplia. Agora a ampliação é suave, não pixelada, mas a nitidez em telas grandes depende dessa escala. Subir a escala interna da partida seria a próxima melhoria.
- O renderizador anterior (perseguição) continua no código, acessível por `?render=chase`, até a aprovação.

### Visuais
- **Imagens conceituais:** o prompt cita "imagens conceituais anexadas", mas nenhuma imagem veio junto, só o prompt e o protótipo HTML. O acabamento seguiu o protótipo e o texto do prompt.
- **Paisagem:** a faixa do campo é baixa porque a linha de acerto (40%) foi mantida. O campo continua por baixo da pista, com o gradiente.
- **Faltam:**
  - variação de rosto (só olhos, sobrancelha e boca mudam com a pele);
  - goleiro com quadro de defesa em pé;
  - rede balançando no gol.
- Os letreiros das placas são genéricos ("PERFECT 90" / "FOOTBALL · RHYTHM").
