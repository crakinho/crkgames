import { it } from "vitest"
import { writeFileSync } from "node:fs"
import { paceTable } from "./pace"

/** `PACE=out.json npx vitest run tests/simulation/pace.test.ts`: pace table (good player, 3 seeds, 3 min). */
it.skipIf(!process.env.PACE)("pace table", () => {
  const t = paceTable()
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(t, null, 1))
  writeFileSync(process.env.PACE!, JSON.stringify(t, null, 1))
}, 600_000)
