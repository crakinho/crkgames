import type { DifficultyConfig } from "../config/difficulty.config"
import type { Judgement } from "../types/commands"

export interface Windows {
  perfect: number
  great: number
  max: number
  earlyMiss: number
}

export const windowsFor = (d: DifficultyConfig, scale = 1): Windows => ({
  perfect: d.perfectMs * scale,
  great: d.greatMs * scale,
  max: d.maxMs * scale,
  earlyMiss: d.earlyMissMs * scale,
})

/**
 * Judges a press by its time deviation from the ideal moment (ms). Pure and frame-rate independent:
 * it only uses timestamps. Returns null when the press is too far to belong to this command.
 */
export function judge(deltaMs: number, w: Windows, rightButton: boolean): Judgement | null {
  const a = Math.abs(deltaMs)
  if (a > w.earlyMiss) return null
  if (!rightButton) return "wrong"
  if (a <= w.perfect) return "perfect"
  if (a <= w.great) return "great"
  if (a <= w.max) return "good"
  return "miss"
}
