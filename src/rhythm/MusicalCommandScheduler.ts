import { BEAT_MS, MUSIC } from "../config/music.config"
import type { DifficultyId } from "../config/difficulty.config"

/**
 * Musical grid for notes. Beat 0 is match time 0, so the grid is defined in match time and
 * survives pauses and frame drops without drift. The director proposes a tactical time; the
 * note moves to the next valid grid point within a tolerance, otherwise football wins.
 */
export class MusicalCommandScheduler {
  readonly unitMs: number
  /** Default tolerance: one grid unit (the next grid point always fits). */
  readonly toleranceMs: number

  constructor(difficulty: DifficultyId, toleranceMs?: number, subdivision: number = MUSIC.subdivision[difficulty]) {
    this.unitMs = BEAT_MS / subdivision
    this.toleranceMs = toleranceMs ?? Math.max(this.unitMs, MUSIC.snapToleranceMs)
  }

  /** Next grid point at or after `t`, if within `tolerance`; otherwise `t` unchanged. */
  snap(t: number, tolerance: number = this.toleranceMs): number {
    const g = Math.ceil((t - 1e-6) / this.unitMs) * this.unitMs
    return g - t <= tolerance ? g : t
  }

  onGrid(t: number): boolean {
    const r = t / this.unitMs
    return Math.abs(r - Math.round(r)) < 1e-6
  }
}

/** Beat / bar position of a match time. */
export function beatAt(tMs: number): { beat: number; bar: number; inBar: number } {
  const beat = Math.floor(tMs / BEAT_MS)
  return { beat, bar: Math.floor(beat / MUSIC.beatsPerBar), inBar: ((beat % MUSIC.beatsPerBar) + MUSIC.beatsPerBar) % MUSIC.beatsPerBar }
}
