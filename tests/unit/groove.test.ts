import { describe, expect, it } from "vitest"
import { FIELD } from "../../src/config/field.config"
import { LINES } from "../../src/config/formation.config"
import { BEAT_MS, MUSIC } from "../../src/config/music.config"
import { TEAMS } from "../../src/data"
import { lineTarget, updateLines } from "../../src/football/tactics/LineCoordinator"
import { LineFormation } from "../../src/football/tactics/LineFormation"
import { sectorOf } from "../../src/football/tactics/TacticalProgression"
import { MatchState } from "../../src/match/MatchState"
import { MusicalCommandScheduler, beatAt } from "../../src/rhythm/MusicalCommandScheduler"
import { BeatClock } from "../../src/audio/music/BeatClock"
import { chordAt, chordNotes, nearestChordTone } from "../../src/audio/music/HarmonicEngine"
import { activeLayers, stepEvents } from "../../src/audio/music/MusicDirector"
import { phraseFor } from "../../src/audio/music/ActionSonification"
import { ACTION_LANE, type ActionId } from "../../src/types/commands"

const settle = (s: MatchState, side: 0 | 1, attacking: boolean, ms = 6000) => {
  for (let t = 0; t < ms; t += 16) updateLines(s, side, attacking, 16)
}
const stateWithBall = (x: number, y: number) => {
  const s = new MatchState(TEAMS[0], TEAMS[1], 180000, 1, true)
  s.phase = "play"
  s.ball.pos.x = x
  s.ball.pos.y = y
  return s
}

describe("elastic lines", () => {
  it("formations map every outfield player to one line slot (3-4-3 and 4-4-2)", () => {
    for (const id of ["3-4-3", "4-4-2"]) {
      const f = new LineFormation(id)
      expect(f.slotOf[0]).toBeNull()
      expect(f.slotOf.filter(Boolean).length).toBe(10)
    }
    expect(new LineFormation("3-4-3").lines.map((l) => l.slots.length)).toEqual([3, 4, 3])
    expect(new LineFormation("4-4-2").lines.map((l) => l.slots.length)).toEqual([4, 4, 2])
  })
  it("lines slide sideways with the ball and keep bounded gaps", () => {
    const s = stateWithBall(FIELD.length / 2, 10)
    settle(s, 0, false)
    const low = s.lines![0].lines.map((l) => l.center)
    s.ball.pos.y = FIELD.width - 10
    settle(s, 0, false)
    const high = s.lines![0].lines.map((l) => l.center)
    high.forEach((c, i) => expect(c).toBeGreaterThan(low[i]))
    const a = s.lines![0].lines.map((l) => l.anchor)
    for (let i = 1; i < a.length; i++) {
      expect(a[i] - a[i - 1]).toBeGreaterThanOrEqual(LINES.gap.min - 0.01)
      expect(a[i] - a[i - 1]).toBeLessThanOrEqual(LINES.gap.max + 0.01)
    }
  })
  it("the block pushes up with the ball and drops when defending", () => {
    const s = stateWithBall(FIELD.length * 0.6, FIELD.width / 2)
    settle(s, 0, true)
    const att = s.lines![0].lines[0].anchor
    settle(s, 0, false)
    expect(s.lines![0].lines[0].anchor).toBeLessThan(att)
  })
  it("anchors move with limited speed (elastic, no snap)", () => {
    const s = stateWithBall(FIELD.length * 0.2, FIELD.width / 2)
    settle(s, 0, false)
    const before = s.lines![0].lines[1].anchor
    s.ball.pos.x = FIELD.length * 0.8
    updateLines(s, 0, false, 16)
    expect(Math.abs(s.lines![0].lines[1].anchor - before)).toBeLessThanOrEqual(LINES.anchorSpeed.defend * 0.016 + 1e-6)
  })
  it("a broken user shape (low integrity) stretches gaps and opens corridors", () => {
    const s = stateWithBall(FIELD.length * 0.55, FIELD.width / 2)
    settle(s, 0, false)
    const g1 = s.lines![0].lines[1].anchor - s.lines![0].lines[0].anchor
    const w1 = s.lines![0].lines[0].width
    s.integrity = 0
    settle(s, 0, false)
    expect(s.lines![0].lines[1].anchor - s.lines![0].lines[0].anchor).toBeGreaterThan(g1)
    expect(s.lines![0].lines[0].width).toBeGreaterThan(w1)
  })
  it("slot references are spread across the width (no clustering on the ball)", () => {
    const s = stateWithBall(FIELD.length / 2, FIELD.width / 2)
    settle(s, 0, false)
    const ys = s.teamPlayers(0).filter((p) => !p.isKeeper).map((p) => lineTarget(s, p, false).y)
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(20)
  })
})

describe("sectors", () => {
  it("five sectors relative to the attacking direction", () => {
    expect(sectorOf(0, 5)).toBe(0)
    expect(sectorOf(0, FIELD.length * 0.4)).toBe(1)
    expect(sectorOf(0, FIELD.length * 0.6)).toBe(2)
    expect(sectorOf(0, FIELD.length * 0.75)).toBe(3)
    expect(sectorOf(0, FIELD.length - 5)).toBe(4)
    expect(sectorOf(1, FIELD.length - 5)).toBe(0)
  })
})

