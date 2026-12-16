import { BALANCE } from "../config/balance.config"
import { FIELD, HALF_W } from "../config/field.config"
import { clamp } from "../core/math/Geometry"
import type { MatchContext } from "./MatchContext"

/**
 * Immediate danger near the user's goal, independent from momentum: derived from where the
 * opponent has the ball, how many user defenders are goal-side, broken integrity and the
 * error streak. Falls when the ball leaves, is won back, or after a good defensive action.
 */
export function threatTarget(ctx: MatchContext): number {
  const s = ctx.state
  if (s.phase !== "play" || s.possession !== 1) return 0
  const b = s.ball.pos
  const dist = Math.hypot(b.x, b.y - HALF_W)
  const proximity = clamp(1 - dist / 55, 0, 1)
  const goalSide = s.teamPlayers(0).filter((p) => !p.isKeeper && p.pos.x < b.x).length
  const coverage = clamp(goalSide / 5, 0, 1)
  const central = 1 - clamp(Math.abs(b.y - HALF_W) / (FIELD.width / 2), 0, 1) * 0.4
  const raw = proximity * 70 * central + (1 - coverage) * 25 + (100 - s.integrity) * 0.2 + s.errorStreak * 6
  return clamp(raw, 0, 100)
}

export function updateThreat(ctx: MatchContext, dtMs: number): void {
  const s = ctx.state
  const t = threatTarget(ctx)
  const k = Math.min(1, (BALANCE.threat.smoothing * dtMs) / 1000)
  s.threat += (t - s.threat) * k
}
