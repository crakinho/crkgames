import { webStore, type KeyValueStore } from "../../platform/Storage"
import type { PhraseResult } from "../../types/events"

/**
 * Phrase mastery (0.10), per phrase and difficulty, kept on the device. Mastery is consistency:
 * several recent attempts that hold up, not one lucky best run.
 *
 * An attempt is a phrase played to its end (cut phrases count as exposure only). A phrase is
 * DOMINADA when, among its last five attempts, at least three were completed without errors, the
 * average weighted accuracy is 90% or more and the spread (standard deviation) is 8 points or less.
 */
export const MASTERY = {
  window: 5,
  minCompleted: 3,
  minAccuracy: 90,
  maxSpread: 8,
  /** Below this many attempts nothing is judged yet. */
  minAttempts: 3,
} as const

export type MasteryLevel = "nova" | "aprendendo" | "consistente" | "dominada"

export interface PhraseStat {
  /** Times the phrase came up (cut ones too). */
  exposures: number
  /** Played to the end. */
  attempts: number
  completions: number
  notes: number
  hits: number
  perfect: number
  misses: number
  /** Accuracy and completion of the last attempts (newest last). */
  recent: { acc: number; done: boolean }[]
  mastered: boolean
  masteredAt?: string
}

export interface MasteryView {
  level: MasteryLevel
  /** 0..100: average of the recent attempts minus their spread. */
  score: number
  average: number
  spread: number
}

export const MASTERY_KEY = "perfect90.mastery.v1"

const empty = (): PhraseStat => ({ exposures: 0, attempts: 0, completions: 0, notes: 0, hits: 0, perfect: 0, misses: 0, recent: [], mastered: false })

export function masteryOf(st: PhraseStat | undefined): MasteryView {
  if (!st || !st.attempts) return { level: "nova", score: 0, average: 0, spread: 0 }
  const r = st.recent.slice(-MASTERY.window)
  const avg = r.reduce((a, x) => a + x.acc, 0) / r.length
  const spread = r.length > 1 ? Math.sqrt(r.reduce((a, x) => a + (x.acc - avg) ** 2, 0) / (r.length - 1)) : 0
  const done = r.filter((x) => x.done).length
  const score = Math.max(0, Math.round(avg - spread))
  let level: MasteryLevel = "aprendendo"
  if (st.attempts >= MASTERY.minAttempts && done >= MASTERY.minCompleted && avg >= MASTERY.minAccuracy && spread <= MASTERY.maxSpread) level = "dominada"
  else if (st.attempts >= MASTERY.minAttempts && avg >= 75 && spread <= 15) level = "consistente"
  return { level, score, average: Math.round(avg * 10) / 10, spread: Math.round(spread * 10) / 10 }
}

export class MasteryStore {
  data: Record<string, PhraseStat> = {}

  constructor(private readonly store: KeyValueStore = webStore) {
    try {
      const raw = store.get(MASTERY_KEY)
      const parsed = raw ? JSON.parse(raw) : null
      if (parsed && parsed.version === 1 && parsed.phrases && typeof parsed.phrases === "object") this.data = parsed.phrases
    } catch {
      this.data = {}
    }
  }

  static key(difficulty: string, id: string): string {
    return `${difficulty}/${id}`
  }

  get(difficulty: string, id: string): PhraseStat | undefined {
    return this.data[MasteryStore.key(difficulty, id)]
  }

  /** Phrase ids mastered at a difficulty (a match starts with this list: variations B come back). */
  masteredIds(difficulty: string): string[] {
    return Object.entries(this.data).filter(([k, v]) => v.mastered && k.startsWith(difficulty + "/")).map(([k]) => k.slice(difficulty.length + 1))
  }

  /** Adds one phrase result; true when this result made the phrase DOMINADA for the first time. */
  record(r: PhraseResult, now = new Date()): { newlyMastered: boolean; view: MasteryView } {
    const k = MasteryStore.key(r.difficulty, r.id)
    const st = (this.data[k] ??= empty())
    st.exposures++
    st.notes += r.notes
    st.hits += r.hits
    st.perfect += r.perfect
    st.misses += r.misses
    let newlyMastered = false
    if (!r.cut && r.notes > 0) {
      st.attempts++
      if (r.completed) st.completions++
      st.recent.push({ acc: r.accuracy, done: r.completed })
      if (st.recent.length > MASTERY.window * 2) st.recent.splice(0, st.recent.length - MASTERY.window * 2)
      if (!st.mastered && masteryOf(st).level === "dominada") {
        st.mastered = true
        st.masteredAt = now.toISOString()
        newlyMastered = true
      }
    }
    this.save()
    return { newlyMastered, view: masteryOf(st) }
  }

  save(): void {
    this.store.set(MASTERY_KEY, JSON.stringify({ version: 1, phrases: this.data }))
  }
}
