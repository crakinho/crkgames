import { writeFileSync } from "node:fs"
import { afterAll, describe, expect, it } from "vitest"
import { TEAMS } from "../../src/data"
import type { AgentKind } from "./agents"
import { matrixMatch } from "./matrix"
import { meanStats, movementCollector, type MovementStats, type TeamShape } from "./movement"

/**
 * 0.12 movement audit, on demand: MOVEMENT_AUDIT=<out.json> npx vitest run tests/simulation/movement.test.ts
 * Each of the eight teams at home against the next one, Reverse, 3 difficulties × perfect and
 * intermediate players × 2 seeds (96 matches of 180 s). Also records the match outcomes (matrix
 * accounting) so a change in movement can be read against goals, notes and wasted hits.
 * One test per team (a single long test trips vitest's worker RPC timeout).
 */
const OUT = process.env.MOVEMENT_AUDIT
const SEEDS = (process.env.MOVEMENT_SEEDS ?? "501,502").split(",").map(Number)

describe.skipIf(!OUT)("movement audit", () => {
  const rows: Record<string, unknown>[] = []
  const groups = new Map<string, MovementStats[]>()
  const shapes = new Map<string, TeamShape[]>()
  for (let i = 0; i < TEAMS.length; i++)
    it(`movement: ${TEAMS[i].id}`, () => {
      for (const difficulty of ["easy", "normal", "hard"] as const)
        for (const agent of ["perfect", "intermediate"] as AgentKind[])
          for (const seed of SEEDS) {
            const c = movementCollector()
            const pair = [TEAMS[i], TEAMS[(i + 1) % TEAMS.length]] as [typeof TEAMS[0], typeof TEAMS[0]]
            const r = matrixMatch(agent, seed, difficulty, 180, pair, c.onStep)
            const m = c.stats()
            rows.push({ home: pair[0].id, away: pair[1].id, difficulty, agent, seed, ...m, goalsFor: r.goalsFor, goalsAgainst: r.goalsAgainst, notesPerMin: r.notesPerMin, wasted: r.wasted, accuracy: r.accuracy })
            for (const k of ["all", `${difficulty}/${agent}`]) groups.set(k, [...(groups.get(k) ?? []), m])
            // each side's shape goes to its own team (a team's signature, whoever it faces)
            for (const s of [0, 1] as const) shapes.set(pair[s].id, [...(shapes.get(pair[s].id) ?? []), c.side(s)])
          }
      expect(rows.length).toBeGreaterThan(0)
    }, 600_000)
  afterAll(() => {
    if (!OUT || !rows.length) return
    const summary = Object.fromEntries([...groups].map(([k, v]) => [k, meanStats(v)]))
    const avg = (k: string) => +(rows.reduce((a, r) => a + (r[k] as number), 0) / rows.length).toFixed(3)
    const outcome = { matches: rows.length, goalsFor: avg("goalsFor"), goalsAgainst: avg("goalsAgainst"), notesPerMin: avg("notesPerMin"), wasted: rows.reduce((a, r) => a + (r.wasted as number), 0) }
    const teams = Object.fromEntries([...shapes].map(([k, v]) => [k, meanStats(v)]))
    writeFileSync(OUT, JSON.stringify({ summary, teams, outcome, rows }, null, 1))
    console.log("MOVEMENT", JSON.stringify(summary.all), JSON.stringify(outcome))
    for (const [k, v] of Object.entries(teams)) console.log("SHAPE", k, JSON.stringify(v))
  })
})
