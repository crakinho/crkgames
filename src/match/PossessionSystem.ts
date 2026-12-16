import type { Player } from "../football/entities/Player"
import type { TeamSide } from "../types/football"
import { FIELD } from "../config/field.config"

/** Last third of the pitch for the side attacking toward x = FIELD.length (m from its own goal). */
const ATTACK_THIRD_X = FIELD.length * (2 / 3)
import type { MatchContext } from "./MatchContext"

/** Gives the ball to a player. Possession (who controls) is independent from momentum. */
export function givePossession(ctx: MatchContext, p: Player, kind: "control" | "header" = "control"): void {
  const { state, bus } = ctx
  const b = state.ball
  const prevSide = state.possession
  const flight = b.flight
  b.ownerId = p.id
  b.state = "possessed"
  b.flight = null
  b.lastTouchId = p.id
  b.lastTouchSide = p.side
  state.carrierId = p.id
  state.possession = p.side
  p.ai = "carry"
  p.arriveBy = 0
  if (flight?.kind === "pass" && flight.fromSide === p.side && flight.intendedId === p.id) {
    state.stats[p.side].passesCompleted++
  }
  bus.emit("BALL_TOUCH", { playerId: p.id, kind })
  if (prevSide !== p.side) {
    // v0.6: every recovery is told by its cause (telemetry)
    const cause =
      state.recoveryCause ??
      (state.phase !== "play" ? "reinício" : flight?.kind === "pass" && flight.fromSide !== p.side ? "passe interceptado" : flight?.kind === "shot" ? (p.isKeeper ? "defesa do goleiro" : "rebote de chute") : "bola solta")
    if (prevSide !== null) state.telemetry.recoveries[p.side][cause] = (state.telemetry.recoveries[p.side][cause] ?? 0) + 1
    state.attackMarked = false
    bus.emit("POSSESSION_CHANGED", { side: p.side, playerId: p.id })
  }
  state.recoveryCause = null
}

/** Ball leaves the carrier's feet (pass, shot, lost duel). */
export function releaseBall(ctx: MatchContext): void {
  const { state } = ctx
  const c = state.carrier
  if (c && c.ai === "carry") c.ai = "formation"
  state.ball.ownerId = -1
  state.carrierId = -1
}

export function trackPossessionTime(ctx: MatchContext, dtMs: number): void {
  const s = ctx.state
  if (s.phase !== "play" || s.possession === null) return
  s.stats[s.possession as TeamSide].possessionMs += dtMs
  // v0.6: an attack = a possession that carries the ball into the last third
  const side = s.possession as TeamSide
  if (!s.attackMarked && (side === 0 ? s.ball.pos.x > ATTACK_THIRD_X : s.ball.pos.x < FIELD.length - ATTACK_THIRD_X)) {
    s.attackMarked = true
    s.telemetry.attacks[side]++
  }
}
