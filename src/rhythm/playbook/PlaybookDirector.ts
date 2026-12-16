import type { DifficultyId } from "../../config/difficulty.config"
import { BEAT_MS } from "../../config/music.config"
import { PLAYBOOK } from "../../config/playbook.config"
import type { SeededRandom } from "../../core/SeededRandom"
import type { SetPieceKind } from "../../types/match"
import { compile } from "./chart"
import type { PhraseCategory, PhraseDef, PhraseSide, Segment } from "./types"

/** What the match looks like where the next phrase would start (built by the match director). */
export interface PhraseContext {
  side: PhraseSide
  /** Progress of the ball toward the goal the phrase attacks (attack) or our goal (defense). */
  progress: number
  wing: boolean
  marker: boolean
  space: boolean
  receivers: number
  counter: boolean
  shot: boolean
  /** Opponent carrier distance to our goal (m), defense only. */
  danger: number
  setPiece?: SetPieceKind
  meter: boolean
  /** Team rhythmic profile: weight per phrase (1 = neutral). */
  phraseWeight?: (p: PhraseDef) => number
}

export interface ActivePhrase {
  def: PhraseDef
  /** Unique run number (anti-repetition history, notes ownership). */
  run: number
  startMs: number
  stepMs: number
  segments: Segment[]
  next: number
  /** Judged notes of this run. */
  hits: number
  misses: number
  /** Note ids published by this run. */
  noteIds: Set<number>
  /** 0.10: which authored variation is playing ("A" = the base chart). */
  variant: string
  /** Times the phrase had to move later after its first note (its inner rhythm broke). */
  slides: number
  /** Ornament notes left out (no room for the thumbs, or too late to read). */
  subsDropped: number
}

export interface PhraseHistoryItem {
  id: string
  family: string
  category: PhraseCategory
  ok: boolean
  reason: string
}

/**
 * Chooses whole phrases from the authored catalog by context, never single notes:
 * 1. keep the phrases whose side and preconditions match the play;
 * 2. weight them by situation, continuity (the previous phrase's exits), team style and diversity
 *    (recent phrases and families are penalised; the penalty relaxes when few candidates remain);
 * 3. draw one with the match's deterministic RNG.
 * Phrases start on musical boundaries; the match director publishes their notes a lead time ahead.
 */
export class PlaybookDirector {
  active: ActivePhrase | null = null
  readonly history: PhraseHistoryItem[] = []
  private runs = 0

  constructor(private readonly catalog: PhraseDef[], private readonly difficulty: DifficultyId, private readonly rng: SeededRandom) {}

  /** Next start of a phrase at or after t: the next half bar (two beats). */
  boundary(t: number): number {
    const unit = BEAT_MS * PLAYBOOK.boundaryBeats
    return Math.ceil((t - 1e-6) / unit) * unit
  }

  /** Does a phrase make sense here? (pure: tested) */
  valid(p: PhraseDef, c: PhraseContext): boolean {
    if (p.side !== c.side) return false
    const r = p.pre
    if (r.setPiece) return !!c.setPiece && r.setPiece.includes(c.setPiece)
    if (c.setPiece) return false
    if (r.meter && !c.meter) return false
    if (r.zone && (c.progress < r.zone[0] || c.progress > r.zone[1])) return false
    if (r.wing && !c.wing) return false
    if (r.marker && !c.marker) return false
    if (r.space && !c.space) return false
    if (r.receivers && c.receivers < r.receivers) return false
    if (r.counter && !c.counter) return false
    if (r.shot && !c.shot) return false
    if (r.danger && c.danger > r.danger) return false
    return true
  }

  /** Selection weight of a valid phrase (before the draw). */
  weight(p: PhraseDef, c: PhraseContext, relax: number): number {
    const W = PLAYBOOK.weights
    let w = p.weight
    // situation
    if (p.category === "finalizacao" && c.progress >= 72) w *= W.finishNearGoal
    if (p.category === "construcao" && c.progress < 45) w *= W.buildDeep
    if (p.category === "dribles" && c.marker) w *= W.dribbleMarker
    if (p.category === "contra" && c.counter) w *= W.counter
    if (p.category === "especial") w *= W.special
    if (p.side === "critical" && c.danger < 18) w *= W.criticalClose
    // continuity: the last phrase's exits
    const last = this.history[this.history.length - 1]
    if (last) {
      const prev = this.catalog.find((q) => q.id === last.id)
      const exits = prev ? (last.ok ? prev.exits.success : prev.exits.error) : []
      if (exits.includes(p.category)) w *= W.exit
    }
    // diversity: recent phrases and families (relaxed when the choice is small)
    const recent = this.history.slice(-PLAYBOOK.cooldownPhrases)
    if (recent.some((h) => h.id === p.id)) w *= W.repeatId + (1 - W.repeatId) * relax
    const fam = this.history.slice(-PLAYBOOK.cooldownFamilies)
    if (fam.some((h) => h.family === p.family)) w *= W.repeatFamily + (1 - W.repeatFamily) * relax
    if (c.phraseWeight) w *= c.phraseWeight(p)
    return w
  }

