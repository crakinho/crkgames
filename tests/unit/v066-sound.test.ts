import { afterEach, describe, expect, it } from "vitest"
import { MUSIC, STEP_MS, setTempo } from "../../src/config/music.config"
import { TEMPO } from "../../src/config/tempo.config"
import { holdStep, phraseFor, phraseForNote } from "../../src/audio/music/ActionSonification"
import { activeLayers, stepEvents, type MusicSnapshot, type NoteEvent } from "../../src/audio/music/MusicDirector"
import { IDENTITIES, IDENTITY_IDS, type IdentityId } from "../../src/audio/music/MusicIdentity"
import { MusicTransport } from "../../src/audio/music/MusicTransport"
import type { Synth } from "../../src/audio/music/Synth"
import { migrateSettings } from "../../src/storage/SettingsStorage"
import type { ActionId, RhythmCommand } from "../../src/types/commands"

const play = (level: number, extra: Partial<MusicSnapshot> = {}): MusicSnapshot => ({ level, combo: 0, errorStreak: 0, mode: "play", ...extra })

/** Steps (0..15) where an instrument plays in a bar. */
const stepsOf = (id: IdentityId, inst: string, bar = 0, s = play(2)) => {
  const out: number[] = []
  for (let i = 0; i < 16; i++) if (stepEvents(bar * 16 + i, s, id).some((e) => e.inst === inst)) out.push(i)
  return out.join(",")
}

/** A transport on a fake audio context: records what would be played and when. */
function rig(opts: { snapshot?: () => MusicSnapshot; pending?: () => readonly RhythmCommand[]; bpm?: number } = {}) {
  const ctx = { state: "running", currentTime: 10, baseLatency: 0 }
  const played: { ev: NoteEvent; t: number; stepSec: number }[] = []
  const synth = { ctx, play: (ev: NoteEvent, t: number, stepSec: number) => played.push({ ev, t, stepSec }), setLevels: () => {}, silence: () => {}, dispose: () => {} } as unknown as Synth
  let now = 0
  const t = new MusicTransport(synth, {
    matchNow: () => now,
    running: () => true,
    snapshot: opts.snapshot ?? (() => play(2)),
    pending: opts.pending ?? (() => []),
    cues: () => true,
    audioOffsetMs: () => 0,
    levels: () => ({ master: 1, music: 1, crowd: 1 }),
    bpm: opts.bpm ? () => opts.bpm! : undefined,
  })
  const advance = (ms: number) => {
    for (let k = 0; k < ms; k += 25) {
      now += 25
      ctx.currentTime += 0.025
      t.tick()
    }
  }
  return { t, played, advance, at: (ms: number) => (now = ms) }
}

afterEach(() => setTempo())

