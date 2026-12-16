import { describe, expect, it } from "vitest"
import { AudioClockSync } from "../../src/audio/AudioClockSync"
import { GameClock } from "../../src/core/GameClock"

/** A fake AudioContext whose clock runs `ppm` fast and moves in `q`-second quanta. */
function fakeCtx(ppm: number, q: number, outputTimestamp: boolean) {
  const c = {
    perf: 0,
    frozen: 0,
    suspended: false,
    get audio() {
      return 3 + (c.perf * (1 + ppm * 1e-6)) / 1000 - c.frozen
    },
    get currentTime() {
      return Math.floor(c.audio / q) * q
    },
    get state() {
      return c.suspended ? "suspended" : "running"
    },
    getOutputTimestamp: outputTimestamp ? () => ({ contextTime: c.audio, performanceTime: c.perf }) : undefined,
  }
  return c
}

describe("AudioClockSync", () => {
  it("master time follows a drifting audio clock, never faster than the slew limit", () => {
    const c = fakeCtx(500, 0.01, true)
    const s = new AudioClockSync()
    s.attach(c)
    let prev = -Infinity
    for (c.perf = 0; c.perf <= 120_000; c.perf += 16) {
      s.sample(c.perf)
      const m = s.map(c.perf)
      expect(m).toBeGreaterThan(prev)
      prev = m
    }
    // 500 ppm over 120 s = 60 ms; the correction follows it (slew 4 ms/s is plenty)
    expect(s.correction).toBeGreaterThan(55)
    expect(s.correction).toBeLessThan(61)
    expect(s.stats.maxCorrStepMs).toBeLessThanOrEqual((4 * 16) / 1000 + 1e-9)
    expect(Math.round(s.driftPpm(c.perf))).toBeGreaterThan(450)
  })

  it("without getOutputTimestamp the render-quantum sawtooth does not bias the estimate", () => {
    const c = fakeCtx(0, 0.02, false)
    const s = new AudioClockSync()
    s.attach(c)
    for (c.perf = 0; c.perf <= 20_000; c.perf += 16.7) s.sample(c.perf)
    expect(s.method).toBe("current-time")
    // true audio time vs estimate: within a millisecond or two despite 20 ms quanta
    expect(Math.abs(s.audioAt(c.perf) - c.audio) * 1000).toBeLessThan(2)
    expect(Math.abs(s.correction)).toBeLessThan(1)
  })

  it("a suspended context is a discontinuity: re-based, master time does not jump", () => {
    const c = fakeCtx(0, 128 / 48000, true)
    const s = new AudioClockSync()
    s.attach(c)
    for (c.perf = 0; c.perf <= 10_000; c.perf += 16) s.sample(c.perf)
    const before = s.correction
    c.suspended = true
    for (; c.perf <= 14_000; c.perf += 16) {
      c.frozen += 0.016
      s.sample(c.perf)
    }
    c.suspended = false
    for (; c.perf <= 16_000; c.perf += 16) s.sample(c.perf)
    expect(s.stats.rebases).toBe(1)
    expect(Math.abs(s.correction - before)).toBeLessThan(0.5)
  })

  it("the game clock reads inputs and frames through the same reference", () => {
    let corr = 0
    const g = new GameClock(250, (r) => r + corr)
    g.start(1000)
    g.advance(1016)
    corr = 2
    g.advance(1032)
    expect(g.now).toBe(34)
    expect(g.toMatch(1032)).toBe(34)
    // between frames the scheduler sees the time now, capped at one long frame
    expect(g.peek(1040)).toBe(42)
    expect(g.peek(5000)).toBe(34 + 250)
  })
})
