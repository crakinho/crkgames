import type { DifficultyId } from "./difficulty.config"

/**
 * 0.10: the opponent's tactical intelligence per difficulty. Difficulty grows by what the CPU does
 * with the ball and without it, never by deciding results: every chance it makes is still answered
 * by a note, and a perfect answer always stops it (a perfect DEFESA is never a goal).
 */
export interface CpuTactics {
  /** Shoots from up to this distance when its shooting lane is open (m); 0 = only inside the critical distance (0.9). */
  longShotM: number
  /** Openness of the lane needed for that long shot (shotPressure, 0..1). */
  longShotRoom: number
  /** Forward intent added to every CPU pass, and again right after it wins the ball (vertical transition). */
  verticalBase: number
  vertical: number
  /** The CPU keeper plays the angle: 0 = 0.9 positioning, 1 = on the line from the ball to the goal centre. */
  keeperAngle: number
  /**
   * Passing lanes: how much the CPU looks for a receiver out of reach of any marker (0..1). Kept low:
   * at 1 it cost the user's phrases on hard ~4 points of intact rhythm (defenders chasing far
   * receivers make notes slide), measured in tests/simulation (0.10 report).
   */
  seekSpace: number
  /** Two CPU players press the user's carrier within this distance of the CPU goal (m; 35 in 0.9). */
  pressTwoWithinM: number
}

export const TACTICS: Record<DifficultyId, CpuTactics> = {
  easy: { longShotM: 0, longShotRoom: 1, verticalBase: 0, vertical: 0, keeperAngle: 0, seekSpace: 0, pressTwoWithinM: 35 },
  // 0.14: Normal and Difícil take more long shots with room (0.8 / 0.7 lane room before), more chances to defend
  normal: { longShotM: 28, longShotRoom: 0.7, verticalBase: 0, vertical: 0, keeperAngle: 0.5, seekSpace: 0, pressTwoWithinM: 35 },
  hard: { longShotM: 34, longShotRoom: 0.5, verticalBase: 0.15, vertical: 0.35, keeperAngle: 1, seekSpace: 0.25, pressTwoWithinM: 50 },
}

/**
 * 0.11: the CPU team's own leanings on top of the difficulty (TeamData.style). Verticality and
 * pressing shift by the team's values; long shots get the team's extra range only where the
 * difficulty already allows them (Fácil still has none).
 */
export function teamTactics(base: CpuTactics, style?: import("../types/football").TeamStyle): CpuTactics {
  if (!style) return base
  return {
    ...base,
    verticalBase: base.verticalBase + style.vertical,
    pressTwoWithinM: Math.max(20, base.pressTwoWithinM + style.press),
    longShotM: base.longShotM ? base.longShotM + style.longShot : 0,
  }
}
