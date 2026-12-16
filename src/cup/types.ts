import type { DifficultyId } from "../config/difficulty.config"

export type CupStage = "group" | "semi" | "final" | "done"

/** How a knockout match was decided. */
export interface CupMatchDecision {
  /** Regular time level, then extra time was played. */
  extraTime: boolean
  /** The extra time ended with a golden goal. */
  goldenGoal: boolean
  /** Rhythm duel hits [home, away] and rounds played, when it got that far. */
  /** `byPrecision`: decided past the round limit by the accumulated timing (v0.6). `lot`: saves before v0.6 (a draw decided it then). */
  duel?: { hits: [number, number]; rounds: number; byPrecision?: boolean; lot?: boolean }
}

export interface CupMatch {
  id: string
  stage: Exclude<CupStage, "done">
  /** Group index (group stage only). */
  group?: number
  /** 1–3 group rounds, 4 semifinals, 5 final. */
  round: number
  home: string
  away: string
  /** Final score, extra time included (the duel is not a goal). */
  score?: [number, number]
  decision?: CupMatchDecision
  /** Knockout winner id (also set for group wins; null for a group draw). */
  winner?: string | null
}

export interface CupState {
  version: 1
  seed: number
  team: string
  difficulty: DifficultyId
  /** Match duration in seconds (the game's option when the cup started). */
  duration: number
  groups: string[][]
  matches: CupMatch[]
  stage: CupStage
  /** Round the last results screen shows (the round of the player's last match). */
  lastRound: number
  /** Player out of the cup (the rest is simulated to the end). */
  eliminated: boolean
  champion?: string
  /** A knockout match of the player that ended level after extra time: its duel is still to play. */
  pendingDuel?: { matchId: string; score: [number, number] }
  /** ISO date. */
  startedAt: string
}

export interface StandingRow {
  team: string
  played: number
  won: number
  drawn: number
  lost: number
  gf: number
  ga: number
  gd: number
  points: number
  /** The last criterion that separated this team from the next one (for tests and the report). */
  decidedBy?: "points" | "gd" | "gf" | "h2h" | "lot"
}
