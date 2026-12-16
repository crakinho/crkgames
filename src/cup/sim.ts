import { CUP } from "../config/cup.config"
import type { DifficultyId } from "../config/difficulty.config"
import { SeededRandom } from "../core/SeededRandom"
import { lotOf } from "./table"
import { strengthOf } from "./strength"
import type { CupMatchDecision } from "./types"
import { cpuFailChance, simulateTurn } from "./duel"

/** A random stream of its own for every match of a cup: results never depend on play order. */
export function rngFor(seed: number, matchId: string): SeededRandom {
  return new SeededRandom(lotOf(seed, matchId) || 1)
}

export function poisson(rng: SeededRandom, lambda: number, cap: number = CUP.sim.maxGoals): number {
  if (lambda <= 0) return 0
  const L = Math.exp(-lambda)
  let k = 0
  let p = 1
  do {
    k++
    p *= rng.next()
  } while (p > L && k < 50)
  return Math.min(cap, k - 1)
}

/** Expected goals of `a` against `b` over a full match. */
export function expectedGoals(a: string, b: string): number {
  const sa = strengthOf(a)
  const sb = strengthOf(b)
  return CUP.sim.baseGoals * (sa.attack / sb.defence)
}

export interface SimResult {
  score: [number, number]
  decision?: CupMatchDecision
  winner: string | null
}

/**
 * A match between two CPU teams. Knockout: a draw goes to extra time (a third of the match,
 * the first goal ends it), then to the rhythm duel between the two CPUs.
 */
export function simulateMatch(seed: number, id: string, home: string, away: string, knockout: boolean, difficulty: DifficultyId): SimResult {
  const rng = rngFor(seed, id)
  const score: [number, number] = [poisson(rng, expectedGoals(home, away)), poisson(rng, expectedGoals(away, home))]
  if (score[0] !== score[1] || !knockout) return { score, winner: score[0] > score[1] ? home : score[0] < score[1] ? away : null }
  return resolveKnockoutDraw(rng, score, home, away, (side, round) => cpuFailChance(difficulty, side === 0 ? home : away, round), difficulty)
}

/** Extra time with golden goal, then the duel; `failOf(side)` is that side's chance to fail a duel phrase in round 1. */
export function resolveKnockoutDraw(
  rng: SeededRandom,
  score: [number, number],
  home: string,
  away: string,
  failOf: (side: 0 | 1, round: number) => number,
  _difficulty: DifficultyId,
  lambdas?: [number, number],
): SimResult {
  const f = CUP.extraTime.fraction
  const l0 = (lambdas?.[0] ?? expectedGoals(home, away)) * f
  const l1 = (lambdas?.[1] ?? expectedGoals(away, home)) * f
  // golden goal: does anyone score in the extra time, and who first (competing Poisson processes)
  if (rng.chance(1 - Math.exp(-(l0 + l1)))) {
    const homeFirst = rng.chance(l0 / (l0 + l1))
    const s: [number, number] = homeFirst ? [score[0] + 1, score[1]] : [score[0], score[1] + 1]
    return { score: s, decision: { extraTime: true, goldenGoal: true }, winner: homeFirst ? home : away }
  }
  const duel = simulateDuel(rng, (side, round) => failOf(side, round))
  return {
    score,
    decision: { extraTime: true, goldenGoal: false, duel: { hits: duel.hits, rounds: duel.rounds, byPrecision: duel.byPrecision } },
    winner: duel.winner === 0 ? home : away,
  }
}

/** Main notes of a duel phrase in the CPU-against-CPU simulation (the short phrases have 6–10). */
const SIM_NOTES = 8

/**
 * Sudden-death duel between two CPU sides. Each round both play their phrase as a simulated
 * execution (`simulateTurn`: timing spread from the skill profile against the round's demand, one
 * timing error per note from this match's own stream). Decided in the first round where exactly
 * one side fails; past CUP.duel.maxRounds by the timing quality accumulated over the duel; a dead
 * level duel goes on. Never a coin.
 */
export function simulateDuel(rng: SeededRandom, failOf: (side: 0 | 1, round: number) => number): { winner: 0 | 1; hits: [number, number]; rounds: number; byPrecision: boolean } {
  const hits: [number, number] = [0, 0]
  const prec: [number, number] = [0, 0]
  for (let round = 1; ; round++) {
    const a = simulateTurn(failOf(0, round), SIM_NOTES, () => rng.next())
    const b = simulateTurn(failOf(1, round), SIM_NOTES, () => rng.next())
    if (a.ok) hits[0]++
    if (b.ok) hits[1]++
    prec[0] += a.precision
    prec[1] += b.precision
    if (a.ok !== b.ok) return { winner: a.ok ? 0 : 1, hits, rounds: round, byPrecision: false }
    if (round >= CUP.duel.maxRounds && prec[0] !== prec[1]) return { winner: prec[0] > prec[1] ? 0 : 1, hits, rounds: round, byPrecision: true }
    // a level duel at twice the limit (never seen): the side with the stronger profile
    if (round >= CUP.duel.maxRounds * 2) return { winner: failOf(0, round) <= failOf(1, round) ? 0 : 1, hits, rounds: round, byPrecision: true }
  }
}