describe("v0.6.6 three musical identities", () => {
  it("each identity has its own groove, not the same loop with other instruments", () => {
    const kick = IDENTITY_IDS.map((id) => stepsOf(id, "kick"))
    const bass = IDENTITY_IDS.map((id) => stepsOf(id, "bass"))
    const stabs = IDENTITY_IDS.map((id) => stepsOf(id, "guitar"))
    for (const set of [kick, bass, stabs]) expect(new Set(set).size).toBe(3)
    // the sound lab's patterns
    expect(kick).toEqual(["0,6,8,11", "0,3,7,10,14", "0,4,8,12"])
    // World Football: shaker sixteenths and surdo; the others: hats on the eighths and no surdo
    expect(stepsOf("world", "shaker")).toBe([...Array(16).keys()].join(","))
    expect(stepsOf("world", "surdo")).toBe("3,7,11,15")
    for (const id of ["stadium", "arcade"] as const) {
      expect(stepsOf(id, "hat")).toBe("0,2,4,6,8,10,12,14")
      expect(stepsOf(id, "surdo")).toBe("")
    }
  })

  it("timbres follow the lab: sawtooth bass and square stabs in Arcade, triangles elsewhere", () => {
    const voiceOf = (id: IdentityId, inst: string) => {
      for (let s = 0; s < 64; s++) {
        const e = stepEvents(s, play(2), id).find((x) => x.inst === inst && x.voice)
        if (e) return e.voice!.wave
      }
      return null
    }
    expect(IDENTITY_IDS.map((id) => voiceOf(id, "bass"))).toEqual(["triangle", "sawtooth", "triangle"])
    expect(IDENTITY_IDS.map((id) => voiceOf(id, "guitar"))).toEqual(["triangle", "square", "triangle"])
  })

  it("sections vary the phrases every 8 bars, with a fill on the last bar", () => {
    for (const id of IDENTITY_IDS) {
      const A = [0, 1, 2, 3].map((b) => stepsOf(id, "bass", b)).join("|")
      const B = [8, 9, 10, 11].map((b) => stepsOf(id, "bass", b)).join("|")
      expect(B).not.toBe(A)
      expect(stepsOf(id, "snare", 7)).not.toBe(stepsOf(id, "snare", 6))
    }
  })

  it("the defense darkens the bass and drops stabs and melody (the lab's defense mode)", () => {
    for (const id of IDENTITY_IDS) {
      const evs = [...Array(32).keys()].flatMap((s) => stepEvents(s, play(0), id))
      expect(evs.filter((e) => e.inst === "bass").every((e) => e.voice?.cut === 440)).toBe(true)
      expect(evs.some((e) => e.inst === "guitar" || e.inst === "lead")).toBe(false)
      expect(evs.some((e) => e.inst === "kick")).toBe(true)
    }
  })

  it("the menu has its own lighter arrangement of Stadium Groove", () => {
    const L = activeLayers({ level: 1, combo: 0, errorStreak: 0, mode: "menu" })
    for (const x of ["surdo", "brass", "clap", "tamborim"] as const) expect(L.has(x)).toBe(false)
    const menu = [...Array(16).keys()].flatMap((s) => stepEvents(s, { ...play(1), mode: "menu" }, "stadium"))
    const match = [...Array(16).keys()].flatMap((s) => stepEvents(s, play(2), "stadium"))
    expect(menu.some((e) => e.inst === "kick")).toBe(true)
    expect(menu.filter((e) => e.inst === "snare")).toHaveLength(0)
    expect(menu.length).toBeLessThan(match.length)
  })
})

describe("v0.6.6 the arrangement never sets the gameplay tempo", () => {
  it("in a match the transport runs on the difficulty's grid, whatever the identity's reference BPM", () => {
    for (const id of IDENTITY_IDS) {
      setTempo(TEMPO.normal.bpm)
      const r = rig()
      r.t.identity = id
      r.advance(2000)
      expect(r.played.length).toBeGreaterThan(0)
      expect(r.played.every((p) => Math.abs(p.stepSec * 1000 - STEP_MS) < 1e-9)).toBe(true)
      expect(STEP_MS).toBeCloseTo(60000 / TEMPO.normal.bpm / 4)
      expect(IDENTITIES[id].refBpm).not.toBe(TEMPO.normal.bpm)
    }
  })

  it("the menu keeps its own tempo without touching the shared one", () => {
    setTempo(TEMPO.hard.bpm)
    const before = STEP_MS
    const r = rig({ bpm: IDENTITIES.stadium.refBpm, snapshot: () => ({ ...play(1), mode: "menu" }) })
    r.advance(1500)
    expect(r.played[0].stepSec * 1000).toBeCloseTo(60000 / 112 / 4)
    expect(STEP_MS).toBe(before)
  })
})

