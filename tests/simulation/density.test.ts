import { describe, expect, it } from "vitest"
import { playMatch } from "./agents"
import { TEMPO, thumbOf } from "../../src/config/tempo.config"
import type { DifficultyId } from "../../src/config/difficulty.config"
import { lanesOf, type RhythmCommand } from "../../src/types/commands"

/**
 * Reverse Highway density: individual notes per minute of active play (a chord counts twice),
 * input groups per minute, input types, and notes impossible to play with two thumbs.
 */
export function measure(difficulty: DifficultyId, seed: number, agent: "perfect" | "good" = "perfect", durationSec = 240) {
  let playMs = 0
  let last = 0
  const all: RhythmCommand[] = []
  let hooked = false
  const s = playMatch(agent, seed, difficulty, durationSec, 1000 / 60, true, (ss) => {
    if (!hooked) {
      hooked = true
      ss.bus.on("COMMAND_CREATED", ({ command }) => all.push(command))
    }
    const now = ss.state.timeMs
    if (ss.state.phase === "play") playMs += now - last
    last = now
  }, true)
  const t = s.state.telemetry
  const live = all.filter((c) => c.state !== "cancelled").sort((a, b) => a.idealMs - b.idealMs)
  const impossible: string[] = []
  for (let i = 0; i < live.length; i++) {
    const a = live[i]
    for (let j = i + 1; j < live.length && live[j].idealMs - a.idealMs < 2500; j++) {
      const b = live[j]
      const dt = b.idealMs - a.idealMs
      if (impossible.length > 50) break
      if (dt < 60) impossible.push(`together ${a.action}/${b.action} ${dt}ms`)
      const shared = lanesOf(a).some((l) => lanesOf(b).includes(l))
      if (shared && dt < 90) impossible.push(`same column ${dt}ms`)
      const sameThumb = lanesOf(a).some((l) => lanesOf(b).some((m) => thumbOf(l) === thumbOf(m)))
      if (a.kind === "hold" && a.holdMs && dt < a.holdMs && sameThumb) impossible.push(`during hold ${b.action} +${dt}ms`)
    }
  }
  const min = playMs / 60000
  return {
    notesPerMin: t.notes.length / min,
    groupsPerMin: t.groups.length / min,
    kinds: t.kinds,
    holds: t.holds,
    goals: [...s.state.score],
    impossible,
    stats: s.rhythm.stats,
    actions: t.actions,
  }
}

describe("Reverse Highway density per difficulty", () => {
  for (const d of ["easy", "normal", "hard"] as DifficultyId[]) {
    it(`${d}: density near the target, every input type of the level, nothing impossible`, () => {
      const a = measure(d, 11)
      const b = measure(d, 23)
      const m = { ...a, notesPerMin: (a.notesPerMin + b.notesPerMin) / 2, groupsPerMin: (a.groupsPerMin + b.groupsPerMin) / 2, impossible: [...a.impossible, ...b.impossible], kinds: Object.fromEntries(Object.keys({ ...a.kinds, ...b.kinds }).map((k) => [k, (a.kinds[k] ?? 0) + (b.kinds[k] ?? 0)])) }
      const [lo, hi] = TEMPO[d].target
      // eslint-disable-next-line no-console
      console.log(d, JSON.stringify({ notesPerMin: Math.round(m.notesPerMin), groupsPerMin: Math.round(m.groupsPerMin), kinds: m.kinds, holds: m.holds, goals: m.goals, impossible: m.impossible.slice(0, 5), n: m.impossible.length }))
      expect(m.impossible).toEqual([])
      expect(m.notesPerMin).toBeGreaterThan(lo * 0.8)
      expect(m.notesPerMin).toBeLessThan(hi * 1.15)
      const want = Object.entries(TEMPO[d].types).filter(([, p]) => p > 0).map(([k]) => k)
      for (const k of want) expect(m.kinds[k] ?? 0, k).toBeGreaterThan(0)
    }, 120_000)
  }
})
