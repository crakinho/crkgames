import type { MatchState } from "./MatchState"

/**
 * v0.6 — small physical details (where inside the goal a shot goes, how a ball spins off a body)
 * read from the play itself: the match time, the ball's position and the detail asked for. The same
 * situation always gives the same detail, whatever the match seed, and no outcome is ever decided
 * here: outcomes come from the rules (quality, execution, position); this only spreads the motion so
 * two plays never look the same.
 */
export function playUnit(state: MatchState, salt: number): number {
  const b = state.ball
  let h = Math.imul(Math.round(state.timeMs) | 0, 0x9e3779b1) >>> 0
  h = Math.imul(h ^ Math.round(b.pos.x * 64), 0x01000193) >>> 0
  h = Math.imul(h ^ Math.round(b.pos.y * 64), 0x01000193) >>> 0
  h = Math.imul(h ^ (salt | 0), 0x01000193) >>> 0
  h = Math.imul(h ^ (h >>> 15), h | 1)
  h ^= h + Math.imul(h ^ (h >>> 7), h | 61)
  return ((h ^ (h >>> 14)) >>> 0) / 4294967296
}

/** `playUnit` mapped to [min, max). */
export const playRange = (state: MatchState, salt: number, min: number, max: number): number => min + (max - min) * playUnit(state, salt)