describe("v0.6.6 responses, holds and the voice budget", () => {
  it("middle columns (carry / press, shot / slide) answer in a register phones reproduce, with a bright tone", () => {
    for (const a of ["carry", "press", "shot", "slide"] as ActionId[]) {
      const tones = phraseFor(a, "perfect", 0).filter((p) => p.ev.voice)
      expect(tones.length).toBeGreaterThan(0)
      for (const p of tones) {
        expect(Math.min(...p.ev.notes!)).toBeGreaterThanOrEqual(52) // ≥ 165 Hz
        expect(p.ev.voice!.cut).toBeGreaterThanOrEqual(1450)
      }
    }
  })

  it("every column except the keeper's save keeps sounding while its hold is kept", () => {
    for (const a of ["pass", "carry", "shot", "dribble", "mark", "press", "slide", "duel"] as ActionId[]) {
      const evs = [...Array(8).keys()].map((k) => holdStep(a, k + 1, 32 + k)).filter(Boolean)
      expect(evs.length).toBeGreaterThanOrEqual(4)
      expect(evs.every((e) => e!.answer)).toBe(true)
    }
    expect(holdStep("save", 2, 0)).toBeNull()
  })

  it("two columns together blend both answers below their own level", () => {
    const solo = phraseFor("pass", "perfect", 0)[0].ev.vel
    const chord = phraseForNote({ action: "pass", action2: "carry", kind: "chord" }, "perfect", 0)
    expect(chord.some((p) => p.ev.inst === "bass")).toBe(true)
    expect(chord[0].ev.vel).toBeLessThan(solo)
  })

  it("over the per-step budget the answers and cues are kept and the texture goes first", () => {
    setTempo(TEMPO.normal.bpm)
    const cmd = (id: number, idealMs: number, lane: 0 | 1 | 2 | 3): RhythmCommand => ({ id, idealMs, lane, action: "pass", state: "pending", kind: "tap" }) as unknown as RhythmCommand
    // many cues on the same step plus a full groove: more events than the budget
    const target = 40 * STEP_MS
    const pending = [...Array(30).keys()].map((k) => cmd(k + 1, target + 4 * STEP_MS, (k % 4) as 0 | 1 | 2 | 3))
    const r = rig({ snapshot: () => play(3, { combo: 30 }), pending: () => pending })
    r.advance(target + 200)
    const cueStep = r.played.filter((p) => p.ev.inst === "cue")
    expect(cueStep).toHaveLength(MUSIC.maxVoicesPerStep)
    expect(r.t.capped).toBeGreaterThan(0)
  })

  it("an answer whose step the lookahead already sent is played at once, never lost", () => {
    for (const action of ["pass", "mark", "press", "slide", "duel"] as ActionId[]) {
      const r = rig()
      r.advance(1000)
      r.played.length = 0
      const c = { id: 1, action, lane: 0, kind: "tap", idealMs: 1000, judgement: "perfect", resolvedMs: 1000, state: "judged" } as unknown as RhythmCommand
      r.t.onJudged(c)
      const answers = r.played.filter((p) => p.ev.answer)
      expect(answers.length, action).toBeGreaterThan(0)
      expect(r.t.catchUp).toBeGreaterThan(0)
      r.advance(400)
      // nothing of it was left waiting for a step that would never come again
      expect(r.played.filter((p) => p.ev.answer).length).toBeGreaterThanOrEqual(answers.length)
    }
  })

  it("arrangement changes wait for the bar line; a new mode comes on the next beat", () => {
    setTempo(TEMPO.normal.bpm)
    let snap = play(0)
    const r = rig({ snapshot: () => snap })
    r.advance(16 * STEP_MS + 10)
    // mid-bar (step 21): the attack starts, stabs (guitar layer) only from the next bar
    r.played.length = 0
    snap = play(2)
    r.advance(9 * STEP_MS)
    expect(r.played.filter((p) => p.ev.inst === "guitar")).toHaveLength(0)
    r.advance(10 * STEP_MS)
    expect(r.played.some((p) => p.ev.inst === "guitar")).toBe(true)
    // a critical save is taken on the next beat, not at the bar line (now mid-bar): after one beat
    // only the critical pulse plays (no bass, no stabs)
    snap = { ...play(2), mode: "critical" }
    r.advance(5 * STEP_MS)
    r.played.length = 0
    r.advance(6 * STEP_MS)
    expect(r.played.some((p) => p.ev.inst === "kick")).toBe(true)
    expect(r.played.some((p) => p.ev.inst === "bass" || p.ev.inst === "guitar")).toBe(false)
  })
})

describe("v0.6.6 settings", () => {
  it("the match identity defaults to Stadium Groove and unknown values fall back to it", () => {
    expect(migrateSettings(null).musicIdentity).toBe("stadium")
    expect(migrateSettings({ musicIdentity: "arcade" }).musicIdentity).toBe("arcade")
    expect(migrateSettings({ musicIdentity: "xyz" as unknown as IdentityId }).musicIdentity).toBe("stadium")
  })
})
