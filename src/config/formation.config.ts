export type LineId = "def" | "mid" | "att"

/**
 * One invisible tactical line (pebolim logic, football look). `slots` are squad indices
 * (0 = GK ... 10) ordered from the right flank (high y for a team attacking +x) to the left.
 */
export interface LineSpec {
  id: LineId
  slots: number[]
  /** Anchor depth while defending, as a fraction of the field length (own goal = 0). */
  depth: number
  /** Width covered by the line, as a fraction of the field width. */
  width: number
}

/** Line formations, chosen per team in its JSON (`lineFormation`). */
export const LINE_FORMATIONS: Record<string, LineSpec[]> = {
  "3-4-3": [
    { id: "def", slots: [2, 5, 3], depth: 0.17, width: 0.5 },
    { id: "mid", slots: [1, 6, 7, 4], depth: 0.33, width: 0.78 },
    { id: "att", slots: [9, 8, 10], depth: 0.47, width: 0.62 },
  ],
  "4-4-2": [
    { id: "def", slots: [1, 2, 3, 4], depth: 0.17, width: 0.66 },
    { id: "mid", slots: [9, 6, 5, 10], depth: 0.33, width: 0.74 },
    { id: "att", slots: [8, 7], depth: 0.47, width: 0.3 },
  ],
}

/** Collective movement of the lines (meters, seconds). */
export const LINES = {
  /** Distance kept between consecutive lines. */
  gap: { min: 8, defend: 11, attack: 15, max: 20 },
  /** How much a line slides sideways toward the ball. */
  lateralShift: { attack: 0.25, defend: 0.45, box: 0.55 },
  /** Width multiplier of every line. */
  widthFactor: { attack: 1.12, defend: 0.86, box: 0.55 },
  /** Max speed of the collective anchors (elastic lag). */
  anchorSpeed: { attack: 7, defend: 6 },
  centerSpeed: 8,
  widthSpeed: 6,
  /** Broken user shape (integrity 0): extra gap and width = open corridors. */
  brokenGap: 0.8,
  brokenWidth: 0.35,
  /** Small per-player drift so the block never moves in robotic sync (meters, ms). */
  wobble: { x: 0.7, y: 0.45, periodMs: 1700 },
  /** Wide players of the line stay slightly ahead in attack. */
  wideStagger: 2,
  /** Overlapping run of a wide player behind the ball (exception). */
  overlap: { everyMs: 6500, durationMs: 3200, distance: 12 },
} as const

/** Five sectors relative to the attacking direction (progress fractions). */
export const SECTORS = [
  { id: "saida", label: "SAÍDA", from: 0 },
  { id: "meioProprio", label: "MEIO PRÓPRIO", from: 0.22 },
  { id: "meioAdversario", label: "MEIO ADVERSÁRIO", from: 0.5 },
  { id: "linhaOfensiva", label: "LINHA OFENSIVA", from: 0.7 },
  { id: "areaFinalizacao", label: "ÁREA", from: 0.84 },
] as const
export type SectorIndex = 0 | 1 | 2 | 3 | 4
