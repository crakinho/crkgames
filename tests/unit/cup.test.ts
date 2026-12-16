import { describe, expect, it } from "vitest"
import { CUP } from "../../src/config/cup.config"
import { createCup, groupTable, nextPlayerMatch, playerFinish, recordPlayerResult } from "../../src/cup/Cup"
import { CUP_KEY, CUP_RECORDS_KEY, CupStorage, migrateCup } from "../../src/cup/CupStorage"
import { RhythmDuel, cpuFailChance, duelCard, duelTempo, DUEL_PHRASES } from "../../src/cup/duel"
import { simulateDuel, simulateMatch } from "../../src/cup/sim"
import { simulateTurn } from "../../src/cup/duel"
import { lotOf, standings } from "../../src/cup/table"
import { strengthOf } from "../../src/cup/strength"
import type { CupMatch, CupState } from "../../src/cup/types"
import { SeededRandom } from "../../src/core/SeededRandom"
import { TEAMS } from "../../src/data"
import { MatchSession } from "../../src/match/MatchSession"
import { scoreGoal } from "../../src/match/GoalSystem"
import { MemoryStore } from "../../src/platform/Storage"

const m = (home: string, away: string, a: number, b: number, id = `${home}${away}`): CupMatch => ({ id, stage: "group", group: 0, round: 1, home, away, score: [a, b] })

describe("COPA: table and tiebreakers", () => {
  it("points: win 3, draw 1, loss 0", () => {
    const t = standings(["a", "b", "c"], [m("a", "b", 2, 0), m("b", "c", 1, 1)], 1)
    const p = Object.fromEntries(t.map((r) => [r.team, r.points]))
    expect(p).toEqual({ a: 3, b: 1, c: 1 })
  })

  it("goal difference breaks a tie on points", () => {
    // a and b both 3 pts; a +3, b +1
    const t = standings(["a", "b", "c", "d"], [m("a", "c", 3, 0), m("b", "d", 1, 0), m("a", "b", 0, 0), m("c", "d", 0, 0)], 1)
    expect(t[0].team).toBe("a")
    expect(t[0].decidedBy).toBe("gd")
  })

  it("goals for break a tie on points and goal difference", () => {
    const t = standings(["a", "b", "c", "d"], [m("a", "c", 3, 2), m("b", "d", 1, 0), m("a", "b", 1, 1), m("c", "d", 0, 0)], 1)
    // a: 4 pts gd +1 gf 4; b: 4 pts gd +1 gf 2
    expect(t[0].team).toBe("a")
    expect(t[0].decidedBy).toBe("gf")
  })

  it("head-to-head breaks a tie on points, difference and goals", () => {
    // a and b: same points, gd and gf; a beat b
    // a: W 2-1 b, L 1-2 c, D d → 4 pts, 3-3; b: L a, W 2-1 c, D d → 4 pts, 3-3; c wins the group
    const t = standings(["a", "b", "c", "d"], [m("a", "b", 2, 1), m("b", "c", 2, 1), m("c", "a", 2, 1), m("d", "a", 0, 0), m("d", "b", 0, 0), m("c", "d", 1, 0)], 1)
    const ra = t.find((r) => r.team === "a")!
    const rb = t.find((r) => r.team === "b")!
    expect([ra.points, ra.gd, ra.gf]).toEqual([rb.points, rb.gd, rb.gf])
    expect(t.indexOf(ra)).toBeLessThan(t.indexOf(rb))
    expect(ra.decidedBy).toBe("h2h")
  })

  it("three teams level in everything, head-to-head level too: a seeded lot decides, the same every time", () => {
    // a beats b, b beats c, c beats a, all 1-0; d draws everyone 0-0
    const list = [m("a", "b", 1, 0), m("b", "c", 1, 0), m("c", "a", 1, 0), m("d", "a", 0, 0), m("d", "b", 0, 0), m("d", "c", 0, 0)]
    const t1 = standings(["a", "b", "c", "d"], list, 77)
    const t2 = standings(["a", "b", "c", "d"], list, 77)
    expect(t1.map((r) => r.team)).toEqual(t2.map((r) => r.team))
    const tied = t1.filter((r) => r.team !== "d")
    expect(tied[0].decidedBy).toBe("lot")
    // the lot follows the seed's draw
    const order = ["a", "b", "c"].sort((x, y) => lotOf(77, y) - lotOf(77, x))
    expect(tied.map((r) => r.team)).toEqual(order)
    // another seed can give another order (over a few seeds, more than one order shows up)
    const orders = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => standings(["a", "b", "c", "d"], list, s).filter((r) => r.team !== "d").map((r) => r.team).join("")))
    expect(orders.size).toBeGreaterThan(1)
  })
})

