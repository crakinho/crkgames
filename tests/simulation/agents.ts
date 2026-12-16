import type { TeamData } from "../../src/types/football"
import { MatchSession } from "../../src/match/MatchSession"
import { TEAMS } from "../../src/data"
import type { DifficultyId } from "../../src/config/difficulty.config"
import { SeededRandom } from "../../src/core/SeededRandom"
import { LANES, isDefensiveAction, type Lane } from "../../src/types/commands"

export type AgentKind = "perfect" | "good" | "intermediate" | "absent" | "random" | "spam"

interface Press {
  t: number
  lane: Lane
  id: number
  /** A release instead of a press. */
  up?: boolean
}

/** Presses (and releases) a person makes for one note: both fingers of a chord, the hold until its tail. */
function forNote(c: { id: number; lane: Lane; lane2?: Lane; kind?: string; holdMs?: number; idealMs: number }, t: number, lane: Lane, early = 0): Press[] {
  const out: Press[] = [{ t, lane, id: c.id }]
  if (c.kind === "chord" && c.lane2 !== undefined && lane === c.lane) out.push({ t: t + 8, lane: c.lane2, id: c.id })
  const end = c.kind === "hold" && c.holdMs ? c.idealMs + c.holdMs * (1 - early) + 10 : t + 60
  out.push({ t: end, lane, id: c.id, up: true })
  if (c.kind === "chord" && c.lane2 !== undefined && lane === c.lane) out.push({ t: end + 8, lane: c.lane2, id: c.id, up: true })
  return out
}

/** Headless player agent: reads pending notes and presses like a person would (or wouldn't). */
export function playMatch(agent: AgentKind, seed: number, difficulty: DifficultyId = "normal", durationSec = 180, frameMs = 1000 / 60, groove = true, onStep?: (s: MatchSession) => void, reverse = false, pair: [TeamData, TeamData] = [TEAMS[0], TEAMS[1]]) {
  const session = new MatchSession({ home: pair[0], away: pair[1], difficulty, durationSec, seed, groove, reverse, lineFormation: reverse ? "3-4-3" : undefined })
  const rng = new SeededRandom(seed * 7 + 1)
  const scheduled = new Set<number>()
  const presses: Press[] = []
  session.begin(0)
  const step = frameMs
  let lastSpam = 0
  let lastRandom = 0
  for (let guard = 0; guard < 120 * 60 * 30 && session.state.phase !== "finished"; guard++) {
    const now = session.state.timeMs
    for (const c of session.rhythm.queue.pending()) {
      if (scheduled.has(c.id)) continue
      scheduled.add(c.id)
      if (agent === "perfect") presses.push(...forNote(c, c.idealMs, c.lane))
      else if (agent === "good") {
        const roll = rng.next()
        if (roll < 0.05) continue
        // human-like spread: about two thirds land in the PERFEITO window, the rest ÓTIMO/BOM
        const sigma = session.rhythm.difficulty.perfectMs * 0.9
        const off = (rng.next() + rng.next() + rng.next() - 1.5) * 2 * sigma
        presses.push(...forNote(c, c.idealMs + off, c.lane, rng.chance(0.1) ? 0.5 : 0))
      } else if (agent === "intermediate") {
        const roll = rng.next()
        if (roll < 0.15) continue
        const lane = roll < 0.25 ? rng.pick(LANES) : c.lane
        const off = roll < 0.55 ? rng.range(-60, 60) : rng.range(-260, 260)
        presses.push(...forNote(c, c.idealMs + off, lane, rng.chance(0.3) ? 0.6 : 0))
      }
    }
    if (agent === "random" && now - lastRandom > rng.range(300, 1200)) {
      lastRandom = now
      const lane = rng.pick(LANES)
      presses.push({ t: now + 5, lane, id: -1 }, { t: now + 60, lane, id: -1, up: true })
    }
    if (agent === "spam" && now - lastSpam > 120) {
      lastSpam = now
      for (const lane of LANES) presses.push({ t: now + 5, lane, id: -1 }, { t: now + 50, lane, id: -1, up: true })
    }
    flush(session, presses, now + step)
    session.advance(step)
    onStep?.(session)
  }
  return session
}

