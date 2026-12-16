import { playUnit } from "../../match/PlayVariation"
import { BALANCE } from "../../config/balance.config"
import { AGENCY } from "../../config/agency.config"
import { FIELD, HALF_W } from "../../config/field.config"
import { clamp, pointSegment } from "../../core/math/Geometry"
import type { MatchContext } from "../../match/MatchContext"
import { releaseBall } from "../../match/PossessionSystem"
import type { ActionId } from "../../types/commands"
import { other, type Vec2 } from "../../types/football"
import type { PlannedAction } from "../../types/match"
import { groundPassSpeed, groundPassTime, loftedVelocity } from "../physics/BallPhysics"
import { loftedTime } from "../ai/PassTargetSelector"
import type { ActionResult, Tier } from "./ActionTier"
import type { Judgement } from "../../types/commands"

export type PassOutcome = "complete" | "poor" | "weak" | "out" | "intercept"

/**
 * User pass (v0.5, deterministic). PERFEITO is always complete. On the harder levels a pass that
 * was not clean is cut only when an opponent really stands close to its line (`lane`, metres from
 * the line: the player can see him). Below the turnover streak an error only degrades the pass; at
 * the streak it is cut by the man in the lane, or it runs short into a dividida (a recoverable
 * problem, never a clean gift).
 * `prep`: the set-up touch (AJEITA). A perfect one keeps a BOM pass on target; a missed one makes
 * even a PERFEITO/ÓTIMO pass imprecise.
 */
export function decideUserPass(ctx: MatchContext, tier: Tier, turnover: boolean, prep?: Judgement, lane = 99): PassOutcome {
  if (prep !== undefined) {
    const prepOk = prep === "perfect" || prep === "great" || prep === "good"
    if (!prepOk && (tier === "perfect" || tier === "great")) return "poor"
    if (prep === "perfect" && tier === "good") return "complete"
  }
  const id = ctx.difficulty.id
  const P = AGENCY.pass
  const rev = !!ctx.reverse
  switch (tier) {
    case "perfect":
      return "complete"
    case "great":
      return rev && lane < P.cutGreat[id] ? "intercept" : "complete"
    case "good":
      return rev && lane < P.cutGood[id] ? "intercept" : "poor"
    default:
      if (!turnover) return "poor"
      return lane < P.errorCut ? "intercept" : "weak"
  }
}

/** Distance (m) from the closest opponent outfield player to the line of a pass (inside its middle part). */
export function passLaneGap(state: MatchContext["state"], side: 0 | 1, from: Vec2, to: Vec2): number {
  let best = 99
  for (const o of state.teamPlayers(other(side))) {
    if (o.isKeeper || state.timeMs < o.stunUntil) continue
    const ps = pointSegment(o.pos, from, to)
    if (ps.t > 0.12 && ps.t < 0.9) best = Math.min(best, ps.d)
  }
  return best
}

/**
 * Opponent pass against the user's defensive action (v0.5, deterministic). MARCAÇÃO covers the
 * receiver and closes the line (contains: it never promised the ball), CARRINHO cuts the lane,
 * PRESSÃO/DISPUTA hurry the passer. `null` = nobody contested it.
 * `chance`: the note was shown with the ball mark. A perfect note with the mark wins the ball while
 * the defender is still in reach (`gap`); a lesser note contains or disputes, never by a roll.
 */
