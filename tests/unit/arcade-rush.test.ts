import { describe, expect, it, vi } from "vitest"
import { TEAMS } from "../../src/data"
import { MatchSession } from "../../src/match/MatchSession"
import { givePossession } from "../../src/match/PossessionSystem"
import { SPECIAL } from "../../src/config/special.config"
import { shotOpportunity } from "../../src/match/ShotOpportunity"
import { BEAT_MS } from "../../src/config/music.config"
import { GamepadAdapter, familyOf, nextPressed } from "../../src/input/GamepadAdapter"
import { migrateSettings, SettingsStorage } from "../../src/storage/SettingsStorage"
import { HapticsManager } from "../../src/haptics/HapticsManager"
import { HAPTICS } from "../../src/config/haptics.config"
import type { RhythmCommand } from "../../src/types/commands"

const reverse = (seed = 3, difficulty: "easy" | "normal" | "hard" = "normal") => {
  const s = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty, durationSec: 120, seed, reverse: true, lineFormation: "3-4-3" })
  s.begin(0)
  return s
}
const runUntil = (s: MatchSession, pred: () => boolean, maxMs = 30000) => {
  for (let t = 0; t < maxMs && !pred(); t += 1000 / 60) s.advance(1000 / 60)
}
const note = (j: RhythmCommand["judgement"], special = false): RhythmCommand =>
  ({ id: 1, action: "pass", lane: 0, context: "ATTACK", createdMs: 0, idealMs: 0, state: "judged", judgement: j, actorId: 0, targetId: 0, planId: 0, consequence: "", windowScale: 1, special }) as RhythmCommand

/** User carrier at a spot of the pitch (x toward the goal the user attacks). */
const carrierAt = (s: MatchSession, id: number, x: number, y: number) => {
  const p = s.state.players[id]
  p.pos.x = x
  p.pos.y = y
  s.state.ball.place({ x, y })
  givePossession(s.ctx, p)
  s.state.phase = "play"
  return p
}

