import { EVALUATION, type Rank } from "../config/evaluation.config"
import type { EventBus } from "../core/EventBus"
import type { GameEvents } from "../types/events"
import type { RhythmStats } from "../types/match"

/** Musical performance of a match (results screen, records). */
export interface Performance {
  /** Weighted accuracy, 0..100 with one decimal; notes cancelled by the director are not in it. */
  accuracy: number
  rank: Rank
  score: number
  maxCombo: number
  judged: number
  perfect: number
  great: number
  good: number
  /** MISS + WRONG + FAIL. */
  misses: number
  holdsComplete: number
  holdsTotal: number
  specials: number
}

export function weightedAccuracy(r: Pick<RhythmStats, "perfect" | "great" | "good" | "miss" | "wrong" | "fail">): number {
  const total = r.perfect + r.great + r.good + r.miss + r.wrong + r.fail
  if (!total) return 0
  const W = EVALUATION.weights
  return Math.round(((r.perfect * W.perfect + r.great * W.great + r.good * W.good) / total) * 1000) / 10
}

export function rankOf(accuracy: number, misses: number, judged: number): Rank {
  if (!judged) return EVALUATION.lowest as Rank
  for (const r of EVALUATION.ranks) if (accuracy >= r.min && (!r.clean || misses === 0)) return r.rank as Rank
  return EVALUATION.lowest as Rank
}

/** Combo multiplier of a hit made with this combo. */
export const comboMultiplier = (combo: number): number => Math.min(EVALUATION.comboMax, 1 + Math.floor(combo / EVALUATION.comboStep) * EVALUATION.comboBonus)

/** Keeps the performance score during a match from the judged notes, holds and specials. */
export class ScoreKeeper {
  score = 0
  specials = 0
  private unsub: (() => void)[] = []

  constructor(bus: EventBus<GameEvents>, combo: () => number) {
    this.unsub.push(
      bus.on("COMMAND_EVALUATED", ({ command, judgement }) => {
        const pts = (EVALUATION.points as Record<string, number>)[judgement] ?? 0
        if (!pts) return
        this.score += Math.round(pts * (command.role === "sub" ? EVALUATION.subShare : 1) * comboMultiplier(combo()))
      }),
      bus.on("HOLD_ENDED", ({ result }) => {
        if (result === "complete") this.score += EVALUATION.holdComplete
      }),
      bus.on("SPECIAL_ACTIVATED", () => {
        this.specials++
        this.score += EVALUATION.special
      }),
    )
  }

  dispose(): void {
    this.unsub.forEach((u) => u())
  }
}

export function evaluate(r: RhythmStats, holds: { complete: number; broken: number; system: number }, score: number, specials: number): Performance {
  const accuracy = weightedAccuracy(r)
  const misses = r.miss + r.wrong + r.fail
  const judged = r.perfect + r.great + r.good + misses
  return {
    accuracy,
    rank: rankOf(accuracy, misses, judged),
    score,
    maxCombo: r.maxCombo,
    judged,
    perfect: r.perfect,
    great: r.great,
    good: r.good,
    misses,
    holdsComplete: holds.complete,
    // a hold ended by the system (pause, play cancelled) is not the player's
    holdsTotal: holds.complete + holds.broken,
    specials,
  }
}
