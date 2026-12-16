import { describe, expect, it } from "vitest"
import { MusicalCommandScheduler } from "../../src/rhythm/MusicalCommandScheduler"
import { playMatch } from "./agents"
import { MatchMetrics } from "./metrics"

describe("Tactical Groove simulation (headless)", () => {
  const run = (agent: Parameters<typeof playMatch>[0], seed: number, groove = true) => {
    let m: MatchMetrics | null = null
    let notes = 0
    let onGrid = 0
    const grid = new MusicalCommandScheduler("normal")
    const s = playMatch(agent, seed, "normal", 180, 1000 / 60, groove, (ss) => {
      if (!m) {
        m = new MatchMetrics(ss)
        ss.bus.on("COMMAND_CREATED", ({ command }) => {
          notes++
          if (grid.onGrid(command.idealMs)) onGrid++
        })
      }
      m.sample()
    })
    return { s, m: m!, grid: onGrid / Math.max(1, notes) }
  }
  const perfect = [1, 2].map((seed) => run("perfect", seed))
  const intermediate = [1, 2].map((seed) => run("intermediate", seed))

  it("22 athletes move physically: no teleports in open play", () => {
    for (const r of [...perfect, ...intermediate]) expect(r.m.maxStep).toBeLessThan(0.3)
  })
  it("no permanent crowding around the ball", () => {
    for (const r of [...perfect, ...intermediate]) {
      expect(r.m.crowdAvg).toBeLessThan(5)
      expect(r.s.state.players.length).toBe(22)
    }
  })
  it("notes land on the musical grid (eighths on Normal)", () => {
    for (const r of perfect) expect(r.grid).toBeGreaterThan(0.95)
  })
  it("good play breaks opponent lines with confirmed receptions", () => {
    for (const r of perfect) expect(r.s.state.telemetry.lineBreaks.filter((x) => x.side === 0).length).toBeGreaterThan(3)
  })
  it("the classic v0.3 simulation stays available behind the flag", () => {
    const c = run("perfect", 1, false)
    expect(c.s.state.lines).toBeNull()
    expect(c.s.summary().score[0]).toBeGreaterThan(0)
  })
})
