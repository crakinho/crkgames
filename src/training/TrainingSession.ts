import { DIFFICULTIES, type DifficultyId } from "../config/difficulty.config"
import { EVALUATION } from "../config/evaluation.config"
import { setTempo } from "../config/music.config"
import { TEMPO } from "../config/tempo.config"
import { EventBus } from "../core/EventBus"
import { RhythmEngine } from "../rhythm/RhythmEngine"
import { compile } from "../rhythm/playbook/chart"
import { ACT_ACTION, type PhraseDef } from "../rhythm/playbook/types"
import type { ActionId, Lane, NoteKind, RhythmCommand } from "../types/commands"
import type { GameEvents, PhraseResult } from "../types/events"

export type TrainingMode = "demo" | "loop"

export interface TrainingOptions {
  phrase: PhraseDef
  /** "A" (base) or an authored variation id. */
  variant: string
  difficulty: DifficultyId
  /** Tempo factor: 0.5, 0.75 or 1 (the notes keep their windows in ms; the phrase is slower). */
  speed: number
  mode: TrainingMode
  /** COPA duel: publish only this many loops (default: endless). */
  maxLoops?: number
  /** COPA duel, demo mode: the main note with this ordinal is not played (the CPU's miss). */
  demoMiss?: number
}

/** One pass through the phrase. */
export interface LoopResult {
  loop: number
  notes: number
  hits: number
  perfect: number
  misses: number
  accuracy: number
  /** Average timing of the hits, in ms (negative = early). */
  meanDelta: number
  completed: boolean
}

interface Template {
  step: number
  action: ActionId
  kind: NoteKind
  holdMs?: number
  action2?: ActionId
  role: "main" | "sub"
  special?: boolean
}

/** Beats of count-in before the first loop (a bar of metronome). */
export const COUNT_IN_BEATS = 4

/**
 * Practice of one phrase, without the match around it (no opponent, no consequences): the phrase
 * comes back in a loop on its own tempo, with a bar of count-in and a rest bar between loops.
 * Demo mode plays it by itself so the player can watch and listen first. Headless: the scene only
 * draws it and forwards the touches.
 */
export class TrainingSession {
  readonly bus = new EventBus<GameEvents>()
  readonly rhythm: RhythmEngine
  readonly bpm: number
  readonly beatMs: number
  readonly stepMs: number
  /** Length of one loop including its rest, in ms (whole bars). */
  readonly loopMs: number
  readonly startMs: number
  timeMs = 0
  readonly results: LoopResult[] = []
  private readonly notes: Template[]
  private published = -1
  private loops = new Map<number, { ids: Set<number>; notes: number; hits: number; perfect: number; misses: number; weight: number; deltas: number[] }>()
  private loopOf = new Map<number, number>()
  private auto: { t: number; lane: Lane; down: boolean }[] = []

  constructor(readonly opts: TrainingOptions) {
    const tp = TEMPO[opts.difficulty]
    this.bpm = Math.round(tp.bpm * opts.speed)
    this.beatMs = 60000 / this.bpm
    this.stepMs = this.beatMs / opts.phrase.subdivision
    setTempo(this.bpm)
    this.rhythm = new RhythmEngine(DIFFICULTIES[opts.difficulty], this.bus)
    const p = opts.phrase
    const chart = (p.variants?.find((v) => v.id === opts.variant) ?? p).charts[opts.difficulty]
    const segs = compile(chart, p.side, { setPiece: p.category === "bola-parada", sub: p.subdivision })
    this.notes = []
    for (const s of segs) {
      this.notes.push({ step: s.step, action: ACT_ACTION[s.act], kind: s.kind, holdMs: s.len ? s.len * this.stepMs : undefined, action2: s.act2 ? ACT_ACTION[s.act2] : undefined, role: "main", special: s.special })
      for (const x of s.subs) this.notes.push({ step: x.step, action: ACT_ACTION[x.act], kind: x.kind, role: "sub" })
    }
    this.notes.sort((a, b) => a.step - b.step)
    const bars = Math.ceil((p.beats + 2) / 4)
    this.loopMs = bars * 4 * this.beatMs
    this.startMs = COUNT_IN_BEATS * this.beatMs
    this.bus.on("COMMAND_EVALUATED", ({ command, judgement, deltaMs }) => this.onJudged(command, judgement, deltaMs))
    this.bus.on("COMMAND_CANCELLED", ({ command }) => {
      const k = this.loopOf.get(command.id)
      if (k === undefined) return
      this.loops.get(k)!.ids.delete(command.id)
      this.settle(k)
    })
  }

  /** Main notes in one pass of the phrase. */
  get mainNotes(): number {
    return this.notes.filter((n) => n.role === "main").length
  }

  /** Match-time of loop k's first step. */
  loopStart(k: number): number {
    return this.startMs + k * this.loopMs
  }