describe("special meter (Arcade Rush)", () => {
  it("perfects, special notes, completed holds and combo milestones charge it; misses never drain it", () => {
    const s = reverse()
    const sp = s.special!
    sp.onJudged(note("perfect"))
    expect(sp.energy).toBeCloseTo(SPECIAL.charge.perfect)
    sp.onJudged(note("great", true))
    expect(sp.energy).toBeCloseTo(SPECIAL.charge.perfect + SPECIAL.charge.great + SPECIAL.specialNote.great)
    const before = sp.energy
    sp.onJudged(note("miss"))
    expect(sp.energy).toBe(before)
    s.bus.emit("HOLD_ENDED", { command: note("perfect"), result: "complete", kept: 1 })
    s.bus.emit("COMBO_UPDATED", { combo: 10, perfectStreak: 10, milestone: true })
    expect(sp.energy).toBeCloseTo(before + SPECIAL.holdComplete + SPECIAL.comboMilestone)
    for (let i = 0; i < 200; i++) sp.onJudged(note("perfect", true))
    expect(sp.energy).toBe(SPECIAL.max)
  })

  it("only the Reverse Highway has it; special notes are marked one in every N main notes", () => {
    const plain = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "normal", durationSec: 60, seed: 1 })
    expect(plain.special).toBeNull()
    const s = reverse(5)
    let n = 0
    let marked = 0
    s.bus.on("COMMAND_CREATED", ({ command }) => {
      if (command.role === "main" && command.context !== "CRITICAL_SAVE" && command.context !== "CONTESTED" && (command.kind === "tap" || command.kind === "double" || command.kind === "burst")) n++
      if (command.special) marked++
    })
    runUntil(s, () => s.state.timeMs > 90_000, 95_000)
    const [lo, hi] = SPECIAL.specialNoteEvery.normal
    expect(marked).toBeGreaterThan(0)
    expect(n / marked).toBeGreaterThanOrEqual(lo - 1)
    expect(n / marked).toBeLessThanOrEqual(hi + 4)
  })

  it("invalid presses spend nothing: no energy, no move, cooldown", () => {
    const s = reverse()
    const sp = s.special!
    const events: string[] = []
    s.bus.on("SPECIAL_REJECTED", ({ reason }) => events.push(reason))
    carrierAt(s, 9, 80, 34)
    expect(sp.activate(s.state.timeMs)).toBe("sem energia")
    sp.energy = SPECIAL.max
    s.state.phase = "throwIn" as typeof s.state.phase
    expect(sp.activate(s.state.timeMs)).toBe("sem jogada")
    expect(sp.energy).toBe(SPECIAL.max)
    s.state.phase = "play"
    sp.cooldownUntil = s.state.timeMs + 1000
    expect(sp.activate(s.state.timeMs)).toBe("recarga")
    expect(sp.energy).toBe(SPECIAL.max)
    expect(events).toEqual(["sem energia", "sem jogada", "recarga"])
  })

  it("the move depends on the play: shot range, wing, deep pass, open run, defense, danger", () => {
    const s = reverse()
    const sp = s.special!
    carrierAt(s, 9, 80, 34)
    expect(sp.candidate()).toBe("power-shot")
    // wide in the final third with a teammate in the box: the cross
    const box = s.state.players[10]
    box.pos.x = 95
    box.pos.y = 34
    carrierAt(s, 7, 85, 6)
    expect(sp.candidate()).toBe("cross")
    // opponent carrier far from our goal: press; close to it: the goalkeeper
    const o = s.state.players[15]
    carrierAt(s, 15, 70, 34)
    expect(o.side).toBe(1)
    expect(sp.candidate()).toBe("total-press")
    carrierAt(s, 15, 14, 34)
    expect(sp.candidate()).toBe("monster-save")
  })

  it("starts on the next eighth note, judged against the beat; energy is spent only then", () => {
    const s = reverse()
    const sp = s.special!
    carrierAt(s, 9, 80, 34)
    sp.energy = SPECIAL.max
    let got: { kind: string; tier: string; atMs: number } | null = null
    s.bus.on("SPECIAL_ACTIVATED", (e) => (got = e))
    const shots: string[] = []
    s.bus.on("SHOT_EXECUTED", ({ outcome }) => shots.push(outcome))
    // press exactly on a beat
    const beat = Math.ceil((s.state.timeMs + 50) / BEAT_MS) * BEAT_MS
    runUntil(s, () => s.state.timeMs >= beat - 1, 5000)
    carrierAt(s, 9, 80, 34)
    expect(sp.activate(beat)).toBeNull()
    expect(sp.energy).toBe(SPECIAL.max)
    runUntil(s, () => got !== null, 2000)
    expect(got!.kind).toBe("power-shot")
    expect(got!.tier).toBe("perfect")
    expect(got!.atMs % (BEAT_MS / 2)).toBeLessThan(20)
    expect(sp.energy).toBe(0)
    expect(shots.length).toBe(1)
    expect(s.state.telemetry.shotLog.at(-1)!.context).toBe("special")
  })

  it("the ball changing hands between the press and the beat voids the press (energy kept)", () => {
    const s = reverse()
    const sp = s.special!
    carrierAt(s, 9, 60, 34)
    sp.energy = SPECIAL.max
    const rej: string[] = []
    s.bus.on("SPECIAL_REJECTED", ({ reason }) => rej.push(reason))
    expect(sp.activate(s.state.timeMs)).toBeNull()
    // the opponent wins the ball before the move starts
    carrierAt(s, 15, 60, 34)
    runUntil(s, () => rej.length > 0, 1500)
    expect(rej).toContain("lance mudou")
    expect(sp.energy).toBe(SPECIAL.max)
  })

  it("PRESSÃO TOTAL and DEFESA MONSTRA set their effects; the big save can keep out a goal", () => {
    const s = reverse()
    const sp = s.special!
    carrierAt(s, 15, 60, 34)
    sp.energy = SPECIAL.max
    sp.activate(s.state.timeMs)
    runUntil(s, () => s.state.special.pressUntil > 0, 1500)
    expect(s.state.special.pressUntil).toBeGreaterThan(s.state.timeMs)
    // big save (v0.6, no roll): kept out exactly when the chance's quality is under the tier's limit
    let kept = 0
    let total = 0
    for (const tier of ["perfect", "great", "good"] as const) {
      for (const [x, y] of [[6, 34], [10, 30], [16, 40], [22, 34], [28, 20]]) {
        s.state.special.saveTier = tier
        s.state.special.saveUntil = s.state.timeMs + 1000
        const q = shotOpportunity(s.state, 1, { x, y }).quality
        const r = sp.saveOutcome("goal", { x, y })
        expect(r !== "goal").toBe(q < SPECIAL.monsterSave.keepBelow[tier])
        total++
        if (r !== "goal") kept++
      }
    }
    expect(kept).toBeGreaterThan(0)
    expect(kept).toBeLessThan(total)
    // it is used once, and never turns a miss into anything
    s.state.special.saveUntil = 0
    expect(sp.saveOutcome("goal")).toBe("goal")
    expect(sp.saveOutcome("wide")).toBe("wide")
  })

  it("CORRIDA SUPER: a missed note while it lasts loses the ball", () => {
    const s = reverse(4)
    const sp = s.special!
    const c = carrierAt(s, 9, 50, 34)
    const opp = s.state.players[16]
    opp.pos.x = 52
    opp.pos.y = 35
    s.state.special.turboId = c.id
    s.state.special.turboUntil = s.state.timeMs + 2000
    sp.onJudged(note("miss"))
    expect(s.state.ball.ownerId).not.toBe(c.id)
  })
})