describe("musical grid", () => {
  it("snaps to beats (easy), eighths (normal) and sixteenths (hard)", () => {
    const e = new MusicalCommandScheduler("easy")
    const n = new MusicalCommandScheduler("normal")
    const h = new MusicalCommandScheduler("hard")
    expect(e.unitMs).toBeCloseTo(BEAT_MS)
    expect(n.unitMs).toBeCloseTo(BEAT_MS / 2)
    expect(h.unitMs).toBeCloseTo(BEAT_MS / 4)
    for (const g of [e, n, h]) {
      const t = 12345.6
      const s = g.snap(t)
      expect(s).toBeGreaterThanOrEqual(t)
      expect(s - t).toBeLessThanOrEqual(g.unitMs)
      expect(g.onGrid(s)).toBe(true)
    }
  })
  it("never moves a note earlier, and keeps football time when the grid does not fit", () => {
    const n = new MusicalCommandScheduler("normal")
    const t = BEAT_MS * 10 + 5
    expect(n.snap(t, 70)).toBe(t)
    expect(n.snap(BEAT_MS * 10)).toBeCloseTo(BEAT_MS * 10)
  })
  it("beat and bar positions", () => {
    expect(beatAt(BEAT_MS * 5.5)).toEqual({ beat: 5, bar: 1, inBar: 1 })
  })
})

describe("audio clock mapping", () => {
  it("follows jitter smoothly and re-anchors after a pause without drift", () => {
    const c = new BeatClock()
    let audio = 10
    let match = 0
    for (let i = 0; i < 200; i++) {
      audio += 0.025
      match += 25 + (i % 2 ? 1 : -1) * 3
      c.update(match, audio)
    }
    const offset = c.offset
    expect(Math.abs(offset - (match - audio * 1000))).toBeLessThan(8)
    // pause: audio keeps running, match time stops for 4 s
    audio += 4
    c.update(match, audio)
    expect(Math.abs(c.offset - (match - audio * 1000))).toBeLessThan(1)
    // an event at match time M is scheduled at the audio time that maps to M
    const t = c.toAudio(match + 100, 0, 0)
    expect(t).toBeCloseTo(audio + 0.1, 2)
  })
})

describe("harmony and arrangement", () => {
  it("chord tones and melodic answers stay inside the current chord", () => {
    for (let bar = 0; bar < 8; bar++) {
      const c = chordAt(bar)
      for (const n of chordNotes(c, 64, 4)) expect(c.tones).toContain((((n - c.root) % 12) + 12) % 12 === 0 ? 0 : c.tones.find((t) => (t - (n - c.root)) % 12 === 0))
      const m = nearestChordTone(c, 70)
      expect(c.tones.some((t) => ((m - c.root - t) % 12 + 12) % 12 === 0)).toBe(true)
    }
  })
  it("sectors build the arrangement: defense is percussive, the box adds brass", () => {
    const base = { combo: 0, errorStreak: 0, mode: "play" as const }
    const def = activeLayers({ ...base, level: 0 })
    expect(def.has("surdo") && def.has("kick")).toBe(true)
    expect(def.has("lead") || def.has("guitar")).toBe(false)
    expect(activeLayers({ ...base, level: 1 }).has("guitar")).toBe(true)
    expect(activeLayers({ ...base, level: 2 }).has("lead")).toBe(true)
    expect(activeLayers({ ...base, level: 3 }).has("brass")).toBe(true)
  })
  it("combo adds layers, errors remove melody but never the pulse", () => {
    const L = (combo: number, errorStreak: number) => activeLayers({ level: 3, combo, errorStreak, mode: "play" })
    expect(L(30, 0).size).toBeGreaterThan(L(0, 0).size)
    const hurt = L(0, 3)
    expect(hurt.has("lead") || hurt.has("brass") || hurt.has("keys")).toBe(false)
    expect(hurt.has("kick")).toBe(true)
  })
  it("critical save strips the arrangement to a clear pulse", () => {
    const L = activeLayers({ level: 3, combo: 40, errorStreak: 0, mode: "critical" })
    expect([...L].sort()).toEqual(["hat", "kick", "pad"])
    const beat1 = stepEvents(0, { level: 3, combo: 40, errorStreak: 0, mode: "critical" })
    expect(beat1.some((e) => e.inst === "kick")).toBe(true)
  })
  it("each of the nine actions has its own musical answer, and errors have none", () => {
    const insts = new Set<string>()
    for (const a of Object.keys(ACTION_LANE) as ActionId[]) {
      const p = phraseFor(a, "perfect", 0)
      expect(p.length).toBeGreaterThan(0)
      insts.add(a + ":" + [...new Set(p.map((x) => x.ev.inst))].join("+"))
      expect(phraseFor(a, "miss", 0)).toEqual([])
    }
    const sig = [...insts].map((s) => s.split(":")[1])
    expect(new Set(sig).size).toBe(sig.length)
  })
  it("pulse is continuous: every bar has a kick on the first sixteenth in play", () => {
    for (let bar = 0; bar < 8; bar++) expect(stepEvents(bar * 16, { level: 1, combo: 0, errorStreak: 3, mode: "play" }).some((e) => e.inst === "kick")).toBe(true)
  })
  it("the transport grid matches the note grid (same beat length)", () => {
    expect(BEAT_MS).toBeCloseTo(60000 / MUSIC.bpm)
  })
})