describe("COPA: draw, rounds and bracket", () => {
  const cup = () => createCup("bra", "normal", 180, 1234)

  it("seeded draw: 2 groups of 4 with all 8 teams, 12 group matches, 3 per team, the player always at home", () => {
    const c = cup()
    expect(c.groups.map((g) => g.length)).toEqual([4, 4])
    expect(new Set(c.groups.flat()).size).toBe(8)
    expect(c.matches).toHaveLength(12)
    for (const t of TEAMS) expect(c.matches.filter((x) => x.home === t.id || x.away === t.id)).toHaveLength(3)
    for (const x of c.matches) if (x.home === "bra" || x.away === "bra") expect(x.home).toBe("bra")
    // each pair of a group meets once
    for (const [g, gr] of c.groups.entries()) {
      const pairs = new Set(c.matches.filter((x) => x.group === g).map((x) => [x.home, x.away].sort().join("-")))
      expect(pairs.size).toBe(6)
      expect(gr.length).toBe(4)
    }
    expect(createCup("bra", "normal", 180, 1234).groups).toEqual(c.groups)
  })

  it("a round of the player is simulated with it; the semifinals are 1A×2B and 1B×2A", () => {
    const c = cup()
    for (let r = 1; r <= 3; r++) {
      const nx = nextPlayerMatch(c)!
      expect(nx.round).toBe(r)
      recordPlayerResult(c, nx.id, { score: [3, 0] })
      expect(c.matches.filter((x) => x.round === r).every((x) => x.score)).toBe(true)
    }
    expect(c.stage).toBe("semi")
    const A = groupTable(c, 0)
    const B = groupTable(c, 1)
    const semis = c.matches.filter((x) => x.stage === "semi")
    const pair = (x: CupMatch) => [x.home, x.away].sort().join("-")
    expect(new Set(semis.map(pair))).toEqual(new Set([[A[0].team, B[1].team].sort().join("-"), [B[0].team, A[1].team].sort().join("-")]))
    expect(semis.some((s) => s.home === "bra")).toBe(true)
  })

  it("knockout: the winner moves on; a final follows; no third-place match", () => {
    const c = cup()
    for (let r = 1; r <= 3; r++) recordPlayerResult(c, nextPlayerMatch(c)!.id, { score: [3, 0] })
    // semifinal level, decided in the duel by the player
    const s = nextPlayerMatch(c)!
    recordPlayerResult(c, s.id, { score: [1, 1], decision: { extraTime: true, goldenGoal: false, duel: { hits: [2, 1], rounds: 2 } }, winnerSide: 0 })
    expect(c.stage).toBe("final")
    const f = nextPlayerMatch(c)!
    expect(f.stage).toBe("final")
    expect(f.home).toBe("bra")
    recordPlayerResult(c, f.id, { score: [2, 1], decision: { extraTime: true, goldenGoal: true } })
    expect(c.stage).toBe("done")
    expect(c.champion).toBe("bra")
    expect(c.matches).toHaveLength(15)
    expect(playerFinish(c)).toBe("campeao")
  })

  it("a knockout without a winner is refused", () => {
    const c = cup()
    for (let r = 1; r <= 3; r++) recordPlayerResult(c, nextPlayerMatch(c)!.id, { score: [3, 0] })
    expect(() => recordPlayerResult(c, nextPlayerMatch(c)!.id, { score: [1, 1] })).toThrow()
  })

  it("a player out of the cup sees it simulated to the champion", () => {
    const c = cup()
    for (let r = 1; r <= 3; r++) recordPlayerResult(c, nextPlayerMatch(c)!.id, { score: [0, 4] })
    expect(c.eliminated).toBe(true)
    expect(c.stage).toBe("done")
    expect(c.champion).toBeTruthy()
    expect(c.champion).not.toBe("bra")
    expect(playerFinish(c)).toBe("grupos")
    expect(nextPlayerMatch(c)).toBeNull()
  })

  it("simulated matches depend only on the seed and the match (not on the order they are played)", () => {
    const a = simulateMatch(9, "GA11", "ger", "ita", false, "normal")
    simulateMatch(9, "GA12", "jpn", "esp", false, "normal")
    expect(simulateMatch(9, "GA11", "ger", "ita", false, "normal")).toEqual(a)
    // knockouts always have a winner
    for (let s = 1; s < 200; s++) expect(simulateMatch(s, "S1", "fra", "ned", true, "hard").winner).toBeTruthy()
  })

  it("team indices stay close (teams were built balanced): within the configured clamp", () => {
    for (const t of TEAMS) {
      const s = strengthOf(t.id)
      expect(s.attack).toBeGreaterThanOrEqual(CUP.sim.min)
      expect(s.attack).toBeLessThanOrEqual(CUP.sim.max)
      expect(s.defence).toBeGreaterThanOrEqual(CUP.sim.min)
      expect(s.defence).toBeLessThanOrEqual(CUP.sim.max)
    }
  })
})

