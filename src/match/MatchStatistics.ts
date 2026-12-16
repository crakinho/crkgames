import type { RhythmStats, TeamStats } from "../types/match"
import type { Performance } from "./Evaluation"

export interface MatchSummary {
  score: [number, number]
  teams: [TeamStats, TeamStats]
  rhythm: RhythmStats
  accuracy: number
  possession: [number, number]
  /** Musical performance (0.9): weighted accuracy, rank, score. */
  performance?: Performance
}

/** Accuracy: weighted share of successful commands (PERFEITO counts fully, BOM partially). */
export function accuracyOf(r: RhythmStats): number {
  const total = r.perfect + r.great + r.good + r.miss + r.wrong + r.fail
  if (total === 0) return 0
  return Math.round(((r.perfect + r.great * 0.8 + r.good * 0.5) / total) * 100)
}

export function possessionShare(a: TeamStats, b: TeamStats): [number, number] {
  const t = a.possessionMs + b.possessionMs
  if (t <= 0) return [50, 50]
  const p = Math.round((a.possessionMs / t) * 100)
  return [p, 100 - p]
}
