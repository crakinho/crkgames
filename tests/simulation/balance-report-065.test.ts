import { writeFileSync } from "node:fs"
import { expect, it } from "vitest"
import { measureMatch } from "./football-first"

const output = process.env.P90_BALANCE_REPORT
it.skipIf(!output)("Football Balance v0.6.5 report", () => {
  const levels = process.env.P90_BALANCE_LEVELS === "1"
  const rows = levels ? (["easy", "hard"] as const).map(level => measureMatch("intermediate", 6, level, 120))
    : (["intermediate", "advanced", "perfect"] as const).flatMap(profile =>
      [1, 6].map(seed => measureMatch(profile, seed, "normal", 180)))
  expect(rows.map(row => row.difficulty)).toEqual(levels ? ["easy", "hard"] : Array(6).fill("normal"))
  writeFileSync(output!, JSON.stringify(rows, null, 2) + "\n")
}, 30000)