  get context(): "ATTACK" | "DEFENSE" | "CRITICAL_SAVE" {
    return this.opts.phrase.side === "attack" ? "ATTACK" : this.opts.phrase.side === "critical" ? "CRITICAL_SAVE" : "DEFENSE"
  }

  update(dtMs: number): void {
    this.timeMs += dtMs
    // publish the next loop a lead time ahead (same reading time as in a match)
    const lead = this.rhythm.difficulty.leadMs
    const max = this.opts.maxLoops ?? Infinity
    while (this.published + 1 < max && this.loopStart(this.published + 1) - this.timeMs < lead + this.beatMs) this.publish(++this.published)
    if (this.opts.mode === "demo") this.autoplay()
    this.rhythm.update(this.timeMs)
  }

  private publish(k: number): void {
    const t0 = this.loopStart(k)
    const rec = { ids: new Set<number>(), notes: 0, hits: 0, perfect: 0, misses: 0, weight: 0, deltas: [] as number[] }
    this.loops.set(k, rec)
    for (const n of this.notes) {
      const c = this.rhythm.create(this.timeMs, {
        action: n.action,
        context: this.context,
        idealMs: t0 + n.step * this.stepMs,
        actorId: -1,
        targetId: -1,
        planId: -1,
        consequence: "treino",
        kind: n.kind,
        role: n.role,
        holdMs: n.holdMs,
        action2: n.action2,
        special: n.special,
        phraseId: k,
      })
      rec.ids.add(c.id)
      this.loopOf.set(c.id, k)
      if (this.opts.mode === "demo") this.planAuto(c)
    }
  }

  /** Main notes planned so far in demo mode (for `demoMiss`). */
  private autoMain = 0

  /** Demo: every note is played exactly on time (holds held to their end, chords with both fingers). */
  private planAuto(c: RhythmCommand): void {
    if (c.role !== "sub" && this.autoMain++ === this.opts.demoMiss) return
    const lanes: Lane[] = [c.lane]
    if (c.kind === "chord" && c.lane2 !== undefined) lanes.push(c.lane2)
    for (const l of lanes) {
      this.auto.push({ t: c.idealMs, lane: l, down: true })
      this.auto.push({ t: c.idealMs + (c.holdMs ? c.holdMs + 5 : 60), lane: l, down: false })
    }
    this.auto.sort((a, b) => a.t - b.t)
  }

  private autoplay(): void {
    while (this.auto.length && this.auto[0].t <= this.timeMs) {
      const a = this.auto.shift()!
      if (a.down) this.press(a.lane, a.t)
      else this.release(a.lane, a.t)
    }
  }

  press(lane: Lane, tMs = this.timeMs, source?: string): void {
    this.rhythm.press(lane, tMs, source)
  }

  release(lane: Lane, tMs = this.timeMs, system = false, source?: string): void {
    this.rhythm.release(lane, tMs, system, source)
  }

  private onJudged(c: RhythmCommand, judgement: string, deltaMs: number): void {
    const k = this.loopOf.get(c.id)
    if (k === undefined) return
    const r = this.loops.get(k)!
    r.ids.delete(c.id)
    r.notes++
    const W = EVALUATION.weights as Record<string, number>
    if (judgement === "perfect" || judgement === "great" || judgement === "good") {
      r.hits++
      r.weight += W[judgement]
      if (judgement === "perfect") r.perfect++
      if (Number.isFinite(deltaMs)) r.deltas.push(deltaMs)
    } else r.misses++
    this.settle(k)
  }

  private settle(k: number): void {
    const r = this.loops.get(k)
    if (!r || r.ids.size || k > this.published) return
    this.loops.delete(k)
    const res: LoopResult = {
      loop: k,
      notes: r.notes,
      hits: r.hits,
      perfect: r.perfect,
      misses: r.misses,
      accuracy: r.notes ? Math.round((r.weight / r.notes) * 1000) / 10 : 0,
      meanDelta: r.deltas.length ? Math.round(r.deltas.reduce((a, b) => a + b, 0) / r.deltas.length) : 0,
      completed: r.notes > 0 && r.misses === 0,
    }
    this.results.push(res)
    this.bus.emit("TRAINING_LOOP", res)
  }

  /**
   * A loop as a phrase result for mastery. Only full-speed practice counts (slowed practice is
   * learning, not mastery); demo loops never count.
   */
  asPhraseResult(r: LoopResult): PhraseResult | null {
    if (this.opts.mode !== "loop" || this.opts.speed < 1 || !r.notes) return null
    return { run: -1 - r.loop, id: this.opts.phrase.id, name: this.opts.phrase.name, variant: this.opts.variant, difficulty: this.opts.difficulty, notes: r.notes, hits: r.hits, perfect: r.perfect, misses: r.misses, accuracy: r.accuracy, completed: r.completed, cut: false }
  }
}