describe("COPA: golden goal (match engine)", () => {
  const session = (extraTimeSec: number) => new MatchSession({ home: TEAMS[0], away: TEAMS[1], difficulty: "normal", durationSec: 60, seed: 5, reverse: true, lineFormation: "3-4-3", extraTimeSec })

  it("level at full time with extra time on: the match goes on, the first goal ends it", () => {
    const s = session(20)
    const ev: string[] = []
    s.bus.on("EXTRA_TIME", () => ev.push("extra"))
    s.bus.on("MATCH_FINISHED", () => ev.push("end"))
    s.begin(0)
    s.state.score = [0, 0]
    s.advance(2000)
    s.state.clockMs = s.state.durationMs
    s.state.phase = "play"
    s.state.ball.flight = null
    s.advance(50)
    expect(ev).toEqual(["extra"])
    expect(s.state.goldenGoal).toBe(true)
    expect(s.state.minute).toBeGreaterThanOrEqual(90)
    s.advance(3000)
    expect(s.state.phase).not.toBe("finished")
    scoreGoal(s.ctx, 1, s.state.teams[1].players[8].id)
    s.advance(50)
    expect(ev).toEqual(["extra", "end"])
    expect(s.state.goldenGoalScored).toBe(true)
    expect(s.state.score).toEqual([0, 1])
  })

  it("no goal in the extra time: the match ends level at its end", () => {
    const s = session(20)
    s.begin(0)
    s.advance(2000)
    s.state.score = [1, 1]
    s.state.phase = "play"
    s.state.ball.flight = null
    s.state.clockMs = s.state.durationMs
    s.advance(50)
    expect(s.state.goldenGoal).toBe(true)
    s.state.phase = "play"
    s.state.ball.flight = null
    s.state.clockMs = s.state.durationMs + s.state.extraTimeMs
    s.advance(50)
    expect(s.state.phase).toBe("finished")
    expect(s.state.goldenGoalScored).toBe(false)
  })

  it("without extra time (quick match, group stage) nothing changes: a level match ends at full time", () => {
    const s = session(0)
    s.begin(0)
    s.advance(2000)
    s.state.phase = "play"
    s.state.ball.flight = null
    s.state.clockMs = s.state.durationMs
    s.advance(50)
    expect(s.state.phase).toBe("finished")
    expect(s.state.goldenGoal).toBe(false)
  })

  it("a winner at full time does not get extra time", () => {
    const s = session(20)
    s.begin(0)
    s.advance(2000)
    s.state.score = [2, 1]
    s.state.phase = "play"
    s.state.ball.flight = null
    s.state.clockMs = s.state.durationMs
    s.advance(50)
    expect(s.state.phase).toBe("finished")
    expect(s.state.goldenGoal).toBe(false)
  })
})

