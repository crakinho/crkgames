import { sectorOf } from "../../football/tactics/TacticalProgression"
import type { MatchState } from "../../match/MatchState"
import type { MusicMode, MusicSnapshot } from "./MusicDirector"

/** Reads the match into what the arrangement needs (sector from the user's point of view). */
export function musicSnapshot(state: MatchState, combo: number): MusicSnapshot {
  const sec = sectorOf(0, state.ball.pos.x)
  const attacking = state.possession === 0
  const level = attacking ? (sec <= 1 ? 1 : sec <= 3 ? 2 : 3) : sec <= 1 ? 0 : 1
  let mode: MusicMode = "play"
  if (state.phase === "finished") mode = "idle"
  else if (state.context === "CRITICAL_SAVE" || (state.phase === "penalty" && state.setPiece?.side === 1)) mode = "critical"
  else if (state.phase === "penalty") mode = "critical"
  else if (state.phase === "goal") mode = state.teams[0].players.some((p) => p.id === state.lastScorerId) ? "goalFor" : "goalAgainst"
  else if (state.phase !== "play") mode = "setPiece"
  return { level, combo, errorStreak: state.errorStreak, mode, special: state.timeMs < state.special.musicUntil }
}
