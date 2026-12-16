import { describe, expect, it } from "vitest"
import { playMatch } from "./agents"

/**
 * v0.7.1 keeper build-up: while a keeper holds the ball in his area, the athletes around him clear
 * it (his team opens across the width and in depth, the opponents wait outside the area). Counts the
 * athletes within 12 m of the keeper by second of possession, over seeded headless matches.
 * Before the change: 5.6 / 4.6 / 4.9 / 5.9 (the crowd stayed); after: 5.2 / 3.9 / 3.2 / 2.8.
 */
describe("keeper build-up spacing", () => {
  it("the crowd around a keeper with the ball thins out after the first second", () => {
    const byT: number[][] = [[], [], [], []]
    let since = -1
    let last = -1
    for (const seed of [3, 11, 19, 27]) {
      playMatch("good", seed, "normal", 240, 1000 / 30, true, (s) => {
        const st = s.state
        const o = st.ball.ownerId >= 0 ? st.player(st.ball.ownerId) : undefined
        if (!o || !o.isKeeper) {
          last = -1
          return
        }
        if (last !== o.id) {
          last = o.id
          since = st.timeMs
        }
        let n = 0
        for (const p of st.players) if (p !== o && Math.hypot(p.pos.x - o.pos.x, p.pos.y - o.pos.y) < 12) n++
        byT[Math.min(3, Math.floor((st.timeMs - since) / 1000))].push(n)
      }, true)
    }
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)
    const late = [...byT[2], ...byT[3]]
    expect(byT[0].length).toBeGreaterThan(200)
    expect(avg(byT[1])).toBeLessThan(avg(byT[0]))
    expect(avg(late)).toBeLessThan(3.8)
  }, 300000)
})
