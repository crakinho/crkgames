import { describe, expect, it } from "vitest"
import { PLAYBOOK } from "../../src/config/playbook.config"
import { GAME } from "../../src/config/game.config"
import { TEAMS, teamById } from "../../src/data"
import { matchKits } from "../../src/data/kits"
import { TRAITS, traitPips, rawTraits } from "../../src/data/teamTraits"
import { MatchSession } from "../../src/match/MatchSession"
import { recordOf, replay, profilesHash } from "../../src/match/MatchReplay"
import { PHRASES_09 } from "../../src/rhythm/playbook/catalog"
import { PlaybookDirector, type PhraseContext } from "../../src/rhythm/playbook/PlaybookDirector"
import { membership, profileWeights } from "../../src/rhythm/playbook/profiles"
import { SeededRandom } from "../../src/core/SeededRandom"
import { phrasesOf, filterLabel } from "../../src/training/filters"

const tw = { primary: PLAYBOOK.teamWeights.primary, secondary: PLAYBOOK.teamWeights.secondary, special: PLAYBOOK.teamSpecial }

describe("Team rhythm (0.11)", () => {
  it("weights only rank phrases the context already allows: the candidate list is the same for every team", () => {
    const pd = new PlaybookDirector(PHRASES_09, "normal", new SeededRandom(1))
    const ctx: PhraseContext = { side: "attack", progress: 60, wing: true, marker: true, space: true, receivers: 2, counter: false, shot: true, danger: 30, meter: false }
    const ids = pd.candidates(ctx).map((p) => p.id)
    for (const t of TEAMS) {
      const w = profileWeights(t.rhythm, PHRASES_09, tw)!
      const c = { ...ctx, phraseWeight: w }
      expect(pd.candidates(c).map((p) => p.id)).toEqual(ids)
      for (const p of pd.candidates(c)) expect(pd.weight(p, c, 0)).toBeGreaterThanOrEqual(pd.weight(p, ctx, 0))
    }
  })

  it("main school ×3, second ×2 (0.11 P2 calibration; scaled by how much a phrase belongs), own special ×1.5", () => {
    expect(PLAYBOOK.teamWeights).toEqual({ primary: 3, secondary: 2 })
    const bra = teamById("bra")
    const w = profileWeights(bra.rhythm, PHRASES_09, tw)!
    const m1 = membership(PHRASES_09, "trick")
    const m2 = membership(PHRASES_09, "groove")
    for (const p of PHRASES_09) {
      let x = (1 + 2 * m1(p)) * (1 + 1 * m2(p))
      if (p.category === "especial" && p.special === "super-run") x *= 1.5
      expect(w(p)).toBeCloseTo(x, 9)
    }
    expect(Math.max(...PHRASES_09.map(w))).toBeGreaterThan(3)
  })

  it("0.11 P2: membership is measured within a side, so WALL tells defensive phrases apart", () => {
    const wall = membership(PHRASES_09, "wall")
    const def = PHRASES_09.filter((p) => p.side === "defense").map(wall)
    expect(def.some((x) => x === 0)).toBe(true)
    expect(def.some((x) => x === 1)).toBe(true)
    for (const p of PHRASES_09.filter((p) => p.side === "attack")) expect(wall(p)).toBe(0)
  })

  it("each team's style raises its own traits in what it plays", () => {
    const pips = (id: string) => traitPips(teamById(id))
    expect(pips("bra").trick).toBeGreaterThanOrEqual(4)
    expect(pips("ger").power).toBeGreaterThanOrEqual(4)
    expect(pips("arg").precision).toBeGreaterThanOrEqual(3)
    for (const t of TEAMS) for (const { key } of TRAITS) expect(pips(t.id)[key]).toBeGreaterThanOrEqual(1)
    // a team plays more of its main school than a team without it
    expect(rawTraits(teamById("bra")).trick).toBeGreaterThan(rawTraits(teamById("ger")).trick)
    expect(rawTraits(teamById("esp")).flow).toBeGreaterThan(rawTraits(teamById("ger")).flow)
  })

  it("Treino: a team filter lists the phrases its style brings up; mastery belongs to the phrase", () => {
    for (const t of TEAMS) {
      const list = phrasesOf(`team:${t.id}`)
      expect(list.length, t.id).toBeGreaterThan(5)
      expect(list.length).toBeLessThan(PHRASES_09.length)
      expect(filterLabel(`team:${t.id}`)).toBe(t.name)
    }
    // the same phrase under two teams is the same entry (same id, same mastery key)
    const shared = phrasesOf("team:bra").filter((p) => phrasesOf("team:ned").some((q) => q.id === p.id))
    expect(shared.length).toBeGreaterThan(0)
  })

  it("replays record the team schema and profiles; an older record is flagged, not hidden", () => {
    const mk = () => new MatchSession({ home: teamById("ita"), away: teamById("fra"), difficulty: "normal", durationSec: 20, seed: 9, reverse: true, lineFormation: "3-4-3" })
    const s = mk()
    s.begin(0)
    for (let i = 0; i < 4 * 60 * 60 * 40 && s.state.phase !== "finished"; i++) s.advance(GAME.stepMs / 4)
    const rec = recordOf(s)
    expect(rec.teams?.profiles).toBe(profilesHash(teamById("ita"), teamById("fra")))
    const r = replay(rec)
    expect(r.warnings).toEqual([])
    expect(r.same).toBe(true)
    const old = { ...rec, version: 1, teams: undefined }
    expect(replay(old).warnings.join()).toMatch(/anterior à 0.11/)
  })

  it("kits: an alternative kit is a kit change only (same id, same profile for the replay)", () => {
    const { away } = matchKits(teamById("ita"), teamById("fra"))
    expect(away.id).toBe("fra")
    expect(profilesHash(teamById("ita"), away)).toBe(profilesHash(teamById("ita"), teamById("fra")))
  })
})
