import { executionOf } from "../../src/match/ShotOpportunity"
import { describe, expect, it } from "vitest"
import { TEMPO, thumbOf } from "../../src/config/tempo.config"
import { SeededRandom } from "../../src/core/SeededRandom"
import { PhrasePlanner, type PhraseInput } from "../../src/rhythm/PhrasePlanner"
import { PHRASES } from "../../src/rhythm/phrases/PhraseCatalog"
import { DIFFICULTIES } from "../../src/config/difficulty.config"
import { EventBus } from "../../src/core/EventBus"
import { RhythmEngine } from "../../src/rhythm/RhythmEngine"
import type { GameEvents } from "../../src/types/events"
import { ACTION_LANE } from "../../src/types/commands"
import { MatchSession } from "../../src/match/MatchSession"
import { TEAMS } from "../../src/data"
import { decideUserPass } from "../../src/football/actions/PassAction"
import { decideUserShot } from "../../src/football/actions/ShotAction"

const BEAT = 60000 / TEMPO.normal.bpm
const UNIT = BEAT / TEMPO.normal.subdivision
/** A planner whose every chance succeeds (deterministic: rng always 0). */
const planner = (d: "easy" | "normal" | "hard" = "normal", overrides: Partial<(typeof TEMPO)["normal"]> = {}) => {
  const rng = new SeededRandom(1)
  rng.next = () => 0
  const p = { ...TEMPO[d], ...overrides }
  const beat = 60000 / p.bpm
  return new PhrasePlanner(p, rng, beat / p.subdivision, beat)
}
const input = (o: Partial<PhraseInput>): PhraseInput => ({ action: "pass", attack: true, t: 10_000, freeUntil: 11_200, earliestLeadIn: 8_000, firstTimeShot: false, secondDefender: false, opponentRun: false, ...o })

describe("phrase catalog", () => {
  it("every phrase states context, precondition, steps, effect and a deadline", () => {
    for (const [id, s] of Object.entries(PHRASES)) {
      expect(s.steps.length, id).toBeGreaterThan(0)
      expect(s.steps, id).toContain("exec")
      expect(s.precondition.length, id).toBeGreaterThan(10)
      expect(s.effect.length, id).toBeGreaterThan(10)
      expect(s.deadlinePadMs, id).toBeGreaterThan(0)
    }
  })
})

