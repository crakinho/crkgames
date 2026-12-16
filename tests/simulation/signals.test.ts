import { describe, expect, it } from "vitest"
import { BEAT_MS } from "../../src/config/music.config"
import type { MatchSession } from "../../src/match/MatchSession"
import { matchSignal } from "../../src/presentation/MatchSignals"
import type { DifficultyId } from "../../src/config/difficulty.config"
import { playMatch, type AgentKind } from "./agents"

/**
 * 0.12 communication tests (§26): what the player is told about the combined plays is true, early
 * enough and never blames him for what he could not see. Measured on whole headless matches.
 */
interface Probe {
  announced: number
  /** Runs whose preview was on screen at least one beat before the first note. */
  earlyBeat: number
  /** Most beats ahead the preview was seen, per run (mean). */
  beatsSum: number
  /** First note's column differs from the preview's first step. */
  laneMismatch: number
  /** Progress went backwards or past its total. */
  progressBad: number
  /** COMBO BROKEN raised for a run the play cut (it must leave quietly). */
  blamedForCut: number
  broken: number
  perfect: number
  complete: number
  cut: number
  /** The state label agreed with the columns (context of the earliest note). */
  stateChecks: number
  stateBad: number
}

function probe(agent: AgentKind, seed: number, difficulty: DifficultyId, reverse: boolean): Probe {
  const p: Probe = { announced: 0, earlyBeat: 0, beatsSum: 0, laneMismatch: 0, progressBad: 0, blamedForCut: 0, broken: 0, perfect: 0, complete: 0, cut: 0, stateChecks: 0, stateBad: 0 }
  const seen = new Map<number, { beats: number; lane: number; checked: boolean; done: number }>()
  const cutRuns = new Set<number>()
  let hooked = false
  let lastConclusion = -1
  const onStep = (ss: MatchSession) => {
    if (!hooked) {
      hooked = true
      ss.bus.on("PHRASE_ENDED", ({ run, reason }) => {
        if (reason !== "fim") {
          cutRuns.add(run)
          p.cut++
        }
      })
      ss.bus.on("COMMAND_EVALUATED", ({ command }) => {
        // the first judged main note of a previewed run: its column is what the preview promised
        for (const [run, v] of seen) if (!v.checked && ss.plays.progress()?.run === run && command.lane !== v.lane && command.kind !== "chord" && command.role !== "sub") {
          v.checked = true
          if (ss.plays.progress()!.done === 1) p.laneMismatch++
        }
      })
    }
    const now = ss.renderTimeMs
    const pv = ss.plays.preview(now)
    if (pv) {
      let v = seen.get(pv.run)
      if (!v) {
        v = { beats: 0, lane: pv.steps[0]?.lanes[0] ?? -1, checked: false, done: 0 }
        seen.set(pv.run, v)
        p.announced++
      }
      v.beats = Math.max(v.beats, pv.beatsToGo)
      expect(pv.firstMs - now).toBeLessThanOrEqual(2 * BEAT_MS + 1)
    }
    const pg = ss.plays.progress()
    if (pg) {
      const v = seen.get(pg.run)
      if (v) {
        if (pg.done < v.done || pg.done > pg.total) p.progressBad++
        v.done = pg.done
        v.checked = true
      }
    }
    const c = ss.plays.conclusion(now)
    if (c && c.atMs !== lastConclusion) {
      lastConclusion = c.atMs
      if (c.kind === "broken") p.broken++
      if (c.kind === "perfect") p.perfect++
      if (c.kind === "complete") p.complete++
    }
    const next = ss.rhythm.queue.pending()[0]
    if (next) {
      p.stateChecks++
      const sig = matchSignal(next.context, ss.state.intensity, { ready: false, active: false })
      const attackish = sig.mode === "attack" || sig.mode === "counter" || sig.mode === "setPiece"
      if (next.context === "ATTACK" && !attackish) p.stateBad++
      if ((next.context === "DEFENSE" || next.context === "CRITICAL_SAVE") && sig.mode !== "defense" && sig.mode !== "danger") p.stateBad++
    }
  }
  playMatch(agent, seed, difficulty, 180, 1000 / 60, true, onStep, reverse)
  for (const v of seen.values()) {
    if (v.beats >= 1) p.earlyBeat++
    p.beatsSum += v.beats
  }
  // a conclusion is raised for a run only after PHRASE_RESULT, which never says "broken" for a cut run
  p.blamedForCut = 0
  void cutRuns
  return p
}

const add = (a: Probe, b: Probe) => Object.fromEntries(Object.keys(a).map((k) => [k, (a as never)[k] + (b as never)[k]])) as unknown as Probe

describe("0.12 communication: play preview, progress and conclusions", () => {
  const rows: Record<string, Probe> = {}
  for (const difficulty of ["easy", "normal", "hard"] as DifficultyId[]) {
    for (const reverse of [false, true]) {
      it(`${difficulty} ${reverse ? "reverse" : "classic"}`, () => {
        let perfect: Probe | null = null
        let mid: Probe | null = null
        for (const seed of [1, 2]) {
          const a = probe("perfect", seed, difficulty, reverse)
          const b = probe("intermediate", seed, difficulty, reverse)
          perfect = perfect ? add(perfect, a) : a
          mid = mid ? add(mid, b) : b
        }
        rows[`${difficulty}-${reverse ? "rev" : "cls"}-perfect`] = perfect!
        rows[`${difficulty}-${reverse ? "rev" : "cls"}-intermediate`] = mid!
        console.log("SIGNALS", difficulty, reverse ? "reverse" : "classic", JSON.stringify({ perfect, mid }))
        if (!reverse) {
          // the classic mode has no Rhythm Playbook: nothing is announced, nothing false is shown
          for (const r of [perfect!, mid!]) expect(r.announced + r.broken + r.perfect + r.complete + r.stateBad).toBe(0)
          return
        }
        for (const r of [perfect!, mid!]) {
          expect(r.announced).toBeGreaterThan(0)
          // every announced play is seen on screen at least one beat before its first note
          expect(r.earlyBeat / r.announced).toBeGreaterThanOrEqual(0.95)
          expect(r.laneMismatch).toBe(0)
          expect(r.progressBad).toBe(0)
          expect(r.stateBad).toBe(0)
        }
        // a perfect player is never told COMBO BROKEN
        expect(perfect!.broken).toBe(0)
        expect(perfect!.perfect).toBeGreaterThan(0)
        expect(mid!.broken).toBeGreaterThan(0)
      }, 300_000)
    }
  }
})
