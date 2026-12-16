import { DIFFICULTIES, type DifficultyId } from "../config/difficulty.config"
import { TEAMS } from "../data"
import { webStore, type KeyValueStore } from "../platform/Storage"
import type { CupMatch, CupState } from "./types"

export const CUP_KEY = "perfect90.cup.v1"
export const CUP_RECORDS_KEY = "perfect90.cupRecords.v1"
export const CUP_SAVE_VERSION = 1

export interface CupRecords {
  version: 1
  /** Titles per team id. */
  titles: Record<string, number>
  /** Cups finished (any result) and abandoned. */
  finished: number
  abandoned: number
}

const ids = new Set(TEAMS.map((t) => t.id))
const isTeam = (v: unknown): v is string => typeof v === "string" && ids.has(v)
const isInt = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v >= 0
const isScore = (v: unknown) => Array.isArray(v) && v.length === 2 && v.every(isInt)

/**
 * Checks a saved cup in depth; anything that does not hold up is rejected as a whole (the cup
 * is dropped, never half-loaded). Older schema versions are migrated here when there are any.
 */
export function migrateCup(raw: unknown): CupState | null {
  if (!raw || typeof raw !== "object") return null
  const c = raw as Partial<CupState> & { version?: number }
  // version 1 is the first schema; a future version migrates its fields here before the checks
  if (c.version !== CUP_SAVE_VERSION) return null
  if (!isTeam(c.team) || !isInt(c.seed) || !(typeof c.difficulty === "string" && c.difficulty in DIFFICULTIES) || !isInt(c.duration) || !c.duration) return null
  if (!Array.isArray(c.groups) || c.groups.length !== 2 || !c.groups.every((g) => Array.isArray(g) && g.length === 4 && g.every(isTeam))) return null
  if (new Set(c.groups.flat()).size !== 8) return null
  if (!Array.isArray(c.matches) || c.matches.length < 12 || c.matches.length > 15) return null
  for (const m of c.matches as CupMatch[]) {
    if (!m || typeof m.id !== "string" || !isTeam(m.home) || !isTeam(m.away) || m.home === m.away) return null
    if (!["group", "semi", "final"].includes(m.stage) || !isInt(m.round)) return null
    if (m.score !== undefined && !isScore(m.score)) return null
    if (m.stage !== "group" && m.score && !isTeam(m.winner)) return null
  }
  if (!["group", "semi", "final", "done"].includes(c.stage as string)) return null
  return {
    version: 1,
    seed: c.seed!,
    team: c.team,
    difficulty: c.difficulty as DifficultyId,
    duration: c.duration!,
    groups: c.groups,
    matches: c.matches as CupMatch[],
    stage: c.stage!,
    lastRound: isInt(c.lastRound) ? c.lastRound! : 0,
    eliminated: !!c.eliminated,
    champion: isTeam(c.champion) ? c.champion : undefined,
    pendingDuel:
      c.pendingDuel && typeof c.pendingDuel.matchId === "string" && isScore(c.pendingDuel.score) && (c.matches as CupMatch[]).some((m) => m.id === c.pendingDuel!.matchId && !m.score)
        ? { matchId: c.pendingDuel.matchId, score: c.pendingDuel.score }
        : undefined,
    startedAt: String(c.startedAt ?? ""),
  }
}

const parse = (raw: string | null): unknown => {
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/** The cup in progress and the cup records. A broken save never stops the game: it is dropped. */
export class CupStorage {
  cup: CupState | null
  records: CupRecords
  /** True when a saved cup existed but could not be read (it was discarded). */
  readonly discarded: boolean

  constructor(private readonly store: KeyValueStore = webStore) {
    const raw = store.get(CUP_KEY)
    this.cup = migrateCup(parse(raw))
    this.discarded = raw !== null && this.cup === null
    if (this.discarded) store.remove(CUP_KEY)
    const r = parse(store.get(CUP_RECORDS_KEY)) as Partial<CupRecords> | null
    const titles: Record<string, number> = {}
    if (r && typeof r === "object" && r.titles && typeof r.titles === "object") for (const [k, v] of Object.entries(r.titles)) if (isTeam(k) && isInt(v)) titles[k] = v as number
    this.records = { version: 1, titles, finished: r && isInt(r.finished) ? r.finished! : 0, abandoned: r && isInt(r.abandoned) ? r.abandoned! : 0 }
  }

  save(c: CupState): void {
    this.cup = c
    this.store.set(CUP_KEY, JSON.stringify(c))
  }

  /** Ends the cup in progress: a finished cup counts its title, an abandoned one is only counted. */
  close(kind: "finished" | "abandoned"): void {
    const c = this.cup
    if (kind === "finished" && c?.champion === c?.team && c?.champion) this.records.titles[c.champion] = (this.records.titles[c.champion] ?? 0) + 1
    this.records[kind]++
    this.store.set(CUP_RECORDS_KEY, JSON.stringify(this.records))
    this.cup = null
    this.store.remove(CUP_KEY)
  }

  titlesOf(team: string): number {
    return this.records.titles[team] ?? 0
  }
}
