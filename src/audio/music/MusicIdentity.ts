/**
 * v0.6.6 Sound & Soul: the three musical identities of the game. Each one is an arrangement of the
 * same adaptive system (MusicDirector layers, sections, transport, clock): its own kick, bass line,
 * chord stabs, melody, percussion and timbres, taken from the approved sound lab
 * (P90_Simulacao_Musical). The reference BPMs are where each groove was composed; in a match the
 * arrangement plays on the tempo of the difficulty (tempo.config), never the other way round.
 */
export type IdentityId = "stadium" | "arcade" | "world"

export const IDENTITY_IDS: readonly IdentityId[] = ["stadium", "arcade", "world"]

type Pattern = Partial<Record<number, number>>
/** A tone of the sound lab: oscillator shape and low-pass cutoff (Hz). */
export interface Voice {
  wave: OscillatorType
  cut: number
  /** Level of a triangle an octave below (the lab's two-layer bass answer). */
  sub?: number
}
/** Three variants of a part, one per 8-bar section (A, B, C). */
type Sections<T> = readonly [T, T, T]
/** 16 sixteenths of intervals above the bass root (null = rest), the lab's bass sequencer. */
type BassLine = readonly (number | null)[]

export interface IdentityDef {
  id: IdentityId
  name: string
  /** Short label for segmented choices. */
  short: string
  refBpm: number
  kick: Sections<Pattern>
  snare: Sections<Pattern>
  /** The pulse layer: hats on the eighths, or (World) a shaker on every sixteenth. */
  pulse: { inst: "hat" | "shaker"; every: 1 | 2 }
  /** Low percussion on the surdo layer (World only: the other two leave it to the kick). */
  surdo?: Pattern
  bass: Sections<BassLine>
  bassVoice: Voice
  /** Chord stabs (the guitar layer): steps of the bar. */
  stabs: Sections<readonly number[]>
  stabVoice: Voice
  /** Melody of the lead layer: four chord tones on the second sixteenth of each beat. */
  melody: Sections<readonly number[]>
  melodyVoice: Voice
  /** Keys layer (attack zones): [step, velocity, duration in steps, chord tones taken from index]. */
  keys: readonly (readonly [number, number, number, number])[]
  keysVoice: Voice
  /** Fill on the last bar of a section (sixteenths 12 to 15): snare and kick-or-surdo. */
  fill: { snare: Pattern; low: Pattern; lowInst: "kick" | "surdo" }
}

const at = (steps: number[], v = 1): Pattern => Object.fromEntries(steps.map((s) => [s, v]))
const _ = null