  /** Candidates for a context; falls back to the safe phrases of that side when nothing fits. */
  candidates(c: PhraseContext): PhraseDef[] {
    const ok = this.catalog.filter((p) => this.valid(p, c))
    if (ok.length) return ok
    return this.catalog.filter((p) => p.side === c.side && p.fallback && !p.pre.setPiece)
  }

  select(c: PhraseContext): PhraseDef | null {
    const list = this.candidates(c)
    if (!list.length) return null
    // fewer candidates, lighter anti-repetition (it never blocks the only valid phrase)
    const relax = list.length >= PLAYBOOK.relaxBelow ? 0 : 1 - list.length / PLAYBOOK.relaxBelow
    const ws = list.map((p) => this.weight(p, c, relax))
    const total = ws.reduce((a, b) => a + b, 0)
    let r = this.rng.next() * total
    for (let i = 0; i < list.length; i++) {
      r -= ws[i]
      if (r <= 0) return list[i]
    }
    return list[list.length - 1]
  }

  /**
   * 0.10: phrases the player already masters (at this difficulty, when the match started) come
   * back as their authored variation B every other time; the rest always play the base. Chosen
   * from the match options and the count in this match only, so replays pick the same.
   */
  mastered = new Set<string>()
  private plays = new Map<string, number>()

  variantFor(def: PhraseDef): string {
    if (!def.variants?.length || !this.mastered.has(def.id)) return "A"
    const n = this.plays.get(def.id) ?? 0
    return n % 2 === 0 ? def.variants[0].id : "A"
  }

  begin(def: PhraseDef, startMs: number, variant = this.variantFor(def)): ActivePhrase {
    const v = def.variants?.find((x) => x.id === variant)
    this.plays.set(def.id, (this.plays.get(def.id) ?? 0) + 1)
    this.active = {
      def,
      run: ++this.runs,
      startMs,
      stepMs: BEAT_MS / def.subdivision,
      segments: compile((v ?? def).charts[this.difficulty], def.side, { setPiece: def.category === "bola-parada", sub: def.subdivision }),
      next: 0,
      hits: 0,
      misses: 0,
      noteIds: new Set(),
      variant: v ? v.id : "A",
      slides: 0,
      subsDropped: 0,
    }
    return this.active
  }

  /** Next segment of the active phrase with its absolute time, and the time of the one after (or the phrase end). */
  peek(): { seg: Segment; t: number; until: number; index: number; last: boolean } | null {
    const a = this.active
    if (!a || a.next >= a.segments.length) return null
    const seg = a.segments[a.next]
    const nx = a.segments[a.next + 1]
    const t = a.startMs + seg.step * a.stepMs
    // the last action does not stretch over the phrase's closing rests: the next phrase follows it
    const end = Math.min(a.startMs + a.def.beats * a.def.subdivision * a.stepMs, t + PLAYBOOK.lastTailSteps * (a.def.subdivision / 2) * a.stepMs)
    return { seg, t, until: nx ? a.startMs + nx.step * a.stepMs : Math.max(end, t + a.stepMs), index: a.next, last: !nx }
  }

  /** Absolute time of a step of the active phrase. */
  at(step: number): number {
    const a = this.active!
    return a.startMs + step * a.stepMs
  }

  /** The running phrase moves later (a late action, the thumbs): its rhythm stays the same. */
  slide(ms: number): void {
    if (!this.active || ms <= 0) return
    this.active.startMs += ms
    if (this.active.next > 0) this.active.slides++
  }

  advance(): void {
    if (this.active) this.active.next++
  }

  /** A note of the active phrase was judged. */
  judged(id: number, hit: boolean): void {
    const a = this.active
    if (!a || !a.noteIds.has(id)) {
      // a late judgement of the phrase that just ended still counts for its history
      return
    }
    if (hit) a.hits++
    else a.misses++
  }

  /** Ends the active phrase (completed, or cut at a safe point because the play changed). */
  end(reason: string): void {
    const a = this.active
    if (!a) return
    this.history.push({ id: a.def.id, family: a.def.family, category: a.def.category, ok: a.misses === 0 && reason === "fim", reason })
    if (this.history.length > 40) this.history.splice(0, this.history.length - 40)
    this.active = null
  }
}
