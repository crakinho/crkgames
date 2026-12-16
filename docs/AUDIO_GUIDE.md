# Guia de áudio — Football Groove

Trilha original, sintetizada no próprio navegador (Web Audio: osciladores, filtros e ruído). Não há amostras nem músicas de terceiros. Identidade: samba-rock e funk instrumental com percussão brasileira (surdo, tamborim, ganzá) e sintetizadores de 16 bits.

## Base
- 110 BPM, 4/4. Progressão original de 8 compassos em lá menor com cor dórica: Am9 · D9 · Gmaj7 · E7#9 · Fmaj7 · E7 · Am9 · Bm7b5–E7 (`src/config/music.config.ts`).
- Padrões de 16 passos em `src/audio/music/GroovePatterns.ts`: bumbo samba-rock, caixa no 2 e no 4 com notas fantasma, surdo de marcação (abafado no 2, aberto no 4), telecoteco no tamborim, ganzá em semicolcheias, guitarra abafada nos contratempos, teclado antecipando, metais, linha de baixo que se aproxima do próximo acorde.

## Arranjo por setor (do ponto de vista do jogador)
| Situação | Camadas |
|---|---|
| Defendendo no próprio campo | bumbo, surdo forte, chimbal, baixo só nas fundamentais (grave e percussivo) |
| Meio-campo | + linha de baixo, guitarra abafada, caixa |
| Ataque | + teclado e melodia de sintetizador |
| Área | + metais, tamborim, chimbal aberto e chimbal em semicolcheias (crescendo) |
| Gol a favor | resolução na tônica com metais, prato e palmas |
| Gol contra / bola parada | arranjo reduzido, pulso mantido |
| Defesa crítica / pênalti | só bumbo em batimento, chimbal na batida e acorde suspenso |

Combo 10 → ganzá; 20 → pad; 30 → palmas da torcida (no canal da torcida). Cada erro seguido tira uma camada melódica (melodia, metais, teclado, guitarra…); a partir de 2 erros o baixo vira pedal na tônica (tensão). A pulsação nunca para.

## Ações
| Ação | Resposta musical (só em acerto) |
|---|---|
| Passe | guitarra abafada |
| Condução | baixo elétrico |
| Chute | virada de caixa + metais + prato |
| Drible | arpejo de sintetizador |
| Marcação | chimbal |
| Pressão | surdo / tom grave |
| Carrinho | caixa |
| Disputa | baixo percussivo (oitava com batida) |
| Defesa crítica | acento próprio (tímpano + prato) |

As notas vêm do acorde do compasso, então a resposta sempre combina com a harmonia. A resposta é quantizada para a próxima semicolcheia; o clique imediato do toque continua no canal de efeitos e não depende do buffer.

**Dica sonora** (pergunta/resposta): um "blip" curto um tempo antes de cada nota, com altura diferente por coluna (da grave na coluna 1 à aguda na 4). Liga/desliga em Configurações; explicada no Como jogar.

## Sincronização
- A grade musical é definida no tempo da partida: a batida 0 é o tempo 0. As notas da pista são encaixadas nessa grade (`MusicalCommandScheduler`: Fácil = tempos, Normal = colcheias, Difícil = semicolcheias), sempre para frente e no máximo uma unidade da grade. Finalizações de primeira seguem a bola: só aceitam deslocamento de até 70 ms; se não couber, vale o tempo do futebol.
- `BeatClock` mapeia o relógio da partida (monotônico, o mesmo das entradas e notas) para `AudioContext.currentTime`. A cada 25 ms um temporizador (não o laço de quadros) agenda tudo que começa nos próximos 140 ms. Oscilações pequenas são suavizadas; saltos (pausa, contexto suspenso, troca de dispositivo) re-ancoram na hora. Quedas de FPS não afetam o agendamento.
- Latência: a saída reportada pelo navegador (`outputLatency`/`baseLatency`) é compensada automaticamente; a calibração guiada tem dois passos — **visual** (só piscando: latência do toque) e **som** (só som: atraso de áudio extra, como Bluetooth), salvos em `latencyMs` e `audioOffsetMs`.
- Pausa, perda de foco e rotação param a simulação e o transporte juntos; as vozes já agendadas são interrompidas; a retomada recomeça na próxima semicolcheia, sem atraso acumulado.

## Mixagem
Canais: música (com compressor limitando picos), torcida e efeitos, todos sob um volume **geral**. Volumes independentes em Configurações. No máximo 22 vozes por semicolcheia. Sem som, tudo continua legível: marcas de tempo e compasso na pista, receptores pulsando na batida e resposta visual imediata ao toque.

## Onde mexer
- Andamento, progressão, ganhos, grade e antecedência: `src/config/music.config.ts`.
- Padrões: `src/audio/music/GroovePatterns.ts`. Arranjo: `MusicDirector.ts`. Respostas: `ActionSonification.ts`. Timbres: `Synth.ts`.

## Narrador (0.7.1)
- Falas curtas só nos momentos grandes: abertura ("Pérféquiti Noventa!", uma vez por sessão, no menu), "Bola rolando!" no primeiro pontapé, "Gol!" longo, bolas paradas ("Saque do goleiro!", "Escanteio!", "Lateral!", "Falta!", "Pênalti!"), finalização ("Defendeu!", "Na trave!", "Pra fora!") e "Fim de jogo!".
- Uma voz por vez (`AudioManager.voice`): uma fala nova é descartada se outra estiver tocando; o gol e o fim de jogo cortam a anterior. Intervalos mínimos para falas repetitivas em `REPEAT_MS` (`src/audio/Announcer.ts`).
- Volume segue EFEITOS × GERAL; liga/desliga em Configurações → NARRADOR.
- Vozes: `tools/generate-assets/announcer.sh` (espeak-ng + MBROLA br3, banda de 190 Hz a 6,2 kHz, compressão, um pouco de bitcrush e eco de alto-falante de estádio, 22 kHz mono). Para gravações humanas, substitua os `public/assets/audio/vox_*.wav` mantendo os nomes.
