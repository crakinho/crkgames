import { writeFileSync } from "node:fs"
import { afterAll, describe, expect, it } from "vitest"
import type { DifficultyId } from "../../src/config/difficulty.config"
import { TEAMS } from "../../src/data"
import type { AgentKind } from "./agents"
import { matrixMatch, type MatrixRow } from "./matrix"

/**
 * 0.11 P2 — matrix by matchup: 8 teams (user) × 7 opponents × 3 difficulties × 3 players
 * (perfect, intermediate, random) × 3 seeds = 1.512 matches (Reverse, 3 min).
 * `TEAM_MATRIX=<file.json> [TEAM_MATRIX_HOME=bra] npx vitest run tests/simulation/team-matrix.test.ts`
 * TEAM_MATRIX_HOME runs one user team only (189 matches), so the 8 shards can run side by side.
 * One test per matchup keeps the worker responsive between them.
 */
describe.skipIf(!process.env.TEAM_MATRIX)("team matrix", () => {
  const only = process.env.TEAM_MATRIX_HOME
  const seeds = [7001, 7038, 7075]
  const rows: MatrixRow[] = []
  const homes = TEAMS.filter((h) => !only || h.id === only)
  for (const h of homes)
    for (const a of TEAMS) {
      if (a.id === h.id) continue
      it(`${h.id} x ${a.id}`, () => {
        for (const d of ["easy", "normal", "hard"] as DifficultyId[])
          for (const ag of ["perfect", "intermediate", "random"] as AgentKind[]) for (const seed of seeds) rows.push(matrixMatch(ag, seed, d, 180, [h, a]))
      }, 600_000)
    }
  afterAll(() => {
    writeFileSync(process.env.TEAM_MATRIX!, JSON.stringify({ seeds, rows }))
    expect(rows.length).toBe(homes.length * 7 * 27)
  })
})
