import type { DifficultyId } from "./difficulty.config"

/**
 * Football Groove: original samba-rock / instrumental funk arrangement synthesized locally
 * (Web Audio oscillators and noise, no samples). All musical numbers live here.
 */
export const MUSIC = {
  bpm: 110,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  /** Velocity of a phrase family's signature motif (Rhythm Playbook): over the groove, under the answers. */
  motifVel: 0.5,
  /** Grid used to place notes: 1 = beats, 2 = eighths, 4 = sixteenths. */
  subdivision: { easy: 1, normal: 2, hard: 4 } as Record<DifficultyId, number>,
  /** Largest delay accepted to move a planned action onto the grid (ms; at least one grid unit). */
  snapToleranceMs: 300,
  /** First-time finishes follow the ball: only a tiny shift is allowed. */
  snapFirstTimeMs: 70,
  /** Audio scheduling: lookahead window and scheduler period (ms). */
  lookaheadMs: 140,
  tickMs: 25,
  /** Max voices started within one sixteenth (protects peaks and the CPU). */
  maxVoicesPerStep: 22,
  /**
   * v0.6: sources sounding at once (each oscillator or noise burst counts). Over it, texture layers
   * (hats, shaker, pad, keys, guitar) are left out until there is room. Measured in a full match:
   * mean 30 to 42, peaks of 62 to 71 in the densest attacks.
   */
  maxLiveVoices: 56,
  /** Anticipation cue: this many beats before a note (question → answer). */
  cueBeats: 1,
  /**
   * v0.6.6 Sound & Soul: the approved 4-bar progression shared by the three identities (Stadium
   * Groove, Arcade Breaks, World Football), one chord per bar. Root MIDI note + chord intervals in
   * ascending order (the voicing of the sound lab: A C E G B, F A C E G, G B D F A, E G B D G).
   */
  progression: [
    { name: "Am9", root: 57, tones: [0, 3, 7, 10, 14] },
    { name: "Fmaj9", root: 53, tones: [0, 4, 7, 11, 14] },
    { name: "G9", root: 55, tones: [0, 4, 7, 10, 14] },
    { name: "Em7", root: 52, tones: [0, 3, 7, 10, 15] },
  ],
  /**
   * v0.6.6: levels written in the sound lab's scale (its kick is 0.22) are multiplied by this to
   * sit in the game's mix (kick gain 0.9): the approved balance between layers is kept as is.
   */
  labScale: 0.9 / 0.22,
  /** A dorian scale for melodic answers (semitones above A). */
  scale: [0, 2, 3, 5, 7, 9, 10],
  tonic: 57,
  /** v0.4.1: gain of an action's musical answer over the same instrument in the groove. */
  answerGain: 1.35,
  /** v0.4.1: groove level on a step that carries an answer (a light duck, no pumping). */
  answerDuck: 0.8,
  /** Bus levels before user volumes. */
  bus: { music: 0.55, crowd: 0.6 },
  /** Layer gains. */
  gain: {
    // v0.6.6: drums at the sound lab's balance (kick 0.22, surdo 0.22, snare 0.12, hat and shaker 0.045)
    kick: 0.9, snare: 0.5, hat: 0.18, openHat: 0.2, surdo: 0.9, tamborim: 0.22, shaker: 0.18, clap: 0.35,
    bass: 0.5, guitar: 0.22, keys: 0.16, lead: 0.13, brass: 0.2, pad: 0.1, accent: 0.6, cue: 0.12, crash: 0.25,
  },
} as const

export type Instrument = keyof typeof MUSIC.gain

/** Tempo of the current match. Live bindings: every importer sees the value set by setTempo. */
export let BPM: number = MUSIC.bpm
export let BEAT_MS = 60000 / BPM
export let STEP_MS = BEAT_MS / MUSIC.stepsPerBeat
export let BAR_MS = BEAT_MS * MUSIC.beatsPerBar

/** Sets the match tempo (Reverse Highway: per difficulty; other modes keep MUSIC.bpm). */
export function setTempo(bpm: number = MUSIC.bpm): void {
  BPM = bpm
  BEAT_MS = 60000 / bpm
  STEP_MS = BEAT_MS / MUSIC.stepsPerBeat
  BAR_MS = BEAT_MS * MUSIC.beatsPerBar
}
