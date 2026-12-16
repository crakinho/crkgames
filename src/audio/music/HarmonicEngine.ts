import { MUSIC } from "../../config/music.config"

export interface Chord {
  name: string
  root: number
  tones: readonly number[]
}

/** Chord of a bar (8-bar loop of the original progression). */
export function chordAt(bar: number): Chord {
  const p = MUSIC.progression
  return p[((bar % p.length) + p.length) % p.length]
}

/** Chord tones (MIDI) near a register. */
export function chordNotes(c: Chord, around = 60, count = 4): number[] {
  const out: number[] = []
  for (const t of c.tones) {
    let n = c.root + t
    while (n < around - 6) n += 12
    while (n > around + 9) n -= 12
    out.push(n)
  }
  return [...new Set(out)].sort((a, b) => a - b).slice(0, count)
}

/** Scale degree → MIDI in the A dorian scale, any octave (degree may be negative). */
export function scaleNote(degree: number, octave = 0): number {
  const s = MUSIC.scale
  const o = Math.floor(degree / s.length)
  const i = ((degree % s.length) + s.length) % s.length
  return MUSIC.tonic + s[i] + 12 * (o + octave)
}

/** Nearest chord tone to a MIDI note (melodic answers always land on harmony). */
export function nearestChordTone(c: Chord, midi: number): number {
  let best = midi
  let bd = 99
  for (const t of c.tones) {
    for (let o = -2; o <= 3; o++) {
      const n = c.root + t + 12 * o
      const d = Math.abs(n - midi)
      if (d < bd) {
        bd = d
        best = n
      }
    }
  }
  return best
}

export const midiToHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12)
