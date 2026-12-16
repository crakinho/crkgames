/**
 * Post-match evaluation (0.9): musical performance, apart from the football score. Starting
 * values, to be tuned after playtests (docs/REPORT_0.9.md); tested in tests/unit/evaluation.test.ts.
 */
export const EVALUATION = {
  /** Weighted accuracy: what each judgement is worth (cancelled notes never count). */
  weights: { perfect: 1, great: 0.8, good: 0.5 },
  /** Ranks from the top: minimum weighted accuracy (%) and whether it needs a match without misses. */
  ranks: [
    { rank: "S+", min: 98, clean: true },
    { rank: "S", min: 95, clean: false },
    { rank: "A", min: 90, clean: false },
    { rank: "B", min: 80, clean: false },
    { rank: "C", min: 65, clean: false },
  ],
  lowest: "D",
  /** Score: points per judgement, phrase steps worth a share, a combo multiplier, holds and specials. */
  points: { perfect: 300, great: 200, good: 100 },
  subShare: 0.5,
  comboStep: 10,
  comboBonus: 0.1,
  comboMax: 2,
  holdComplete: 150,
  special: 500,
} as const

export type Rank = "S+" | "S" | "A" | "B" | "C" | "D"