describe("phrase planner", () => {
  it("pass: set-up touch before, first touch of the receiver after (preparação, execução, recepção)", () => {
    const d = planner().decorate(input({ setUpRoom: true, arrivalMs: 11_200 }))
    expect(d.spec).toBe("passe-preparado")
    expect(d.subs.map((s) => s.role)).toEqual(["prep", "recv"])
    expect(d.subs[0].t).toBeLessThan(10_000)
    expect(d.subs[1].t).toBeGreaterThan(10_000)
  })
  it("no set-up touch without the ball or with a marker on top (precondition)", () => {
    const d = planner().decorate(input({ setUpRoom: false, arrivalMs: 11_200 }))
    expect(d.subs.some((s) => s.role === "prep")).toBe(false)
  })
  it("the set-up touch takes time: with no room the action moves later, by at most 1.5 steps", () => {
    // AJEITA (CONDUÇÃO) before PASSE: same thumb, so the gap is the same-thumb gap on the grid
    const gap = Math.max(UNIT, BEAT / 2, Math.ceil(TEMPO.normal.thumb.sameThumb / UNIT - 1e-6) * UNIT)
    const d = planner().decorate(input({ setUpRoom: true, earliestLeadIn: 10_000 - gap + UNIT, arrivalMs: 11_200 }))
    expect(d.delayMs).toBeGreaterThan(0)
    expect(d.delayMs!).toBeLessThanOrEqual(gap * 1.5)
    expect(d.subs[0].t).toBeGreaterThanOrEqual(10_000 - gap + UNIT)
  })
  it("too little room even with the delay: plain pass, no set-up", () => {
    const d = planner().decorate(input({ setUpRoom: true, earliestLeadIn: 10_000 + 2000, arrivalMs: 11_200 }))
    expect(d.subs.some((s) => s.role === "prep")).toBe(false)
    expect(d.delayMs).toBeUndefined()
  })
  it("shot: set-up then finish; a first-time shot has no set-up", () => {
    expect(planner().decorate(input({ action: "shot", setUpRoom: true })).spec).toBe("chute-preparado")
    const ft = planner().decorate(input({ action: "shot", setUpRoom: true, firstTimeShot: true }))
    expect(ft.spec).toBe("de-primeira")
    expect(ft.subs).toEqual([])
  })
  it("sprint with a marker ahead: hold on CONDUÇÃO with feints on the other thumb inside it", () => {
    const d = planner("normal", { types: { ...TEMPO.normal.types, chord: 0 } }).decorate(input({ action: "carry", freeUntil: 10_000 + BEAT * 3.4, markerAhead: true }))
    expect(d.kind).toBe("hold")
    expect(d.spec).toBe("arrancada-finta")
    expect(thumbOf(ACTION_LANE.carry)).not.toBe(thumbOf(ACTION_LANE.dribble))
    for (const s of d.subs) {
      expect(s.role).toBe("feint")
      expect(s.action).toBe("dribble")
      expect(s.t).toBeGreaterThan(10_000)
      expect(s.t).toBeLessThan(10_000 + d.holdMs!)
    }
  })
  it("marker ahead: CONDUÇÃO + DRIBLE chord (ARRANCADA TÉCNICA), one column of each thumb", () => {
    const d = planner("normal").decorate(input({ action: "carry", freeUntil: 10_000 + BEAT * 3.4, markerAhead: true }))
    expect(d.kind).toBe("chord")
    expect(d.spec).toBe("arrancada-tecnica")
    expect(d.action2).toBe("dribble")
    expect(thumbOf(ACTION_LANE.carry)).not.toBe(thumbOf(ACTION_LANE.dribble))
    // no chord on Easy, and none without a marker
    expect(planner("easy").decorate(input({ action: "carry", freeUntil: 10_000 + 4000, markerAhead: true })).kind).not.toBe("chord")
    expect(planner("normal").decorate(input({ action: "carry", freeUntil: 10_000 + 4000, markerAhead: false })).kind).not.toBe("chord")
  })
  it("easy keeps phrases short: no sprint feints, closing down in one step", () => {
    const e = planner("easy").decorate(input({ action: "carry", freeUntil: 10_000 + 4000, markerAhead: true }))
    expect(e.spec).not.toBe("arrancada-finta")
    const def = planner("easy").decorate(input({ action: "duel", attack: false }))
    expect(def.subs.length).toBeLessThanOrEqual(1)
  })
  it("defense: closing down (MARCAÇÃO) before the tackle, never before the earliest visible time", () => {
    const d = planner("hard").decorate(input({ action: "slide", attack: false, earliestLeadIn: 9_300 }))
    expect(d.spec).toBe("recuperacao")
    for (const s of d.subs) {
      expect(s.role).toBe("close")
      expect(s.t).toBeGreaterThanOrEqual(9_300)
      expect(s.t).toBeLessThan(10_000)
    }
  })
})

describe("hold overlapping a tap on the other thumb", () => {
  it("a tap on another column while a hold is down is judged on its own and does not break the hold", () => {
    const bus = new EventBus<GameEvents>()
    const r = new RhythmEngine(DIFFICULTIES.normal, bus)
    const judged: string[] = []
    const holds: string[] = []
    r.onJudged = (c) => judged.push(`${c.action}:${c.judgement}`)
    r.onHoldEnded = (_c, res) => holds.push(res)
    const base = { context: "ATTACK" as const, actorId: 1, targetId: -1, planId: 1, consequence: "" }
    r.create(0, { ...base, action: "carry", idealMs: 1000, kind: "hold", holdMs: 900 })
    r.create(0, { ...base, action: "dribble", idealMs: 1450, role: "sub", step: "feint" })
    r.press(ACTION_LANE.carry, 1000)
    r.update(1100)
    r.press(ACTION_LANE.dribble, 1450)
    r.release(ACTION_LANE.dribble, 1500)
    r.update(1500)
    r.update(1950)
    expect(judged).toEqual(["carry:perfect", "dribble:perfect"])
    expect(holds).toEqual(["complete"])
  })
})

