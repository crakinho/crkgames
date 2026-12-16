import { AGENCY } from "../config/agency.config"
import { BALANCE } from "../config/balance.config"
import type { Judgement } from "../types/commands"
import type { MatchContext } from "./MatchContext"

/**
 * Consecutive valid errors. Successes end or reduce the streak by a central rule; cancelled
 * notes never touch it, and changing possession does not reset it (errors compound).
 */
export function applyJudgementToStreak(ctx: MatchContext, j: Judgement, offensive: boolean): number {
  const s = ctx.state
  // RUIM (right button, poor timing) is a weak action: it neither grows nor clears the chain
  if (j === "miss") {
    ctx.bus.emit("ERROR_STREAK", { streak: s.errorStreak, offensive })
    return s.errorStreak
  }
  if (j === "wrong" || j === "fail") s.errorStreak++
  else if (BALANCE.streak.resetOn.includes(j)) s.errorStreak = 0
  else s.errorStreak = Math.max(0, s.errorStreak - BALANCE.streak.goodReduces)
  ctx.bus.emit("ERROR_STREAK", { streak: s.errorStreak, offensive })
  return s.errorStreak
}

/** Growing, capped penalty multiplier: min(1 + growth × (streak − 1), cap). */
export function streakMultiplier(streak: number): number {
  if (streak <= 1) return 1
  // v0.5: the streak already brings its own football consequence: the momentum layer grows gently
  return Math.min(1 + AGENCY.streak.growth * (streak - 1), AGENCY.streak.cap)
}
