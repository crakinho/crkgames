import { describe, expect, it } from "vitest"
import { TEAMS, opponentFor, teamById } from "../../src/data"
import { deltaE, KEEPER_CLASH_DE, KIT_CLASH_DE, matchKits, shirtOf, type KitSet } from "../../src/data/kits"
import { MOTIFS } from "../../src/rhythm/playbook/motifs"
import { validateProfile } from "../../src/rhythm/playbook/profiles"

const SETS: KitSet[] = ["normal", "arcade"]
const ROLES = ["GK", "RB", "CB", "CB", "LB", "DM", "CM", "AM", "ST", "RW", "LW"]

describe("Eight national teams (0.11)", () => {
  it("each follows the schema: 11 fictional athletes, two schools, a known motif and special", () => {
    expect(TEAMS.map((t) => t.id)).toEqual(["bra", "arg", "ger", "ita", "esp", "fra", "jpn", "ned"])
    const names = new Set<string>()
    for (const t of TEAMS) {
      expect(t.players.map((p) => p.role), t.id).toEqual(ROLES)
      expect(t.players.map((p) => p.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
      for (const p of t.players) {
        expect(p.name.length, p.name).toBeLessThanOrEqual(12)
        expect(names.has(p.name), `nome repetido: ${p.name}`).toBe(false)
        names.add(p.name)
      }
      expect(validateProfile(t.rhythm!), t.id).toEqual([])
      expect(MOTIFS[t.rhythm!.motif!], t.id).toBeTruthy()
      expect(t.description && t.description.length <= 40, t.id).toBe(true)
      expect(t.alt, t.id).toBeTruthy()
      expect(t.style, t.id).toBeTruthy()
    }
    // eight different school pairs and motifs; all six specials in use
    expect(new Set(TEAMS.map((t) => [...t.rhythm!.schools].sort().join("+"))).size).toBe(8)
    expect(new Set(TEAMS.map((t) => t.rhythm!.motif)).size).toBe(8)
    expect(new Set(TEAMS.map((t) => t.rhythm!.special)).size).toBe(6)
  })

  it("old or unknown ids fall back safely; the opponent is always a different team", () => {
    expect(teamById("brazil").id).toBe("bra")
    expect(teamById(undefined).id).toBe("bra")
    expect(opponentFor("bra", "bra").id).not.toBe("bra")
    expect(opponentFor("ned", "xyz").id).toBe("bra")
    expect(opponentFor("ger", "ita").id).toBe("ita")
  })

  it("in all 56 pairings the two sides and both goalkeepers are told apart (camisas ΔE ≥ 55 arcade, goleiros ≥ 40; clássico ≥ 18)", () => {
    const bad: string[] = []
    for (const a of TEAMS)
      for (const b of TEAMS) {
        if (a === b) continue
        const { home, away } = matchKits(a, b)
        for (const s of SETS) {
          const h = shirtOf(home, s).shirt
          const w = shirtOf(away, s).shirt
          const hk = shirtOf(home, s, true).shirt
          const wk = shirtOf(away, s, true).shirt
          const checks: [string, string, string][] = [
            ["camisas", h, w],
            ["goleiro casa × visitante", hk, w],
            ["goleiro visitante × casa", wk, h],
            ["goleiro casa × time", hk, h],
            ["goleiro visitante × time", wk, w],
          ]
          for (const [what, x, y] of checks) if (deltaE(x, y) < (what === "camisas" ? KIT_CLASH_DE[s] : KEEPER_CLASH_DE[s])) bad.push(`${a.id}×${b.id} ${s} ${what}: ${deltaE(x, y).toFixed(0)}`)
        }
      }
    expect(bad).toEqual([])
  })
})
