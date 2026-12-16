/**
 * Musical signature of each phrase family: a one-bar motif played over the groove while a phrase of
 * that family runs (original material: scale degrees of the song's key, no samples). Notation: one
 * token per eighth note, a number is a scale degree (0 = tonic, negative = below), "." a rest.
 * Variations of a family share the motif; the instrument tells families apart by colour.
 */
export type MotifInst = "bass" | "guitar" | "keys" | "lead" | "brass"

export interface Motif {
  inst: MotifInst
  /** Eight eighth notes. */
  notes: string
}

export const MOTIFS: Record<string, Motif> = {
  // attack: bass and guitar riffs
  tabela: { inst: "guitar", notes: "4 . 4 2 . 4 . 0" },
  saida: { inst: "bass", notes: "0 . . 0 2 . 4 ." },
  inversao: { inst: "keys", notes: "0 . 4 . 7 . . 4" },
  triangulo: { inst: "guitar", notes: "2 4 . 2 4 . 5 ." },
  pivo: { inst: "bass", notes: "0 . 0 . -3 . 0 2" },
  ginga: { inst: "guitar", notes: ". 4 . 5 4 . 2 ." },
  arrancada: { inst: "lead", notes: "0 2 4 5 7 . . ." },
  pedalada: { inst: "guitar", notes: "4 2 4 2 . 0 . ." },
  caneta: { inst: "lead", notes: ". . 7 . 5 . 4 ." },
  corte: { inst: "bass", notes: "0 . . 3 . . 4 ." },
  contra: { inst: "brass", notes: "0 . 0 4 . . 7 ." },
  corredor: { inst: "lead", notes: "4 . 5 . 7 . 9 ." },
  finalizacao: { inst: "brass", notes: "4 . . 4 7 . . ." },
  cruzamento: { inst: "keys", notes: "2 . 4 . 7 . 9 ." },
  cavadinha: { inst: "lead", notes: "9 . 7 . . 4 . ." },
  cruzado: { inst: "guitar", notes: "7 . 5 4 . . 2 ." },
  canhao: { inst: "brass", notes: "0 . 0 . 0 7 . ." },
  visao: { inst: "keys", notes: "4 7 9 . 7 . 4 ." },
  "bola-parada": { inst: "keys", notes: "0 . 2 . 4 . . ." },
  // defense: lower, tighter
  muralha: { inst: "bass", notes: "0 0 . 0 0 . -2 ." },
  pressao: { inst: "bass", notes: "0 . 0 . 1 . 0 ." },
  cobertura: { inst: "keys", notes: "-3 . . 0 . . -3 ." },
  bote: { inst: "bass", notes: ". 0 . . 0 . 3 ." },
  // 0.10 audio audit: had the same rhythm and timbre as bola-parada; now it falls back late
  recompor: { inst: "keys", notes: "0 . . -1 . -3 . ." },
  carrinho: { inst: "bass", notes: "0 . . . -5 . . ." },
  goleiro: { inst: "brass", notes: "-3 . . 0 . . . ." },
  // 0.10 audio audit: was a twin of pressao (same bass, same rhythm); the last line is the keys'
  // off-beat alarm, still four notes
  ultima: { inst: "keys", notes: "0 . . -1 0 . -3 ." },
}

/** Parsed motif: [eighth index, degree] pairs. */
export function motifNotes(m: Motif): [number, number][] {
  const out: [number, number][] = []
  m.notes.trim().split(/\s+/).forEach((t, i) => {
    if (t !== ".") out.push([i, Number(t)])
  })
  return out
}
