import type { MatchSession } from "../../src/match/MatchSession"

/** Spatial / pacing metrics gathered while a headless match runs. */
export class MatchMetrics {
  maxStep = 0
  crowdSamples = 0
  crowdSum = 0
  crowdMax = 0
  threatFirstMs = -1
  recoveries: number[] = []
  private last = new Map<number, { x: number; y: number }>()
  private lostAt = -1

  constructor(private readonly s: MatchSession) {
    s.bus.on("POSSESSION_CHANGED", ({ side }) => {
      if (side === 1) this.lostAt = s.state.timeMs
      else if (side === 0 && this.lostAt >= 0) {
        this.recoveries.push(s.state.timeMs - this.lostAt)
        this.lostAt = -1
      }
    })
  }

  sample(): void {
    const st = this.s.state
    for (const p of st.players) {
      const l = this.last.get(p.id)
      if (l && st.phase === "play") this.maxStep = Math.max(this.maxStep, Math.hypot(p.pos.x - l.x, p.pos.y - l.y))
      this.last.set(p.id, { x: p.pos.x, y: p.pos.y })
    }
    if (st.phase === "play") {
      const b = st.ball.pos
      const n = st.players.filter((p) => !p.isKeeper && Math.hypot(p.pos.x - b.x, p.pos.y - b.y) < 10).length
      this.crowdSamples++
      this.crowdSum += n
      this.crowdMax = Math.max(this.crowdMax, n)
      if (this.threatFirstMs < 0 && st.threat >= 70) this.threatFirstMs = st.timeMs
    }
  }

  get crowdAvg(): number {
    return this.crowdSamples ? this.crowdSum / this.crowdSamples : 0
  }
}
