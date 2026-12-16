import type { DifficultyId } from "./difficulty.config"
import type { ActionId } from "../types/commands"

/**
 * v0.6.1 rhythmic pairs: two columns at once, one per thumb, each note judged on its own (start,
 * length, release and timing separately; never one judgement for both, never three or four buttons).
 *
 * - HOLD + TAP: one thumb holds the main note while the other taps a companion note inside the hold.
 * - TAP + TAP: the main tap and a companion tap with the other thumb right after (one grid step,
 *   never less than the cross-thumb gap of the level).
 * - HOLD + HOLD (Difícil only, for now): a second hold starts one step after the first one and ends
 *   with it, on the other thumb.
 *
 * Every pair has a football meaning (PhraseCatalog) and only appears when the play allows it (a
 * marker to feint, a second defender close to the carrier, a team-mate near the box...). Critical
 * saves, penalties and set pieces never get a pair. The rates are the chance of using a pair when
 * the play allows it (the match's generator: same seed, same match); a minimum gap keeps them as
 * moments, not as the rule of every phrase.
 */
export interface PairRates {
  holdTap: number
  tapTap: number
  holdHold: number
}

export const PAIRS = {
  rates: {
    easy: { holdTap: 0.3, tapTap: 0, holdHold: 0 },
    normal: { holdTap: 0.55, tapTap: 0.2, holdHold: 0 },
    hard: { holdTap: 0.6, tapTap: 0.3, holdHold: 0.25 },
  } as Record<DifficultyId, PairRates>,
  /** HOLD + TAP companions available per level (Fácil: the simple ones). */
  holdTapActions: {
    easy: ["carry", "mark"],
    normal: ["carry", "pass", "shot", "mark", "press", "duel", "slide"],
    hard: ["carry", "pass", "shot", "mark", "press", "duel", "slide"],
  } as Record<DifficultyId, ActionId[]>,
  /** At least this long (ms) between the starts of two pairs. */
  minGapMs: { easy: 6000, normal: 3200, hard: 2200 } as Record<DifficultyId, number>,
  /** A hold needs at least this many grid steps for a tap inside it (head and tail kept apart). */
  minHoldSteps: 2,
  /** Second defender for DESARME / COBERTURA: within this distance of the carrier (m). */
  helperReach: 9,
  /** DESARME on time: the carrier runs at this fraction of his speed for `slowMs`. */
  tackleSlow: 0.7,
  slowMs: 450,
}
