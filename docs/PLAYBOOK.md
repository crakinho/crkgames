# Rhythm Playbook: catálogo, formato, criação de frases e replay (0.10)

## 1. Catálogo

- **Onde fica:** `src/rhythm/playbook/catalog.ts`. Versão do catálogo: `CATALOG_VERSION = "0.10.0"`.
- **O que tem:** 60 frases com IDs estáveis. Cada frase tem versão própria (`v`, 1 quando ausente). 15 frases têm variação B.

| Categoria | Lado | Frases |
|---|---|---|
| construção | ataque | 10 |
| dribles | ataque | 8 |
| contra-ataque | ataque | 6 |
| finalização | ataque | 8 |
| bola parada | ataque | 4 |
| especial | ataque (DEFESA MONSTRA: crítica) | 8 |
| recuperação | defesa | 10 |
| crítica | goleiro | 6 |

- **Famílias:** são 27. Cada família tem uma assinatura sonora de um compasso, definida em `src/rhythm/playbook/motifs.ts`.
- **Escolas:** são 8 (GROOVE, POWER, FLOW, PRECISION, RUSH, WALL, TRICK, BALANCE), definidas em `src/rhythm/playbook/profiles.ts`.
- **Relatórios:**
  - validação e cobertura: `tests/unit/playbook.test.ts`;
  - auditoria sonora das famílias e escolas: `AUDIT=<rótulo> npx vitest run tests/simulation/audio-audit.test.ts`.

## 2. Formato dos dados

Cada frase é escrita como um `PhraseSource` (`catalog.ts`). O editor importa e exporta exatamente esse formato:

```json
{
  "id": "tabela-relampago",
  "name": "TABELA RELÂMPAGO",
  "cat": "construcao",
  "fam": "tabela",
  "v": 1,
  "pre": { "zone": [20, 85], "receivers": 1 },
  "n": "P . C . P . . .",
  "h": "P . C . P . C .",
  "e": "P . . . P . . .",
  "b": { "n": "…", "h": "…" },
  "sub": 2,
  "w": 1,
  "special": "vision-pass",
  "side": "attack",
  "fallback": true
}
```

**Campos:**

| Campo | O que é |
|---|---|
| `id` | Estável: minúsculas, números e hífens. Nunca muda depois de publicada. |
| `name` | Nome na pista. Até 22 letras para caber. |
| `cat` | Categoria: `construcao`, `dribles`, `contra`, `finalizacao`, `bola-parada`, `especial`, `recuperacao` ou `critica`. |
| `fam` | Família. Precisa existir em `MOTIFS`. |
| `v` | Versão da frase. Mudou o conteúdo de uma frase do catálogo? Suba `v`. O validador recusa a mesma versão com conteúdo diferente. |
| `n`, `h`, `e` | Cartas Normal, Difícil e Fácil. Sem `e`, o Fácil é derivado do Normal (`simplify`). |
| `b` | Variação B. Precisa manter o esqueleto da frase: as ações principais em ordem, os passos, os holds, os acordes, as finalizações de primeira e os especiais. |
| `sub` | Grade: 2 = colcheias (padrão), 4 = semicolcheias. As regras de passo do compilador e do validador escalam com a grade. |
| `pre` | Pré-condições: `zone`, `wing`, `marker`, `space`, `receivers`, `counter`, `shot`, `danger`, `meter`, `setPiece`. |
| `w` | Peso no sorteio. |
| `special` | Jogada especial ligada às notas douradas. |
| `side` | Lado, quando difere do da categoria. |
| `fallback` | Frase segura quando nenhuma outra serve. |

**Notação das cartas** (um símbolo por passo da grade):

| Símbolo | Significado |
|---|---|
| `.` | pausa |
| `\|` antes da nota | ponto seguro |
| `P` `C` `CH` `D` | ataque: passe, condução, chute, drible |
| `M` `PR` `CA` `DU` | defesa: marcação, pressão, carrinho, disputa |
| `DEF` | defesa do goleiro |
| `A+B` | acorde |
| `~n` | hold de *n* passos |
| `!` | nota dourada |

**Arquivo de troca** (`src/rhythm/playbook/source.ts`):

```json
{ "format": "perfect90-playbook", "catalog": "0.10.0", "exportedAt": "…", "phrases": [ … ] }
```

- Na importação, cada frase passa pelas mesmas regras do catálogo:
  - esquema;
  - jogabilidade nas três dificuldades (polegares, holds, acordes, passes que chegam, variação);
  - ID e versão.
