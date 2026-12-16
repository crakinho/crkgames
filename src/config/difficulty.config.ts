export type DifficultyId = "easy" | "normal" | "hard"

export interface DifficultyConfig {
  id: DifficultyId
  label: string
  /** How long a note travels across the track before its ideal time. */
  leadMs: number
  perfectMs: number
  /** Edge of the ÓTIMO window. */
  greatMs: number
  /** Edge of the BOM window (largest accepted deviation). */
  maxMs: number
  /** Presses this far from a note (but outside maxMs) still count as ERRO for it. */
  earlyMissMs: number
  /** Commands per minute while the ball is in play. */
  cpm: [number, number]
  /** Multiplier applied to negative momentum changes. */
  penaltyScale: number
  /** Extra breathing room between consecutive actions, in ms. */
  spacingMs: number
  /** Consequences of errors (difficulty changes outcomes, not only windows). */
  consequences: {
    /** Consecutive offensive errors before the ball is lost. */
    offensiveTurnoverStreak: number
    /** A missed note (FALHOU) in attack loses the ball at once. */
    turnoverOnFail: boolean
    /** Consecutive defensive errors that open a clear chance for the opponent. */
    defensiveChanceStreak: number
    /** Consecutive defensive errors after which a goal becomes likely. */
    defensiveGoalStreak: number
    /** DefensiveIntegrity lost per defensive error and regained per success. */
    integrityLoss: number
    integrityGain: number
    /** Max fraction of speed a defender loses while the shape is broken (recomposition delay). */
    recompositionDelay: number
  }
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  easy: {
    id: "easy", label: "FÁCIL", leadMs: 2000, perfectMs: 180, greatMs: 265, maxMs: 350, earlyMissMs: 560, cpm: [35, 45], penaltyScale: 0.7, spacingMs: 250,
    consequences: { offensiveTurnoverStreak: 3, turnoverOnFail: false, defensiveChanceStreak: 5, defensiveGoalStreak: 6, integrityLoss: 12, integrityGain: 16, recompositionDelay: 0.2 },
  },
  normal: {
    id: "normal", label: "NORMAL", leadMs: 1400, perfectMs: 120, greatMs: 185, maxMs: 250, earlyMissMs: 400, cpm: [50, 65], penaltyScale: 1, spacingMs: 120,
    consequences: { offensiveTurnoverStreak: 2, turnoverOnFail: false, defensiveChanceStreak: 3, defensiveGoalStreak: 4, integrityLoss: 20, integrityGain: 12, recompositionDelay: 0.3 },
  },
  hard: {
    id: "hard", label: "DIFÍCIL", leadMs: 900, perfectMs: 80, greatMs: 120, maxMs: 160, earlyMissMs: 260, cpm: [70, 90], penaltyScale: 1.3, spacingMs: 0,
    consequences: { offensiveTurnoverStreak: 2, turnoverOnFail: true, defensiveChanceStreak: 2, defensiveGoalStreak: 3, integrityLoss: 30, integrityGain: 10, recompositionDelay: 0.42 },
  },
}
