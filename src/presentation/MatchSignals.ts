import { BEAT_MS } from "../config/music.config"
import type { EventBus } from "../core/EventBus"
import { ACTION_LANE, type ActionId, type ContextKind, type Lane } from "../types/commands"
import type { GameEvents } from "../types/events"

/**
 * 0.12 Gameplay Readability, presentation side only. Reads the engine's events and state and says
 * what the player should read: the match state, the combined play about to start, its progress and
 * how it ended. It owns no clock and no gameplay state: times are the session's music clock
 * (renderTimeMs) passed in, and the match plays the same with or without it.
 */

// ---------------------------------------------------------------- match state (§10)

export type MatchMode = "attack" | "defense" | "contested" | "danger" | "counter" | "setPiece"
export type SignalIcon = "arrow" | "shield" | "versus" | "alert" | "bolt" | "flag" | "star"

export interface MatchSignal {
  mode: MatchMode
  /** Text always goes with the colour (never colour alone). */
  label: string
  icon: SignalIcon
  color: number
  /** Modifier over the main state: the special is ready or playing (gold). */
  special: "ready" | "on" | null
}

/** Palette of the states (§10). Tuned for the dark track and the green pitch; never the only cue. */
export const SIGNAL_COLOR: Record<MatchMode | "special", number> = {
  attack: 0x3fc8ff, // ciano-azul
  defense: 0xff6b3d, // vermelho-alaranjado
  contested: 0xffd23f, // amarelo
  danger: 0xff2442, // vermelho intenso
  counter: 0x2fe3b5, // verde-turquesa
  setPiece: 0xe8e4d8, // neutro
  special: 0xffc61f, // dourado
}

const LABEL: Record<MatchMode, [string, SignalIcon]> = {
  attack: ["ATAQUE", "arrow"],
  defense: ["DEFESA", "shield"],
  contested: ["DISPUTA", "versus"],
  danger: ["PERIGO", "alert"],
  counter: ["CONTRA-ATAQUE", "bolt"],
  setPiece: ["BOLA PARADA", "flag"],
}

/**
 * The state shown for a context. The context is the one the columns already follow (the earliest
 * pending note's, as the HUD does), so the label never disagrees with what the buttons mean.
 */
export function matchSignal(ctx: ContextKind, intensity: string, special: { ready: boolean; active: boolean }): MatchSignal {
  const mode: MatchMode =
    ctx === "CRITICAL_SAVE" ? "danger"
    : ctx === "DEFENSE" ? (intensity === "chance" ? "danger" : "defense")
    : ctx === "CONTESTED" ? "contested"
    : ctx === "ATTACK" ? (intensity === "counter" ? "counter" : "attack")
    : "setPiece"
  const [label, icon] = LABEL[mode]
  return { mode, label, icon, color: SIGNAL_COLOR[mode], special: special.active ? "on" : special.ready ? "ready" : null }
}

// ---------------------------------------------------------------- combined plays (§11-§15)

export interface PlayStep {
  lanes: Lane[]
  kind: string
}

export interface PlayPreview {
  run: number
  name: string
  category: string
  side: string
  steps: PlayStep[]
  /** Music time of the first note of the play. */
  firstMs: number
  /** Beats left until the first note (≥ 0). */
  beatsToGo: number
}

export interface PlayProgress {
  run: number
  name: string
  category: string
  side: string
  steps: PlayStep[]
  done: number
  total: number
  /** Every main note so far was PERFEITO. */
  clean: boolean
}

export type ConclusionKind = "perfect" | "complete" | "broken" | "save" | "counter" | "cause-good" | "cause-bad" | "cause-info"

export interface Conclusion {
  kind: ConclusionKind
  text: string
  /** Music time it was raised at. */
  atMs: number
}

const CONCLUSION_TEXT: Record<ConclusionKind, string> = {
  perfect: "PERFECT PLAY!",
  complete: "COMBO COMPLETE!",
  broken: "COMBO BROKEN",
  save: "GREAT SAVE!",
  counter: "COUNTER ATTACK!",
  "cause-good": "",
  "cause-bad": "",
  "cause-info": "",
}

interface Run {
  run: number
  name: string
  category: string
  side: string
  steps: PlayStep[]
  /** Main note of each published segment, in order. */
  mains: number[]
  firstMs: number
  confirmed: boolean
  done: number
  perfect: number
  missed: boolean
  ended: boolean
}

export const SIGNALS = {
  /** The preview shows at most this many beats before the first note (§11: 1–2 beats). */
  previewBeats: 2,
  /** A conclusion stays this long (ms of music time). */
  conclusionMs: 1500,
}

/**
 * Follows the Rhythm Playbook runs through the bus. A play is announced only once the scheduler has
 * published its first note (PHRASE_NOTES): a phrase dropped before that is never shown. A run cut by
 * the play (possession, set piece, late) leaves without any message: a neutral cancellation (§15).
 */
export class PlayAnnouncer {
  private runs = new Map<number, Run>()
  private ideal = new Map<number, number>()
  private noteRun = new Map<number, number>()
  private current: Run | null = null
  private last: Conclusion | null = null
  private unsub: (() => void)[] = []