describe("COPA: rhythm duel", () => {
  it("one-bar phrases only", () => {
    expect(DUEL_PHRASES.length).toBeGreaterThan(3)
    for (const p of DUEL_PHRASES) expect(p.beats).toBeLessThanOrEqual(CUP.duel.maxBeats)
  })

  it("the card goes up every few rounds; the tempo goes up only after round 10", () => {
    expect(duelCard("easy", 1)).toBe("easy")
    expect(duelCard("easy", 4)).toBe("normal")
    expect(duelCard("easy", 7)).toBe("hard")
    expect(duelCard("hard", 1)).toBe("hard")
    expect(duelTempo(10)).toBe(1)
    expect(duelTempo(11)).toBeGreaterThan(1)
    expect(duelTempo(14)).toBeGreaterThan(duelTempo(12))
  })

  it("the CPU fails more on easier difficulties and in later rounds", () => {
    for (const t of TEAMS) {
      expect(cpuFailChance("easy", t.id, 1)).toBeGreaterThan(cpuFailChance("hard", t.id, 1))
      expect(cpuFailChance("normal", t.id, 8)).toBeGreaterThan(cpuFailChance("normal", t.id, 1))
      expect(cpuFailChance("hard", t.id, 12)).toBeGreaterThan(cpuFailChance("hard", t.id, 10))
    }
  })

  it("sudden death: decided when exactly one side fails in a round; hits counted", () => {
    const d = new RhythmDuel(1, "S1", "normal", "arg")
    expect(d.turn).toBe("player")
    expect(d.report(true)).toBe(false)
    expect(d.turn).toBe("cpu")
    expect(d.report(true)).toBe(false) // both hit: next round
    expect(d.round).toBe(2)
    expect(d.report(false)).toBe(false)
    expect(d.report(false)).toBe(false) // both fail: next round
    expect(d.round).toBe(3)
    expect(d.report(true)).toBe(false)
    expect(d.report(false)).toBe(true) // the player hits, the CPU fails
    expect(d.winner).toBe(0)
    expect(d.hits).toEqual([2, 1])
  })

  it("the CPU wins when the player fails and it does not", () => {
    const d = new RhythmDuel(1, "F", "hard", "esp")
    d.report(false)
    expect(d.report(true)).toBe(true)
    expect(d.winner).toBe(1)
  })

  it("past the round limit the accumulated precision decides, never a coin (v0.6)", () => {
    const d = new RhythmDuel(3, "S2", "normal", "ger")
    for (let r = 0; r < CUP.duel.maxRounds; r++) {
      d.report(true, 0.9)
      if (d.report(true, 0.8)) break
    }
    expect(d.winner).toBe(0)
    expect(d.byPrecision).toBe(true)
    // the same duel with the CPU cleaner goes the other way
    const e = new RhythmDuel(3, "S2", "normal", "ger")
    for (let r = 0; r < CUP.duel.maxRounds; r++) {
      e.report(true, 0.8)
      if (e.report(true, 0.9)) break
    }
    expect(e.winner).toBe(1)
  })

  it("a dead level duel at the limit goes on to sudden death", () => {
    const d = new RhythmDuel(3, "S3", "normal", "ger")
    for (let r = 0; r < CUP.duel.maxRounds; r++) {
      d.report(true, 1)
      d.report(true, 1)
    }
    expect(d.winner).toBeNull()
    expect(d.round).toBe(CUP.duel.maxRounds + 1)
    d.report(true, 1)
    expect(d.report(false, 0)).toBe(true)
    expect(d.winner).toBe(0)
  })

  it("the CPU turn is a reproducible simulated execution: same round, same notes, same result", () => {
    const a = new RhythmDuel(9, "SF1", "normal", "arg")
    const b = new RhythmDuel(9, "SF1", "normal", "arg")
    for (let r = 0; r < 8; r++) {
      expect(a.cpuTurn(8)).toEqual(b.cpuTurn(8))
      a.round++
      b.round++
    }
    const t = a.cpuTurn(8)
    expect(t.precision).toBeGreaterThanOrEqual(0)
    expect(t.precision).toBeLessThanOrEqual(1)
    if (!t.ok) expect(t.missNote).toBeGreaterThanOrEqual(0)
    else expect(t.missNote).toBe(-1)
  })

  it("the simulated CPU fails about as often as its skill profile says (calibration kept)", () => {
    for (const [diff, round] of [["easy", 1], ["normal", 5], ["hard", 12]] as const) {
      const p = cpuFailChance(diff, "bra", round)
      let fails = 0
      const N = 4000
      for (let i = 0; i < N; i++) if (!new RhythmDuel(i, "M", diff, "bra").cpuTurnAt(round, 8).ok) fails++
      expect(Math.abs(fails / N - p)).toBeLessThan(0.03)
    }
  })

  it("a stronger profile plays cleaner: lower fail chance, higher precision on average", () => {
    let pe = 0
    let ph = 0
    for (let i = 0; i < 2000; i++) {
      pe += simulateTurn(0.3, 8, (k) => ((i * 7919 + k * 104729) % 10007) / 10007).precision
      ph += simulateTurn(0.1, 8, (k) => ((i * 7919 + k * 104729) % 10007) / 10007).precision
    }
    expect(ph).toBeGreaterThan(pe)
  })

  it("simulated duels always end, without a draw", () => {
    const rng = new SeededRandom(11)
    for (let i = 0; i < 2000; i++) {
      const r = simulateDuel(rng, (side, round) => (side === 0 ? 0.3 : cpuFailChance("normal", "bra", round)))
      expect(r.rounds).toBeLessThanOrEqual(CUP.duel.maxRounds * 2)
      expect([0, 1]).toContain(r.winner)
    }
  })
})
describe("COPA: save, restore, migration, corrupted save", () => {
  const played = (): CupState => {
    const c = createCup("ita", "hard", 120, 99)
    recordPlayerResult(c, nextPlayerMatch(c)!.id, { score: [1, 0] })
    return c
  }

  it("saves and restores a cup in progress exactly", () => {
    const store = new MemoryStore()
    const a = new CupStorage(store)
    const c = played()
    a.save(c)
    const b = new CupStorage(store)
    expect(b.cup).toEqual(c)
    expect(b.discarded).toBe(false)
    expect(nextPlayerMatch(b.cup!)!.round).toBe(2)
  })

  it("a pending duel survives a restart", () => {
    const store = new MemoryStore()
    const c = createCup("bra", "normal", 180, 5)
    for (let r = 1; r <= 3; r++) recordPlayerResult(c, nextPlayerMatch(c)!.id, { score: [2, 0] })
    c.pendingDuel = { matchId: nextPlayerMatch(c)!.id, score: [1, 1] }
    new CupStorage(store).save(c)
    expect(new CupStorage(store).cup!.pendingDuel).toEqual(c.pendingDuel)
  })

  it("a corrupted save is dropped without breaking anything", () => {
    for (const raw of ["{not json", "null", "[]", '"x"', JSON.stringify({ version: 1 }), JSON.stringify({ ...played(), team: "xyz" }), JSON.stringify({ ...played(), groups: [["bra"]] }), JSON.stringify({ ...played(), matches: "no" })]) {
      const store = new MemoryStore()
      store.set(CUP_KEY, raw)
      const s = new CupStorage(store)
      expect(s.cup).toBeNull()
      expect(s.discarded).toBe(true)
      expect(store.get(CUP_KEY)).toBeNull()
    }
  })

  it("unknown (future or old) versions are not loaded half-way", () => {
    expect(migrateCup({ ...played(), version: 2 })).toBeNull()
    expect(migrateCup({ ...played(), version: 0 })).toBeNull()
    expect(migrateCup(played())).not.toBeNull()
  })

  it("missing optional fields get defaults", () => {
    const c = played() as Partial<CupState>
    delete c.lastRound
    delete c.eliminated
    const r = migrateCup(c)!
    expect(r.lastRound).toBe(0)
    expect(r.eliminated).toBe(false)
  })

  it("titles per team: counted only when the player wins the cup; abandoning only counts the abandon", () => {
    const store = new MemoryStore()
    const s = new CupStorage(store)
    const c = createCup("bra", "easy", 120, 3)
    for (let r = 1; r <= 3; r++) recordPlayerResult(c, nextPlayerMatch(c)!.id, { score: [3, 0] })
    recordPlayerResult(c, nextPlayerMatch(c)!.id, { score: [2, 0] })
    recordPlayerResult(c, nextPlayerMatch(c)!.id, { score: [2, 0] })
    s.save(c)
    s.close("finished")
    expect(s.titlesOf("bra")).toBe(1)
    s.save(createCup("arg", "easy", 120, 4))
    s.close("abandoned")
    const again = new CupStorage(store)
    expect(again.titlesOf("bra")).toBe(1)
    expect(again.titlesOf("arg")).toBe(0)
    expect(again.records.abandoned).toBe(1)
    expect(again.records.finished).toBe(1)
    expect(again.cup).toBeNull()
  })

  it("corrupted records fall back to empty", () => {
    const store = new MemoryStore()
    store.set(CUP_RECORDS_KEY, "{oops")
    expect(new CupStorage(store).records.titles).toEqual({})
    store.set(CUP_RECORDS_KEY, JSON.stringify({ titles: { bra: 2, xyz: 5, arg: -1 } }))
    expect(new CupStorage(store).records.titles).toEqual({ bra: 2 })
  })
})
