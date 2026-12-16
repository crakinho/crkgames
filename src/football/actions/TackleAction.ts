import { BALANCE } from "../../config/balance.config"
import type { MatchContext } from "../../match/MatchContext"
import type { Player } from "../entities/Player"
import { inPenaltyArea, ownGoalX } from "../tactics/FieldZones"
import type { FoulInfo } from "./ActionTier"

/**
 * A foul only happens if enough time passed since the last one (rate limit), so fouls stay rare
 * and always follow a real duel. Inside the fouling team's own box it becomes a penalty.
 * `side` documents who benefits (0 = the user's team): kept for readability at call sites.
 */
export function foulCheck(ctx: MatchContext, by: Player, on: Player, _beneficiary: 0 | 1, cause = "falta"): FoulInfo | null {
  const s = ctx.state
  const at = { x: on.pos.x, y: on.pos.y }
  const penalty = inPenaltyArea(at, ownGoalX(by.side))
  const log = (result: string) => s.telemetry.fouls.push({ id: s.telemetry.fouls.length + 1, atMs: s.timeMs, by: by.id, on: on.id, side: on.side, cause, x: +at.x.toFixed(1), y: +at.y.toFixed(1), penalty, result })
  // only one whistle for one contact: the play stops on the first (no re-entry from the same duel)
  if (s.phase === "goal" || s.phase === "penalty" || s.phase === "finished") {
    log("bola parada")
    return null
  }
  const recent = s.timeMs - s.lastFoulMs < BALANCE.fouls.minSecondsBetween * 1000 || (penalty && s.timeMs - s.lastPenaltyMs < BALANCE.fouls.minSecondsBetweenPenalties * 1000)
  if (recent) {
    log("intervalo")
    return null
  }
  log(penalty ? "pênalti" : "falta")
  s.lastFoulMs = s.timeMs
  if (penalty) s.lastPenaltyMs = s.timeMs
  s.stats[by.side].fouls++
  by.setAnim("slide", s.timeMs, 700)
  on.setAnim("fall", s.timeMs, 900)
  on.stunUntil = s.timeMs + 900
  return { byId: by.id, onId: on.id, at, penalty, cause }
}