  constructor(bus: EventBus<GameEvents>, private readonly clock: () => number) {
    this.unsub.push(
      bus.on("COMMAND_CREATED", ({ command }) => {
        this.ideal.set(command.id, command.idealMs)
        if (this.ideal.size > 256) this.ideal.delete(this.ideal.keys().next().value!)
      }),
      bus.on("PHRASE_STARTED", (e) => {
        const steps = (e.steps ?? []).map((st) => ({ lanes: [ACTION_LANE[st.action], ...(st.action2 ? [ACTION_LANE[st.action2 as ActionId]] : [])], kind: st.kind }))
        this.runs.set(e.run, { run: e.run, name: e.name, category: e.category, side: e.side, steps, mains: [], firstMs: e.atMs, confirmed: false, done: 0, perfect: 0, missed: false, ended: false })
      }),
      bus.on("PHRASE_NOTES", ({ run, ids }) => {
        const r = this.runs.get(run)
        if (!r || !ids.length) return
        const main = ids[0]
        r.mains.push(main)
        this.noteRun.set(main, run)
        if (!r.confirmed) {
          r.confirmed = true
          r.firstMs = Math.min(...ids.map((id) => this.ideal.get(id) ?? Infinity).filter(Number.isFinite), Infinity)
          if (!Number.isFinite(r.firstMs)) r.firstMs = this.clock()
          this.current = r
        }
      }),
      bus.on("COMMAND_EVALUATED", ({ command, judgement }) => {
        const run = this.noteRun.get(command.id)
        this.ideal.delete(command.id)
        if (run === undefined) return
        this.noteRun.delete(command.id)
        const r = this.runs.get(run)
        if (!r) return
        r.done++
        if (judgement === "perfect") r.perfect++
        if (judgement === "miss" || judgement === "wrong" || judgement === "fail") r.missed = true
      }),
      bus.on("COMMAND_CANCELLED", ({ command }) => {
        this.ideal.delete(command.id)
        this.noteRun.delete(command.id)
      }),
      bus.on("PHRASE_ENDED", ({ run, reason }) => {
        const r = this.runs.get(run)
        if (!r) return
        r.ended = true
        // cut by the play: it leaves quietly, nobody is blamed for what he could not see
        if (reason !== "fim") this.drop(r)
      }),
      bus.on("PHRASE_RESULT", (res) => {
        const r = this.runs.get(res.run)
        if (r) this.drop(r)
        if (res.cut || !res.notes) return
        // the conclusion speaks of the user's own plays (attack, defence and saves alike)
        const kind: ConclusionKind = res.completed ? (res.perfect === res.notes ? "perfect" : "complete") : res.misses > 0 ? "broken" : "complete"
        this.raise(kind)
      }),
      bus.on("CRITICAL_SAVE", ({ stage, result }) => {
        if (stage === "resolved" && (result === "catch" || result === "parry" || result === "block")) this.raise("save")
      }),
      bus.on("CONTEXT_CHANGED", ({ label }) => {
        if (label === "CONTRA-ATAQUE") this.raise("counter")
      }),
      // v0.5: the real cause of a result (one short message; the newest replaces the last)
      bus.on("PLAY_FEEDBACK", ({ text, tone }) => this.raise(tone === "good" ? "cause-good" : tone === "bad" ? "cause-bad" : "cause-info", text)),
    )
  }

  private drop(r: Run): void {
    this.runs.delete(r.run)
    for (const id of r.mains) this.noteRun.delete(id)
    if (this.current === r) this.current = null
  }

  private raise(kind: ConclusionKind, text?: string): void {
    // the result of a play outranks a context banner raised in the same instant
    const now = this.clock()
    if (this.last && now - this.last.atMs < 200 && (kind === "counter") && this.last.kind !== "counter") return
    // a cause just shown is read to the end before a combo banner replaces it
    if (this.last?.kind.startsWith("cause") && !kind.startsWith("cause") && now - this.last.atMs < 700) return
    this.last = { kind, text: text ?? CONCLUSION_TEXT[kind], atMs: now }
  }

  /** The play about to start, within the preview window before its first note. */
  preview(now: number): PlayPreview | null {
    const r = this.current
    if (!r || r.done > 0) return null
    const left = r.firstMs - now
    if (left < 0 || left > SIGNALS.previewBeats * BEAT_MS) return null
    return { run: r.run, name: r.name, category: r.category, side: r.side, steps: r.steps, firstMs: r.firstMs, beatsToGo: left / BEAT_MS }
  }

  /** The play being played: name and steps done ("GINGA — 3/4"). */
  progress(): PlayProgress | null {
    const r = this.current
    if (!r || r.done === 0) return null
    const total = Math.max(r.steps.length, r.mains.length)
    return { run: r.run, name: r.name, category: r.category, side: r.side, steps: r.steps, done: Math.min(r.done, total), total, clean: r.perfect === r.done }
  }

  /** The last conclusion while it is still on screen. */
  conclusion(now: number): Conclusion | null {
    return this.last && now - this.last.atMs <= SIGNALS.conclusionMs ? this.last : null
  }

  dispose(): void {
    this.unsub.forEach((u) => u())
  }
}
