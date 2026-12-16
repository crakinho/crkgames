import type { DifficultyId } from "./difficulty.config"

/**
 * 0.14 Competitive Feel: what grows with the difficulty besides the notes. All of it is football
 * the player can see (a better keeper, an opponent that shoots more often, a save that has to be
 * clean), never a hidden bonus, a forced goal or an adaptive rule. Measured in
 * tests/simulation/competitive.test.ts (docs/REPORT_0.14.md).
 */
export const COMPETITIVE = {
  /**
   * × on the user's goal chance (Perfect Shot shots): the opposing keeper and back line are better
   * on the harder levels. Without it Hard gave a good player MORE goals than Easy (more notes =
   * more shots), measured in the 0.13.1 baseline.
   */
  userFinish: { easy: 1, normal: 0.85, hard: 0.45 } as Record<DifficultyId, number>,
  /**
   * DEFESA missed (ERRO / FALHOU) on a critical chance: × on its goal chance. Fácil teaches: a
   * missed save is not always a goal (0.13.1: a beginner conceded 4.6 goals per match on Fácil).
   */
  saveMissed: { easy: 0.55, normal: 1, hard: 1 } as Record<DifficultyId, number>,
  /** Pass judged ÓTIMO / BOM: chance the opponent cuts it out (PERFEITO is always complete). */
  passCut: { easy: { great: 0, good: 0 }, normal: { great: 0, good: 0.08 }, hard: { great: 0.06, good: 0.2 } } as Record<DifficultyId, { great: number; good: number }>,
  /** Penalty judged PERFEITO: goal chance (1 before 0.14; a sure goal went against "Perfect never guarantees a goal"). */
  penaltyPerfect: { easy: 0.9, normal: 0.85, hard: 0.78 } as Record<DifficultyId, number>,
  /** Minimum time between two CPU shots (ms; 9000 for every level before 0.14). */
  cpuShotCooldownMs: { easy: 9000, normal: 6000, hard: 4500 } as Record<DifficultyId, number>,
  /** DEFESA judged ÓTIMO (not PERFEITO): chance the ball still goes in. PERFEITO stays a certain save. */
  saveGreatLeak: { easy: 0, normal: 0.08, hard: 0.2 } as Record<DifficultyId, number>,
}
