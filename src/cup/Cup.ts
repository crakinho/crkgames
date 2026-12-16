import { CUP } from "../config/cup.config"
import type { DifficultyId } from "../config/difficulty.config"
import { SeededRandom } from "../core/SeededRandom"
import { TEAMS, teamById } from "../data"
import { simulateMatch } from "./sim"
import { standings } from "./table"
import type { CupMatch, CupMatchDecision, CupState } from "./types"

/** Single round robin of four teams (indices): 3 rounds, 2 matches each. */
const ROUND_ROBIN: [number, number][][] = [
  [
    [0, 1],
    [2, 3],
  ],
  [
    [0, 2],
    [1, 3],
  ],
  [
    [0, 3],
    [1, 2],
  ],
]

export const GROUP_NAMES = ["A", "B"]

/** New cup: seeded draw of the eight teams into two groups of four, and the group fixtures. */
export function createCup(team: string, difficulty: DifficultyId, duration: number, seed: number, now = new Date()): CupState {
  const rng = new SeededRandom(seed)
  const ids = TEAMS.map((t) => t.id)
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1))
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
  const groups: string[][] = []
  for (let g = 0; g < CUP.groups; g++) groups.push(ids.slice(g * CUP.groupSize, (g + 1) * CUP.groupSize))
  const matches: CupMatch[] = []
  groups.forEach((gr, g) =>
    ROUND_ROBIN.forEach((pairs, r) =>
      pairs.forEach(([a, b], k) => {
        // the player's team is always the home side of its own matches
        let home = gr[a]
        let away = gr[b]
        if (away === teamById(team).id) [home, away] = [away, home]
        matches.push({ id: `G${GROUP_NAMES[g]}${r + 1}${k + 1}`, stage: "group", group: g, round: r + 1, home, away })
      }),
    ),
  )
  return { version: 1, seed, team: teamById(team).id, difficulty, duration, groups, matches, stage: "group", lastRound: 0, eliminated: false, startedAt: now.toISOString() }
}

const involves = (m: CupMatch, team: string) => m.home === team || m.away === team

/** The player's next match, or null when the player is out or the cup is over. */
export function nextPlayerMatch(c: CupState): CupMatch | null {
  if (c.stage === "done" || c.eliminated) return null
  return c.matches.find((m) => !m.score && involves(m, c.team)) ?? null
}

export function groupTable(c: CupState, g: number) {
  return standings(c.groups[g], c.matches.filter((m) => m.stage === "group" && m.group === g), c.seed)
}

export function roundMatches(c: CupState, round: number): CupMatch[] {
  return c.matches.filter((m) => m.round === round)
}

/** Result of a match played on the pitch (or, in tests, given). */
export interface PlayedResult {
  score: [number, number]
  decision?: CupMatchDecision
  /** Knockout winner side (0 = home = the player). Derived from the score when omitted. */
  winnerSide?: 0 | 1
}

/**
 * Records the player's match, simulates the rest of that round, and moves the cup on (semifinals
 * after the third group round, the final after them). When the player is out, everything left
 * is simulated to the champion.
 */
export function recordPlayerResult(c: CupState, matchId: string, r: PlayedResult): CupState {
  const m = c.matches.find((x) => x.id === matchId)
  if (!m || m.score || c.stage === "done") return c
  m.score = [r.score[0], r.score[1]]
  m.decision = r.decision
  const side = r.winnerSide ?? (r.score[0] > r.score[1] ? 0 : r.score[0] < r.score[1] ? 1 : null)
  m.winner = side === null ? null : side === 0 ? m.home : m.away
  if (m.stage !== "group" && m.winner === null) throw new Error("knockout match without a winner")
  c.lastRound = m.round
  simulateRound(c, m.round)
  advance(c)
  if (c.eliminated) while ((c.stage as CupState["stage"]) !== "done") {
    const r2 = c.matches.filter((x) => !x.score).reduce((a, x) => Math.min(a, x.round), 99)
    if (r2 === 99) break
    simulateRound(c, r2)
    advance(c)
  }
  return c
}

function simulateRound(c: CupState, round: number): void {
  for (const m of roundMatches(c, round)) {
    if (m.score) continue
    const s = simulateMatch(c.seed, m.id, m.home, m.away, m.stage !== "group", c.difficulty)
    m.score = s.score
    m.decision = s.decision
    m.winner = s.winner
  }
}

function advance(c: CupState): void {
  const open = (stage: CupMatch["stage"]) => c.matches.some((m) => m.stage === stage && !m.score)
  if (c.stage === "group" && !open("group")) {
    const [A, B] = [groupTable(c, 0), groupTable(c, 1)]
    const semis: CupMatch[] = [
      { id: "S1", stage: "semi", round: 4, home: A[0].team, away: B[1].team },
      { id: "S2", stage: "semi", round: 4, home: B[0].team, away: A[1].team },
    ]
    for (const s of semis) if (s.away === c.team) [s.home, s.away] = [s.away, s.home]
    c.matches.push(...semis)
    c.stage = "semi"
    if (!semis.some((s) => involves(s, c.team))) c.eliminated = true
  } else if (c.stage === "semi" && !open("semi")) {
    const [s1, s2] = c.matches.filter((m) => m.stage === "semi")
    const f: CupMatch = { id: "F", stage: "final", round: 5, home: s1.winner!, away: s2.winner! }
    if (f.away === c.team) [f.home, f.away] = [f.away, f.home]
    c.matches.push(f)
    c.stage = "final"
    if (!involves(f, c.team)) c.eliminated = true
  } else if (c.stage === "final" && !open("final")) {
    c.champion = c.matches.find((m) => m.stage === "final")!.winner!
    c.stage = "done"
  }
}

/** Where the player finished: "campeão", "vice", "semifinal" or "grupos". */
export function playerFinish(c: CupState): "campeao" | "vice" | "semi" | "grupos" | null {
  if (c.stage !== "done") return null
  if (c.champion === c.team) return "campeao"
  const f = c.matches.find((m) => m.stage === "final")
  if (f && involves(f, c.team)) return "vice"
  if (c.matches.some((m) => m.stage === "semi" && involves(m, c.team))) return "semi"
  return "grupos"
}
