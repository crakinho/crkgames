import { CUP } from "../config/cup.config"
import type { DifficultyId } from "../config/difficulty.config"
import { SeededRandom } from "../core/SeededRandom"
import { PHRASES_09 } from "../rhythm/playbook/catalog"
import type { PhraseDef } from "../rhythm/playbook/types"
import { strengthOf } from "./strength"

const ORDER: DifficultyId[] = ["easy", "normal", "hard"]

/** Short attacking phrases (one bar) the duel draws from. */
export const DUEL_PHRASES: PhraseDef[] = PHRASES_09.filter((p) => p.side === "attack" && p.beats <= CUP.duel.maxBeats)

/** Phrase card of a round: the cup difficulty, one step up every `cardEvery` rounds (up to hard). */
export function duelCard(base: DifficultyId, round: number): DifficultyId {
  const i = Math.min(ORDER.length - 1, ORDER.indexOf(base) + Math.floor((round - 1) / CUP.duel.cardEvery))
  return ORDER[i]
}

/** Tempo factor of a round: 1 until `tempoAfter`, then up by `tempoStep` per round. */
export function duelTempo(round: number): number {
  return round <= CUP.duel.tempoAfter ? 1 : 1 + CUP.duel.tempoStep * (round - CUP.duel.tempoAfter)
}

/** CPU chance to fail its phrase in a round (cup difficulty, team and round). */
export function cpuFailChance(difficulty: DifficultyId, team: string, round: number): number {
  const D = CUP.duel
  let p = D.cpuFail[difficulty] + D.perRound * (round - 1)
  if (round > D.tempoAfter) p += D.fastFail * (round - D.tempoAfter)
  p *= 1 - D.teamEffect * strengthOf(team).attackZ
  return Math.min(D.cpuMaxFail, Math.max(0.02, p))
}

/** Inverse of the standard normal CDF (Acklam's approximation, |error| < 1.2e-9). */
export function probit(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239]
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572]
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
  const lo = 0.02425
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p))
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  }
  if (p > 1 - lo) return -probit(1 - p)
  const q = p - 0.5
  const r = q * q
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
}

/** A simulated turn of the duel: hit or missed (and on which note), and how clean the timing was. */
export interface DuelTurnResult {
  ok: boolean
  /** Ordinal of the first note out of the window (-1 when every note was in). */
  missNote: number
  /** Mean timing quality of the notes, 0..1 (1 = every note dead on the beat). */
  precision: number
}

/**
 * v0.6 — the CPU plays its phrase note by note instead of failing on a coin: its timing spread
 * comes from its skill profile against the demand of the round (cup level, team, card and tempo:
 * the same profile `cpuFailChance` describes), and every note gets a timing error from that spread.
 * A note outside the hit window misses the phrase. `unit(i)` gives the reproducible variation of
 * note i (the same round of the same match always plays the same way).
 */
export function simulateTurn(failChance: number, notes: number, unit: (i: number) => number): DuelTurnResult {
  const n = Math.max(1, notes)
  // each note lands in the window with probability q, so the phrase holds with probability 1 − failChance
  const q = Math.pow(1 - Math.min(0.98, Math.max(0.001, failChance)), 1 / n)
  const spread = 1 / probit((1 + q) / 2)
  let missNote = -1
  let sum = 0
  for (let i = 0; i < n; i++) {
    const err = Math.abs(probit(Math.min(1 - 1e-9, Math.max(1e-9, unit(i))))) * spread
    if (err > 1 && missNote < 0) missNote = i
    sum += Math.max(0, 1 - err)
  }
  return { ok: missNote < 0, missNote, precision: sum / n }
}

const keyUnit = (seed: number, key: string): number => {
  let h = (seed ^ 0x2f6b9d) >>> 0
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0
  return new SeededRandom(h || 1).next()
}

/** The phrase of a round for one side (deterministic by cup seed, match and round). */
export function duelPhrase(seed: number, matchId: string, round: number, side: 0 | 1): PhraseDef {
  let h = seed >>> 0
  for (const c of `${matchId}/${round}/${side}`) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0
  return new SeededRandom(h || 1).pick(DUEL_PHRASES)
}

export type DuelTurn = "player" | "cpu"

/**
 * State of a duel played on screen: whose turn it is, the hits so far and the outcome. The scene
 * plays each turn on the rhythm engine and reports it here; this class only keeps the rules.
 */
export class RhythmDuel {
  round = 1
  turn: DuelTurn = "player"
  hits: [number, number] = [0, 0]
  /** Outcome of the current round so far. */
  private roundPlayer: boolean | null = null
  winner: 0 | 1 | null = null
  /** Timing quality accumulated by each side over the duel (the tiebreak past the round limit). */
  precision: [number, number] = [0, 0]
  /** Decided past the round limit by the accumulated precision. */
  byPrecision = false

  constructor(readonly seed: number, readonly matchId: string, readonly difficulty: DifficultyId, readonly cpuTeam: string) {}

  get card(): DifficultyId {
    return duelCard(this.difficulty, this.round)
  }

  get tempo(): number {
    return duelTempo(this.round)
  }

  phrase(side: 0 | 1): PhraseDef {
    return duelPhrase(this.seed, this.matchId, this.round, side)
  }

  /** The CPU's simulated execution of its phrase this round (the scene plays it, miss included). */
  cpuTurn(notes: number): DuelTurnResult {
    return this.cpuTurnAt(this.round, notes)
  }

  /** The CPU's simulated execution in a given round. */
  cpuTurnAt(round: number, notes: number): DuelTurnResult {
    return simulateTurn(cpuFailChance(this.difficulty, this.cpuTeam, round), notes, (i) => keyUnit(this.seed, `${this.matchId}/${round}/cpu/${i}`))
  }

  /**
   * Reports the turn just played (`precision`: its timing quality 0..1); returns true when the duel
   * is decided. Sudden death: a round where exactly one side fails decides. Past the round limit the
   * accumulated precision decides; a dead level duel goes on (never a coin).
   */
  report(ok: boolean, precision = ok ? 1 : 0): boolean {
    if (this.winner !== null) return true
    if (this.turn === "player") {
      this.roundPlayer = ok
      if (ok) this.hits[0]++
      this.precision[0] += precision
      this.turn = "cpu"
      return false
    }
    if (ok) this.hits[1]++
    this.precision[1] += precision
    const p = this.roundPlayer!
    if (p !== ok) this.winner = p ? 0 : 1
    else if (this.round >= CUP.duel.maxRounds && this.precision[0] !== this.precision[1]) {
      this.winner = this.precision[0] > this.precision[1] ? 0 : 1
      this.byPrecision = true
    } else {
      this.round++
      this.turn = "player"
      this.roundPlayer = null
    }
    return this.winner !== null
  }
}
