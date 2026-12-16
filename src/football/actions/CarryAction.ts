import { playUnit } from "../../match/PlayVariation"
import { PACE } from "../../config/tempo.config"
import { AGENCY } from "../../config/agency.config"
import { BALANCE } from "../../config/balance.config"
import { FIELD } from "../../config/field.config"
import { clamp } from "../../core/math/Geometry"
import type { MatchContext } from "../../match/MatchContext"
import { releaseBall } from "../../match/PossessionSystem"
import { other } from "../../types/football"
import type { PlannedAction } from "../../types/match"
import { closest } from "../ai/TeamAI"
import type { Player } from "../entities/Player"
import type { ActionResult, Tier } from "./ActionTier"
import { DEF_ANIM, beaten, bringClose, popLoose, riskyFoul, steal } from "./DefenseActions"

export function startRun(ctx: MatchContext, p: Player, target: { x: number; y: number }, frac: number, speedMul: number): void {
  const now = ctx.state.timeMs
  p.ai = "dribble"
  p.target.x = clamp(p.pos.x + (target.x - p.pos.x) * frac, 1.5, FIELD.length - 1.5)
  p.target.y = clamp(p.pos.y + (target.y - p.pos.y) * frac, 1.5, FIELD.width - 1.5)
  const d = Math.hypot(p.target.x - p.pos.x, p.target.y - p.pos.y)
  const sp = BALANCE.dribble.speed * PACE.athletes * speedMul
  p.cap = sp
  p.arriveBy = now + (d / sp) * 1000
}

export const nearestOpponent = (ctx: MatchContext, p: Player, maxD: number): Player | null => {
  const [o] = closest(ctx.state.teamPlayers(other(p.side)).filter((q) => !q.isKeeper), p.pos.x, p.pos.y, 1)
  return o && Math.hypot(o.pos.x - p.pos.x, o.pos.y - p.pos.y) <= maxD ? o : null
}

/**
 * CONDUÇÃO by the user: territorial progress with the ball. An error below the turnover streak is
 * a long first touch (lost space); at the streak the ball runs loose toward the opponent.
 */
export function executeUserCarry(ctx: MatchContext, plan: PlannedAction, tier: Tier, turnover: boolean): ActionResult {
  const { state, bus } = ctx
  const p = state.player(plan.actorId)!
  bus.emit("DRIBBLE_STARTED", { playerId: p.id, quality: tier })
  if (tier === "perfect" || tier === "great") {
    startRun(ctx, p, plan.target, 1, tier === "perfect" ? 1.1 : 1)
    return { nominal: true, detail: "carry-" + tier }
  }
  if (tier === "good") {
    startRun(ctx, p, plan.target, 0.6, 0.8)
    return { nominal: true, detail: "carry-good" }
  }
  if (!turnover) {
    // long touch: progress lost, control delayed, but the ball is kept
    startRun(ctx, p, plan.target, 0.25, 0.6)
    p.controlReadyAt = state.timeMs + 450
    return { nominal: true, detail: "long-touch" }
  }
  const opp = nearestOpponent(ctx, p, 9)
  if (opp && tier === "awful") {
    steal(ctx, opp, p, "tackle", "desarme após erros seguidos")
    return { nominal: false, detail: "dispossessed" }
  }
  const b = state.ball
  releaseBall(ctx)
  const dir = p.side === 0 ? 1 : -1
  // v0.6: the heavy touch runs on along the carrier's line (spread read from the play, no roll)
  b.vx = dir * (5 + 2 * playUnit(state, 21))
  b.vy = Math.max(-2.5, Math.min(2.5, p.vel.y * 0.5 + (playUnit(state, 22) - 0.5) * 2))
  b.state = "loose"
  b.flight = null
  b.lastTouchId = p.id
  b.lastTouchSide = p.side
  return { nominal: false, detail: "heavy-touch" }
}

