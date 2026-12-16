import type { DifficultyConfig } from "../config/difficulty.config"
import type { EventBus } from "../core/EventBus"
import type { SeededRandom } from "../core/SeededRandom"
import type { GameEvents } from "../types/events"
import type { MatchState } from "./MatchState"

/** Shared handles passed to simulation systems (no globals). */
export interface MatchContext {
  state: MatchState
  bus: EventBus<GameEvents>
  rng: SeededRandom
  difficulty: DifficultyConfig
  /** Reverse Highway: tempo profile, phrase input types. */
  reverse?: boolean
}