function flush(session: MatchSession, presses: Press[], until: number) {
  const due = presses.filter((p) => p.t <= until).sort((a, b) => a.t - b.t)
  for (const p of due) {
    presses.splice(presses.indexOf(p), 1)
    if (p.up) {
      session.release(p.lane, p.t)
      continue
    }
    // a person sees cancelled notes fade away and does not press for them
    const cmd = p.id > 0 ? session.rhythm.queue.get(p.id) : undefined
    if (p.id < 0 || (cmd && cmd.state !== "cancelled")) session.press(p.lane, p.t)
  }
}

export interface ErrorProbe {
  chance: boolean
  goal: boolean
  /** v0.6.1: the CPU finished an attack (its own move) after the errors began. */
  cpuShot: boolean
  msToChance: number
  saveResult: string | null
}

/**
 * Plays perfectly, then deliberately misses `n` consecutive defensive notes once the opponent
 * has the ball, then plays perfectly again (unless `failSave`, which also misses the critical save).
 * Measures whether a clear chance and a goal against follow within `windowMs`.
 */
export function deliberateDefensiveErrors(n: number, seed: number, difficulty: DifficultyId, failSave: boolean, windowMs = 14000, groove = true, reverse = false): ErrorProbe {
  const s = new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty, durationSec: 300, seed, groove, reverse, lineFormation: reverse ? "3-4-3" : undefined })
  s.begin(0)
  const step = 1000 / 60
  const scheduled = new Set<number>()
  const presses: Press[] = []
  let missed = 0
  let start = -1
  const goalsBefore = () => s.state.score[1]
  let g0 = 0
  let chanceAt = -1
  let saveResult: string | null = null
  let cpuShot = false
  s.bus.on("SHOT_EXECUTED", ({ side }) => {
    if (start >= 0 && side === 1) cpuShot = true
  })
  s.bus.on("DANGER", () => {
    if (start >= 0 && chanceAt < 0) chanceAt = s.state.timeMs
  })
  s.bus.on("CRITICAL_SAVE", ({ stage, result }) => {
    if (start >= 0 && stage === "resolved" && !saveResult) saveResult = result ?? null
  })
  // errors are counted when they are judged: a skipped note the play cancels is not an error
  let judgedErrors = 0
  const skipped = new Set<number>()
  s.bus.on("COMMAND_EVALUATED", ({ command, judgement }) => {
    // v0.5: a kept note whose play is gone is judged for rhythm only: it is not a defensive error
    if (skipped.has(command.id) && judgement === "fail" && !command.voided) judgedErrors++
  })
  for (let i = 0; i < 60 * 60 * 6 && s.state.phase !== "finished"; i++) {
    const now = s.state.timeMs
    if (judgedErrors >= n) {
      // the chain is complete: notes skipped ahead of time are played again
      for (const id of skipped) {
        const c = s.rhythm.queue.get(id)
        if (c && c.state === "pending" && c.idealMs > now + 10) presses.push(...forNote(c, c.idealMs, c.lane))
      }
      skipped.clear()
    }
    for (const c of s.rhythm.queue.pending()) {
      if (scheduled.has(c.id)) continue
      scheduled.add(c.id)
      const defensive = isDefensiveAction(c.action) && c.role !== "sub"
      if (start < 0 && defensive && c.action !== "save" && now > 8000 && s.state.phase === "play") {
        start = now
        g0 = goalsBefore()
      }
      if (start >= 0 && judgedErrors < n && defensive && c.action !== "save") {
        missed++
        skipped.add(c.id)
        continue
      }
      if (start >= 0 && failSave && c.action === "save") continue
      presses.push(...forNote(c, c.idealMs, c.lane))
    }
    flush(s, presses, now + step)
    s.advance(step)
    if (start >= 0 && now - start > windowMs) break
  }
  return { chance: chanceAt >= 0, goal: s.state.score[1] > g0, cpuShot, msToChance: chanceAt >= 0 ? chanceAt - start : -1, saveResult }
}
