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

## Microtravadas nos comandos: causa encontrada e corrigida (revisão 1)
O teste no celular confirmou uma travada a cada toque. Reproduzi com `tools/touch-jank-probe.mjs`: tela de celular 390×844, toques reais pelo protocolo do DevTools e CPU 6× mais lenta.

**Causa: a camada de texto nítido (`src/ui/theme/TextLayer.ts`).**
- A camada é um canvas 2D do tamanho da tela, em resolução de display (cerca de 1,3 MP num celular), por cima do jogo.
- Sempre que qualquer texto dela muda ou se mexe, ela **limpa e redesenha a camada inteira**. No celular, o navegador então reenvia e recompõe esse canvas.
- A cada toque, vários textos animam por vários quadros:
  - o combo (5 textos, com pulso de escala);
  - o "PERFEITO" e seu contorno;
  - o rótulo do botão (desce enquanto pressionado);
  - os banners ("PERFECT PLAY!", "NO RITMO");
  - os nomes das frases do playbook, que sobem com as notas em todo quadro.
- Resultado: a camada inteira era repintada em quase todos os quadros após cada toque. No PC a GPU absorve isso; no celular, vira quadro perdido.
- **Teste A/B** (perfil de celular, 40 toques): com a camada, quadros acima de 25 ms só aparecem logo após toques (2 a 6 por rodada, um deles de 4 s); com a camada desligada, nenhum.
- Por isso a travada continuava com o áudio desligado.

**Correção localizada:**
- os textos que animam a cada toque ficam fora da camada e são desenhados direto no WebGL, como antes da camada existir;
- nova função `keepNativeText()` em `TextLayer.ts`, aplicada em `ComboCounter`, `ReverseHighway` (julgamento, tempo e nomes das frases), `ActionButton` (rótulos) e `MatchFeedback` (banners de frase e combo);
- o texto estático continua na camada nítida.

**Medição** (40 toques, perfil de celular, mesma sonda):

| | Repinturas da camada de texto | Quadros > 25 ms perto dos toques |
|---|---|---|
| Antes | 426 | 2 a 6 |
| Depois | 142 (gols, troca de contexto, contagem inicial) | 0 |

Os dados estão em `docs/audit/v0.7.0/touch-*.json`.
- No PC não havia travada mensurável antes nem depois (o trabalho por quadro após o toque é igual ao dos demais quadros), com ou sem áudio.
- **Falta confirmar no celular real**: a sonda emula toque e CPU, mas não a GPU do aparelho.

## Ajustes visuais (revisão 1)
- **Atletas menores:** cerca de 30% menores em retrato e 25% em paisagem. O campo mostra um pouco mais de largura (38 m em retrato, 58 m em paisagem).
- **Câmera:** para no máximo 3,5 m atrás de cada linha de fundo (antes ia até cerca de 9 m mais 10% da tela). O gol e a rede ficam na borda, sem sobrar gramado vazio.
## Som dos botões (revisão 2)
O pedido do Sound & Soul ("um comando deve ter assinatura musical", com os instrumentos do laboratório aprovado) estava só pela metade.

**Antes:**
- A cada acerto tocavam duas coisas: a resposta musical nova e, por cima, os sons de julgamento antigos da v0.4 (amostras WAV `hit_perfect/great/good`, volume 0,9, só afinadas no acorde).
- A amostra antiga saía na hora; a resposta nova esperava a próxima semicolcheia (até cerca de 120 ms).
- Resultado: o que se ouvia no toque era o som antigo.

**Agora:**
- **Acertos:** sem as amostras antigas. O som do botão é o instrumento do laboratório, por coluna e contexto:

| Coluna | Ataque | Defesa |
|---|---|---|
| Azul | passe: acorde em triângulo | marcação: chimbal + nota do acorde |
| Amarelo | condução: baixo dente de serra | pressão: surdo + baixo |
| Verde | chute: caixa + nota aguda | carrinho: caixa + nota |
| Rosa | drible: sino em senoide | disputa: quinta + corpo |

