import type { Judgement } from "../../types/commands"

/** Execution quality used by every action. */
export type Tier = "perfect" | "great" | "good" | "bad" | "awful"

export function tierOf(j: Judgement | undefined): Tier {
  switch (j) {
    case "perfect":
      return "perfect"
    case "great":
      return "great"
    case "good":
      return "good"
    case "miss":
    case "wrong":
      return "bad"
    default:
      return "awful"
  }
}

export const tierOk = (t: Tier): boolean => t === "perfect" || t === "great" || t === "good"

/** What the action produced, so the director knows whether its plan chain still holds. */
export interface FoulInfo {
  byId: number
  onId: number
  at: { x: number; y: number }
  penalty: boolean
  /** v0.6: what the infraction was (telemetry and the cause shown). */
  cause: string
}

export interface ActionResult {
  nominal: boolean
  detail: string
  foul?: FoulInfo
}
