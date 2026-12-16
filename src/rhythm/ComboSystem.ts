import { BALANCE } from "../config/balance.config"
import type { Judgement } from "../types/commands"

/** Consecutive good executions. PERFEITO streak is tracked separately. */
export class ComboSystem {
  combo = 0
  perfectStreak = 0
  maxCombo = 0
  maxPerfectStreak = 0

  /** Returns true when the perfect streak hits a bonus milestone. */
  apply(j: Judgement): boolean {
    let milestone = false
    switch (j) {
      case "perfect":
        this.combo++
        this.perfectStreak++
        milestone = this.perfectStreak % BALANCE.momentum.perfectStreakEvery === 0
        break
      case "great":
        if (BALANCE.combo.greatIncrements) this.combo++
        this.perfectStreak = 0
        break
      case "good":
        if (!BALANCE.combo.goodKeepsCombo) this.combo = 0
        this.perfectStreak = 0
        break
      default:
        this.combo = 0
        this.perfectStreak = 0
    }
    this.maxCombo = Math.max(this.maxCombo, this.combo)
    this.maxPerfectStreak = Math.max(this.maxPerfectStreak, this.perfectStreak)
    return milestone
  }

  breakCombo(): void {
    this.combo = 0
    this.perfectStreak = 0
  }
}
