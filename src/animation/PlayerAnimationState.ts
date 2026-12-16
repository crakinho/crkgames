import type { Player } from "../football/entities/Player"
import type { MatchState } from "../match/MatchState"

/**
 * Chooses the locomotion animation from movement when no action animation is locked.
 * Pure gameplay-side state; the renderer maps it to sprite frames (independent of the AI).
 */
export function updateAnimState(state: MatchState, p: Player): void {
  const now = state.timeMs
  if (now < p.lockUntil) return
  if (p.ai === "celebrate" && state.phase === "goal" && state.player(state.lastScorerId)?.side === p.side) {
    p.setAnim("celebrate", now)
    return
  }
  const sp = p.speed()
  if (p.id === state.carrierId && p.ai === "taker" && state.setPiece?.kind === "throwIn") {
    p.setAnim("throw", now)
    return
  }
  if (sp > 0.45) p.setAnim(p.id === state.carrierId ? "runBall" : "run", now)
  else if (p.isKeeper) {
    const b = state.ball.pos
    p.setAnim(Math.abs(b.x - p.pos.x) < 30 ? "ready" : "idle", now)
  } else p.setAnim("idle", now)
}
