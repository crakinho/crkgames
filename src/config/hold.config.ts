import type { ActionId } from "../types/commands"

/**
 * v0.6 Football First: HOLD in the four lanes. Each lane keeps between `min` and `max` of its
 * eligible main notes as holds (aiming at `target`), each with a football purpose:
 * - blue (PASSE / MARCAÇÃO): a long pass weighted to the tail; tracking a runner and closing the line;
 * - yellow (CONDUÇÃO / PRESSÃO): the sprint with the ball; the collective press;
 * - green (CHUTE / CARRINHO): the strike set up and struck at the tail; the committed slide that
 *   gets straight back up when held to the end;
 * - pink (DRIBLE / DISPUTA): shielding the ball before the move; shoulder to shoulder.
 * Deterministic: a note becomes a hold when its lane is under the target so far in the match, and an
 * extra hold goes back to a tap when the lane is over the maximum (no roll).
 */
export const HOLD = {
  target: 0.2,
  /** Taps of authored phrases become holds only below this share. */
  phraseTarget: 0.17,
  min: 0.15,
  max: 0.25,
  /** Authored holds go back to taps a little before the maximum (they come in runs). */
  margin: 0.03,
  /** Length of a hold made by the balance (beats). */
  beats: 1,
  /** Length inside an authored phrase (beats; measured: half a beat kept no more steps in place, so one beat). */
  phraseBeats: 1,
  /** Actions that can be held (with what the hold does). */
  actions: ["pass", "mark", "carry", "press", "shot", "slide", "dribble", "duel"] as ActionId[],
  /** Label on the note. */
  tag: { pass: "PASSE LONGO", mark: "ACOMPANHA", carry: "ARRANCADA", press: "PRESSÃO", shot: "CHUTE FORTE", slide: "BOTE", dribble: "PROTEGE", duel: "CORPO A CORPO" } as Partial<Record<ActionId, string>>,
  /** Notes counted before the balance starts acting (the first notes of a match follow the chart). */
  warmup: 6,
}