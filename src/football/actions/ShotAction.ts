import { playRange } from "../../match/PlayVariation"
import { PACE } from "../../config/tempo.config"
import { BALANCE } from "../../config/balance.config"
import { FIELD, HALF_W } from "../../config/field.config"
import { clamp, pointSegment } from "../../core/math/Geometry"
import type { MatchState } from "../../match/MatchState"
import type { MatchContext } from "../../match/MatchContext"
import { releaseBall } from "../../match/PossessionSystem"
import { formWindow } from "../../match/FormSystem"
import type { ShotOutcome } from "../../types/events"
import type { ActionId } from "../../types/commands"
import { other, type TeamSide, type Vec2 } from "../../types/football"
import type { PlannedAction } from "../../types/match"
import { GRAVITY } from "../physics/BallPhysics"
import { attackGoalX, shotAngle } from "../tactics/FieldZones"
import { closest } from "../ai/TeamAI"
import type { ActionResult, Tier } from "./ActionTier"
import type { Judgement } from "../../types/commands"
import { type ShotPrecision } from "../../config/shot.config"
import { AGENCY } from "../../config/agency.config"
import { decideFinish, decideSave, executionOf, needFor, shotOpportunity, type ShotDecision, type ShotOpportunity } from "../../match/ShotOpportunity"

export function shotDistance(side: TeamSide, p: Vec2): number {
  return Math.hypot(attackGoalX(side) - p.x, HALF_W - p.y)
}

/**
 * A clear chance: close, central, decent angle and (when the state is given) no defender
 * standing in the shooting lane. Beating a marker (DRIBLE) is how a lane gets cleared.
 */
export function isClearChance(side: TeamSide, p: Vec2, state?: MatchState): boolean {
  if (!(shotDistance(side, p) <= BALANCE.shot.clearChanceDistance && Math.abs(p.y - HALF_W) <= BALANCE.shot.clearChanceHalfWidth && shotAngle(side, p) >= 0.3)) return false
  if (!state) return true
  const goal = { x: attackGoalX(side), y: HALF_W }
  for (const o of state.teamPlayers(other(side))) {
    if (o.isKeeper || state.timeMs < o.stunUntil) continue
    if (Math.hypot(o.pos.x - p.x, o.pos.y - p.y) < 2.4) return false
    const ps = pointSegment(o.pos, p, goal)
    if (ps.t > 0.05 && ps.t < 0.95 && ps.d < 1.2 + ps.t * 1.5) return false
  }
  return true
}

/**
 * Tactical quality of the shooting position (0..1): defenders tight on the shooter and bodies in
 * the shooting lane make any shot worse, however well it is struck; a keeper set on the line
 * between ball and goal narrows it a little more. Rhythm decides the execution, this decides the room.
 */
export function shotPressure(state: MatchState, side: TeamSide, from: Vec2): number {
  const goal = { x: attackGoalX(side), y: HALF_W }
  const P = BALANCE.shot.pressure
  let f = 1
  let tight = 0
  let lane = 0
  for (const o of state.teamPlayers(other(side))) {
    if (state.timeMs < o.stunUntil) continue
    if (o.isKeeper) {
      const ps = pointSegment(o.pos, from, goal)
      if (ps.t > 0.75 && ps.d < 1.2) f *= P.keeperSet
      continue
    }
    // v0.6.1: the same reading as shotOpportunity (a defender left behind no longer blocks the strike)
    const dd = Math.hypot(o.pos.x - from.x, o.pos.y - from.y)
    if (dd < P.tightRadius && ((o.pos.x - from.x) * (side === 0 ? 1 : -1) > -AGENCY.shot.trailM || dd < AGENCY.shot.onHimM)) tight++
    else {
      const ps = pointSegment(o.pos, from, goal)
      if (ps.t > 0.08 && ps.t < 0.92 && ps.d < 0.9 + ps.t * 1.2) lane++
    }
  }
  f *= P.tight ** Math.min(2, tight) * P.lane ** Math.min(2, lane)
  return f
}

