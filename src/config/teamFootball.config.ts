import type { School } from "../rhythm/playbook/profiles"
import type { TeamData } from "../types/football"

/**
 * v0.6.1 tactical identity of the CPU team, read from its two rhythmic schools (the same data the
 * selection screen shows). Each school changes what the team does with the ball, visibly, never the
 * outcome of a duel or a shot:
 * - PRECISION: a longer build-up (more passes before the move);
 * - FLOW: the most patient build-up;
 * - RUSH: straight at goal after winning the ball (counter-attack) and a shorter build-up;
 * - POWER: crosses from a wider band of the flank (more balls into the box);
 * - WALL: ahead late on it keeps the ball longer, and it counters once the ball is won;
 * - TRICK / GROOVE / BALANCE: the base plan (individual moves come from the phrases).
 */
export interface TeamFootball {
  /** Build-up time multiplier. */
  build: number
  /** Fraction of the build-up already done after winning the ball in open play (counter-attack). */
  counter: number
  /** Distance from the middle of the pitch (m) from which the move crosses in the last third. */
  crossFromM: number
  /** Ahead late on: build-up multiplier (keeping the ball). */
  aheadLate: number
}

export const TEAM_FOOTBALL_BASE: TeamFootball = { build: 1, counter: 0.75, crossFromM: 14, aheadLate: 1.6 }

const BY_SCHOOL: Partial<Record<School, Partial<TeamFootball>>> = {
  // measured: requiring passes before the move (2 / 3) left the CPU wandering (CPU shots 2.7 → 2.0,
  // cancelled notes 15 → 24 on Normal): the patience is in the build-up time instead
  precision: { build: 1.1 },
  flow: { build: 1.2 },
  rush: { counter: 0.95, build: 0.85 },
  power: { crossFromM: 10 },
  wall: { aheadLate: 2.1, counter: 0.85 },
}

export function teamFootball(team?: TeamData): TeamFootball {
  const out = { ...TEAM_FOOTBALL_BASE }
  for (const school of team?.rhythm?.schools ?? []) {
    const x = BY_SCHOOL[school]
    if (!x) continue
    if (x.build !== undefined) out.build *= x.build
    if (x.counter !== undefined) out.counter = Math.max(out.counter, x.counter)
    if (x.crossFromM !== undefined) out.crossFromM = Math.min(out.crossFromM, x.crossFromM)
    if (x.aheadLate !== undefined) out.aheadLate = Math.max(out.aheadLate, x.aheadLate)
  }
  return out
}