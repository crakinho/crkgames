import { afterEach, describe, expect, it } from "vitest"
import { AGENCY } from "../../src/config/agency.config"
import { DIFFICULTIES, type DifficultyId } from "../../src/config/difficulty.config"
import { FIELD, HALF_W } from "../../src/config/field.config"
import { TEAMS } from "../../src/data"
import { MatchSession } from "../../src/match/MatchSession"
import { givePossession } from "../../src/match/PossessionSystem"
import type { TeamSide } from "../../src/types/football"

/**
 * v0.6.2 hotfix: the keeper can no longer keep the ball while the clock runs.
 * Cause (traced): a failed pass of his rolled a metre and he gathered it back on the next step, so
 * without input he missed the next pass note, gathered it back again, and so on (13 s and more).
 */

const K = AGENCY.keeperHold
const STEP = 1000 / 60
/** The hotfix guarantee: half a second in which the ball leaves the keeper's feet. */
const GUARD_MS = 500
/** The hotfix reference for his time on the ball (3–5 s of active play), fixed here on purpose. */
const HOTFIX_MAX: Record<DifficultyId, number> = { easy: 5000, normal: 4000, hard: 3500 }
const saved = { ...K, maxMs: { ...K.maxMs } }

afterEach(() => {
  Object.assign(K, { ...saved, maxMs: { ...saved.maxMs } })
})

interface Director {
  extend: () => void
  invalidate: (reason: string) => void
  gkHold: { elapsed: number; limit: number; noted: boolean; fired: boolean } | null
}
const dir = (s: MatchSession) => s.director as unknown as Director

function session(d: DifficultyId, seed: number, durationSec = 180): MatchSession {
  return new MatchSession({ home: TEAMS[seed % TEAMS.length], away: TEAMS[(seed + 2) % TEAMS.length], difficulty: d, durationSec, seed, groove: true, reverse: true, lineFormation: "3-4-3" })
}

/** The keeper's sequence: the ball at his feet, or his own pass still rolling (nobody else touched it). */
function keeperSeq(s: MatchSession): { side: TeamSide } | null {
  const st = s.state
  const o = st.player(st.ball.ownerId)
  if (o?.isKeeper) return { side: o.side }
  const lp = st.player(st.ball.lastTouchId)
  if (st.ball.ownerId < 0 && lp?.isKeeper && st.ball.flight?.kind === "pass" && st.ball.flight.fromSide === lp.side) return { side: lp.side }
  return null
}

/** Live ball, then the ball in the keeper's hands with nothing planned (as after a catch). */
function keeperOnBall(d: DifficultyId, seed: number, side: TeamSide, noPlans = true): MatchSession {
  const s = session(d, seed)
  s.begin(0)
  while (s.state.phase !== "play" || s.state.timeMs < 2500) s.advance(STEP)
  if (noPlans) dir(s).extend = () => {}
  s.director.invalidate("bola parada")
  s.rhythm.cancelAll("teste", s.state.timeMs)
  const gk = s.state.teams[side].keeper
  // in his area, ball at his feet (as after a catch)
  gk.pos.x = side === 0 ? 11 : FIELD.length - 11
  gk.pos.y = HALF_W - 3
  gk.target.x = gk.pos.x
  gk.target.y = gk.pos.y
  const b = s.state.ball
  b.pos.x = gk.pos.x
  b.pos.y = gk.pos.y
  b.vx = 0
  b.vy = 0
  b.vz = 0
  b.z = 0
  b.flight = null
  gk.controlReadyAt = 0
  givePossession(s.ctx, gk)
  return s
}

/** Steps until the keeper releases (or `maxMs` passes); returns the active play time it took. */
function untilRelease(s: MatchSession, maxMs: number, tick: (s: MatchSession) => void = () => {}): { ms: number; released: boolean } {
  const t0 = s.state.timeMs
  const r0 = s.state.telemetry.keeperReleases
  while (s.state.timeMs - t0 < maxMs) {
    s.advance(STEP)
    tick(s)
    if (s.state.telemetry.keeperReleases > r0) return { ms: s.state.timeMs - t0, released: true }
  }
  return { ms: s.state.timeMs - t0, released: false }
}

