import { writeFileSync } from "node:fs"
import { expect, it } from "vitest"
import { PLAYBOOK } from "../../src/config/playbook.config"
import { TEAMS } from "../../src/data"
import { PHRASES_09 } from "../../src/rhythm/playbook/catalog"
import { membership, type School } from "../../src/rhythm/playbook/profiles"
import type { PhraseDef } from "../../src/rhythm/playbook/types"
import { playMatch } from "./agents"

/**
 * `IDENTITY=docs/audit/identidade-<rótulo>.json npx vitest run tests/simulation/identity.test.ts`
 * Each team as the user's side (perfect agent, Reverse, normal) against all 7 opponents × 2 seeds:
 * how much of what it played belongs to its main and second school, against the same matches with
 * no team weighting. Attack phrases for every school; for WALL (a defensive school) the defensive
 * phrases the team played. Also variety (distinct phrases, same family twice in a row) and goals.
 *
 * 0.11 P2 calibration: IDENTITY_W="primary,secondary,special" overrides PLAYBOOK.teamWeights /
 * teamSpecial for the run; IDENTITY_TEAM=<id> measures one team (to run the 8 side by side).
 */
it.skipIf(!process.env.IDENTITY)("team identity in played phrases", () => {
  if (process.env.IDENTITY_W) {
    const [p, s, sp] = process.env.IDENTITY_W.split(",").map(Number)
    PLAYBOOK.teamWeights.primary = p
    PLAYBOOK.teamWeights.secondary = s
    if (sp) PLAYBOOK.teamSpecial = sp
  }
  const byId = new Map(PHRASES_09.map((p) => [p.id, p]))
  const out: Record<string, unknown> = { weights: { ...PLAYBOOK.teamWeights, special: PLAYBOOK.teamSpecial } }
  const only = process.env.IDENTITY_TEAM
  for (const t of TEAMS) {
    if (only && t.id !== only) continue
    const [a, b] = t.rhythm!.schools
    const m: Record<School, (p: PhraseDef) => number> = { [a]: membership(PHRASES_09, a), [b]: membership(PHRASES_09, b) } as never
    const sideOf = (s: School) => (s === "wall" ? "defense" : "attack")
    const share = (rhythm: typeof t.rhythm) => {
      const acc = { n: { attack: 0, defense: 0 } as Record<string, number>, s1: 0, s2: 0, ids: new Set<string>(), rep: 0, fam: 0, gf: 0, ga: 0, special: 0 }
      for (const opp of TEAMS) {
        if (opp.id === t.id) continue
        for (const seed of (process.env.IDENTITY_SEEDS ?? "11,12").split(",").map(Number)) {
          const sess = playMatch("perfect", seed, "normal", 180, 1000 / 60, true, undefined, true, [{ ...t, rhythm }, opp])
          let last = ""
          for (const st of sess.state.telemetry.playbook.started) {
            const p = byId.get(st.id)
            if (!p) continue
            if (p.side === "attack" || p.side === "defense") acc.n[p.side]++
            if (p.side === sideOf(a)) acc.s1 += m[a](p)
            if (p.side === sideOf(b)) acc.s2 += m[b](p)
            if (p.side === "attack") {
              acc.ids.add(p.id)
              if (p.category === "especial" && p.special === t.rhythm!.special) acc.special++
              if (last && last === p.family) acc.rep++
              acc.fam++
              last = p.family
            }
          }
          acc.gf += sess.state.score[0]
          acc.ga += sess.state.score[1]
        }
      }
      const r = (x: number) => +x.toFixed(3)
      return {
        attackPhrases: acc.n.attack,
        main: r(acc.s1 / Math.max(1, acc.n[sideOf(a)])),
        second: r(acc.s2 / Math.max(1, acc.n[sideOf(b)])),
        distinct: acc.ids.size,
        familyRepeat: r(acc.rep / Math.max(1, acc.fam - 1)),
        ownSpecialShare: r(acc.special / Math.max(1, acc.n.attack)),
        goalsFor: r(acc.gf / (7 * (process.env.IDENTITY_SEEDS ?? "11,12").split(",").length)),
        goalsAgainst: r(acc.ga / (7 * (process.env.IDENTITY_SEEDS ?? "11,12").split(",").length)),
      }
    }
    const styled = share(t.rhythm)
    const neutral = share(undefined)
    out[t.id] = { schools: [a, b], styled, neutral, mainGain: +(styled.main / neutral.main - 1).toFixed(3), secondGain: +(styled.second / neutral.second - 1).toFixed(3) }
  }
  writeFileSync(process.env.IDENTITY!, JSON.stringify(out, null, 1))
  expect(Object.keys(out).length).toBe(only ? 2 : 9)
}, 3_600_000)