export function decideCpuPass(_ctx: MatchContext, def: ActionId | undefined, tier: Tier | null, gap = 0, chance = true): PassOutcome {
  if (tier === null || !def || tier === "bad" || tier === "awful") return "complete"
  const G = BALANCE.cpu.defenseGap
  // v0.6: without the chance read from positions (defender in the lane or on the passer) a right
  // note never takes the ball: it makes the pass late and covered ("poor"), the receiver keeps it
  if (def === "slide") {
    if (!chance) return "poor"
    return tier === "perfect" ? "intercept" : "weak"
  }
  if (def === "mark") {
    // the line is closed: the receiver gets it late and under cover
    if (gap > G.far) return tier === "perfect" ? "poor" : "complete"
    if (gap > G.near) return tier === "good" ? "complete" : "poor"
    return "poor"
  }
  // press / duel on the passer
  if (gap > G.pressReach) return tier === "good" ? "complete" : "poor"
  if (!chance) return "poor"
  return tier === "perfect" ? "intercept" : tier === "great" ? "weak" : "poor"
}
/** Where to play a pass so it meets the receiver on his run. */
export function leadTarget(from: Vec2, r: { pos: Vec2; vel: Vec2 }, lofted: boolean): Vec2 {
  let t = { x: r.pos.x, y: r.pos.y }
  for (let k = 0; k < 3; k++) {
    const d = Math.max(1, Math.hypot(t.x - from.x, t.y - from.y))
    const travel = lofted || d > 26 ? loftedTime(d) : groundPassTime(d)
    const ahead = Math.min(4, Math.hypot(r.vel.x, r.vel.y) * travel)
    const sp = Math.hypot(r.vel.x, r.vel.y) || 1
    t = { x: r.pos.x + (r.vel.x / sp) * ahead, y: r.pos.y + (r.vel.y / sp) * ahead }
  }
  return { x: Math.min(FIELD.length - 1.5, Math.max(1.5, t.x)), y: Math.min(FIELD.width - 1.5, Math.max(1.5, t.y)) }
}

export function executePass(ctx: MatchContext, plan: PlannedAction, outcome: PassOutcome): ActionResult {
  const { state, bus } = ctx
  const now = state.timeMs
  const passer = state.player(plan.actorId)!
  const receiver = state.player(plan.receiverId)!
  const ball = state.ball
  const from: Vec2 = { x: ball.pos.x, y: ball.pos.y }
  let target: Vec2 = { ...plan.target }
  let intended = receiver.id
  // 0.10: the target was chosen when the note was planned; the receiver has moved since. A pass
  // that reaches its man is played to where he will be (his run, at most a few metres ahead),
  // not to a spot he has to run back to while the ball rolls past him
  if (outcome === "complete" || outcome === "poor") target = leadTarget(from, receiver, plan.lofted)
  if (outcome === "poor") {
    // v0.6: a loose pass misses by the same distance every time; which way is read from the play
    const a = playUnit(state, 41) * Math.PI * 2
    target = { x: target.x + Math.cos(a) * BALANCE.pass.goodOffset, y: target.y + Math.sin(a) * BALANCE.pass.goodOffset }
  } else if (outcome === "weak") {
    const k = 0.45 + 0.17 * playUnit(state, 42)
    target = { x: from.x + (target.x - from.x) * k, y: from.y + (target.y - from.y) * k }
    intended = -1
  } else if (outcome === "out") {
    const toFar = target.y < FIELD.width / 2
    target = { x: target.x + (target.x - from.x) * 0.2, y: toFar ? -4 : FIELD.width + 4 }
    intended = -1
  } else if (outcome === "intercept") {
    const opp = state.teamPlayers(other(passer.side)).filter((o) => !o.isKeeper)
    let cut = state.player(plan.defenderId)
    if (!cut || cut.side === passer.side) {
      let bd = 1e9
      for (const o of opp) {
        const ps = pointSegment(o.pos, from, target)
        const score = ps.d + Math.abs(ps.t - 0.5) * 4
        if (score < bd) {
          bd = score
          cut = o
        }
      }
    }
    if (cut) {
      const ps = pointSegment(cut.pos, from, target)
      const t = Math.min(0.75, Math.max(0.3, ps.t))
      target = { x: from.x + (target.x - from.x) * t, y: from.y + (target.y - from.y) * t }
      intended = cut.id
    } else intended = -1
  }
  const d = Math.max(1, Math.hypot(target.x - from.x, target.y - from.y))
  const lofted = plan.lofted || d > 26
  const travel = lofted ? loftedTime(d) : groundPassTime(d)
  const dx = (target.x - from.x) / d
  const dy = (target.y - from.y) / d
  releaseBall(ctx)
  if (lofted) {
    const v = loftedVelocity(d, travel)
    ball.vx = dx * v.h
    ball.vy = dy * v.h
    ball.vz = v.vz
    ball.state = "airPass"
  } else {
    const sp = groundPassSpeed(d, travel) * (outcome === "weak" ? 0.8 : 1)
    ball.vx = dx * sp
    ball.vy = dy * sp
    ball.vz = 0
    ball.state = "groundPass"
  }
  ball.lastTouchId = passer.id
  ball.lastTouchSide = passer.side
  const arrival = now + travel * 1000
  ball.flight = { kind: "pass", intendedId: intended, protectedUntil: intended >= 0 ? arrival + 600 : now + 250, fromSide: passer.side, startMs: now, from }
  if (outcome === "weak" && !passer.isKeeper) ball.flight.reclaimAfter = now + AGENCY.pass.weakReclaimMs
  if (intended >= 0) {
    const r = state.player(intended)!
    r.ai = "receive"
    r.target.x = target.x
    r.target.y = target.y
    r.arriveBy = arrival - 60
    r.cap = r.maxSpeed
    r.controlReadyAt = outcome === "poor" ? arrival + BALANCE.pass.goodControlDelay * 1000 : 0
  }
  if (outcome !== "complete" && outcome !== "poor" && receiver.ai === "receive") receiver.ai = "formation"
  passer.facing = Math.atan2(dy, dx)
  passer.setAnim("pass", now, 280)
  state.stats[passer.side].passes++
  bus.emit("PASS_STARTED", { from: passer.id, to: intended, lofted, quality: outcome })
  return { nominal: outcome === "complete" || outcome === "poor", detail: outcome }
}