/** Opponent CONDUÇÃO against the user's PRESSÃO / DISPUTA / CARRINHO / MARCAÇÃO (or nobody). */
export function executeCpuCarry(ctx: MatchContext, plan: PlannedAction, tier: Tier | null, penetrate: boolean): ActionResult {
  const { state, bus } = ctx
  const now = state.timeMs
  const p = state.player(plan.actorId)!
  const def = state.player(plan.defenderId)
  const action = plan.defAction
  bus.emit("DRIBBLE_STARTED", { playerId: p.id, quality: tier ?? "free" })
  if (tier === null || !def || !action) {
    // v0.6.1: a step of the CPU's move runs at the speed it was planned with (it used to arrive short)
    startRun(ctx, p, plan.target, 1, plan.move ? Math.max(AGENCY.cpuAttack.runSpeed, penetrate ? 1.15 : 1) : penetrate ? 1.15 : 1)
    return { nominal: true, detail: "free-run" }
  }
  state.stats[def.side].tackles++
  const ok = tier === "perfect" || tier === "great" || tier === "good"
  if (ok) {
    if (action !== "mark") bringClose(def, p, 1.3, ctx.state.timeMs)
    def.setAnim(DEF_ANIM[action], now, 320)
  }
  let result = "beaten"
  // 0.11 P2: only a note shown with the chance can win the ball; a correct one always does its job
  const chance = plan.defChance !== false
  if (action === "press") {
    // v0.5: a perfect PRESSÃO shown with the chance and still close forces the error (the ball runs
    // loose: a dividida); otherwise it pushes the carrier back or slows him
    const gap = Math.hypot(def.pos.x - p.pos.x, def.pos.y - p.pos.y)
    if (chance && tier === "perfect" && gap <= BALANCE.defenseChance.pressReach) {
      popLoose(ctx, p, 0.8)
      result = "forced-loose"
    } else if (tier === "perfect" || tier === "great") {
      const back = { x: p.pos.x + (p.side === 0 ? -6 : 6), y: p.pos.y }
      startRun(ctx, p, back, 1, 0.7)
      result = "forced-back"
    } else if (tier === "good") {
      startRun(ctx, p, plan.target, 0.35, 0.7)
      result = "slowed"
    }
  } else if (action === "duel") {
    // v0.5: perfect with the chance takes it; great takes it only when the defender is right on him
    if (chance && (tier === "perfect" || (tier === "great" && Math.hypot(def.pos.x - p.pos.x, def.pos.y - p.pos.y) <= 2.2))) {
      steal(ctx, def, p, "tackle", "DISPUTA certa")
      result = "won"
    } else if (ok && plan.move) {
      // v0.6: against the CPU's move a right DISPUTA without the chance holds the carrier up (no loose ball)
      startRun(ctx, p, plan.target, tier === "good" ? 0.5 : 0.3, 0.75)
      result = "contained"
    } else if (ok) {
      // the challenge is good but the ball was not there to take: it runs loose (DISPUTA)
      popLoose(ctx, p)
      result = "dividida"
    }
  } else if (action === "slide") {
    if (chance && tier === "perfect") {
      // goal-side the slide takes the ball; from behind it knocks it away from the carrier
      if (def.pos.x <= p.pos.x + BALANCE.defenseChance.behindTol) {
        steal(ctx, def, p, "slide", "CARRINHO certo")
        result = "won"
      } else {
        def.setAnim("slide", now, 600)
        popLoose(ctx, p, 1.6)
        result = "cleared"
      }
    } else if (chance && ok) {
      def.setAnim("slide", now, 600)
      popLoose(ctx, p, 1.2)
      result = "deflected"
    } else if (ok) {
      // no ball to win: the slide closes the way and the carrier has to slow down
      def.setAnim("slide", now, 600)
      startRun(ctx, p, plan.target, tier === "good" ? 0.4 : 0.25, 0.7)
      result = tier === "good" ? "slowed" : "contained"
    }
  } else {
    // mark: stay goal-side, shepherd the carrier, recompose
    if (ok) {
      startRun(ctx, p, plan.target, tier === "perfect" ? 0.2 : 0.4, 0.75)
      result = tier === "perfect" ? "contained" : "slowed"
    }
  }
  bus.emit("DEFENSIVE_ACTION", { action, playerId: def.id, targetId: p.id, result })
  if (ok) return { nominal: result === "slowed" || result === "contained" || result === "forced-back", detail: result }
  beaten(ctx, def, action)
  const foul = riskyFoul(ctx, def, p, action, tier)
  if (foul) return { nominal: false, detail: "foul", foul }
  startRun(ctx, p, plan.target, 1, plan.move ? Math.max(AGENCY.cpuAttack.runSpeed, penetrate ? 1.2 : 1.08) : penetrate ? 1.2 : 1.08)
  return { nominal: true, detail: "beat-" + action }
}

