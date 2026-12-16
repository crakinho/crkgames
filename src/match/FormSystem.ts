import { BALANCE } from "../config/balance.config"
import type { Judgement } from "../types/commands"
import type { MatchState } from "./MatchState"

/**
 * Form = the last few main notes (phrase sub-notes and cancelled notes never count), ending at the
 * note that triggers the action. Goals and saves are decided on the whole build-up, not on one press:
 * a perfect shot after sloppy notes is a half chance, and a defense with no PERFEITO leaks.
 */
export function recordForm(state: MatchState, id: number, j: Judgement): void {
  state.form.push({ id, j })
  if (state.form.length > 8) state.form.shift()
}

/** The `n` judgements ending at note `uptoId` (or the latest ones when the action had no note). */
export function formWindow(state: MatchState, uptoId: number, n: number = BALANCE.form.window): Judgement[] {
  const f = state.form
  let end = f.length
  if (uptoId > 0) {
    const i = f.findIndex((e) => e.id === uptoId)
    if (i >= 0) end = i + 1
  }
  return f.slice(Math.max(0, end - n), end).map((e) => e.j)
}

/** 0..1 quality of the window; missing entries (start of play) count as a plain BOM. */
export function formScore(js: Judgement[], n: number = BALANCE.form.window): number {
  let sum = (n - Math.min(n, js.length)) * BALANCE.form.weight.good
  for (const j of js.slice(-n)) sum += BALANCE.form.weight[j]
  return sum / n
}

export const perfectCount = (js: Judgement[]): number => js.filter((j) => j === "perfect").length
