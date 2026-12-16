import type { DifficultyId } from "./difficulty.config"

/**
 * Perfect Shot (0.14): after a right CHUTE note, a short bar over the CHUTE receiver. A marker
 * crosses it on the musical clock and reaches the middle of the precision zone exactly on a beat
 * (always the same place: learnable, never random). The player confirms with the same CHUTE
 * button (released and pressed again). One try; no confirm by the end of the zone = imprecise.
 *
 * Precision tiers come from the distance between the confirm press and the beat, as a fraction of
 * the zone's half width. Each tier scales the shot's own chance (distance, angle, pressure, keeper,
 * build-up): monotonic, capped, never a certain goal.
 */
export type ShotPrecision = "impreciso" | "regular" | "bom" | "excelente" | "perfeito"

export const PRECISION_ORDER: ShotPrecision[] = ["impreciso", "regular", "bom", "excelente", "perfeito"]

export const SHOT = {
  enabled: true,
  /** Beats from the CHUTE note to the middle of the zone (the marker's travel). */
  leadBeats: { easy: 1.5, normal: 1, hard: 1 } as Record<DifficultyId, number>,
  /** If the bar opens late (the shot waited for the ball), at least this many beats of travel; else one more beat. */
  minTravelBeats: 0.5,
  /** Half width of the precision zone (ms either side of the beat). */
  halfMs: { easy: 170, normal: 125, hard: 85 } as Record<DifficultyId, number>,
  /** Context: × on the half width (narrower = harder). */
  context: {
    /** De primeira (the ball arrives and is struck): narrower. */
    firstTime: 0.75,
    /** Distant shot (beyond `farM` metres from goal). */
    far: 0.8,
    farM: 22,
    /** Marked (shotPressure below `markedRoom`). */
    marked: 0.85,
    markedRoom: 0.7,
    /** A combined play executed well (the last notes all PERFEITO/ÓTIMO): a little wider. */
    goodBuildUp: 1.15,
    /** Never narrower / wider than these (ms), whatever the context. */
    minHalfMs: 45,
    maxHalfMs: 180,
  },
  /** Precision tier by |press − beat| / halfMs (upper bounds). Beyond 1 or no press: impreciso. */
  tiers: { perfeito: 0.2, excelente: 0.45, bom: 0.7, regular: 1 },
  /** × on the shot's goal chance per precision tier (monotonic). */
  factor: { impreciso: 0.3, regular: 0.6, bom: 0.85, excelente: 1.05, perfeito: 1.25 } as Record<ShotPrecision, number>,
  /** No shot is ever more likely than this (a perfect strike is still no sure goal). */
  maxChance: 0.7,
  /** A flawless build-up in a clear chance keeps a floor only with this precision or better. */
  flawlessFrom: "excelente" as ShotPrecision,
  /** While aiming the shooter slows to this fraction of his top speed (he sets himself for the strike). */
  aimSpeed: 0.35,
  /** Special cross finish: the bar is a little wider instead of the old extra chance (bonus applied once). */
  specialFinishWiden: 1.3,
}
