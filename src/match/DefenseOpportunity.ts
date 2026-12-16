import { BALANCE } from "../config/balance.config"
import { pointSegment } from "../core/math/Geometry"
import type { Player } from "../football/entities/Player"
import type { ActionId } from "../types/commands"
import type { ActionKind } from "../types/match"
import type { Vec2 } from "../types/football"

/**
 * 0.11 P2 — can the user's defensive note win the ball? Decided once, when the note is created
 * (what the player sees is what counts: it is frozen on the plan and drawn on the note).
 *
 * Positioning: the user defends the goal at x = 0, so a defender is goal-side when his x is not
 * beyond the carrier's by more than `behindTol`; a beaten defender (behind the carrier) has no
 * chance to take the ball with a DISPUTA or a PRESSÃO. Opportunity: the defender has to be able to
 * reach the carrier by the note's beat — his distance now, minus what he closes in the time left.
 *
 * `leadMs`: time from now to the note's beat.
 */
export function defenseChance(action: ActionId, kind: ActionKind, defender: Player, carrierAt: Vec2, passTarget: Vec2 | undefined, leadMs: number): boolean {
  const C = BALANCE.defenseChance
  const approach = C.approachSpeed * Math.min(C.approachCapS, Math.max(0, leadMs / 1000))
  const gap = Math.hypot(defender.pos.x - carrierAt.x, defender.pos.y - carrierAt.y) - approach
  const goalSide = defender.pos.x <= carrierAt.x + C.behindTol
  // MARCAÇÃO closes lanes and slows the play; it never promises the ball (its own distance rule
  // to the receiver, in decideCpuPass, already depends on positioning), so it carries no mark
  if (action === "mark") return false
  if (kind === "pass" && passTarget) {
    const lane = pointSegment(defender.pos, carrierAt, passTarget)
    if (lane.t > 0.1 && lane.t < 0.9 && lane.d - approach * 0.5 <= C.laneReach) return true
    // PRESSÃO / DISPUTA right on the passer can still force a bad pass to be cut
    return (action === "press" || action === "duel") && gap <= C.pressReach && goalSide
  }
  if (action === "duel") return gap <= C.duelReach && goalSide
  if (action === "slide") return gap <= C.slideReach
  if (action === "press") return gap <= C.pressReach && goalSide
  return false
}

/** Loose ball: the user's athlete is close enough, compared with the opponent, to win it. */
export function looseChance(user: Player, cpu: Player, ball: Vec2): boolean {
  const du = Math.hypot(user.pos.x - ball.x, user.pos.y - ball.y)
  const dc = Math.hypot(cpu.pos.x - ball.x, cpu.pos.y - ball.y)
  return du <= dc + BALANCE.defenseChance.looseMargin
}
