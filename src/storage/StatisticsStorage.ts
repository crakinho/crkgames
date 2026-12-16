import type { Rank } from "../config/evaluation.config"
import type { MatchSummary } from "../match/MatchStatistics"
import { webStore, type KeyValueStore } from "../platform/Storage"

export interface CareerStats {
  played: number
  wins: number
  draws: number
  losses: number
  bestCombo: number
  bestAccuracy: number
}

/** Best performance for one mode, difficulty and chart version. */
export interface RecordEntry {
  score: number
  rank: Rank
  accuracy: number
  maxCombo: number
  /** ISO date of the match. */
  at: string
}

export interface StatsSave {
  version: 2
  career: CareerStats
  records: Record<string, RecordEntry>
}

export interface RecordKey {
  mode: string
  difficulty: string
  /** Chart version (Rhythm Playbook catalog) the notes came from: records compare like with like. */
  chart: string
}

export const STATS_KEY_V1 = "perfect90.stats.v1"
export const STATS_KEY = "perfect90.stats.v2"

const emptyCareer = (): CareerStats => ({ played: 0, wins: 0, draws: 0, losses: 0, bestCombo: 0, bestAccuracy: 0 })
const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d)

/**
 * Saves of 0.8 and before (v1: career only) become v2 (career + records per mode, difficulty and
 * chart version). Nothing is lost: the career carries over and the v1 save is left in place.
 */
export function migrateStats(v2: unknown, v1: unknown): StatsSave {
  const out: StatsSave = { version: 2, career: emptyCareer(), records: {} }
  const fromCareer = (c: Partial<CareerStats> | undefined) => {
    if (!c || typeof c !== "object") return
    for (const k of Object.keys(out.career) as (keyof CareerStats)[]) out.career[k] = num(c[k], out.career[k])
  }
  if (v2 && typeof v2 === "object" && (v2 as StatsSave).version === 2) {
    const s = v2 as StatsSave
    fromCareer(s.career)
    for (const [k, r] of Object.entries(s.records ?? {})) if (r && typeof r === "object") out.records[k] = { score: num(r.score), rank: r.rank ?? "D", accuracy: num(r.accuracy), maxCombo: num(r.maxCombo), at: String(r.at ?? "") }
    return out
  }
  fromCareer(v1 as Partial<CareerStats>)
  return out
}

const parse = (raw: string | null): unknown => {
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export class StatisticsStorage {
  save: StatsSave

  constructor(private readonly store: KeyValueStore = webStore) {
    this.save = migrateStats(parse(store.get(STATS_KEY)), parse(store.get(STATS_KEY_V1)))
  }

  /** Career totals (0.8 API). */
  get data(): CareerStats {
    return this.save.career
  }

  static keyOf(k: RecordKey): string {
    return `${k.mode}/${k.difficulty}/${k.chart}`
  }

  best(k: RecordKey): RecordEntry | undefined {
    return this.save.records[StatisticsStorage.keyOf(k)]
  }

  /** Records a finished match; returns whether its score is a new record and the one it beat. */
  record(s: MatchSummary, key?: RecordKey, now = new Date()): { record: boolean; previous?: RecordEntry } {
    const d = this.save.career
    d.played++
    if (s.score[0] > s.score[1]) d.wins++
    else if (s.score[0] === s.score[1]) d.draws++
    else d.losses++
    d.bestCombo = Math.max(d.bestCombo, s.rhythm.maxCombo)
    d.bestAccuracy = Math.max(d.bestAccuracy, s.accuracy)
    let out: { record: boolean; previous?: RecordEntry } = { record: false }
    if (key && s.performance && s.performance.judged > 0) {
      const id = StatisticsStorage.keyOf(key)
      const previous = this.save.records[id]
      const p = s.performance
      if (!previous || p.score > previous.score) {
        this.save.records[id] = { score: p.score, rank: p.rank, accuracy: p.accuracy, maxCombo: p.maxCombo, at: now.toISOString() }
        out = { record: true, previous }
      } else out = { record: false, previous }
    }
    this.store.set(STATS_KEY, JSON.stringify(this.save))
    return out
  }
}
