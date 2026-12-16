import { writeFileSync } from "node:fs"
import { expect, it } from "vitest"
import { playMatch } from "./agents"

/** `FIDELITY=docs/audit/fidelity-<label>.json npx vitest run tests/simulation/fidelity.test.ts`: phrase rhythm kept intact, 10 seeds. */
it.skipIf(!process.env.FIDELITY)("phrase fidelity table", () => {
  const out: Record<string, unknown> = {}
  for (const d of ["easy", "normal", "hard"] as const)
    for (const agent of ["perfect", "intermediate"] as const) {
      let intact = 0, slid = 0, dropped = 0, cut = 0, runs = 0
      for (let i = 0; i < 10; i++) {
        const f = playMatch(agent, 7001 + i * 37, d, 180, 1000 / 60, true, undefined, true).state.telemetry.playbook.fidelity
        intact += f.intact; slid += f.slid; dropped += f.dropped; cut += f.cut; runs += f.runs
      }
      out[`${d}/${agent}`] = { runs, intact: +(intact / Math.max(1, runs - cut)).toFixed(3), slid, dropped, cut }
    }
  writeFileSync(process.env.FIDELITY!, JSON.stringify(out, null, 1))
  console.log(JSON.stringify(out))
  expect(Object.keys(out).length).toBe(6)
}, 1_800_000)
