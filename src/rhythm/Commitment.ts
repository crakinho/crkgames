import type { RhythmCommand } from "../types/commands"

/**
 * v0.5 Rhythm Commitment. The track is a contract: from its first exposure a note keeps its column,
 * beat, kind, length and action until it is judged. Planning before that is invisible and free.
 *
 * Exposure is decided on the match clock (lead time), never on the frame: the highways draw a note
 * from `idealMs − 1.02 × leadMs`, so a small margin covers the first frame it can appear in. The
 * same rule holds in replays (it only reads match time).
 */
export const COMMIT_MARGIN = 1.05

/** Is this note already promised to the player (on the track, or being held)? */
export function isCommitted(c: RhythmCommand, nowMs: number, leadMs: number): boolean {
  if (c.holding) return true
  return c.state === "pending" && nowMs >= c.idealMs - leadMs * COMMIT_MARGIN
}

/**
 * Real interruptions of the match (the ball is dead): every pending note may leave the track
 * neutrally (no fail, no combo loss, no penalty). Everything else keeps committed notes.
 */
export const HARD_STOPS = new Set(["goal", "falta", "bola parada", "kickoff", "throwIn", "corner", "goalKick", "freeKick", "penalty", "fim"])