/**
 * v0.6.2: the keeper's release when his time on the ball is up (`AGENCY.keeperHold`). A long ball
 * upfield toward the flank of his most advanced team-mate, read from the play (no roll), that
 * nobody owns: it lands as a dividida, worse than a pass that reaches its man.
 */
export function executeKeeperRelease(ctx: MatchContext, keeperId: number, aheadM: number): Vec2 {
  const { state, bus } = ctx
  const now = state.timeMs
  const keeper = state.player(keeperId)!
  const ball = state.ball
  const from: Vec2 = { x: ball.pos.x, y: ball.pos.y }
  const dir = keeper.side === 0 ? 1 : -1
  let lead = -1e9
  let leadY = HALF_W
  for (const m of state.teamPlayers(keeper.side)) {
    if (m.isKeeper) continue
    const ahead = m.pos.x * dir
    if (ahead > lead) {
      lead = ahead
      leadY = m.pos.y
    }
  }
  const target: Vec2 = { x: clamp(from.x + dir * aheadM, 6, FIELD.length - 6), y: clamp(leadY, 8, FIELD.width - 8) }
  const d = Math.max(1, Math.hypot(target.x - from.x, target.y - from.y))
  const travel = loftedTime(d)
  const v = loftedVelocity(d, travel)
  releaseBall(ctx)
  ball.vx = ((target.x - from.x) / d) * v.h
  ball.vy = ((target.y - from.y) / d) * v.h
  ball.vz = v.vz
  ball.state = "airPass"
  ball.lastTouchId = keeper.id
  ball.lastTouchSide = keeper.side
  ball.flight = { kind: "pass", intendedId: -1, protectedUntil: now + 250, fromSide: keeper.side, startMs: now, from }
  keeper.facing = Math.atan2(target.y - from.y, target.x - from.x)
  keeper.setAnim("pass", now, 280)
  bus.emit("PASS_STARTED", { from: keeper.id, to: -1, lofted: true, quality: "weak" })
  return target
}
