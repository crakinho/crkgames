import { writeFileSync } from "node:fs"
import { expect, it } from "vitest"
import type { DifficultyId } from "../../src/config/difficulty.config"
import type { AgentKind } from "./agents"
import { matrixMatch, summarize, type MatrixRow } from "./matrix"

/**
 * `MATRIX=docs/audit/matrix-<label>.json npx vitest run tests/simulation/matrix.test.ts`
 * 30 seeds × 3 difficulties × 3 players (perfect, intermediate, random), raw rows + summary.
 * MATRIX_SEEDS changes the count (default 30).
 */
it.skipIf(!process.env.MATRIX)("matrix", () => {
  const n = Number(process.env.MATRIX_SEEDS ?? 30)
  const rows: MatrixRow[] = []
  for (const d of ["easy", "normal", "hard"] as DifficultyId[])
    for (const a of ["perfect", "intermediate", "random"] as AgentKind[])
      for (let i = 0; i < n; i++) rows.push(matrixMatch(a, 7001 + i * 37, d))
  const summary = summarize(rows)
  writeFileSync(process.env.MATRIX!, JSON.stringify({ seeds: Array.from({ length: n }, (_, i) => 7001 + i * 37), summary, rows }, null, 1))
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(summary, null, 1))
  expect(rows.length).toBe(9 * n)
}, 3_600_000)
