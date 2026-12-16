import { thumbOf } from "../config/tempo.config"

/**
 * Two-thumb playability. Columns 0–1 (PASSE / MARCAÇÃO, CONDUÇÃO / PRESSÃO) belong to the left thumb,
 * 2–3 (CHUTE / CARRINHO, DRIBLE / DISPUTA) to the right one. Every pair of notes must respect:
 *
 * - alternating thumbs: `cross` ms apart (fast is fine: each thumb only presses once);
 * - the same column twice: `sameLane` ms (lift and press again);
 * - the same thumb on another column: `sameThumb` ms (the thumb has to travel to the other button);
 * - a hold keeps its thumb down until the tail: that thumb's next note waits for the release plus
 *   the gap above; the other thumb stays free (with `cross` from the head and the tail);
 * - a chord is one note pressed with both thumbs, so it occupies both.
 */
export interface ThumbGaps {
  cross: number
  sameLane: number
  sameThumb: number
}

/** A note already scheduled: its time, the columns it uses and, for a hold, when it is released. */
export interface ThumbNote {
  t: number
  lanes: number[]
  until?: number
}

/** Minimum distance between a note on `a` and a note on `b` (presses, not holds). */
export function pairGap(a: number, b: number, g: ThumbGaps): number {
  if (thumbOf(a) !== thumbOf(b)) return g.cross
  return a === b ? g.sameLane : g.sameThumb
}

/** Does a note at `t` on `lanes` (held until `until`, if a hold) respect every scheduled note? */
export function fits(t: number, lanes: number[], until: number | undefined, notes: ThumbNote[], g: ThumbGaps): boolean {
  const end = until ?? t
  for (const n of notes) {
    const nEnd = n.until ?? n.t
    for (const a of lanes)
      for (const b of n.lanes) {
        const need = pairGap(a, b, g)
        if (thumbOf(a) === thumbOf(b)) {
          // same thumb: the busy spans (press … release) must be apart by the gap
          if (t < nEnd + need && n.t < end + need) return false
        } else {
          // other thumb: only the press moments (and a hold's tail release) must not collide
          if (Math.abs(t - n.t) < need) return false
          if (until !== undefined && Math.abs(until - n.t) < need * 0.5) return false
          if (n.until !== undefined && Math.abs(t - n.until) < need * 0.5) return false
        }
      }
  }
  return true
}

/** First time ≥ t, on the grid `unit`, where the note fits (searches up to `maxShift` ms later). */
export function earliestFit(t: number, lanes: number[], holdMs: number | undefined, notes: ThumbNote[], g: ThumbGaps, unit: number, maxShift = 2000): number | null {
  for (let s = 0; s <= maxShift + 1e-6; s += unit) {
    const tt = t + s
    if (fits(tt, lanes, holdMs ? tt + holdMs : undefined, notes, g)) return tt
  }
  return null
}

/** Smallest multiple of `unit` that is at least `ms`. */
export const onGrid = (ms: number, unit: number): number => Math.ceil(ms / unit - 1e-6) * unit
