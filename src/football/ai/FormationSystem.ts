import { FIELD, HALF_W } from "../../config/field.config"
import { clamp } from "../../core/math/Geometry"
import type { MatchState } from "../../match/MatchState"
import type { Vec2 } from "../../types/football"
import type { Player } from "../entities/Player"
import { fromProgress, progress } from "../tactics/FieldZones"
import { ATTACK_PUSH, ATTACK_WIDTH, isDefender } from "../tactics/TacticalRoles"

/**
 * Dynamic formation target: the team block slides with the ball, pushes up when attacking,
 * drops and compacts when defending. Computed in "progress" space, then mirrored per side.
 */
export function formationTarget(state: MatchState, p: Player, attacking: boolean): Vec2 {
  const side = p.side
  const base = state.formations[side].base[p.slot]
  const ball = state.ball.pos
  const ballPr = progress(side, ball.x)
  const ballY = side === 0 ? ball.y : FIELD.width - ball.y
  let x: number
  let y: number
  if (attacking) {
    x = base.x + ATTACK_PUSH[p.role] + (ballPr - FIELD.length * 0.38) * 0.55
    y = HALF_W + (base.y - HALF_W) * ATTACK_WIDTH[p.role] + (ballY - HALF_W) * 0.18
  } else {
    x = base.x * 0.92 + (ballPr - FIELD.length * 0.5) * 0.5
    y = HALF_W + (base.y - HALF_W) * 0.82 + (ballY - HALF_W) * 0.32
    if (isDefender(p.role)) x = Math.min(x, ballPr - 4)
    else x = Math.min(x, ballPr + 2)
    // ball near our box: the block narrows and protects the central lane
    if (ballPr < 32) {
      y = HALF_W + (y - HALF_W) * 0.6 + (ballY - HALF_W) * 0.15
      if (isDefender(p.role)) x = Math.min(x, 7 + (ballPr - 6) * 0.4)
    }
  }
  // Defensive line never deeper than the edge of the goal area; forwards never beyond the last line.
  x = clamp(x, isDefender(p.role) ? 6 : 10, FIELD.length - (attacking ? 8 : 30))
  y = clamp(y, 2.5, FIELD.width - 2.5)
  return { x: fromProgress(side, x), y: side === 0 ? y : FIELD.width - y }
}