describe("v0.6.2 keeper on the ball", () => {
  it("without input the keeper never keeps the ball beyond his time (both sides, every difficulty)", () => {
    // seeds where v0.6.1 kept the ball 13.2 s (Fácil 2), 11.4 s (Fácil 3) and 7.9 s (Difícil 1)
    const cases: [DifficultyId, number][] = [["easy", 2], ["easy", 3], ["normal", 6], ["hard", 1], ["hard", 3]]
    for (const [d, seed] of cases) {
      const s = session(d, seed, 240)
      s.begin(0)
      const longest = [0, 0]
      let since = -1
      let who = -1
      // uneven frames (as a real device delivers them): the loop showed up with these
      const frames = [8.3, 16.7, 8.3, 33.4, 8.3, 11.1]
      let f = 0
      while (s.state.phase !== "finished") {
        s.advance(frames[f++ % frames.length])
        const k = s.state.phase === "play" ? keeperSeq(s) : null
        if (k && who === k.side) longest[k.side] = Math.max(longest[k.side], s.state.timeMs - since)
        else if (k) {
          who = k.side
          since = s.state.timeMs
        } else who = -1
      }
      // his time, plus the first note of his distribution (lead) and its window: v0.6.1 gave 83–216 s here
      const bound = HOTFIX_MAX[d] + DIFFICULTIES[d].leadMs + 1500
      expect(longest[0], `${d} ${seed} jogador`).toBeLessThanOrEqual(bound)
      expect(longest[1], `${d} ${seed} CPU`).toBeLessThanOrEqual(bound)
    }
  }, 120_000)

  it("a failed keeper pass is a real dividida: he cannot gather it back while it leaves his feet", () => {
    for (const d of ["easy", "normal", "hard"] as const) {
      // our keeper, his distribution planned as usual, nobody presses: the pass goes wrong
      const s = keeperOnBall(d, 5, 0, false)
      const gk = s.state.teams[0].keeper
      // a player who has been missing (the streak at which a wrong pass runs short into a dividida)
      s.state.errorStreak = s.ctx.difficulty.consequences.offensiveTurnoverStreak
      let kickedAt = -1
      let quality = ""
      s.bus.on("PASS_STARTED", ({ from, quality: q }) => {
        if (from === gk.id && kickedAt < 0) {
          kickedAt = s.state.timeMs
          quality = q
        }
      })
      let back = false
      const t0 = s.state.timeMs
      while (s.state.timeMs - t0 < 12000 && (kickedAt < 0 || s.state.timeMs - kickedAt <= GUARD_MS)) {
        s.advance(STEP)
        if (kickedAt >= 0 && s.state.timeMs - kickedAt < GUARD_MS && s.state.ball.ownerId === gk.id) back = true
      }
      expect(kickedAt, d).toBeGreaterThan(0)
      expect(quality, d).toBe("weak")
      expect(back, d).toBe(false)
    }
  })

  it("when his time runs out: one long release upfield that nobody owns, never twice (player and CPU)", () => {
    for (const d of ["easy", "normal", "hard"] as const) {
      for (const side of [0, 1] as const) {
        const s = keeperOnBall(d, 7, side)
        const gk = s.state.teams[side].keeper
        const from = { ...gk.pos }
        const r = untilRelease(s, 15000)
        expect(r.released, `${d} ${side}`).toBe(true)
        // nothing was planned: the limit is his time on the ball (one 60 Hz step of tolerance)
        expect(r.ms).toBeGreaterThanOrEqual(K.maxMs[d])
        expect(r.ms).toBeLessThanOrEqual(K.maxMs[d] + STEP + 1)
        const b = s.state.ball
        expect(b.ownerId).toBe(-1)
        expect(b.flight?.kind).toBe("pass")
        expect(b.flight?.intendedId).toBe(-1)
        expect(b.state).toBe("airPass")
        // upfield, inside the pitch
        const dirX = side === 0 ? 1 : -1
        expect((b.vx ?? 0) * dirX).toBeGreaterThan(0)
        expect(Math.abs(from.x - (side === 0 ? 0 : FIELD.length))).toBeLessThan(30)
        // the transition is resolved once
        for (let i = 0; i < 4 * 60; i++) s.advance(STEP)
        expect(s.state.telemetry.keeperReleases).toBe(1)
      }
    }
  })

  it("a right pass before the deadline keeps its advantage (even with a deadline shorter than the note)", () => {
    for (const d of ["easy", "normal", "hard"] as const) {
      K.maxMs[d] = 300
      const s = keeperOnBall(d, 11, 0, false)
      const gk = s.state.teams[0].keeper
      let passed: string | null = null
      s.bus.on("PASS_STARTED", ({ from, quality }) => {
        if (from === gk.id && passed === null) passed = quality
      })
      const pressed = new Set<number>()
      const t0 = s.state.timeMs
      while (passed === null && s.state.timeMs - t0 < 10000) {
        // every note of the play, on time (the set-up touch included)
        for (const c of s.rhythm.queue.pending()) {
          if (pressed.has(c.id) || s.state.timeMs + STEP < c.idealMs) continue
          pressed.add(c.id)
          s.press(c.lane, c.idealMs)
          s.release(c.lane, c.idealMs + (c.kind === "hold" ? (c.holdMs ?? 0) + 10 : 60))
        }
        s.advance(STEP)
      }
      expect(passed, d).toBe("complete")
      expect(s.state.telemetry.keeperReleases, d).toBe(0)
    }
  })

  it("missed notes and new plans never renew his time", () => {
    for (const d of ["easy", "normal", "hard"] as const) {
      // the plays keep being redone around him (replanning), and nobody presses anything
      const s = keeperOnBall(d, 13, 1, false)
      let replans = 0
      let firstLimit = -1
      const r = untilRelease(s, 20000, (m) => {
        const g = dir(m).gkHold
        if (g?.noted && firstLimit < 0) firstLimit = g.limit
        if (Math.round(m.state.timeMs / STEP) % 24 === 0) {
          dir(m).invalidate("revalidação")
          replans++
        }
      })
      expect(r.released, d).toBe(true)
      expect(replans).toBeGreaterThan(5)
      const limit = firstLimit < 0 ? K.maxMs[d] : firstLimit
      expect(r.ms, d).toBeLessThanOrEqual(limit + STEP + 1)
    }
  })

  it("pause and resume do not use his time, and a change of possession clears it (no double release)", () => {
    const run = (pauseMs: number) => {
      const s = keeperOnBall("normal", 17, 0)
      let real = 100000
      const t0 = s.state.timeMs
      s.frame(real)
      let paused = false
      while (s.state.telemetry.keeperReleases === 0 && real < 200000) {
        real += STEP
        if (!paused && pauseMs > 0 && s.state.timeMs - t0 > 1500) {
          s.pause()
          paused = true
          for (let w = 0; w < pauseMs; w += STEP) s.frame((real += STEP))
          s.resume(real)
        }
        s.frame(real)
      }
      return { sim: s.state.timeMs - t0, releases: s.state.telemetry.keeperReleases, s }
    }
    const a = run(0)
    const b = run(6000)
    expect(a.releases).toBe(1)
    expect(b.releases).toBe(1)
    expect(Math.abs(b.sim - a.sim)).toBeLessThanOrEqual(STEP + 1)

    // the ball changes hands just before the deadline: nothing is released, the count starts again
    const s = keeperOnBall("normal", 19, 0)
    for (let t = 0; t < K.maxMs.normal - 300; t += STEP) s.advance(STEP)
    const opp = s.state.teams[1].players.find((p) => !p.isKeeper)!
    givePossession(s.ctx, opp)
    for (let i = 0; i < 30; i++) s.advance(STEP)
    expect(s.state.telemetry.keeperReleases).toBe(0)
    expect(dir(s).gkHold).toBeNull()
  })

  it("goal kick without input: the keeper's restart does not hold the ball either (player and CPU)", () => {
    for (const side of [0, 1] as const) {
      const s = session("normal", 23)
      s.begin(0)
      while (s.state.phase !== "play" || s.state.timeMs < 2500) s.advance(STEP)
      s.director.invalidate("bola parada")
      s.rhythm.cancelAll("teste", s.state.timeMs)
      const gx = side === 0 ? 0 : FIELD.length
      s.state.ball.state = "out"
      s.events.startSetPiece("goalKick", side, { x: gx, y: HALF_W + 5 }, "tiro de meta")
      let longest = 0
      let since = -1
      const t0 = s.state.timeMs
      let left = false
      while (s.state.timeMs - t0 < 20000) {
        s.advance(STEP)
        const k = s.state.phase === "play" ? keeperSeq(s) : null
        if (k && k.side === side) {
          if (since < 0) since = s.state.timeMs
          longest = Math.max(longest, s.state.timeMs - since)
        } else {
          since = -1
          if (s.state.phase === "play" && s.state.timeMs - t0 > 1000) left = true
        }
      }
      expect(left, `lado ${side}`).toBe(true)
      expect(longest, `lado ${side}`).toBeLessThanOrEqual(HOTFIX_MAX.normal + DIFFICULTIES.normal.leadMs + 1500)
    }
  })
})
