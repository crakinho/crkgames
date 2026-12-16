import { BALANCE } from "../config/balance.config"
import type { TeamSide } from "../types/football"
import type { MatchContext } from "./MatchContext"
import { setMomentum } from "./MomentumSystem"

/** Registers a goal: score, scorer, momentum reset. Phase changes are handled by the event manager. */
export function scoreGoal(ctx: MatchContext, side: TeamSide, scorerId: number): void {
  const s = ctx.state
  s.score[side]++
  s.lastScorerId = scorerId
  if (s.goldenGoal) s.goldenGoalScored = true
  setMomentum(ctx, BALANCE.momentum.afterGoal)
  ctx.bus.emit("GOAL_SCORED", { side, scorerId, score: [s.score[0], s.score[1]] })
}
