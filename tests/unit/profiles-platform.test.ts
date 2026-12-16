import { describe, expect, it } from "vitest"
import { TEAMS } from "../../src/data"
import { HapticsManager } from "../../src/haptics/HapticsManager"
import { ManualLifecycle } from "../../src/platform/Lifecycle"
import { MemoryStore } from "../../src/platform/Storage"
import { RecordingVibration } from "../../src/platform/Vibration"
import { PHRASES_09 } from "../../src/rhythm/playbook/catalog"
import { SCHOOLS, affinity, profileWeights, validateProfile, type School } from "../../src/rhythm/playbook/profiles"
import { SettingsStorage } from "../../src/storage/SettingsStorage"

const ALL = Object.keys(SCHOOLS) as School[]

describe("team rhythmic profiles (8 schools)", () => {
  it("eight schools, each leaning on its own dimension", () => {
    expect(ALL.length).toBe(8)
    expect(new Set(ALL.map((s) => SCHOOLS[s].dimension)).size).toBe(8)
  })

  it("no school (and no pair) dominates every dimension", () => {
    // the phrases a school favours most: each school's top picks are a different set
    const top = (s: School) => new Set([...PHRASES_09].sort((a, b) => affinity(b, s) - affinity(a, s)).slice(0, 12).map((p) => p.id))
    for (const a of ALL)
      for (const b of ALL) {
        if (a === b || a === "balance" || b === "balance" || a === "wall" || b === "wall") continue
        const ta = top(a)
        const shared = [...top(b)].filter((x) => ta.has(x)).length
        expect(shared, `${a}/${b}`).toBeLessThan(12)
      }
    // 0.11: a pair raises the phrases of its schools (main ×1.5, second ×1.25, own special ×1.5)
    // and leaves the rest at 1: relative frequency changes, nothing is excluded
    for (const t of TEAMS) {
      const w = profileWeights(t.rhythm, PHRASES_09)!
      const ws = PHRASES_09.map(w)
      expect(ws.some((x) => x > 1.05), t.id).toBe(true)
      expect(ws.some((x) => x === 1), t.id).toBe(true)
      expect(Math.max(...ws)).toBeLessThanOrEqual(1.5 * 1.25 * 1.5)
      expect(Math.min(...ws)).toBeGreaterThanOrEqual(1)
    }
  })

  it("all teams have valid, different profiles (an authored choice, the buttons keep their meaning)", () => {
    for (const t of TEAMS) expect(validateProfile(t.rhythm!)).toEqual([])
    expect(new Set(TEAMS.map((t) => t.rhythm!.schools.join("+"))).size).toBe(TEAMS.length)
  })

  it("profile weights change which phrases come up, not the phrases themselves", () => {
    const flow = profileWeights({ schools: ["flow", "balance"] }, PHRASES_09)!
    const holds = PHRASES_09.filter((p) => p.charts.normal.notes.some((n) => n.len))
    const none = PHRASES_09.filter((p) => p.side === "attack" && !p.charts.normal.notes.some((n) => n.len))
    const avg = (l: typeof PHRASES_09) => l.reduce((a, p) => a + flow(p), 0) / l.length
    expect(avg(holds)).toBeGreaterThan(avg(none))
  })
})

describe("platform adapters", () => {
  it("saves go through the storage adapter", () => {
    const st = new MemoryStore()
    const s = new SettingsStorage(st)
    s.set("vibration", false)
    expect(JSON.parse(st.get("perfect90.settings.v1")!).vibration).toBe(false)
    expect(new SettingsStorage(st).data.vibration).toBe(false)
  })

  it("vibration goes through the adapter and respects the option", () => {
    const st = new MemoryStore()
    const settings = new SettingsStorage(st)
    const motor = new RecordingVibration()
    const h = new HapticsManager(settings, motor)
    h.target = "phone"
    settings.set("vibration", true)
    h.named("perfect", 1000)
    expect(motor.calls.length).toBe(1)
    settings.set("vibration", false)
    const before = motor.calls.length
    h.named("perfect", 5000)
    expect(motor.calls.length).toBe(before)
    h.stop()
    expect(motor.calls[motor.calls.length - 1]).toBe(0)
  })

  it("lifecycle adapter: going to the background calls the pause", () => {
    const lc = new ManualLifecycle()
    let paused = 0
    const off = lc.onSuspend(() => paused++)
    lc.suspend("hidden")
    lc.suspend("blur")
    off()
    lc.suspend("pagehide")
    expect(paused).toBe(2)
  })
})