export const IDENTITIES: Record<IdentityId, IdentityDef> = {
  /** A · jazz-funk: syncopated kick, triangle stabs on the off-beats, soft sine melody. */
  stadium: {
    id: "stadium",
    name: "Stadium Groove",
    short: "STADIUM",
    refBpm: 112,
    kick: [at([0, 6, 8, 11]), { 0: 1, 6: 0.85, 8: 1, 11: 0.85, 14: 0.45 }, { 0: 1, 6: 0.85, 8: 1, 11: 0.8, 13: 0.4 }],
    snare: [at([4, 12]), { 4: 1, 12: 1, 7: 0.2, 15: 0.25 }, { 4: 1, 12: 1, 10: 0.22 }],
    pulse: { inst: "hat", every: 2 },
    bass: [
      [0, _, 0, 7, _, 12, _, 7, 0, _, 3, _, 7, _, 10, 7],
      [0, _, 0, 7, _, 12, _, 7, 0, _, 3, 5, 7, _, 10, 12],
      [0, _, _, 7, _, 12, _, 7, 0, _, _, _, 7, _, 10, 7],
    ],
    bassVoice: { wave: "triangle", cut: 1000 },
    stabs: [[2, 7, 10, 15], [2, 7, 11, 15], [2, 10, 15]],
    stabVoice: { wave: "triangle", cut: 2700 },
    melody: [[0, 2, 4, 2], [4, 2, 0, 2], [0, 2, 4, 4]],
    melodyVoice: { wave: "sine", cut: 2600 },
    // Rhodes-like comping: a held chord on the one and an answer on the "and" of three
    keys: [[0, 0.5, 6, 0], [10, 0.4, 4, 1]],
    keysVoice: { wave: "triangle", cut: 1800 },
    fill: { snare: { 12: 0.35, 13: 0.45, 14: 0.6, 15: 0.75 }, low: { 12: 0.7 }, lowInst: "kick" },
  },
  /** B · breakbeat: broken kick, sawtooth bass, square-wave stabs and melody (low-passed: no harsh highs). */
  arcade: {
    id: "arcade",
    name: "Arcade Breaks",
    short: "ARCADE",
    refBpm: 138,
    kick: [at([0, 3, 7, 10, 14]), { 0: 1, 3: 0.8, 7: 0.9, 10: 1, 14: 0.7, 15: 0.4 }, { 0: 1, 3: 0.8, 10: 1, 13: 0.5 }],
    snare: [at([4, 12]), { 4: 1, 12: 1, 9: 0.3, 15: 0.3 }, { 4: 1, 12: 1, 6: 0.25, 14: 0.3 }],
    pulse: { inst: "hat", every: 2 },
    bass: [
      [0, 0, _, 12, 0, _, 7, _, 0, 0, 3, _, 7, 12, _, 7],
      [0, 0, _, 12, 0, _, 7, _, 0, 0, 3, _, 7, 12, 15, 7],
      [0, _, _, 12, 0, _, 7, _, 0, _, 3, _, 7, _, _, 7],
    ],
    bassVoice: { wave: "sawtooth", cut: 1000 },
    stabs: [[0, 8, 11], [0, 8, 11, 14], [0, 11]],
    stabVoice: { wave: "square", cut: 1200 },
    melody: [[0, 2, 4, 2], [4, 2, 4, 0], [0, 4, 2, 4]],
    melodyVoice: { wave: "square", cut: 2300 },
    // chip arpeggio on the last sixteenth of each beat (between the melody notes)
    keys: [[3, 0.45, 1, 0], [7, 0.4, 1, 1], [11, 0.45, 1, 2], [15, 0.4, 1, 3]],
    keysVoice: { wave: "square", cut: 1200 },
    fill: { snare: { 12: 0.45, 13: 0.55, 14: 0.7, 15: 0.85 }, low: { 14: 0.8 }, lowInst: "kick" },
  },
  /** C · samba-house: four on the floor, shaker sixteenths, surdo on the last sixteenth of each beat. */
  world: {
    id: "world",
    name: "World Football",
    short: "WORLD",
    refBpm: 124,
    kick: [at([0, 4, 8, 12]), at([0, 4, 8, 12]), at([0, 4, 8, 12])],
    snare: [at([4, 12]), { 4: 1, 12: 1, 14: 0.3 }, { 4: 1, 12: 1, 2: 0.2, 10: 0.2 }],
    pulse: { inst: "shaker", every: 1 },
    surdo: at([3, 7, 11, 15], 0.46),
    bass: [
      [0, _, 7, _, 12, _, 7, 10, 0, _, 7, _, 3, _, 7, 12],
      [0, _, 7, _, 12, _, 7, 10, 0, _, 7, 12, 3, _, 7, 12],
      [0, _, 7, _, 12, _, _, 10, 0, _, 7, _, _, _, 7, 12],
    ],
    bassVoice: { wave: "triangle", cut: 1000 },
    stabs: [[2, 6, 10, 14], [2, 6, 10, 13, 14], [2, 10]],
    stabVoice: { wave: "triangle", cut: 2700 },
    melody: [[0, 2, 4, 2], [2, 4, 2, 0], [4, 2, 0, 2]],
    melodyVoice: { wave: "sine", cut: 2600 },
    // cavaquinho-like chops answering the stabs
    keys: [[5, 0.5, 1, 1], [13, 0.5, 1, 1]],
    keysVoice: { wave: "triangle", cut: 3000 },
    fill: { snare: { 13: 0.5, 15: 0.7 }, low: { 12: 0.8, 14: 0.9 }, lowInst: "surdo" },
  },
}

export const identityOf = (id: string | undefined): IdentityDef => IDENTITIES[(IDENTITY_IDS as readonly string[]).includes(id ?? "") ? (id as IdentityId) : "stadium"]

/** The lab's sound levels (its kick is 0.22): base layers of every identity. */
export const LAB = {
  bass: 0.072,
  /** Per note of a stab (the lab adds the notes without dividing). */
  stab: 0.022,
  melody: 0.04,
  keys: 0.03,
} as const
