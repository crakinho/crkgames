import { BALANCE } from "../../config/balance.config"
import type { MatchContext } from "../../match/MatchContext"
import { givePossession, releaseBall } from "../../match/PossessionSystem"
import type { ActionId } from "../../types/commands"
import type { Player } from "../entities/Player"
import type { FoulInfo, Tier } from "./ActionTier"
import { foulCheck } from "./TackleAction"
import { playUnit } from "../../match/PlayVariation"

/** Shared building blocks for the four defensive actions. Each one has its own animation. */
export const DEF_ANIM: Record<string, "tackle" | "slide" | "guard" | "duel"> = { mark: "guard", press: "tackle", slide: "slide", duel: "duel" }

/**
 * Short burst toward a point next to `target` (no teleport): the defender keeps running with
 * physical acceleration for a fraction of a second, then returns to his collective role.
 */
export function bringClose(def: Player, target: Player, dist = 1.3, nowMs = 0): void {
  const gap = Math.hypot(def.pos.x - target.pos.x, def.pos.y - target.pos.y)
  if (gap <= dist) return
  const k = (gap - dist) / gap
  def.ai = "lunge"
  def.target.x = def.pos.x + (target.pos.x - def.pos.x) * k
  def.target.y = def.pos.y + (target.pos.y - def.pos.y) * k
  def.arriveBy = nowMs + Math.min(700, Math.max(250, gap * 90))
  def.cap = def.maxSpeed * 1.35
}

/** Physical knock-back (velocity impulse, then a short stagger). */
export function knockBack(p: Player, fromX: number, fromY: number, speed: number, nowMs: number, ms: number): void {
  const dx = p.pos.x - fromX
  const dy = p.pos.y - fromY
  const d = Math.hypot(dx, dy) || 1
  p.vel.x = (dx / d) * speed
  p.vel.y = (dy / d) * speed
  p.stunUntil = Math.max(p.stunUntil, nowMs + ms)
}

/** Reach of a tackle: beyond it the ball is poked toward the defender instead of jumping to him. */
const TACKLE_REACH = 1.7

export function steal(ctx: MatchContext, def: Player, from: Player, anim: "tackle" | "slide", cause?: string): void {
  const { state } = ctx
  state.recoveryCause = cause ?? (anim === "slide" ? "carrinho" : "desarme")
  const now = state.timeMs
  const gap = Math.hypot(def.pos.x - from.pos.x, def.pos.y - from.pos.y)
  bringClose(def, from, 0.9, now)
  def.setAnim(anim, now, anim === "slide" ? 520 : 300)
  from.stunUntil = now + 520
  from.setAnim("fall", now, 520)
  state.stats[def.side].tacklesWon++
  if (gap > TACKLE_REACH) {
    // the ball is knocked away from the carrier and rolls to the defender's run
    const b = state.ball
    releaseBall(ctx)
    const tx = def.target.x
    const ty = def.target.y
    const d = Math.max(0.5, Math.hypot(tx - b.pos.x, ty - b.pos.y))
    const t = Math.max(0.25, Math.min(0.7, d / 9))
    b.vx = ((tx - b.pos.x) / d) * (d / t) * 1.1
    b.vy = ((ty - b.pos.y) / d) * (d / t) * 1.1
    b.vz = 0
    b.state = "groundPass"
    b.flight = { kind: "deflection", intendedId: def.id, protectedUntil: now + t * 1000 + 500, fromSide: def.side }
    b.lastTouchId = def.id
    b.lastTouchSide = def.side
    return
  }
  givePossession(ctx, def)
}

/** Ball pops between two players: a dividida that the director turns into a DISPUTA note. */
export function popLoose(ctx: MatchContext, near: Player, strength = 1): void {
  const { state } = ctx
  const b = state.ball
  releaseBall(ctx)
  // v0.6: the ball pops away from the player it came off, the exact angle read from the play (no roll)
  // (at his feet: ahead of him, the way he was going)
  const dx = b.pos.x - near.pos.x
  const dy = b.pos.y - near.pos.y
  const away = Math.hypot(dx, dy) > 0.15 ? Math.atan2(dy, dx) : Math.hypot(near.vel.x, near.vel.y) > 0.3 ? Math.atan2(near.vel.y, near.vel.x) : near.side === 0 ? 0 : Math.PI
  const a = away + (playUnit(state, 11) - 0.5) * 1.4
  state.recoveryCause = null
  const sp = (2 + 2 * playUnit(state, 12)) * strength
  b.vx = Math.cos(a) * sp
  b.vy = Math.sin(a) * sp
  b.vz = 0.4 + 1.2 * playUnit(state, 13)
  b.state = "contested"
  b.flight = null
  b.lastTouchId = near.id
  b.lastTouchSide = near.side
}

/** Defender beaten: left behind and slow to recover (longer for risky actions). */
export function beaten(ctx: MatchContext, def: Player, action: ActionId): void {
  const now = ctx.state.timeMs
  const ms = action === "slide" ? 1100 : action === "duel" ? 850 : action === "press" ? 650 : 500
  def.stunUntil = now + ms
  if (action === "slide") def.setAnim("slide", now, 800)
  else if (action === "duel") def.setAnim("fall", now, 650)
}

/**
 * A missed CARRINHO or DISPUTA is a foul when the contact really happens (v0.5, no roll): a slide
 * from behind the carrier, or a body challenge right on him; inside the box it is a penalty.
 */
export function riskyFoul(ctx: MatchContext, def: Player, on: Player, action: ActionId, tier: Tier): FoulInfo | null {
  // v0.6: only a challenge that was made can be a foul. A note not played (or the wrong column) is
  // no challenge at all; a mistimed one (late or early: "bad") can be, if the contact is real.
  if (tier !== "bad") return null
  const gap = Math.hypot(def.pos.x - on.pos.x, def.pos.y - on.pos.y)
  const behind = (def.pos.x - on.pos.x) * (on.side === 1 ? 1 : -1) > BALANCE.defenseChance.behindTol
  const contact = action === "slide" ? gap < 2.6 && (behind || tier === "bad") : action === "duel" ? gap < 1.5 && tier === "bad" : false
  return contact ? foulCheck(ctx, def, on, 0, action === "slide" ? (behind ? "carrinho por trás" : "carrinho atrasado") : "disputa atrasada") : null
}
