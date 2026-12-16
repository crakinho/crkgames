/** 16-step patterns (one bar of 4/4 in sixteenths). Values are velocities (0..1). */
type Pattern = Partial<Record<number, number>>

const at = (steps: number[], v = 1): Pattern => Object.fromEntries(steps.map((s) => [s, v]))

export const PATTERNS = {
  /** samba-rock kick: 1, "a" of 2, 3, "e" of 4 */
  kick: at([0, 7, 8, 13], 1) as Pattern,
  kickLight: at([0, 8], 0.8) as Pattern,
  heartbeat: { 0: 1, 3: 0.55, 8: 1, 11: 0.55 } as Pattern,
  snare: { 4: 1, 12: 1, 15: 0.28, 10: 0.22 } as Pattern,
  hat8: at([0, 2, 4, 6, 8, 10, 12, 14], 0.8) as Pattern,
  hat16: { 0: 0.9, 1: 0.4, 2: 0.75, 3: 0.4, 4: 0.9, 5: 0.4, 6: 0.75, 7: 0.45, 8: 0.9, 9: 0.4, 10: 0.75, 11: 0.4, 12: 0.9, 13: 0.4, 14: 0.75, 15: 0.5 } as Pattern,
  openHat: at([6, 14], 0.7) as Pattern,
  /** surdo marcação: muted on 2, open on 4 */
  surdo: { 4: 0.6, 12: 1, 15: 0.35 } as Pattern,
  /** telecoteco on the tamborim */
  tamborim: at([0, 3, 6, 8, 10, 13], 0.8) as Pattern,
  shaker: { 0: 0.5, 1: 0.3, 2: 0.9, 3: 0.3, 4: 0.5, 5: 0.3, 6: 0.9, 7: 0.3, 8: 0.5, 9: 0.3, 10: 0.9, 11: 0.3, 12: 0.5, 13: 0.3, 14: 0.9, 15: 0.3 } as Pattern,
  clap: at([4, 12], 1) as Pattern,
  /** muted guitar chops on the off-beats */
  guitar: { 2: 0.9, 6: 0.9, 7: 0.35, 10: 0.9, 14: 0.9, 15: 0.35 } as Pattern,
  keys: at([3, 11], 0.85) as Pattern,
  brass: at([6, 14], 1) as Pattern,
} as const

/** Bass lines: [step, interval from root (semitones), duration in steps, velocity]. */
export const BASS = {
  roots: [
    [0, 0, 6, 1],
    [8, 0, 6, 0.85],
  ],
  groove: [
    [0, 0, 3, 1],
    [3, 12, 1, 0.6],
    [6, 7, 2, 0.8],
    [8, 0, 2, 0.9],
    [10, 10, 2, 0.7],
    [13, 12, 1, 0.6],
    [14, -1, 2, 0.75],
  ],
} as const

/**
 * v0.4 light variants of the same samba-rock groove (B and C of each part; A is the original).
 * The section changes every 8 bars (the turn of the progression): sectionVariant(bar) is a pure
 * function of the bar, never of gameplay randomness, so grid, cues and phrases are untouched.
 */
export const sectionVariant = (bar: number): 0 | 1 | 2 => (((Math.floor(bar / 8) % 3) + 3) % 3) as 0 | 1 | 2

export const VARIANTS = {
  guitar: [
    PATTERNS.guitar,
    { 2: 0.9, 5: 0.4, 6: 0.9, 10: 0.9, 13: 0.4, 14: 0.9 } as Pattern,
    { 1: 0.45, 2: 0.9, 6: 0.9, 9: 0.45, 10: 0.9, 14: 0.85 } as Pattern,
  ],
  keys: [PATTERNS.keys, { 3: 0.8, 7: 0.45, 11: 0.8 } as Pattern, { 2: 0.7, 10: 0.7, 15: 0.4 } as Pattern],
  snare: [PATTERNS.snare, { 4: 1, 12: 1, 7: 0.2, 15: 0.3 } as Pattern, { 4: 1, 12: 1, 10: 0.22, 14: 0.18 } as Pattern],
  tamborim: [PATTERNS.tamborim, at([0, 3, 6, 8, 11, 14], 0.8) as Pattern, at([0, 2, 6, 8, 10, 13], 0.75) as Pattern],
} as const

/** Bass groove B (more syncopated) and C (lighter, longer notes); same contract as BASS.groove. */
export const BASS_VARIANTS = [
  null,
  [
    [0, 0, 2, 1],
    [3, 12, 1, 0.55],
    [4, 7, 1, 0.6],
    [7, 10, 1, 0.75],
    [8, 0, 2, 0.9],
    [11, 7, 1, 0.6],
    [12, 12, 1, 0.65],
    [14, -1, 2, 0.75],
  ],
  [
    [0, 0, 4, 1],
    [6, 7, 1, 0.7],
    [8, 0, 3, 0.9],
    [11, 12, 1, 0.55],
    [14, -1, 2, 0.7],
  ],
] as const

/** Two-bar lead motif in scale degrees: [step, degree, duration]. */
export const LEAD = [
  [
    [0, 4, 2],
    [3, 3, 1],
    [6, 2, 2],
    [8, 4, 3],
    [12, 6, 2],
  ],
  [
    [0, 7, 3],
    [4, 6, 1],
    [6, 4, 2],
    [10, 3, 2],
    [14, 2, 2],
  ],
] as const

/** v0.4 lead answers for sections B and C (same register, same two-bar length). */
export const LEAD_VARIANTS = [
  LEAD,
  [
    [
      [0, 4, 1],
      [2, 6, 1],
      [4, 4, 2],
      [8, 3, 2],
      [11, 2, 3],
    ],
    [
      [0, 6, 2],
      [3, 7, 1],
      [6, 6, 2],
      [10, 4, 2],
      [13, 3, 2],
    ],
  ],
  [
    [
      [2, 2, 2],
      [6, 3, 1],
      [8, 4, 3],
      [14, 6, 1],
    ],
    [
      [0, 7, 2],
      [4, 6, 2],
      [8, 4, 1],
      [10, 3, 1],
      [12, 2, 3],
    ],
  ],
] as const
