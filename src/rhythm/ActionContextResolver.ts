import { LANE_ACTIONS, type ActionId, type ContextKind } from "../types/commands"
import type { MatchContext } from "../match/MatchContext"
import type { MatchState } from "../match/MatchState"

/**
 * Explicit play context. Entry/exit rules:
 * - SET_PIECE: kickoff, restarts, celebrations (a penalty against the user is CRITICAL_SAVE).
 * - CRITICAL_SAVE: the next note is the goalkeeper's save against a dangerous shot.
 * - ATTACK / DEFENSE: effective possession (owner, or the team a protected pass is meant for).
 * - CONTESTED: loose ball being disputed; otherwise the last valid context is kept.
 */
export function resolveContext(state: MatchState, critical: boolean, contested: boolean): ContextKind {
  if (critical) return "CRITICAL_SAVE"
  if (state.phase !== "play" && !(state.setPiece?.stage === "ready" && state.phase !== "penalty")) {
    if (state.phase === "penalty" && state.setPiece?.side === 1) return "CRITICAL_SAVE"
    return "SET_PIECE"
  }
  const b = state.ball
  if (b.ownerId >= 0) return state.player(b.ownerId)!.side === 0 ? "ATTACK" : "DEFENSE"
  if (b.flight && b.flight.intendedId >= 0 && state.timeMs < b.flight.protectedUntil) return state.player(b.flight.intendedId)!.side === 0 ? "ATTACK" : "DEFENSE"
  if (contested) return "CONTESTED"
  return state.context === "SET_PIECE" ? (state.possession === 1 ? "DEFENSE" : "ATTACK") : state.context
}

export function labelFor(from: ContextKind, to: ContextKind, counter: boolean): string {
  if (to === "ATTACK") return counter ? "CONTRA-ATAQUE" : "ATAQUE"
  if (to === "DEFENSE") return "DEFESA"
  if (to === "CONTESTED") return "DISPUTA"
  if (to === "CRITICAL_SAVE") return "DEFESA CRÍTICA"
  return from === "SET_PIECE" ? "" : "BOLA PARADA"
}

export function updateContext(ctx: MatchContext, critical: boolean, contested: boolean, counter: boolean): void {
  const s = ctx.state
  const next = resolveContext(s, critical, contested)
  if (next === s.context) return
  const from = s.context
  s.context = next
  s.contextSince = s.timeMs
  ctx.bus.emit("CONTEXT_CHANGED", { from, to: next, label: labelFor(from, next, counter) })
}

/** Meaning of the four columns for a context (buttons and receivers show these). */
export function laneActionsFor(c: ContextKind): readonly [ActionId, ActionId, ActionId, ActionId] {
  if (c === "CRITICAL_SAVE") return LANE_ACTIONS.critical
  if (c === "DEFENSE" || c === "CONTESTED") return LANE_ACTIONS.defense
  return LANE_ACTIONS.attack
}
