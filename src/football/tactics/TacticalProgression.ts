import { FIELD } from "../../config/field.config"
import { SECTORS, type SectorIndex } from "../../config/formation.config"
import type { MatchContext } from "../../match/MatchContext"
import type { MatchState } from "../../match/MatchState"
import { other, type TeamSide } from "../../types/football"
import { progress } from "./FieldZones"

/** Sector of a world x for a team (relative to its attacking direction). */
export function sectorOf(side: TeamSide, x: number): SectorIndex {
  const f = progress(side, x) / FIELD.length
  let s = 0
  for (let i = 0; i < SECTORS.length; i++) if (f >= SECTORS[i].from) s = i
  return s as SectorIndex
}

/** Opponent lines strictly between two progress values (in the passing team's frame). */
export function linesBetween(state: MatchState, side: TeamSide, fromPr: number, toPr: number): string[] {
  if (!state.lines || toPr <= fromPr) return []
  const opp = state.lines[other(side)]
  return opp.lines.filter((l) => {
    const x = FIELD.length - l.anchor
    return x > fromPr + 0.5 && x < toPr - 0.5
  }).map((l) => l.id)
}

/**
 * Tracks the ball's sector for the team in possession and confirms line breaks: a pass
 * breaks a line only when the reception happens beyond it (trajectory + reception).
 */
export class TacticalProgression {
  private passFrom = new Map<number, { side: TeamSide; pr: number }>()
  sector: SectorIndex = 0

  constructor(private readonly ctx: MatchContext) {
    const { bus, state } = ctx
    bus.on("PASS_STARTED", ({ from }) => {
      const p = state.player(from)
      if (p) this.passFrom.set(from, { side: p.side, pr: progress(p.side, state.ball.pos.x) })
    })
    bus.on("PASS_COMPLETED", ({ from, to }) => {
      const start = this.passFrom.get(from)
      const r = state.player(to)
      this.passFrom.delete(from)
      if (!start || !r || r.side !== start.side) return
      const lines = linesBetween(state, start.side, start.pr, progress(start.side, r.pos.x))
      if (!lines.length) return
      state.telemetry.lineBreaks.push({ side: start.side, atMs: state.timeMs, lines: lines.length })
      bus.emit("LINE_BROKEN", { side: start.side, lines, receiverId: to })
    })
  }

  update(): void {
    const { state, bus } = this.ctx
    const side = state.possession
    if (side === null || state.phase !== "play") return
    const s = sectorOf(side, state.ball.pos.x)
    if (s === this.sector) return
    const from = this.sector
    this.sector = s
    state.sector = { side, index: s }
    bus.emit("SECTOR_CHANGED", { side, from, to: s })
  }
}
