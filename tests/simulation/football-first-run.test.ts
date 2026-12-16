import { writeFileSync } from "node:fs"
import { describe, it } from "vitest"
import { matrix } from "./football-first"

/**
 * Runs the Football First comparison matrix only on demand:
 *   P90_MEASURE=out.json [P90_SEEDS=12] npx vitest run tests/simulation/football-first-run.test.ts
 */
const out = process.env.P90_MEASURE
describe.skipIf(!out)("football first measurement", () => {
  it("plays the matrix and writes the per-match measures", () => {
    const n = Number(process.env.P90_SEEDS ?? 12)
    const seeds = Array.from({ length: n }, (_, i) => 101 + i * 17)
    const rows = matrix(seeds)
    writeFileSync(out!, JSON.stringify(rows))
  }, 3_600_000)
})
