import { writeFileSync } from "node:fs"
import { expect, it } from "vitest"
import type { DifficultyId } from "../../src/config/difficulty.config"
import { competitiveMatch, summarizeComp, type CompRow } from "./competitive"
import type { ProfileId } from "./profiles"

/**
 * `COMP=docs/audit/comp-<label>.json npx vitest run tests/simulation/competitive.test.ts`
 * 3 difficulties × 4 profiles × COMP_SEEDS seeds (default 8), each seed with its own pair of
 * teams (the 8 teams rotate); the same seeds for every difficulty and profile (paired).
 * COMP_SEC changes the match length (default 180 s).
 */
it.skipIf(!process.env.COMP)("competitive matrix", () => {
  const n = Number(process.env.COMP_SEEDS ?? 8)
  const sec = Number(process.env.COMP_SEC ?? 180)
  const seeds = Array.from({ length: n }, (_, i) => 9101 + i * 53)
  const rows: CompRow[] = []
  const t0 = Date.now()
  for (const d of ["easy", "normal", "hard"] as DifficultyId[])
    for (const p of ["beginner", "intermediate", "advanced", "perfect"] as ProfileId[])
      seeds.forEach((seed, i) => rows.push(competitiveMatch(p, seed, d, i, sec)))
  const summary = summarizeComp(rows)
  writeFileSync(process.env.COMP!, JSON.stringify({ seeds, durationSec: sec, ms: Date.now() - t0, summary, rows }, null, 1))
  expect(rows.length).toBe(12 * n)
}, 7_200_000)
