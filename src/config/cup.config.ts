import type { DifficultyId } from "./difficulty.config"

/**
 * COPA: every number of the tournament lives here (format, simulated scores, extra time, rhythm duel).
 * Measured values and the reasoning behind them: docs/REPORT_COPA.md.
 */
export const CUP = {
  /** Group stage: 2 groups of 4, single round robin (3 matches per team). */
  groups: 2,
  groupSize: 4,
  points: { win: 3, draw: 1, loss: 0 },

  /**
   * Matches without the player (Poisson goals, deterministic by the cup seed).
   * Expected goals of one side = base × attack(own) / defence(other). The teams were built
   * balanced (44–48% wins each in the 0.12 matrix), so their indices stay close: about ±15%.
   */
  sim: {
    baseGoals: 1.25,
    /** Index change per standard deviation of the underlying team reading. */
    spread: 0.07,
    /** Clamp of each index. */
    min: 0.82,
    max: 1.18,
    /** Goal cap per side (a plausible scoreline, never 9-0). */
    maxGoals: 6,
  },

  /** Knockout draw after the regular time: extra time, one third of the chosen duration, golden goal. */
  extraTime: { fraction: 1 / 3, minutesShown: 30 },

  /**
   * Rhythm duel (knockout still level after extra time): alternate sudden death, one short phrase
   * (one bar) for the player, then the CPU's turn. Decided in the first round where one side fails
   * and the other does not.
   */
  duel: {
    /** Attacking phrases of at most this many beats (one bar). */
    maxBeats: 4,
    /** CPU failure chance in round 1, per cup difficulty. */
    cpuFail: { easy: 0.3, normal: 0.2, hard: 0.12 } as Record<DifficultyId, number>,
    /** Added to the CPU failure chance per round (the duel gets harder for both sides). */
    perRound: 0.025,
    /** Team effect on the CPU failure chance: ×(1 − teamEffect × attack z-score). */
    teamEffect: 0.12,
    /** Every this many rounds the phrase card goes up one difficulty (easy → normal → hard). */
    cardEvery: 3,
    /** Safety: after this round the tempo goes up every round until someone fails. */
    tempoAfter: 10,
    tempoStep: 0.06,
    /** Extra CPU failure chance per round past `tempoAfter` (faster tempo is harder for it too). */
    fastFail: 0.08,
    /**
     * Ceiling of the CPU failure chance. Two CPUs that both fail almost always would drag the duel
     * on (it is decided only when exactly one fails): at 0.6 a CPU-vs-CPU round decides ≥ 48% of the time.
     */
    cpuMaxFail: 0.6,
    /** Hard stop (never reached in the measured runs): decided by a seeded draw. */
    maxRounds: 40,
  },
}

/**
 * Player models used ONLY by the tournament simulation tests (never by the game): goals for and
 * against per match of the 0.14 competitive matrix (skill profiles with the Perfect Shot,
 * docs/audit/comp-0.14.0.json, 8 matches per cell) and an assumed chance of failing one duel phrase.
 * "random" keeps the 0.12 numbers (a player who does not play).
 */
export const CUP_PLAYER_MODELS = {
  perfect: { easy: { gf: 1.75, ga: 0 }, normal: { gf: 2.75, ga: 0 }, hard: { gf: 2.63, ga: 0 }, duelFail: 0 },
  advanced: { easy: { gf: 1.38, ga: 0 }, normal: { gf: 1.75, ga: 0 }, hard: { gf: 1.63, ga: 0.13 }, duelFail: 0.15 },
  intermediate: { easy: { gf: 1, ga: 0.13 }, normal: { gf: 0.63, ga: 0.75 }, hard: { gf: 0.01, ga: 2.13 }, duelFail: 0.45 },
  random: { easy: { gf: 0, ga: 5.01 }, normal: { gf: 0, ga: 5.68 }, hard: { gf: 0, ga: 6.23 }, duelFail: 0.97 },
} as const
export type CupPlayerModel = keyof typeof CUP_PLAYER_MODELS