describe("controller", () => {
  it("analog triggers use hysteresis: press at 0.55, release at 0.35, no flicker in between", () => {
    const th = { press: 0.55, release: 0.35 }
    expect(nextPressed(false, 0.5, false, th)).toBe(false)
    expect(nextPressed(false, 0.56, false, th)).toBe(true)
    expect(nextPressed(true, 0.45, false, th)).toBe(true)
    expect(nextPressed(true, 0.34, false, th)).toBe(false)
  })

  it("shoulder buttons are the four columns, Y the special, Menu the pause; one event per edge", () => {
    const pads: Gamepad[] = []
    const mk = (values: Record<number, number>, ts = 100) =>
      ({ index: 0, id: "Xbox Wireless Controller", connected: true, timestamp: ts, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ value: values[i] ?? 0, pressed: (values[i] ?? 0) > 0.5, touched: false })) }) as unknown as Gamepad
    const ev: string[] = []
    const a = new GamepadAdapter(
      { lanePress: (l) => ev.push("p" + l), laneRelease: (l) => ev.push("r" + l), special: () => ev.push("S"), pause: () => ev.push("P") },
      () => pads,
    )
    pads[0] = mk({ 6: 0.6 })
    a.poll(110)
    a.poll(112)
    pads[0] = mk({ 6: 0.45, 4: 1 })
    a.poll(120)
    pads[0] = mk({ 6: 0.2, 4: 1, 5: 1, 7: 0.9, 3: 1 })
    a.poll(130)
    pads[0] = mk({ 9: 1 })
    a.poll(140)
    // within one read, buttons come in index order
    expect(ev).toEqual(["p0", "p1", "S", "p2", "r0", "p3", "r1", "r2", "r3", "P"])
    a.dispose()
  })

  it("a controller that disconnects releases what it held (as a system release) and is reported", () => {
    const pads: (Gamepad | null)[] = []
    const ev: string[] = []
    const a = new GamepadAdapter({ lanePress: (l) => ev.push("p" + l), laneRelease: (l) => ev.push("r" + l), special: () => {}, pause: () => {}, disconnected: () => ev.push("lost") }, () => pads)
    const pad = { index: 0, id: "x", connected: true, timestamp: 0, axes: [], buttons: Array.from({ length: 17 }, (_, i) => ({ value: i === 4 ? 1 : 0, pressed: i === 4, touched: false })) } as unknown as Gamepad
    pads[0] = pad
    a.poll(10)
    ;(a as unknown as { onDisconnect: (e: { gamepad: Gamepad }) => void }).onDisconnect({ gamepad: pad })
    expect(ev).toEqual(["p1", "r1", "lost"])
    a.dispose()
  })

  it("identifies the icon family from the id (the player can override it)", () => {
    expect(familyOf("DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c)")).toBe("playstation")
    expect(familyOf("Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)")).toBe("xbox")
    expect(familyOf("8BitDo Pro 2 (Vendor: 2dc8)")).toBe("xbox")
    expect(familyOf("Wireless Controller (STANDARD GAMEPAD)")).toBe("playstation")
  })
})

