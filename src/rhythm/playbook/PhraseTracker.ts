import { EVALUATION } from "../../config/evaluation.config"
import type { EventBus } from "../../core/EventBus"
import type { GameEvents, PhraseResult } from "../../types/events"

interface Run {
  id: string
  name: string
  variant: string
  pending: Set<number>
  notes: number
  hits: number
  perfect: number
  misses: number
  weight: number
  ended: boolean
  reason: string
}

/**
 * Follows every phrase run to its last note: the director plans a phrase ahead of the play, so it
 * "ends" for planning before its notes are played. When every note of a run has been judged (or
 * faded) the tracker emits PHRASE_RESULT. It only listens: the match plays the same with or without it.
 */
export class PhraseTracker {
  private runs = new Map<number, Run>()
  private noteRun = new Map<number, number>()
  private unsub: (() => void)[] = []

  constructor(private readonly bus: EventBus<GameEvents>, private readonly difficulty: string) {
    this.unsub.push(
      bus.on("PHRASE_STARTED", ({ run, id, name, variant }) => {
        this.runs.set(run, { id, name, variant, pending: new Set(), notes: 0, hits: 0, perfect: 0, misses: 0, weight: 0, ended: false, reason: "" })
      }),
      bus.on("PHRASE_NOTES", ({ run, ids }) => {
        const r = this.runs.get(run)
        if (!r) return
        for (const id of ids) {
          r.pending.add(id)
          this.noteRun.set(id, run)
        }
      }),
      bus.on("PHRASE_ENDED", ({ run, reason }) => {
        const r = this.runs.get(run)
        if (!r) return
        r.ended = true
        r.reason = reason
        this.settle(run)
      }),
      bus.on("COMMAND_EVALUATED", ({ command, judgement }) => {
        const run = this.noteRun.get(command.id)
        if (run === undefined) return
        const r = this.runs.get(run)!
        this.noteRun.delete(command.id)
        r.pending.delete(command.id)
        r.notes++
        const W = EVALUATION.weights as Record<string, number>
        if (judgement === "perfect" || judgement === "great" || judgement === "good") {
          r.hits++
          r.weight += W[judgement]
          if (judgement === "perfect") r.perfect++
        } else r.misses++
        this.settle(run)
      }),
      bus.on("COMMAND_CANCELLED", ({ command }) => {
        const run = this.noteRun.get(command.id)
        if (run === undefined) return
        this.noteRun.delete(command.id)
        this.runs.get(run)!.pending.delete(command.id)
        this.settle(run)
      }),
    )
  }

  private settle(run: number): void {
    const r = this.runs.get(run)
    if (!r || !r.ended || r.pending.size) return
    this.runs.delete(run)
    // ended by the play, or every note faded before it could be played: not an attempt
    const cut = r.reason !== "fim" || r.notes === 0
    const res: PhraseResult = {
      run,
      id: r.id,
      name: r.name,
      variant: r.variant,
      difficulty: this.difficulty,
      notes: r.notes,
      hits: r.hits,
      perfect: r.perfect,
      misses: r.misses,
      accuracy: r.notes ? Math.round((r.weight / r.notes) * 1000) / 10 : 0,
      completed: !cut && r.notes > 0 && r.misses === 0,
      cut,
    }
    this.bus.emit("PHRASE_RESULT", res)
  }

  dispose(): void {
    this.unsub.forEach((u) => u())
  }
}
