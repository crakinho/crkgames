import type { InputPress, Lane } from "../types/commands"

export interface BufferedGroup {
  presses: InputPress[]
  /** Several different buttons pressed together: never rewarded. */
  chord: boolean
}

/**
 * Holds presses for a few ms so simultaneous presses of different buttons are detected as a chord.
 * The buffer only delays judging, never the visual/sound feedback of a press.
 * Repeated presses of the same button inside the debounce window are dropped (double triggers).
 */
export class InputBuffer {
  private pending: InputPress[] = []
  private lastByLane = new Map<Lane, number>()

  constructor(private readonly chordMs: number, private readonly debounceMs = 70) {}

  push(p: InputPress): void {
    const last = this.lastByLane.get(p.lane)
    if (last !== undefined && p.tMs - last < this.debounceMs && p.tMs >= last) return
    this.lastByLane.set(p.lane, p.tMs)
    this.pending.push(p)
    this.pending.sort((a, b) => a.tMs - b.tMs)
  }

  /** Releases groups whose chord window has closed by `nowMs`. */
  drain(nowMs: number): BufferedGroup[] {
    const out: BufferedGroup[] = []
    while (this.pending.length && this.pending[0].tMs + this.chordMs <= nowMs) {
      const first = this.pending[0]
      const group = this.pending.filter((p) => p.tMs - first.tMs <= this.chordMs)
      this.pending = this.pending.filter((p) => !group.includes(p))
      const lanes = new Set(group.map((p) => p.lane))
      out.push({ presses: group, chord: lanes.size > 1 })
    }
    return out
  }

  /** Earliest pending press time (or Infinity). */
  get earliest(): number {
    return this.pending.length ? this.pending[0].tMs : Infinity
  }

  clear(): void {
    this.pending = []
  }
}
