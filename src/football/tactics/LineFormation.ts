import { FIELD, HALF_W } from "../../config/field.config"
import { LINE_FORMATIONS, type LineId, type LineSpec } from "../../config/formation.config"

export interface SlotRef {
  line: LineId
  /** Lateral position in the line: +1 right flank, -1 left flank. */
  lateral: number
}

/** Maps each squad index to its line and lateral slot. GK (index 0) has no line. */
export class LineFormation {
  readonly lines: LineSpec[]
  readonly slotOf: (SlotRef | null)[]

  constructor(readonly id: string) {
    this.lines = LINE_FORMATIONS[id] ?? LINE_FORMATIONS["4-4-2"]
    this.slotOf = new Array(11).fill(null)
    for (const l of this.lines) {
      const n = l.slots.length
      l.slots.forEach((s, i) => (this.slotOf[s] = { line: l.id, lateral: n === 1 ? 0 : 1 - (2 * i) / (n - 1) }))
    }
  }

  /** Defensive base position (team attacking +x), used for kickoff and as the shape reference. */
  base(slot: number): { x: number; y: number } {
    const ref = this.slotOf[slot]
    if (!ref) return { x: FIELD.length * 0.04, y: HALF_W }
    const l = this.lines.find((x) => x.id === ref.line)!
    return { x: l.depth * FIELD.length, y: HALF_W + (ref.lateral * l.width * FIELD.width) / 2 }
  }
}
