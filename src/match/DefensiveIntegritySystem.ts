import { BALANCE } from "../config/balance.config"
import { clamp } from "../core/math/Geometry"
import type { MatchContext } from "./MatchContext"

/**
 * Defensive organization (0..100). Failures open lines and slow the recomposition of the
 * defenders involved; defensive successes restore part of it; time with the ball rebuilds it.
 */
export function integrityHit(ctx: MatchContext): void {
  const s = ctx.state
  s.integrity = clamp(s.integrity - ctx.difficulty.consequences.integrityLoss, 0, 100)
}

export function integrityGain(ctx: MatchContext, amount = ctx.difficulty.consequences.integrityGain): void {
  const s = ctx.state
  s.integrity = clamp(s.integrity + amount, 0, 100)
}

export function integrityTick(ctx: MatchContext, dtMs: number): void {
  const s = ctx.state
  if (s.context === "DEFENSE" || s.context === "CRITICAL_SAVE" || s.context === "CONTESTED") return
  s.integrity = clamp(s.integrity + (BALANCE.integrity.regenPerSecond * dtMs) / 1000, 0, 100)
}

/** Speed factor for user defenders while the shape is broken (recomposition delay). */
export function recompositionFactor(ctx: MatchContext): number {
  const broken = 1 - ctx.state.integrity / 100
  return 1 - broken * ctx.difficulty.consequences.recompositionDelay
}
