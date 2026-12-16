import type { MatchContext } from "../../match/MatchContext"
import type { PlannedAction } from "../../types/match"
import type { ActionResult, Tier } from "./ActionTier"
import { nearestOpponent, startRun } from "./CarryAction"
import { DEF_ANIM, beaten, bringClose, knockBack, popLoose, riskyFoul, steal } from "./DefenseActions"
import { foulCheck } from "./TackleAction"
import { BALANCE } from "../../config/balance.config"
import { HALF_W } from "../../config/field.config"
import { inPenaltyArea, ownGoalX } from "../tactics/FieldZones"

/**
 * DRIBLE (skill move) by the user: beats the closest marker and opens space; the marker is
 * displaced. An error exposes the ball: below the turnover streak it becomes a dividida, at
 * the streak the marker steals it.
 */
export function executeUserDribble(ctx: MatchContext, plan: PlannedAction, tier: Tier, turnover: boolean): ActionResult {
  const { state, bus } = ctx
  const now = state.timeMs
  const p = state.player(plan.actorId)!
  const opp = nearestOpponent(ctx, p, 7)
  bus.emit("DRIBBLE_STARTED", { playerId: p.id, quality: tier, skill: true })
  p.setAnim("skill", now, 300)
  if (tier === "perfect" || tier === "great") {
    startRun(ctx, p, plan.target, 1, tier === "perfect" ? 1.2 : 1.08)
    if (opp) {
      // v0.6: a penalty only from a real infraction (no rule that hands one out): the marker beaten
      // by a perfect skill move inside the box was the last man between the dribbler and the goal,
      // in the central corridor, and still on him (contact). Anywhere else the dribbler just goes by.
      const F = BALANCE.fouls
      const gap = Math.hypot(opp.pos.x - p.pos.x, opp.pos.y - p.pos.y)
      const lastMan = !state.teamPlayers(opp.side).some((q) => !q.isKeeper && q.id !== opp.id && now >= q.stunUntil && q.pos.x > p.pos.x - 0.5 && Math.abs(q.pos.y - p.pos.y) < F.coverM)
      const through = inPenaltyArea(p.pos, ownGoalX(opp.side)) && Math.abs(p.pos.y - HALF_W) < F.corridorM
      const contact = tier === "perfect" && gap < F.contactM && lastMan && through
      opp.setAnim("fall", now, tier === "perfect" ? 900 : 0)
      knockBack(opp, p.pos.x, p.pos.y - (opp.pos.y >= p.pos.y ? 1 : -1), 3.2, now, tier === "perfect" ? 950 : 600)
      // v0.5: a perfect skill move past a marker right on him in the box draws the foul (no roll)
      if (contact) {
        const foul = foulCheck(ctx, opp, p, 1, "último homem derruba o driblador")
        if (foul) return { nominal: false, detail: "foul-won", foul }
      }
    }
    return { nominal: true, detail: "dribble-" + tier }
  }
  if (tier === "good") {
    startRun(ctx, p, plan.target, 0.5, 0.85)
    if (opp) opp.stunUntil = now + 250
    return { nominal: true, detail: "dribble-good" }
  }
  if (opp && turnover) {
    steal(ctx, opp, p, "tackle", "desarme após erros seguidos")
    return { nominal: false, detail: "dispossessed" }
  }
  if (opp) bringClose(opp, p, 1.2, now)
  popLoose(ctx, p, 0.9)
  return { nominal: false, detail: "ball-exposed" }
}

/** Opponent DRIBLE against the user's DISPUTA / CARRINHO (or PRESSÃO). */
export function executeCpuDribble(ctx: MatchContext, plan: PlannedAction, tier: Tier | null, penetrate: boolean): ActionResult {
  const { state, bus } = ctx
  const now = state.timeMs
  const p = state.player(plan.actorId)!
  const def = state.player(plan.defenderId)
  const action = plan.defAction
  bus.emit("DRIBBLE_STARTED", { playerId: p.id, quality: tier ?? "free", skill: true })
  if (tier === null || !def || !action) {
    startRun(ctx, p, plan.target, 1, penetrate ? 1.2 : 1.05)
    return { nominal: true, detail: "free-dribble" }
  }
  state.stats[def.side].tackles++
  const ok = tier === "perfect" || tier === "great" || tier === "good"
  if (ok) {
    bringClose(def, p, 1.3, now)
    def.setAnim(DEF_ANIM[action], now, 320)
    // 0.11 P2: the dribble is always stopped by a correct note; the ball is won only with the
    // chance shown on the note (otherwise it runs loose, a DISPUTA)
    const chance = plan.defChance !== false
    if (chance && (tier === "perfect" || (tier === "great" && Math.hypot(def.pos.x - p.pos.x, def.pos.y - p.pos.y) <= 2.2))) steal(ctx, def, p, action === "slide" ? "slide" : "tackle", "defesa certa contra o drible")
    else if (plan.move) {
      // v0.6: against the CPU's move, without the chance the dribble is only held up
      startRun(ctx, p, plan.target, 0.3, 0.75)
      bus.emit("DEFENSIVE_ACTION", { action, playerId: def.id, targetId: p.id, result: "contained" })
      return { nominal: true, detail: "contained" }
    } else popLoose(ctx, p)
    bus.emit("DEFENSIVE_ACTION", { action, playerId: def.id, targetId: p.id, result: "stopped" })
    return { nominal: false, detail: "dribble-stopped" }
  }
  beaten(ctx, def, action)
  knockBack(def, p.pos.x + (p.side === 0 ? 1 : -1), p.pos.y, 2.5, now, 300)
  bus.emit("DEFENSIVE_ACTION", { action, playerId: def.id, targetId: p.id, result: "beaten" })
  const foul = riskyFoul(ctx, def, p, action, tier)
  if (foul) return { nominal: false, detail: "foul", foul }
  startRun(ctx, p, plan.target, 1, penetrate ? 1.25 : 1.12)
  return { nominal: true, detail: "beat-" + action }
}