describe("set-up effects", () => {
  const ctx = () => new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "normal", durationSec: 60, seed: 3 }).ctx
  it("a missed set-up makes even a PERFEITO pass imprecise; a perfect one keeps a BOM pass on target", () => {
    expect(decideUserPass(ctx(), "perfect", false, "miss")).toBe("poor")
    expect(decideUserPass(ctx(), "good", false, "perfect")).toBe("complete")
    expect(decideUserPass(ctx(), "perfect", false, undefined)).toBe("complete")
  })
  it("shot: a perfect set-up raises the execution, a missed one lowers it (v0.5, deterministic)", () => {
    const none = executionOf("perfect"), good = executionOf("perfect", undefined, "perfect"), bad = executionOf("perfect", undefined, "miss")
    expect(good).toBeGreaterThanOrEqual(none)
    expect(bad).toBeLessThan(none)
    // and the same shot from the same spot gives the same result whatever the seed
    const outs = new Set<string>()
    for (let seed = 1; seed <= 20; seed++) outs.add(decideUserShot(new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "normal", durationSec: 60, seed }).ctx, { x: 92, y: 34 }, "perfect", -1, "miss"))
    expect(outs.size).toBe(1)
  })
})

describe("cancellation without penalty", () => {
  it("phrase steps whose moment is gone are cancelled silently: no error, no streak, no combo break", () => {
    let checked = 0
    for (let seed = 1; seed <= 12 && checked < 3; seed++) {
      const s = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "hard", durationSec: 120, seed, groove: true, reverse: true, lineFormation: "3-4-3" })
      s.begin(0)
      for (let i = 0; i < 60 * 90 && checked < 3; i++) {
        // play every main note perfectly, ignore phrase steps until one is pending
        for (const c of s.rhythm.queue.pending()) if (c.role !== "sub" && Math.abs(c.idealMs - s.state.timeMs) < 8 && !(c as { _p?: boolean })._p) {
          ;(c as { _p?: boolean })._p = true
          s.rhythm.press(c.lane, c.idealMs)
          if (c.kind === "chord" && c.lane2 !== undefined) s.rhythm.press(c.lane2, c.idealMs + 5)
          if (c.kind !== "hold") s.rhythm.release(c.lane, c.idealMs + 30)
        }
        const ph = s.state.phrases.find((p) => p.status === "active" && p.stepIds.some((id) => { const q = s.rhythm.queue.get(id); return q && q.role === "sub" && q.state === "pending" && q.step !== "close" && q.idealMs - s.state.timeMs > 600 }))
        if (ph && s.state.possession === 0 && s.state.phase === "play") {
          // the opponent takes the ball: every attacking step left must go away quietly
          const streak = s.state.errorStreak
          const combo = s.rhythm.combo.combo
          const opp = s.state.teamPlayers(1).find((p) => !p.isKeeper)!
          s.state.ball.ownerId = opp.id
          s.state.possession = 1
          s.state.carrierId = opp.id
          s.advance(1000 / 60)
          const steps = ph.stepIds.map((id) => s.rhythm.queue.get(id)!).filter((q) => q.role === "sub")
          for (const q of steps) expect(["judged", "cancelled"]).toContain(q.state)
          expect(steps.some((q) => q.state === "cancelled" && q.cancelReason?.startsWith("fade:"))).toBe(true)
          expect(s.state.errorStreak).toBe(streak)
          expect(s.rhythm.combo.combo).toBe(combo)
          checked++
          break
        }
        s.advance(1000 / 60)
      }
    }
    expect(checked).toBeGreaterThan(0)
  }, 60_000)
})
