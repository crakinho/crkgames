import { FIELD, HALF_W } from "../../config/field.config"
import { clamp } from "../../core/math/Geometry"
import type { MatchState } from "../../match/MatchState"
import type { Player } from "../entities/Player"
import { inPenaltyArea, ownGoalX } from "../tactics/FieldZones"

/** Keeper positioning: on the line between ball and goal center, stepping out as the ball nears. */
export function keeperTarget(state: MatchState, gk: Player): void {
  if (gk.ai === "keeper" && gk.arriveBy > state.timeMs) return
  const gx = ownGoalX(gk.side)
  const dir = gk.side === 0 ? 1 : -1
  const b = state.ball.pos
  const ball = state.ball
  // sweeper: comes off the line for an opponent's pass running through his box
  if (ball.ownerId < 0 && ball.flight?.kind === "pass" && ball.flight.fromSide !== gk.side && inPenaltyArea(b, gx)) {
    gk.target.x = b.x + ball.vx * 0.25
    gk.target.y = b.y + ball.vy * 0.25
    gk.arriveBy = 0
    gk.ai = "formation"
    return
  }
  const d = Math.hypot(b.x - gx, b.y - HALF_W)
  const out = clamp(1 + (40 - d) * 0.07, 0.8, 4.5)
  const t = clamp(0.4 - d / 200, 0.12, 0.38)
  const tx = gx + dir * out
  let ty = HALF_W + (b.y - HALF_W) * t
  // 0.10: the CPU keeper covers the angle by difficulty: same depth as before, but sideways onto the
  // line from the ball to the goal centre (narrows the shooter's goal; the shooter's room says how much)
  const k = gk.side === 1 ? state.tactics.keeperAngle : 0
  const ax = Math.abs(b.x - gx)
  if (k > 0 && ax > out + 0.5) ty += (HALF_W + (b.y - HALF_W) * (out / ax) - ty) * k
  gk.target.x = tx
  gk.target.y = clamp(ty, HALF_W - FIELD.goalWidth / 2 + 0.6, HALF_W + FIELD.goalWidth / 2 - 0.6)
  gk.arriveBy = 0
  gk.ai = "formation"
}
