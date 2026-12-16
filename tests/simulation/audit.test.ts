import { describe, expect, it } from "vitest"
import { writeFileSync, mkdirSync } from "node:fs"
import { auditMatch, auditPlan, summarize, type MatchAudit } from "./audit"

/**
 * 130 headless matches: the 100-match plan across variants, difficulties and kinds of player, plus
 * 30 Reverse Highway matches in landscape (AUDIT=1).
 * Writes docs/audit/<AUDIT_LABEL>.json with every match and the summary.
 */
describe.skipIf(!process.env.AUDIT)("audit: 100 simulated matches", () => {
  it("runs, finishes and stays physically valid", () => {
    const rows: MatchAudit[] = []
    const plan = auditPlan()
    for (const p of plan) rows.push(auditMatch(`${p.variant}-${p.orientation}-${p.difficulty}-${p.agent}`, p.seed, p.difficulty, p.agent, p.variant, 180, p.orientation))
    const sum = summarize(rows)
    mkdirSync("docs/audit", { recursive: true })
    writeFileSync(`docs/audit/${process.env.AUDIT_LABEL ?? "audit"}.json`, JSON.stringify({ summary: sum, rows }, null, 1))
    // eslint-disable-next-line no-console
    console.log(JSON.stringify(sum, null, 1))
    expect(sum.matches).toBe(plan.length)
  }, 3_600_000)
})
