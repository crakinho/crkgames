import { TEAMS } from "../../src/data"
import type { DifficultyId } from "../../src/config/difficulty.config"
import { SeededRandom } from "../../src/core/SeededRandom"
import { MatchSession } from "../../src/match/MatchSession"
import { LANES, type Lane } from "../../src/types/commands"
import type { TeamData } from "../../src/types/football"

/**
 * Skill profiles for the 0.14 measurements (beginner, intermediate, advanced, perfect). Unlike
 * the older agents, errors are correlated: a miss raises the chance of the next one (it decays
 * note by note), as when a person loses the thread of a phrase. Timing follows a normal spread;
 * holds can be let go early and the second finger of a chord can be missing.
 */
export type ProfileId = "beginner" | "intermediate" | "advanced" | "perfect"

export interface Profile {
  /** Chance of not pressing a note at all. */
  miss: number
  /** Chance of pressing the wrong column. */
  wrong: number
  /** Timing spread (ms, standard deviation). */
  sigma: number
  /** Extra error chance per recent error (recent errors halve after each note). */
  streak: number
  /** Chance of letting a hold go at half its length. */
  holdEarly: number
  /** Chance of missing the second finger of a chord. */
  chordMiss: number
  /** Perfect Shot: spread of the confirm press around the centre of the zone (ms, sd) and the chance of not confirming. */
  shotSigma: number
  shotMiss: number
}

export const PROFILES: Record<ProfileId, Profile> = {
  beginner: { miss: 0.2, wrong: 0.1, sigma: 110, streak: 0.3, holdEarly: 0.5, chordMiss: 0.35, shotSigma: 120, shotMiss: 0.25 },
  intermediate: { miss: 0.09, wrong: 0.05, sigma: 65, streak: 0.2, holdEarly: 0.25, chordMiss: 0.15, shotSigma: 70, shotMiss: 0.1 },
  advanced: { miss: 0.03, wrong: 0.015, sigma: 35, streak: 0.1, holdEarly: 0.08, chordMiss: 0.04, shotSigma: 35, shotMiss: 0.03 },
  perfect: { miss: 0, wrong: 0, sigma: 0, streak: 0, holdEarly: 0, chordMiss: 0, shotSigma: 0, shotMiss: 0 },
}

interface Press {
  t: number
  lane: Lane
  id: number
  up?: boolean
}

const gauss = (rng: SeededRandom) => {
  const u = Math.max(1e-9, rng.next())
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng.next())
}

export interface ProfileHooks {
  /** Called every step after the presses are flushed (measurements). */
  onStep?: (s: MatchSession) => void
  /** Perfect Shot: when a shot bar is open, the agent's confirm time is asked here (0.14+). */
  onShotBar?: (s: MatchSession, rng: SeededRandom, p: Profile) => void
}

/** One headless match played by a profile. Same seed = same match conditions for every profile. */
export function playProfile(profile: ProfileId, seed: number, difficulty: DifficultyId, durationSec = 180, pair: [TeamData, TeamData] = [TEAMS[0], TEAMS[1]], hooks: ProfileHooks = {}): MatchSession {
  const P = PROFILES[profile]
  const session = new MatchSession({ home: pair[0], away: pair[1], difficulty, durationSec, seed, groove: true, reverse: true, lineFormation: "3-4-3" })
  // the player's hands have their own random stream: the match itself stays the same for every profile
  const rng = new SeededRandom(seed * 13 + 7)
  const scheduled = new Set<number>()
  const presses: Press[] = []
  let recent = 0
  const barsSeen = new Set<number>()
  session.begin(0)
  const step = 1000 / 60
  for (let guard = 0; guard < 120 * 60 * 30 && session.state.phase !== "finished"; guard++) {
    const now = session.state.timeMs
    for (const c of session.rhythm.queue.pending()) {
      if (scheduled.has(c.id)) continue
      scheduled.add(c.id)
      const err = recent * P.streak
      recent *= 0.5
      if (rng.chance(Math.min(0.9, P.miss + err))) {
        recent += 1
        continue
      }
      const wrong = rng.chance(Math.min(0.9, P.wrong + err * 0.5))
      const lane = wrong ? rng.pick(LANES.filter((l) => l !== c.lane)) : c.lane
      if (wrong) recent += 1
      const off = P.sigma ? gauss(rng) * (P.sigma + err * 60) : 0
      const t = c.idealMs + off
      presses.push({ t, lane, id: c.id })
      const chord = c.kind === "chord" && c.lane2 !== undefined && lane === c.lane && !rng.chance(P.chordMiss)
      if (chord) presses.push({ t: t + 8, lane: c.lane2!, id: c.id })
      const early = c.kind === "hold" && rng.chance(P.holdEarly)
      const end = c.kind === "hold" && c.holdMs ? c.idealMs + c.holdMs * (early ? 0.5 : 1) + 10 : t + 60
      presses.push({ t: end, lane, id: c.id, up: true })
      if (chord) presses.push({ t: end + 8, lane: c.lane2!, id: c.id, up: true })
    }
    // Perfect Shot: the profile confirms around the middle of the zone with its own spread
    const bar = session.state.shotBar
    if (bar && !barsSeen.has(bar.planId)) {
      barsSeen.add(bar.planId)
      if (!rng.chance(P.shotMiss)) {
        const t = Math.max(now + step, bar.centerMs + (P.shotSigma ? gauss(rng) * P.shotSigma : 0))
        presses.push({ t, lane: bar.lane, id: -1 }, { t: t + 60, lane: bar.lane, id: -1, up: true })
      }
    }
    hooks.onShotBar?.(session, rng, P)
    const due = presses.filter((p) => p.t <= now + step).sort((a, b) => a.t - b.t)
    for (const p of due) {
      presses.splice(presses.indexOf(p), 1)
      if (p.up) {
        session.release(p.lane, p.t)
        continue
      }
      const cmd = p.id > 0 ? session.rhythm.queue.get(p.id) : undefined
      if (p.id < 0 || (cmd && cmd.state !== "cancelled")) session.press(p.lane, p.t)
    }
    session.advance(step)
    hooks.onStep?.(session)
  }
  return session
}