/**
 * v0.5: a build-up without errors in the last main notes (any mix of PERFEITO, ÓTIMO and BOM):
 * a good, varied play is enough, three PERFEITO and high momentum are no longer required.
 */
export function cleanBuildUp(state: MatchState, commandId: number): boolean {
  const js = formWindow(state, commandId)
  return js.length >= 2 && js.every((j) => j === "perfect" || j === "great" || j === "good")
}

/**
 * Outcome of the user's shot (v0.5, deterministic): the opportunity (`opp`, the same evaluation the
 * player saw before the bar; evaluated now when absent) against the execution (note, precision bar,
 * set-up touch, power). Same situation + same judgement + same execution = same outcome.
 */
export function decideUserShot(ctx: MatchContext, from: Vec2, tier: Tier, commandId = -1, prep?: Judgement, precision?: ShotPrecision, out?: { chance: number; decision?: ShotDecision }, opp?: ShotOpportunity, extra = 0): ShotOutcome {
  const o = opp ?? shotOpportunity(ctx.state, 0, from, cleanBuildUp(ctx.state, commandId))
  const exec = Math.min(1, executionOf(tier, precision, prep) + extra)
  const d = decideFinish(o, exec, AGENCY.shot.keeper[ctx.difficulty.id])
  if (out) {
    out.chance = o.quality
    out.decision = d
  }
  return d.outcome
}

/**
 * How close a strike comes to scoring (0..1; 1 = goal): the execution over what the opportunity
 * needs. Monotonic in the precision tier and the note; kept for the HUD, tests and telemetry.
 */
export function userShotChance(ctx: MatchContext, from: Vec2, tier: Tier, commandId = -1, prep?: Judgement, precision?: ShotPrecision): number {
  const o = shotOpportunity(ctx.state, 0, from, cleanBuildUp(ctx.state, commandId))
  const need = needFor(o.quality, AGENCY.shot.keeper[ctx.difficulty.id])
  const e = executionOf(tier, precision, prep)
  return e >= need ? 1 : Math.min(0.99, e / need)
}

/**
 * Opponent shot against the user's answer (v0.5, deterministic). DEFESA (the keeper's critical
 * note): a perfect save always stops it, ÓTIMO / BOM give a partial save or a rebound, a missed one
 * lets the chance decide. CARRINHO PERFEITO / ÓTIMO blocks. Otherwise the opponent's finish (by
 * level) meets the same rule as the user's. `_atGoalStreak` no longer adds a second punishment.
 */
