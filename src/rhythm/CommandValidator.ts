import type { MatchState } from "../match/MatchState"
import type { PlannedAction } from "../types/match"

/**
 * A plan chain stays valid while its first action still belongs to the player who has
 * (or is about to receive) the ball, on the side that owns it.
 */
export function chainStillValid(state: MatchState, chain: PlannedAction[]): boolean {
  if (!chain.length) return true
  const first = chain[0]
  const b = state.ball
  if (first.kind === "duel") return b.ownerId < 0
  if (state.possession !== first.side && b.ownerId >= 0) return false
  if (b.ownerId >= 0) return b.ownerId === first.actorId
  const f = b.flight
  if (!f) return false
  if (f.intendedId === first.actorId) return true
  // the ball is travelling toward the receiver of an executed pass that precedes the chain
  return false
}

/** Commands this close to their ideal time are faded out rather than swapped for new ones. */
export const isLocked = (p: PlannedAction, nowMs: number, lockMs: number): boolean => p.idealMs - nowMs < lockMs
