import { AGENCY } from "../../config/agency.config"
import { FIELD, HALF_W } from "../../config/field.config"
import type { MatchContext } from "../../match/MatchContext"
import { givePossession } from "../../match/PossessionSystem"
import { clamp } from "../../core/math/Geometry"
import { other } from "../../types/football"

/** A block deflects behind the line from a strike at least this fast (m/s) within this distance (m) of its own goal. */
const BLOCK_BEHIND_SPEED = 18
const BLOCK_BEHIND_M = 18
import { inPenaltyArea, ownGoalX } from "../tactics/FieldZones"

/**
 * Ball-player contacts: planned shot contacts (saves, blocks) and ball claims.
 * While a flight is protected only its intended player may take the ball, so a pass that was
 * executed well is never stolen by an accidental overlap.
 */
export function resolveContacts(ctx: MatchContext): void {
  const { state, bus } = ctx
  const b = state.ball
  const now = state.timeMs
  if (b.ownerId >= 0 || b.state === "dead" || b.state === "out" || b.state === "inGoal") return
  const f = b.flight
  if (f && f.kind === "shot" && f.contactId !== undefined && f.contactId >= 0) {
    const c = state.player(f.contactId)!
    const reach = c.isKeeper ? 1.7 : 1.5
    const zMax = c.isKeeper ? 2.9 : 1.7
    const d = Math.hypot(c.pos.x - b.pos.x, c.pos.y - b.pos.y)
    const lineX = ownGoalX(c.side)
    const atLine = Math.abs(b.pos.x - lineX) < 0.6
    const blockLate = !c.isKeeper && now - (f.startMs ?? now) > 260
    // at the line the keeper's dive covers a few metres, never the whole goal from far away
    if ((d < reach && b.z < zMax) || (c.isKeeper && atLine && d < 3.6) || (f.shotOutcome === "block" && blockLate && d < 4)) {
      shotContact(ctx, c.id, d > reach)
      return
    }
  }
  // claims: nobody touches a shot in flight except its planned contact (handled above)
  if (f && f.kind === "shot" && now < f.protectedUntil) return
  // ball held for a DISPUTA note: the rhythm decides who wins it
  if (f && f.intendedId === -2 && now < f.protectedUntil) return
  const protectedFlight = f && f.intendedId >= 0 && now < f.protectedUntil
  let best = -1
  let bd = 1e9
  for (const p of state.players) {
    if (now < p.stunUntil) continue
    if (p.ai === "celebrate" || p.ai === "setPiece") continue
    // v0.6.2: a keeper never gathers his own pass or release while it leaves his feet: a failed
    // pass of his is a real dividida (before, he took it back on the next step and kept the ball)
    if (p.isKeeper && f && f.kind === "pass" && f.fromSide === p.side && b.lastTouchId === p.id && now - (f.startMs ?? -1e9) < AGENCY.keeperHold.releaseGuardMs) continue
    if (f?.reclaimAfter !== undefined && now < f.reclaimAfter && b.lastTouchId === p.id) continue
    // (0.10: not the first metres of a pass played right next to him: that ball is the receiver's)
    const keeperBox = p.isKeeper && inPenaltyArea(b.pos, ownGoalX(p.side)) && !(protectedFlight && f!.from && Math.hypot(b.pos.x - f!.from.x, b.pos.y - f!.from.y) < 4)
    // a goalkeeper always comes for an opponent's pass rolling through his own box
    if (protectedFlight && p.id !== f!.intendedId && !(keeperBox && f!.fromSide !== p.side)) continue
    const d = Math.hypot(p.pos.x - b.pos.x, p.pos.y - b.pos.y)
    // 0.10: the intended receiver of a pass reaches a bit further (arcade first touch): a right pass
    // no longer rolls past him by a stride (gathered at the control speed, no jump)
    const reach = protectedFlight ? (p.id === f!.intendedId && f!.kind === "pass" ? 1.8 : 1.25) : keeperBox ? 1.3 : 1.0
    const zMax = keeperBox ? 2.6 : protectedFlight ? 2.0 : 1.3
    if (d < reach && b.z < zMax && d < bd) {
      bd = d
      best = p.id
    }
  }
  if (best >= 0) {
    const p = state.player(best)!
    const header = b.z > 1.3
    p.setAnim(header ? "header" : "receive", now, header ? 300 : 180)
    const wasPass = f?.kind === "pass" && f.intendedId === p.id && f.fromSide === p.side
    givePossession(ctx, p, header ? "header" : "control")
    if (wasPass) bus.emit("PASS_COMPLETED", { from: b.lastTouchId, to: p.id })
    b.lastTouchId = p.id
    b.lastTouchSide = p.side
  }
}

/** `stretch`: the contact happens beyond normal reach (a dive at the line): a catch becomes a parry. */
function shotContact(ctx: MatchContext, contactId: number, stretch = false): void {
  const { state, bus } = ctx
  const b = state.ball
  const f = b.flight!
  // v0.6: what happens to the ball comes from the shot itself (its speed and line, where it meets
  // the body), never from a roll
  const inSpeed = Math.hypot(b.vx, b.vy)
  const c = state.player(contactId)!
  const outcome = stretch && f.shotOutcome === "catch" ? "parry" : f.shotOutcome
  const dirOut = c.side === 0 ? -1 : 1 // toward the defender's own goal line
  if (outcome === "catch") {
    // the ball goes into his hands from where it is (attachBall gathers it, no jump)
    b.vx = b.vy = b.vz = 0
    givePossession(ctx, c, "control")
    c.setAnim(Math.abs(c.vel.y) > 2 ? "dive" : "ready", state.timeMs, 500)
    c.stunUntil = state.timeMs + 600
    bus.emit("SHOT_RESOLVED", { side: f.fromSide, outcome: "catch" })
    return
  }
  b.lastTouchId = c.id
  b.lastTouchSide = c.side
  if (outcome === "rebound" || (outcome === "parry" && c.isKeeper)) c.setAnim("dive", state.timeMs, 500)
  // a block close to its own goal from a hard strike goes behind; further out it stays in play
  const blockBehind = outcome === "block" && inSpeed >= BLOCK_BEHIND_SPEED && Math.abs(b.pos.x - ownGoalX(c.side)) < BLOCK_BEHIND_M
  if (outcome === "parry" || blockBehind) {
    // deflected behind the line, outside the posts: corner (wider the harder it came)
    const side = b.pos.y < HALF_W ? -1 : 1
    const ty = HALF_W + side * (FIELD.goalWidth / 2 + clamp(2 + inSpeed * 0.12 + Math.abs(b.vy) * 0.2, 2, 6))
    const tx = ownGoalX(c.side) + dirOut * 2
    const d = Math.max(1, Math.hypot(tx - b.pos.x, ty - b.pos.y))
    b.vx = ((tx - b.pos.x) / d) * 9
    b.vy = ((ty - b.pos.y) / d) * 9
    b.vz = 3
    b.z = Math.max(b.z, 0.3)
  } else {
    // rebound back into play: off the body, away from where it met him, with part of its pace
    b.vx = -dirOut * clamp(inSpeed * 0.3, 5, 9)
    b.vy = clamp(-b.vy * 0.35 + (b.pos.y - c.pos.y) * 2.2, -5, 5)
    b.vz = clamp(inSpeed * 0.1, 1, 3)
  }
  b.state = "loose"
  b.flight = { kind: "deflection", intendedId: -1, protectedUntil: state.timeMs + 250, fromSide: other(c.side) }
  bus.emit("SHOT_RESOLVED", { side: other(c.side), outcome: outcome ?? "block" })
}
