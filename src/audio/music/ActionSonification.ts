import type { Instrument } from "../../config/music.config"
import type { ActionId, Judgement, Lane } from "../../types/commands"
import { chordAt, chordNotes } from "./HarmonicEngine"
import type { NoteEvent } from "./MusicDirector"
import type { Voice } from "./MusicIdentity"

/** A musical answer: events at step offsets from the quantized response step. */
export type Phrase = { offset: number; ev: NoteEvent }[]

/**
 * v0.7.0 mix review: the judgement only nudges the level (perfect about 1 dB over good). With 1 / 0.8
 * / 0.6 and a shorter note on good, a good answer sat 4 to 9 dB under a perfect one and got lost in
 * the music, while the perfect ones stood out too much.
 */
const TIER: Partial<Record<Judgement, number>> = { perfect: 1, great: 0.94, good: 0.88 }

/**
 * v0.7.0 mix review: per action trim, measured on the game's output (short-term RMS of the answer
 * alone): every answer lands near -26 dB, so no column is lost or sticks out (before: from -19.4 dB,
 * press, to -31.9 dB, mark).
 */
const TRIM: Record<ActionId, number> = { pass: 1.38, carry: 1.05, shot: 0.95, dribble: 1.33, mark: 1.97, press: 0.47, slide: 1.35, duel: 0.77, save: 1 }

/** v0.6.6: the sound lab's answer tones (shape and cutoff of each). */
const V = {
  chord: { wave: "triangle", cut: 2400 },
  /** Condução: sawtooth bass an octave up, with the lab's triangle below (heard on phone speakers too). */
  bass: { wave: "sawtooth", cut: 1450, sub: 0.65 },
  bright: { wave: "triangle", cut: 3800 },
  sine: { wave: "sine", cut: 2600 },
  mark: { wave: "triangle", cut: 2500 },
  press: { wave: "triangle", cut: 1900 },
  slide: { wave: "triangle", cut: 3200 },
  duel: { wave: "triangle", cut: 2200 },
} as const satisfies Record<string, Voice>

/**
 * Every correct action adds a phrase that fits the current chord. v0.6.6: the tones, registers and
 * levels of the approved sound lab, the same in the three identities (the answer is the player's
 * own voice): pass = chord (triangle), carry = bass an octave up (sawtooth over a triangle),
 * shot = snare + bright impact + cymbal, dribble = sine melody, mark = closed hat + chord tone,
 * press = surdo + bass tone, slide = snare + bright tone, duel = tone a fifth up + body thump,
 * save = own accent. Each action keeps its own set of instruments.
 */
export function phraseFor(action: ActionId, judgement: Judgement, step: number): Phrase {
  const tier = TIER[judgement]
  if (!tier) return []
  const v = tier * (TRIM[action] ?? 1)
  const chord = chordAt(Math.floor(step / 16))
  const c = chord.tones.map((t) => chord.root + t)
  const r = chord.root - 12
  /** A drum or an instrument at its own gain (answer gain applies). */
  const one = (offset: number, inst: Instrument, vel: number, notes?: number[], durSteps = 1): Phrase[number] => ({ offset, ev: { inst, vel: vel * v, notes, durSteps, answer: true } })
  /** A lab tone at the lab's level (seconds, as in the lab). */
  const lab = (offset: number, inst: Instrument, notes: number[], voice: Voice, level: number, durSec: number): Phrase[number] => ({
    offset,
    ev: { inst, vel: v, notes, voice, level: level * Math.sqrt(notes.length), durSec, answer: true },
  })
  // good drops the follow-up tones; its first tone keeps the full length (a shorter one lost ~5 dB)
  const short = judgement === "good"
  const len = 0.2
  switch (action) {
    case "pass":
      return [lab(0, "guitar", c.slice(0, 3).map((n) => n + 12), V.chord, 0.052, len)]
    case "carry":
      return [lab(0, "bass", [r + 12], V.bass, 0.13, len), ...(short ? [] : [lab(2, "bass", [r + 19], V.bass, 0.09, 0.14)])]
    case "shot":
      return [
        one(0, "snare", 0.85),
        lab(0, "brass", [c[0] + 24], V.bright, 0.08, 0.13),
        lab(0, "brass", [c[0] + 12], V.bright, 0.135, len),
        ...(short ? [] : [one(2, "crash", 0.45)]),
      ]
    case "dribble":
      return [lab(0, "lead", [c[4] + 12], V.sine, 0.08, len), ...(short ? [] : [lab(1, "lead", [c[2] + 12], V.chord, 0.045, 0.13)])]
    case "mark":
      return [one(0, "hat", 1), lab(0, "keys", [c[2] + 12], V.mark, 0.06, len)]
    case "press":
      return [one(0, "surdo", 0.8), lab(0, "bass", [r + 12], V.press, 0.12, len)]
    case "slide":
      return [one(0, "snare", 0.95), lab(0, "guitar", [c[0] + 12], V.slide, 0.11, 0.14)]
    case "duel":
      return [lab(0, "bass", [r + 19], V.duel, 0.1, len), one(0, "kick", 0.45)]
    case "save":
      return [one(0, "accent", 1), one(0, "crash", 0.65)]
  }
}

