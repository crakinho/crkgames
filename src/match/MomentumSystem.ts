import { BALANCE } from "../config/balance.config"
import { clamp } from "../core/math/Geometry"
import type { Judgement } from "../types/commands"
import type { MatchContext } from "./MatchContext"

/**
 * Momentum: 0 = extreme opponent dominance, 50 = balanced, 100 = maximum pressure by the user.
 * Shared by both teams (one bar). It is not possession.
 */
export function addMomentum(ctx: MatchContext, delta: number): void {
  if (delta === 0) return
  const s = ctx.state
  const before = s.momentum
  s.momentum = clamp(s.momentum + delta, 0, 100)
  if (s.momentum !== before) ctx.bus.emit("MOMENTUM_CHANGED", { value: s.momentum, delta: s.momentum - before })
}

export function setMomentum(ctx: MatchContext, v: number): void {
  addMomentum(ctx, v - ctx.state.momentum)
}

/** Momentum change for a judged command. Gains scale with the combo, losses with difficulty. */
export function momentumForJudgement(j: Judgement, combo: number, penaltyScale: number): number {
  const base = BALANCE.momentum.delta[j]
  if (base > 0) {
    const mul = 1 + Math.min(BALANCE.momentum.comboGainCap, Math.floor(combo / 10) * BALANCE.momentum.comboGainStep)
    return base * mul
  }
  return base * penaltyScale
}