- Frases com erro não entram. O erro é listado com o ID da frase.

## 3. Criar ou alterar uma frase (editor interno)

1. Rode `npm run dev` e abra `http://localhost:5173/?editor=phrases`.
   - O editor nunca aparece no jogo.
   - Ele é carregado como um pedaço separado (`PhraseEditor-*.js`), só com esse parâmetro.
2. **Nova** cria uma frase vazia; o ID sai do nome. **Duplicar** copia a frase aberta com outro nome.
3. Preencha os metadados: categoria, família, lado, especial, peso, fallback e pré-condições.
4. Escreva as cartas na timeline:
   - **Dificuldade:** Fácil, Normal ou Difícil.
   - **Variação:** A ou B.
   - **Grade:** colcheia ou semicolcheia. Trocar a grade converte as notas sem mudar a música.
   - **Tempos:** duração da frase.
   - **Ferramentas:**
     - **Nota/acorde:** um segundo clique no mesmo passo, em outra linha, vira acorde.
     - **Hold:** arraste.
     - **Dourada.**
     - **Ponto seguro:** também dá para clicar no número do passo.
     - **Apagar.**
   - O campo de texto mostra a notação e também aceita edição direta.
5. Confira os dois painéis:
   - **Validação:** as mesmas regras do catálogo, nas três dificuldades e na variação B.
   - **No jogo:** o que a carta vira em ações de futebol (domínios, fintas, toques, acordes).
6. Ouça e teste:
   - **▶ Prévia** toca a frase com metrônomo e a assinatura da família. O BPM da prévia é ajustável.
   - **Testar no Treino** abre o jogo direto no Treino com a frase marcada como PRÉVIA (`?treino=previa`). A prévia nunca conta para o domínio.
7. Guarde e compartilhe:
   - **Salvar rascunho** guarda no aparelho (`perfect90.editor.v1`).
   - **Exportar frase** e **Exportar rascunhos** geram o arquivo de troca.
   - **Importar** lê um arquivo e valida tudo.
8. Leve ao catálogo:
   - Cole o `PhraseSource` exportado em `SPECS` (`catalog.ts`).
   - Em frase existente, mantenha o `id` e suba `v`.
   - Rode `npx vitest run tests/unit/playbook.test.ts tests/unit/editor.test.ts`.

## 4. Reproduzir uma partida (replay)

- **O que fica gravado:** ao fim de cada partida, o jogo guarda o replay no aparelho, em `localStorage["perfect90.replay.last"]`. Só vale para a última partida. O replay traz:
  - semente;
  - opções;
  - versão do catálogo;
  - hash dos ajustes (tempo, balanceamento, playbook, especiais e táticas por dificuldade);
  - todos os inputs no relógio musical.
- **Para reproduzir:**
  1. No navegador, abra o console e copie o valor: `copy(localStorage["perfect90.replay.last"])`.
  2. Salve em `partida.json`.
  3. Rode `REPLAY_FILE=partida.json npx vitest run tests/simulation/replay-file.test.ts`.
  4. A partida é refeita sem ninguém nos controles. O teste confere a impressão digital: placar, julgamentos, notas, frases e tempo.
  5. Se o catálogo ou os ajustes mudaram desde a gravação, o teste avisa em vez de esconder a diferença.
- **No código:** `recordOf(session)` grava e `replay(record)` reproduz (`src/match/MatchReplay.ts`). O teste `tests/simulation/replay.test.ts` confere as três dificuldades.

## 5. Tempo de referência (áudio)

O jogo usa o relógio de áudio como referência quando há Web Audio (`src/audio/AudioClockSync.ts`):

- **Relógio mestre:** a partida, o Treino, os inputs e o agendador de música leem o mesmo tempo mestre. É o tempo do navegador, ajustado para seguir o relógio da placa de som.
- **Clique da calibração e contagem do Treino:** vão para o relógio de áudio com antecedência.
- **Latência de saída:** o tempo de áudio é o tempo "ouvido", que já inclui a latência que o aparelho informa. O agendamento começa depois dela, então um fone Bluetooth não perde a música.
- **Medições:**
  - `npx vitest run tests/simulation/audio-sync.test.ts` (modelo offline com deriva, quanta e pausas; `AUDIT=1` grava `docs/audit/audio-sync-0.10.0.json`);
  - `tests/e2e/audio.spec.ts` (navegador real).