/**
 * Reverse Highway input types: a burst touch / first touch / lead-in plays only the first event
 * of its action (a light phrase, no pile-up); a chord answers with both actions.
 */
export function phraseForNote(c: { action: ActionId; action2?: ActionId; kind?: string; role?: string }, judgement: Judgement, step: number): Phrase {
  const main = phraseFor(c.action, judgement, step)
  if (c.role === "sub") return main.slice(0, 1)
  if (c.kind === "chord" && c.action2) {
    // v0.6.6: both answers together, each a little under its own level (the harmony adds up, it does not pile up)
    const both = [...main, ...phraseFor(c.action2, judgement, step).slice(0, 2)]
    return both.map((p) => ({ offset: p.offset, ev: { ...p.ev, vel: p.ev.vel * CHORD_BLEND } }))
  }
  return main
}

/** Level of each answer when two columns are played together (≈ -2.5 dB each). */
const CHORD_BLEND = 0.75

/**
 * Sustain while a hold is kept (v0.6.6: every column, at the sound lab's sustain levels): the
 * answer's tone comes back every eighth and evolves along the chord (pass climbs its tones, carry
 * alternates root and fifth over a shaker, shot builds a snare roll, dribble swings between two
 * tones; the defensive columns keep their drum: hat, surdo eighths, snare, body). Called step by
 * step, so releasing the column stops it at once (at most one eighth of tail).
 */
export function holdStep(action: ActionId, stepInHold: number, step: number): NoteEvent | null {
  const chord = chordAt(Math.floor(step / 16))
  const c = chord.tones.map((t) => chord.root + t)
  const r = chord.root - 12
  const k = stepInHold
  const tone = (inst: Instrument, notes: number[], voice: Voice, level: number): NoteEvent => ({ inst, vel: 1, notes, voice, level, durSec: 0.26, answer: true })
  if (action === "press") return k % 2 === 0 ? { inst: "surdo", vel: k % 4 === 0 ? 0.8 : 0.5, answer: true } : null
  if (k % 2 === 1) return action === "carry" ? { inst: "shaker", vel: 0.5, answer: true } : null
  const beat = Math.floor(k / 2)
  switch (action) {
    case "pass":
      return tone("guitar", [c[beat % 3] + 12], V.chord, 0.035)
    case "mark":
      return beat % 2 === 0 ? tone("keys", [c[2] + 12], V.mark, 0.03) : { inst: "hat", vel: 0.7, answer: true }
    case "carry":
      return tone("bass", [r + 12 + (beat % 2 === 1 ? 7 : 0)], V.bass, 0.055)
    case "shot":
      return { inst: "snare", vel: Math.min(0.9, 0.3 + beat * 0.08), answer: true }
    case "slide":
      return beat % 2 === 0 ? tone("guitar", [c[0] + 12], V.slide, 0.04) : { inst: "snare", vel: 0.4, answer: true }
    case "dribble":
      return tone("lead", [beat % 2 === 0 ? c[4] + 12 : c[2] + 12], V.sine, 0.03)
    case "duel":
      return beat % 2 === 0 ? tone("bass", [r + 19], V.duel, 0.04) : { inst: "kick", vel: 0.35, answer: true }
    default:
      return null
  }
}

/** Short distinct "question" one beat before a note: column → chord tone from low to high. */
export function cueFor(lane: Lane, step: number): NoteEvent {
  const c = chordAt(Math.floor(step / 16))
  const tones = chordNotes(c, 76, 4)
  return { inst: "cue", vel: 1, notes: [tones[Math.min(lane, tones.length - 1)]], durSteps: 1 }
}