describe("options", () => {
  it("old saved settings migrate: per-device latency from the old value, bad values repaired", () => {
    const m = migrateSettings({ latencyMs: 40, team: "arg", variantSince: "0.5", vibrationIntensity: "max" as never, triggerPress: 3 } as never)
    expect(m.latencyByDevice).toEqual({ touch: 40, keyboard: 40, gamepad: 40 })
    expect(m.team).toBe("arg")
    expect(m.vibrationIntensity).toBe("normal")
    expect(m.triggerPress).toBe(0.55)
    expect(m.padMap.lanes).toEqual([6, 4, 5, 7])
    expect(migrateSettings(null).specialKey).toBe("Space")
  })

  it("restore defaults keeps team, opponent, difficulty and progress", () => {
    const store = new Map<string, string>()
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) })
    const st = new SettingsStorage()
    st.set("team", "arg")
    st.set("tutorialSeen", true)
    st.set("musicVolume", 0.1)
    st.setLatency("gamepad", 60)
    st.set("specialKey", "KeyG")
    st.restoreDefaults()
    const again = new SettingsStorage()
    expect(again.data.team).toBe("arg")
    expect(again.data.tutorialSeen).toBe(true)
    expect(again.data.musicVolume).toBe(0.5)
    expect(again.latencyFor("gamepad")).toBe(0)
    expect(again.data.specialKey).toBe("Space")
    vi.unstubAllGlobals()
  })
})

describe("vibration", () => {
  const make = (vibration = true, intensity: "leve" | "normal" | "forte" = "normal") => {
    const calls: number[][] = []
    vi.stubGlobal("navigator", { vibrate: (p: number[]) => (calls.push(p), true) })
    const st = { data: { vibration, vibrationIntensity: intensity } } as unknown as SettingsStorage
    return { h: new HapticsManager(st), calls }
  }

  it("strength scales the pulses, priorities protect the important patterns, off means nothing", () => {
    const { h, calls } = make(true, "forte")
    expect(h.named("perfect", 0)).toBe(true)
    expect(calls[0][0]).toBe(Math.round(HAPTICS.patterns.perfect.phone[0] * 1.5))
    expect(h.named("goalFor", 100)).toBe(true)
    // a note result never cuts the goal pattern
    expect(h.named("perfect", 150)).toBe(false)
    expect(h.named("perfect", 2000)).toBe(true)
    const off = make(false)
    expect(off.h.named("goalFor", 0)).toBe(false)
    expect(off.calls).toEqual([])
    vi.unstubAllGlobals()
  })

  it("missing support never throws", () => {
    vi.stubGlobal("navigator", {})
    const st = { data: { vibration: true, vibrationIntensity: "normal" } } as unknown as SettingsStorage
    const h = new HapticsManager(st)
    expect(h.named("miss", 0)).toBe(false)
    h.target = "pad"
    expect(h.named("miss", 500)).toBe(false)
    expect(() => h.stop()).not.toThrow()
    vi.unstubAllGlobals()
  })
})
