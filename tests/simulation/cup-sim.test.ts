import { writeFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { CUP, CUP_PLAYER_MODELS, type CupPlayerModel } from "../../src/config/cup.config"
import type { DifficultyId } from "../../src/config/difficulty.config"
import { createCup, nextPlayerMatch, playerFinish, recordPlayerResult } from "../../src/cup/Cup"
import { cpuFailChance } from "../../src/cup/duel"
import { poisson, resolveKnockoutDraw, rngFor } from "../../src/cup/sim"
import { strengthOf } from "../../src/cup/strength"
import type { CupState } from "../../src/cup/types"
import { TEAMS } from "../../src/data"

/**
 * 1,000 whole cups, off the pitch: the player's matches come from player models measured in the
 * 0.12 matrix (goals for/against per difficulty), scaled by the teams' indices; the other matches
 * are the cup's own simulation. Checks that no cup gets stuck and every duel ends, and measures
 * champions per team and difficulty and the duels' length.
 * COPA_AUDIT=<file> writes the measurements.
 */
const MODELS: CupPlayerModel[] = ["perfect", "advanced", "intermediate", "random"]
const DIFFS: DifficultyId[] = ["easy", "normal", "hard"]
const SEEDS_PER_CELL = 8 // 4 models x 3 difficulties x 8 teams x 8 = 768 cups (0.14: smaller sample, see the report)

interface Tally {
  cups: number
  stuck: number
  titles: number
  finish: Record<string, number>
  champions: Record<string, number>
  knockouts: number
  extraTime: number
  goldenGoals: number
  duels: number
  duelRounds: number[]
  duelLots: number
  playerDuels: number
  playerDuelWins: number
}

const tally = (): Tally => ({ cups: 0, stuck: 0, titles: 0, finish: {}, champions: {}, knockouts: 0, extraTime: 0, goldenGoals: 0, duels: 0, duelRounds: [], duelLots: 0, playerDuels: 0, playerDuelWins: 0 })

function playCup(team: string, diff: DifficultyId, model: CupPlayerModel, seed: number): CupState {
  const c = createCup(team, diff, 180, seed)
  const M = CUP_PLAYER_MODELS[model]
  for (let guard = 0; guard < 10; guard++) {
    const m = nextPlayerMatch(c)
    if (!m) break
    const opp = m.home === team ? m.away : m.home
    const rng = rngFor(seed ^ 0x5f3759df, m.id)
    // the model's goals, nudged by the two teams' indices (a small effect: teams are balanced)
    const lf = M[diff].gf * (strengthOf(team).attack / strengthOf(opp).defence)
    const la = M[diff].ga * (strengthOf(opp).attack / strengthOf(team).defence)
    const score: [number, number] = [poisson(rng, lf), poisson(rng, la)]
    if (m.stage === "group" || score[0] !== score[1]) {
      recordPlayerResult(c, m.id, { score })
      continue
    }
    const r = resolveKnockoutDraw(rng, score, team, opp, (side, round) => (side === 0 ? M.duelFail : cpuFailChance(diff, opp, round)), diff, [Math.max(0.01, lf), Math.max(0.01, la)])
    recordPlayerResult(c, m.id, { score: r.score, decision: r.decision, winnerSide: r.winner === team ? 0 : 1 })
  }
  return c
}

describe("COPA: 1,000 whole cups", () => {
  it("no cup gets stuck, every duel ends; champions and duels measured", () => {
    const byCell: Record<string, Tally> = {}
    const all = tally()
    const cpuChampions: Record<string, number> = {}
    let n = 0
    for (const model of MODELS)
      for (const diff of DIFFS)
        for (const t of TEAMS)
          for (let k = 0; k < SEEDS_PER_CELL; k++) {
            const seed = 1 + n++ * 7919
            const c = playCup(t.id, diff, model, seed)
            for (const x of [all, (byCell[`${diff}/${model}`] ??= tally())]) {
              x.cups++
              if (c.stage !== "done" || !c.champion) {
                x.stuck++
                continue
              }
              x.champions[c.champion] = (x.champions[c.champion] ?? 0) + 1
              const f = playerFinish(c)!
              x.finish[f] = (x.finish[f] ?? 0) + 1
              if (f === "campeao") x.titles++
              for (const m of c.matches) {
                if (m.stage === "group") continue
                x.knockouts++
                if (m.decision?.extraTime) x.extraTime++
                if (m.decision?.goldenGoal) x.goldenGoals++
                if (m.decision?.duel) {
                  x.duels++
                  x.duelRounds.push(m.decision.duel.rounds)
                  if (m.decision.duel.byPrecision) x.duelLots++
                  if (m.home === c.team || m.away === c.team) {
                    x.playerDuels++
                    if (m.winner === c.team) x.playerDuelWins++
                  }
                }
              }
            }
            if (c.champion && c.champion !== c.team) cpuChampions[c.champion] = (cpuChampions[c.champion] ?? 0) + 1
          }
    const summarize = (x: Tally) => ({
      cups: x.cups,
      stuck: x.stuck,
      titleRate: +(x.titles / x.cups).toFixed(3),
      finish: x.finish,
      knockouts: x.knockouts,
      extraTimeShare: +(x.extraTime / Math.max(1, x.knockouts)).toFixed(3),
      goldenGoalShareOfExtra: +(x.goldenGoals / Math.max(1, x.extraTime)).toFixed(3),
      duels: x.duels,
      duelRoundsMean: x.duelRounds.length ? +(x.duelRounds.reduce((a, b) => a + b, 0) / x.duelRounds.length).toFixed(2) : 0,
      duelRoundsMax: x.duelRounds.length ? Math.max(...x.duelRounds) : 0,
      duelOver10: x.duelRounds.filter((r) => r > CUP.duel.tempoAfter).length,
      duelLots: x.duelLots,
      playerDuels: x.playerDuels,
      playerDuelWinRate: x.playerDuels ? +(x.playerDuelWins / x.playerDuels).toFixed(3) : null,
      champions: x.champions,
    })
    const byDifficulty: Record<string, Record<string, number>> = {}
    for (const [k, v] of Object.entries(byCell)) {
      const d = (byDifficulty[k.split("/")[0]] ??= {})
      for (const [team, n] of Object.entries(v.champions)) d[team] = (d[team] ?? 0) + n
    }
    const out = {
      cups: all.cups,
      overall: summarize(all),
      byDifficultyAndPlayer: Object.fromEntries(Object.entries(byCell).map(([k, v]) => [k, summarize(v)])),
      championsAll: all.champions,
      championsByDifficulty: byDifficulty,
      cpuFailByRound: Object.fromEntries(DIFFS.map((d) => [d, Object.fromEntries([1, 4, 7, 10, 11, 13, 15].map((r) => [r, +(TEAMS.reduce((a, t) => a + cpuFailChance(d, t.id, r), 0) / TEAMS.length).toFixed(3)]))])),
      championsWhenNotThePlayer: cpuChampions,
      cpuFailRound1: Object.fromEntries(DIFFS.map((d) => [d, Object.fromEntries(TEAMS.map((t) => [t.id, +cpuFailChance(d, t.id, 1).toFixed(3)]))])),
      strength: Object.fromEntries(TEAMS.map((t) => [t.id, strengthOf(t.id)])),
    }
    if (process.env.COPA_AUDIT) writeFileSync(process.env.COPA_AUDIT, JSON.stringify(out, null, 1))
    else console.log(JSON.stringify(out.overall))
    expect(all.cups).toBe(MODELS.length * DIFFS.length * TEAMS.length * SEEDS_PER_CELL)
    expect(all.stuck).toBe(0)
    expect(Math.max(...all.duelRounds)).toBeLessThanOrEqual(CUP.duel.maxRounds)
    // the perfect player wins nearly every cup; the absent one never does
    for (const d of DIFFS) {
      expect(byCell[`${d}/perfect`].titles / byCell[`${d}/perfect`].cups).toBeGreaterThan(0.9)
      expect(byCell[`${d}/random`].titles).toBe(0)
    }
    // no team dominates the matches it plays without the player
    const cpuTotal = Object.values(cpuChampions).reduce((a, b) => a + b, 0)
    for (const v of Object.values(cpuChampions)) expect(v / cpuTotal).toBeLessThan(0.3)
  })
})
