import { FIELD } from "../../config/field.config"
import { FORMATIONS } from "../../data"
import type { Role, TeamSide, Vec2 } from "../../types/football"
import { fromProgress } from "./FieldZones"
import type { LineFormation } from "./LineFormation"

/** Base positions per player slot for a formation, expressed for a team attacking +x. */
export class Formation {
  readonly base: Vec2[]

  constructor(id: string, roles: Role[], lines?: LineFormation) {
    if (lines) {
      this.base = roles.map((_, slot) => lines.base(slot))
      return
    }
    const data = FORMATIONS[id] ?? FORMATIONS["4-3-3"]
    const used: Record<string, number> = {}
    this.base = roles.map((role) => {
      const slot = data.slots[role]
      let xy: [number, number]
      if (Array.isArray(slot[0])) {
        const list = slot as [number, number][]
        const i = used[role] ?? 0
        used[role] = i + 1
        xy = list[Math.min(i, list.length - 1)]
      } else xy = slot as [number, number]
      return { x: xy[0] * FIELD.length, y: xy[1] * FIELD.width }
    })
  }

  /** Base position mirrored for the given side. */
  basePosition(slot: number, side: TeamSide): Vec2 {
    const b = this.base[slot]
    return { x: fromProgress(side, b.x), y: side === 0 ? b.y : FIELD.width - b.y }
  }

  /** Kickoff position: everyone in their own half. */
  kickoffPosition(slot: number, side: TeamSide, role: Role, kicking: boolean): Vec2 {
    const b = this.base[slot]
    let px = Math.min(b.x * 0.92, FIELD.length / 2 - 1.5)
    if (kicking && role === "ST") return { x: fromProgress(side, FIELD.length / 2 - 0.4), y: FIELD.width / 2 }
    if (kicking && role === "AM") px = FIELD.length / 2 - 3
    if (!kicking && px > FIELD.length / 2 - FIELD.centerRadius - 1 && Math.abs(b.y - FIELD.width / 2) < FIELD.centerRadius + 1)
      px = FIELD.length / 2 - FIELD.centerRadius - 1.5
    return { x: fromProgress(side, px), y: side === 0 ? b.y : FIELD.width - b.y }
  }
}