export function decideCpuShot(ctx: MatchContext, from: Vec2, def: ActionId | undefined, tier: Tier | null, _atGoalStreak = false, _commandId = -1, pressure = 0): ShotOutcome {
  // v0.6: pressure from the user's right notes along the CPU's move takes from the chance's quality
  const raw = shotOpportunity(ctx.state, 1, from)
  const o = pressure > 0 ? { ...raw, quality: Math.max(0, raw.quality - pressure) } : raw
  const id = ctx.difficulty.id
  if (def === "save") return decideSave(o, tier, id)
  if (def === "slide" && tier && (tier === "perfect" || tier === "great")) return "block"
  const exec = AGENCY.cpu.finish[id] - (def === "slide" && tier === "good" ? AGENCY.cpu.slideGood : 0)
  return decideFinish(o, exec, 0).outcome
}
/** Launches the shot along a trajectory that physically produces the decided outcome. */
export function executeShot(ctx: MatchContext, plan: PlannedAction, outcome: ShotOutcome, header: boolean): ActionResult {
  const { state, bus } = ctx
  const now = state.timeMs
  const shooter = state.player(plan.actorId)!
  const side = shooter.side
  const defSide = other(side)
  const gk = state.teams[defSide].keeper
  const b = state.ball
  const from = { x: b.pos.x, y: b.pos.y }
  const gx = attackGoalX(side)
  const dir = side === 0 ? 1 : -1
  const half = FIELD.goalWidth / 2
  // v0.6: the line of the shot follows the play, never a roll. A goal or a post goes to the side
  // the keeper left open (the far post when he is central); a save goes toward the keeper; a shot
  // off target drifts across the face from the shooter's side. Only the exact point inside that
  // side is spread by `u` (read from the play): the outcome was decided before and never changes.
  const openSide = gk.pos.y < HALF_W - 0.15 ? 1 : gk.pos.y > HALF_W + 0.15 ? -1 : from.y < HALF_W ? 1 : -1
  const keeperSide = gk.pos.y >= HALF_W ? 1 : -1
  const acrossSide = from.y < HALF_W ? 1 : -1
  const u = (k: number, lo: number, hi: number) => playRange(state, 60 + k, lo, hi)
  let sgn = openSide
  let aimY = HALF_W
  let aimZ = 1
  let contactId = -1
  switch (outcome) {
    case "goal":
      aimY = HALF_W + sgn * u(1, 0.8, half - 0.55)
      aimZ = u(2, 0.25, 2.0)
      break
    case "catch":
    case "parry":
    case "rebound": {
      // a saved shot goes where the keeper can get to it: around him when he is near his line
      const home = Math.abs(gk.pos.x - gx) < 6
      const c = home ? gk.pos.y : HALF_W
      sgn = keeperSide
      aimY = clamp(c + sgn * u(3, 0, home ? 1.5 : 2.4), HALF_W - half + 0.4, HALF_W + half - 0.4)
      aimZ = u(4, 0.3, 1.7)
      contactId = gk.id
      break
    }
    case "post":
      aimY = HALF_W + sgn * half
      aimZ = u(5, 0.5, 1.6)
      break
    case "wide":
      sgn = acrossSide
      aimY = HALF_W + sgn * u(6, half + 0.9, half + 6)
      aimZ = u(7, 0.4, 3.4)
      break
    case "block": {
      sgn = -acrossSide
      aimY = HALF_W + sgn * u(8, 0, 2.5)
      aimZ = 0.4
      const [blk] = closest(state.teamPlayers(defSide).filter((p) => !p.isKeeper), from.x + dir * 3, from.y, 1)
      const named = state.player(plan.defenderId)
      const cand = named && named.side === defSide && !named.isKeeper ? named : blk
      // a block needs a defender who can reach the ball's path 2.2 m in front of the shooter in time
      const reachable = (q: typeof cand) => {
        if (!q) return false
        const k = 2.2 / Math.max(2.2, Math.hypot(gx - from.x, aimY - from.y))
        return Math.hypot(from.x + (gx - from.x) * k - q.pos.x, from.y + (aimY - from.y) * k - q.pos.y) / (q.maxSpeed * 1.4) < 0.45
      }
      const blocker = reachable(cand) ? cand : reachable(blk) ? blk : undefined
      if (!blocker) {
        // nobody can get there: the pressure only drags the shot wide
        outcome = "wide"
        sgn = acrossSide
        aimY = HALF_W + sgn * u(9, half + 0.9, half + 5)
        aimZ = u(10, 0.4, 2.6)
      } else {
        contactId = blocker.id
        const k = 2.2 / Math.max(2.2, Math.hypot(gx - from.x, aimY - from.y))
        blocker.target.x = from.x + (gx - from.x) * k
        blocker.target.y = from.y + (aimY - from.y) * k
        blocker.cap = blocker.maxSpeed * 1.4
        blocker.arriveBy = now + 150
        blocker.ai = "keeper"
        blocker.setAnim("slide", now, 650)
      }
      break
    }
  }
  const KEEPER_RUSH = 12
  const saveOutcome = () => outcome === "catch" || outcome === "parry" || outcome === "rebound"
  let aim = { x: gx + dir * 0.3, y: aimY }
  let d = Math.hypot(aim.x - from.x, aim.y - from.y)
  let speed = (header ? 15 : clamp(20 + d * 0.25, 20, 28)) * PACE.ball * (plan.power ?? 1)
  let t = d / speed
  // a save needs a keeper who can reach the ball somewhere on its path; if not, the shot is off target
  let meet: { x: number; y: number; t: number } | null = null
  if (saveOutcome()) {
    const cross = { x: gx - dir * 0.7, y: from.y + (aimY - from.y) * ((d - 0.7) / d) }
    if (Math.hypot(cross.x - gk.pos.x, cross.y - gk.pos.y) / KEEPER_RUSH <= t * 0.9 || Math.hypot(cross.x - gk.pos.x, cross.y - gk.pos.y) < 1.5) meet = { ...cross, t: t * 0.75 }
    else
      for (let s = 0.3; s <= 1; s += 0.05) {
        const px = from.x + (aim.x - from.x) * s
        const py = from.y + (aim.y - from.y) * s
        if (Math.hypot(px - gk.pos.x, py - gk.pos.y) / KEEPER_RUSH <= s * t) {
          meet = { x: px, y: py, t: s * t * 0.9 }
          break
        }
      }
    if (!meet) {
      outcome = "wide"
      contactId = -1
      sgn = acrossSide
      aimY = HALF_W + sgn * u(11, half + 0.9, half + 5)
      aimZ = u(12, 0.4, 2.6)
      aim = { x: gx + dir * 0.3, y: aimY }
      d = Math.hypot(aim.x - from.x, aim.y - from.y)
      speed = (header ? 15 : clamp(20 + d * 0.25, 20, 28)) * PACE.ball * (plan.power ?? 1)
      t = d / speed
    }
  }
  releaseBall(ctx)
  b.vx = ((aim.x - from.x) / d) * speed
  b.vy = ((aim.y - from.y) / d) * speed
  b.vz = (aimZ + (GRAVITY * t * t) / 2) / t
  b.z = header ? 1.9 : 0.05
  b.state = "shot"
  b.lastTouchId = shooter.id
  b.lastTouchSide = side
  b.flight = { kind: "shot", intendedId: contactId, protectedUntil: now + t * 1000 + 450, shotOutcome: outcome, contactId, fromSide: side, startMs: now }
  // keeper reaction: reaches the ball on saves (rushing out to its path when off his line), dives too late on goals
  const cross = { x: gx - dir * 0.7, y: from.y + (aimY - from.y) * ((d - 0.7) / d) }
  if (saveOutcome() && meet) {
    gk.ai = "keeper"
    gk.target.x = meet.x
    gk.target.y = meet.y
    gk.arriveBy = now + meet.t * 1000
    gk.cap = KEEPER_RUSH
    if (Math.abs(cross.y - gk.pos.y) > 1.3 || aimZ > 1.6) gk.setAnim("dive", now + Math.max(0, t * 1000 - 380), t * 1000 + 500)
  } else if (outcome === "goal" && Math.abs(aimY - gk.pos.y) > 1) {
    gk.ai = "keeper"
    gk.target.x = cross.x
    gk.target.y = gk.pos.y + (aimY - gk.pos.y) * 0.65
    gk.arriveBy = now + t * 1000 + 200
    gk.cap = 5
    gk.setAnim("dive", now, t * 1000 + 700)
  }
  shooter.setAnim(header ? "header" : "shoot", now, header ? 420 : 380)
  const st = state.stats[side]
  st.shots++
  if (outcome === "goal" || outcome === "catch" || outcome === "parry" || outcome === "rebound") st.onTarget++
  bus.emit("SHOT_EXECUTED", { playerId: shooter.id, side, outcome, from })
  return { nominal: true, detail: "shot-" + outcome }
}