- **Tempo:** o primeiro som da resposta sai **no instante do toque**, como o `press()` do laboratório; a segunda nota e o prato seguem na grade.
- **Erros:** continuam com um som curto e abafado na tônica do compasso, a 0,6 (antes 0,85), sem harmonia.
- **Medido em partida real:**
  - nenhuma amostra `hit_*` tocou em acertos;
  - 7 de 7 acertos tocaram o instrumento no mesmo instante do julgamento (0 ms de espera no agendamento).
- Treino e Duelo usam o mesmo transporte e ganham a mesma resposta imediata.
- Os efeitos de futebol (passe, chuteira, chute, desarme) continuam saindo dos eventos do campo, sem duplicar o toque.
## Volumes e desempenho (revisão 3)
### Volumes
Medidos na saída de áudio do jogo, cada som isolado, com música e torcida paradas (RMS de curto prazo, janela de 46 ms).

| Resposta | Antes, perfeito / bom (dB) | Depois, perfeito / bom (dB) |
|---|---|---|
| Passe | −24,5* / −33,8 | −26,9 / −27,7 |
| Condução | −26,4 / −31,7 | −26,2 / −26,9 |
| Chute | −25,6 / −30,0 | −25,9 / −27,0 |
| Drible | −28,5 / −33,7 | −26,0 / −27,6 |
| Marcação | −31,9 / −35,1 | −27,1 / −28,0 |
| Pressão | −19,4 / −23,9 | −25,6 / −26,6 |
| Carrinho | −28,6 / −32,1 | −26,5 / −27,4 |
| Disputa | −23,7 / −28,1 | −25,7 / −26,7 |

\* Esta leitura pegou o fim da música; nas repetições, o passe deu −30,3 dB com o primeiro ajuste, corrigido depois.

- **Julgamento:** perfeito 1,0, ótimo 0,94, bom 0,88 (antes 1,0, 0,8 e 0,6). O bom também deixou de encurtar a nota, o que tirava mais cerca de 5 dB.
- **Efeitos:**
  - chuteira do domínio de 0,7 para 1,6 (amostra fraca, fica perto de −33 dB);
  - chute de 1,0 para 0,72 (−19,4 dB);
  - desarme de 0,8 para 0,7;
  - especial de 1,0 para 0,75.
- **Ressalva:** a medida é de nível, não de audição. O equilíbrio final com a música depende do seu ouvido.

### Desempenho
- **Perfil de celular** (`tools/frame-profile.mjs`, CPU 6× mais lenta, paisagem): trabalho por quadro na mediana de 8,5 para 8,1 ms, p99 de 22,9 para 22 ms, cerca de 59 fps.
  - A parada de 4,4 s que aparecia era o profiler iniciando, não o jogo.
- **Graphics:** o Phaser reprocessa todo Graphics a cada quadro, mesmo parado.
  - O fundo da pista (284 comandos) e a barra de momento (535) agora ficam numa textura, refeita só quando mudam.
  - As setas de batida (cerca de 64 linhas por quadro) viraram imagens de uma textura.
  - Total por quadro: de cerca de 2600 para 1430 comandos.
- **Pendente:** a queda de fps no aparelho real provavelmente vem da GPU (preenchimento de tela e composição), que a emulação no PC não reproduz. Abrir `?variant=reverse&diag=1` no celular mostra fps, tempo de quadro e escala de renderização. Com esses números dá para separar CPU de GPU.
## Testes executados
- `npx tsc --noEmit`: ok.
- Unitários diretamente afetados: `side-projection`, `chase-projection` e `v066-sound`, 3 arquivos e 20 testes aprovados.
- e2e `tests/e2e/landscape-a.spec.ts` (composição em paisagem): 4 aprovados.
- `npm run build`: ok (só o aviso de tamanho de bloco, que já existia).
- **Não executados:** a suíte completa e os demais e2e, por economia, como pedido no prompt.

## Pendências
### Técnicas
- Confirmar no celular real que a travada dos toques sumiu, além do ritmo de quadros e da GPU.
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
