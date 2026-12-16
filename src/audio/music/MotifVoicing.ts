import { MUSIC, type Instrument } from "../../config/music.config"
import { MOTIFS, motifNotes } from "../../rhythm/playbook/motifs"
import { chordAt, scaleNote } from "./HarmonicEngine"

export interface MotifNote {
  /** Sixteenth step of the match grid. */
  step: number
  inst: Instrument
  midi: number
  durSteps: number
  /** First note of the motif (a touch louder). */
  head: boolean
}

/** Pitch class `pc` sits a semitone from a tone of the chord without being one of its tones. */
function clashes(pc: number, tones: number[]): boolean {
  return !tones.includes(pc) && tones.some((t) => Math.abs((((pc - t) % 12) + 18) % 12 - 6) === 1)
}

/**
 * The notes of a family's motif from a sixteenth step, voiced on the harmony of each bar (0.10 audio
 * audit): a note on a strong eighth that would rub a semitone against the chord moves to the
 * nearest chord tone, keeping its direction; weak eighths stay passing tones. Same rhythm, same
 * number of notes: the signature keeps its shape, it just stops fighting the chord.
 */
export function motifVoicing(signature: string, startStep: number, defense: boolean): MotifNote[] {
  const m = MOTIFS[signature]
  if (!m) return []
  const perEighth = MUSIC.stepsPerBeat / 2
  const octave = (m.inst === "bass" ? -1 : 0) + (defense ? -1 : 0)
  return motifNotes(m).map(([i, deg], k) => {
    const step = startStep + i * perEighth
    let midi = scaleNote(deg, octave)
    if (i % 2 === 0) {
      const c = chordAt(Math.floor(step / (MUSIC.stepsPerBeat * MUSIC.beatsPerBar)))
      const tones = c.tones.map((t) => (c.root + t) % 12)
      if (clashes(((midi % 12) + 12) % 12, tones)) {
        // nearest chord tone, preferring the side the scale degree leans to (up for positive degrees)
        const up = [1, 2].map((d) => midi + d).find((x) => tones.includes(((x % 12) + 12) % 12))
        const down = [1, 2].map((d) => midi - d).find((x) => tones.includes(((x % 12) + 12) % 12))
        midi = (deg >= 0 ? up ?? down : down ?? up) ?? midi
      }
    }
    return { step, inst: m.inst, midi, durSteps: perEighth, head: k === 0 }
  })
}
