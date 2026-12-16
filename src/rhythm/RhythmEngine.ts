import { BALANCE } from "../config/balance.config"
import type { DifficultyConfig } from "../config/difficulty.config"
import { GAME } from "../config/game.config"
import type { EventBus } from "../core/EventBus"
import { ACTION_LANE, lanesOf, type ActionId, type ContextKind, type HoldResult, type Judgement, type Lane, type NoteKind, type RhythmCommand } from "../types/commands"
import type { GameEvents } from "../types/events"
import type { RhythmStats } from "../types/match"
import { ComboSystem } from "./ComboSystem"
import { CommandQueue } from "./CommandQueue"
import { InputBuffer, type BufferedGroup } from "./InputBuffer"
import { LatencyCalibration } from "./LatencyCalibration"
import { judge, windowsFor } from "./TimingEvaluator"

export interface NewCommand {
  action: ActionId
  context: ContextKind
  idealMs: number
  actorId: number
  targetId: number
  planId: number
  consequence: string
  windowScale?: number
  kind?: NoteKind
  role?: "main" | "sub"
  phraseId?: number
  phraseIndex?: number
  phraseSize?: number
  step?: RhythmCommand["step"]
  holdMs?: number
  /** chord: second action (its column comes from ACTION_LANE). */
  action2?: ActionId
  tag?: string
  special?: boolean
  chance?: boolean
}

export type JudgedHook = (c: RhythmCommand, milestone: boolean) => void
export type HoldHook = (c: RhythmCommand, result: HoldResult, kept: number) => void

/** A release this close to the tail still completes a hold (ms). */
export const HOLD_TAIL_GRACE_MS = 120
/** Source of presses that name none (headless runs, old callers). */
export const DEFAULT_SOURCE = "?"
/** How long a chord waits for the second finger after the first one (ms). */
export const CHORD_WAIT_MS = 140

/**
 * Notes, presses and judgements. Works purely on match-time timestamps, so the result of a press
 * never depends on the frame rate. A command is judged exactly once; presses are matched by
 * column (lane), while each note keeps its own semantic action.
 */
export class RhythmEngine {
  readonly queue = new CommandQueue()
  readonly combo = new ComboSystem()
  readonly buffer = new InputBuffer(GAME.chordWindowMs)
  readonly latency = new LatencyCalibration()
  readonly stats: RhythmStats = { perfect: 0, great: 0, good: 0, miss: 0, wrong: 0, fail: 0, maxCombo: 0, maxPerfectStreak: 0, ghost: 0 }
  lastDeltaMs = 0
  private ghostTimes: number[] = []
  /**
   * Column state for holds (match time of the last press / release per column). v0.6.1: each column
   * keeps the set of sources holding it (touch pointer, key, mouse button, pad button): a second
   * finger on the same column, or its release, never ends the hold of the first one; the column is up
   * only when the last source lets go. Pause, focus loss and the OS cancelling a touch release them all.
   */
  private held: Set<string>[] = [new Set(), new Set(), new Set(), new Set()]
  private lastPress: number[] = [-Infinity, -Infinity, -Infinity, -Infinity]
  private lastRelease: number[] = [-Infinity, -Infinity, -Infinity, -Infinity]
  onJudged: JudgedHook = () => {}
  onHoldEnded: HoldHook = () => {}

  constructor(readonly difficulty: DifficultyConfig, private readonly bus: EventBus<GameEvents>) {}

  create(nowMs: number, n: NewCommand): RhythmCommand {
    const c: RhythmCommand = {
      id: this.queue.newId(),
      action: n.action,
      lane: ACTION_LANE[n.action],
      context: n.context,
      createdMs: nowMs,
      idealMs: n.idealMs,
      state: "pending",
      actorId: n.actorId,
      targetId: n.targetId,
      planId: n.planId,
      consequence: n.consequence,
      windowScale: n.windowScale ?? 1,
      kind: n.kind ?? "tap",
      role: n.role ?? "main",
      phraseId: n.phraseId,
      phraseIndex: n.phraseIndex,
      phraseSize: n.phraseSize,
      step: n.step,
      holdMs: n.holdMs,
      action2: n.action2,
      lane2: n.action2 ? ACTION_LANE[n.action2] : undefined,
      tag: n.tag,
      special: n.special,
      chance: n.chance || undefined,
    }
    this.queue.add(c)
    this.bus.emit("COMMAND_CREATED", { command: c })
    return c
  }

  /** Removes a command without any penalty (system invalidation, neutral exit). */
  cancel(id: number, reason: string, nowMs: number): void {
    const c = this.queue.get(id)
    if (c?.holding) this.endHold(c, nowMs, "system")
    if (!c || c.state !== "pending") return
    c.state = "cancelled"
    c.cancelReason = reason
    c.resolvedMs = nowMs
    this.bus.emit("COMMAND_CANCELLED", { command: c, reason })
  }

  cancelAll(reason: string, nowMs: number): void {
    for (const c of this.queue.pending()) this.cancel(c.id, reason, nowMs)
    this.buffer.clear()
  }

  /** `source`: what pressed the column (absent = the one default source of old callers and tests). */
  press(lane: Lane, tMs: number, source = DEFAULT_SOURCE): void {
    this.bus.emit("INPUT_PRESSED", { lane })
    const t = this.latency.apply(tMs)
    this.held[lane].add(source)
    this.lastPress[lane] = t
    this.buffer.push({ lane, tMs: t })
  }

  /**
   * A source let go of a column (pointerup / pointercancel / keyup / button up). `system` = pause,
   * focus loss, touch cancelled by the OS: never penalized, and it lets go of every source of the
   * column. Returns true when the column is up after this (no source holds it any more).
   */
  release(lane: Lane, tMs: number, system = false, source = DEFAULT_SOURCE): boolean {
    const set = this.held[lane]
    if (!set.size) return true
    if (system) set.clear()
    else if (set.has(source)) set.delete(source)
    // an old caller with no source releases the column it pressed with a source (one finger only)
    else if (source === DEFAULT_SOURCE && set.size === 1) set.clear()
    // a release from a source that never pressed this column (pressed before the match, remapped) changes nothing
    else return false
    if (set.size) return false
    this.bus.emit("INPUT_RELEASED", { lane })
    const t = system ? tMs : this.latency.apply(tMs)
    this.lastRelease[lane] = t
    // v0.6.1 (matches): a player's release ends its holds at the next simulation step, with its own
    // timestamp, so the end of a hold and what it does on the pitch never depend on the frame rate
    if (this.deferReleases && !system) this.releases.push({ lane, t })
    else this.endHoldsOn(lane, t, system)
    return true
  }

  /** Matches set this: player releases are applied by update() in time order (frame-rate independent). */
  deferReleases = false
  private releases: { lane: Lane; t: number }[] = []

  private endHoldsOn(lane: Lane, t: number, system: boolean): void {
    // only the holds whose head was pressed before this release
    for (const c of this.queue.items) if (c.holding && c.lane === lane && (c.resolvedMs ?? -Infinity) <= t + 1e-6) this.endHold(c, t, system ? "system" : this.holdResultAt(c, t))
  }

  /** Releases every column without penalty (pause, focus loss, end of match). */
  releaseAll(tMs: number): void {
    for (const l of [0, 1, 2, 3] as Lane[]) this.release(l, tMs, true)
  }

  isDown(lane: Lane): boolean {
    return this.held[lane].size > 0
  }

  /** Sources holding a column now (tests and diagnostics). */
  sourcesOn(lane: Lane): string[] {
    return [...this.held[lane]]
  }

  private holdResultAt(c: RhythmCommand, t: number): HoldResult {
    return t >= c.idealMs + (c.holdMs ?? 0) - HOLD_TAIL_GRACE_MS ? "complete" : "broken"
  }

  private endHold(c: RhythmCommand, t: number, result: HoldResult): void {
    if (!c.holding) return
    c.holding = false
    const kept = result === "broken" ? Math.max(0, Math.min(1, (t - c.idealMs) / Math.max(1, c.holdMs ?? 1))) : 1
    c.holdResult = result
    c.holdKept = kept
    // v0.5: an early release of PASSE / CHUTE / DRIBLE / MARCAÇÃO / DISPUTA only weakens that action
    // (its one consequence); the classic holds (arrancada, pressão) keep breaking the combo
    if (result === "broken" && !c.voided && (c.action === "carry" || c.action === "press")) this.combo.breakCombo()
    this.bus.emit("HOLD_ENDED", { command: c, result, kept })
    this.onHoldEnded(c, result, kept)
  }

  /** Processes buffered presses up to `nowMs`, ends holds and waiting chords, then expires notes nobody pressed. */
  update(nowMs: number): void {
    if (this.releases.length) {
      // the same slack the presses get (chord window): a release that reaches the engine a little after
      // its own time is still applied at the same step; its result always uses its own timestamp
      const at = nowMs - GAME.chordWindowMs
      const due = this.releases.filter((r) => r.t <= at).sort((a, b) => a.t - b.t)
      this.releases = this.releases.filter((r) => r.t > at)
      for (const r of due) this.endHoldsOn(r.lane, r.t, false)
    }
    for (const g of this.buffer.drain(nowMs)) this.handleGroup(g)
    for (const c of this.queue.items) {
      if (!c.holding || nowMs < c.idealMs + (c.holdMs ?? 0)) continue
      const tail = c.idealMs + (c.holdMs ?? 0)
      // a release still waiting for its step that came before the tail decides the hold, not the tail
      const r = this.releases.find((x) => x.lane === c.lane && x.t <= tail && x.t >= (c.resolvedMs ?? -Infinity))
      this.endHold(c, r ? r.t : tail, r ? this.holdResultAt(c, r.t) : "complete")
    }
    const graceMs = GAME.chordWindowMs + 20
    for (const c of this.queue.pending()) {
      const w = windowsFor(this.difficulty, c.windowScale)
      if (c.chordFirst) {
        // only one finger came: the chord is an error at the first finger's timing
        if (nowMs > c.chordFirst.tMs + CHORD_WAIT_MS) this.resolve(c, judge(c.chordFirst.tMs - c.idealMs, w, true) === null ? "fail" : "miss", c.chordFirst.tMs - c.idealMs, nowMs, c.chordFirst.lane)
        continue
      }
      if (nowMs > c.idealMs + w.max + graceMs && this.buffer.earliest > c.idealMs + w.earlyMiss) this.resolve(c, "fail", nowMs - c.idealMs, nowMs)
    }
    this.queue.prune(nowMs)
  }

  /** Nearest pending note within its ERRO window that matches `pred`. */
  private nearest(t: number, pred: (c: RhythmCommand) => boolean): RhythmCommand | undefined {
    let target: RhythmCommand | undefined
    let best = Infinity
    for (const c of this.queue.items) {
      if (c.state !== "pending" || !pred(c)) continue
      const w = windowsFor(this.difficulty, c.windowScale)
      const d = Math.abs(t - c.idealMs)
      if (d <= w.earlyMiss && d < best) {
        best = d
        target = c
      }
    }
    return target
  }

  private handleGroup(g: BufferedGroup): void {
    const first = new Map<Lane, number>()
    for (const p of g.presses) if (!first.has(p.lane)) first.set(p.lane, p.tMs)
    const left = new Set(first.keys())
    // 1) the second finger of a chord that is already waiting
    for (const c of this.queue.items) {
      if (c.state !== "pending" || !c.chordFirst) continue
      const other = lanesOf(c).find((l) => l !== c.chordFirst!.lane)!
      if (left.has(other)) {
        this.resolveChord(c, c.chordFirst.tMs, first.get(other)!)
        left.delete(other)
      }
    }
    // 2) both fingers of a chord inside this group
    if (left.size >= 2) {
      const t = Math.min(...[...left].map((l) => first.get(l)!))
      const c = this.nearest(t, (c) => c.kind === "chord" && !c.chordFirst && lanesOf(c).every((l) => left.has(l)))
      if (c) {
        const [a, b] = lanesOf(c)
        this.resolveChord(c, first.get(a)!, first.get(b)!)
        left.delete(a)
        left.delete(b)
      }
    }
    if (!left.size) return
    // v0.6.1 pairs: two columns of different thumbs pressed together, each with its own note inside
    // its window (TAP + TAP, the tap of a HOLD + TAP right on the head): each note is judged on its own
    if (left.size === 2) {
      const [a, b] = [...left]
      const na = this.nearest(first.get(a)!, (c) => c.kind !== "chord" && c.lane === a)
      const nb = this.nearest(first.get(b)!, (c) => c.kind !== "chord" && c.lane === b)
      const inWindow = (c: RhythmCommand | undefined, t: number) => !!c && Math.abs(t - c.idealMs) <= windowsFor(this.difficulty, c.windowScale).max
      if (na && nb && na !== nb && Math.floor(a / 2) !== Math.floor(b / 2) && inWindow(na, first.get(a)!) && inWindow(nb, first.get(b)!)) {
        for (const [c, l] of [[na, a], [nb, b]] as [RhythmCommand, Lane][]) {
          const t = first.get(l)!
          this.resolve(c, judge(t - c.idealMs, windowsFor(this.difficulty, c.windowScale), true) ?? "miss", t - c.idealMs, t, l)
        }
        return
      }
    }
    if (left.size >= 2) {
      // several buttons mashed together with no chord to match: one ERRO, never rewarded
      const t = Math.min(...[...left].map((l) => first.get(l)!))
      const target = this.nearest(t, () => true)
      if (!target) {
        for (const l of left) this.ghost(l, first.get(l)!)
        return
      }
      const w = windowsFor(this.difficulty, target.windowScale)
      this.resolve(target, judge(t - target.idealMs, w, false) ?? "miss", t - target.idealMs, t, [...left][0])
      return
    }
    const lane = [...left][0]
    const t = first.get(lane)!
    const onLane = this.nearest(t, (c) => lanesOf(c).includes(lane))
    if (onLane) {
      if (onLane.kind === "chord") {
        // immediate feedback already happened (INPUT_PRESSED); the judgement waits for the other finger
        onLane.chordFirst = { lane, tMs: t }
        return
      }
      const w = windowsFor(this.difficulty, onLane.windowScale)
      this.resolve(onLane, judge(t - onLane.idealMs, w, true) ?? "miss", t - onLane.idealMs, t, lane)
      return
    }
    const other = this.nearest(t, () => true)
    if (other) {
      const w = windowsFor(this.difficulty, other.windowScale)
      this.resolve(other, judge(t - other.idealMs, w, false) ?? "miss", t - other.idealMs, t, lane)
      return
    }
    this.ghost(lane, t)
  }

  private resolveChord(c: RhythmCommand, t1: number, t2: number): void {
    const w = windowsFor(this.difficulty, c.windowScale)
    const d1 = t1 - c.idealMs
    const d2 = t2 - c.idealMs
    const worst = Math.abs(d1) > Math.abs(d2) ? d1 : d2
    c.chordFirst = undefined
    this.resolve(c, judge(worst, w, true) ?? "miss", worst, Math.max(t1, t2), c.lane)
  }

  private ghost(lane: Lane, tMs: number): void {
    this.ghostTimes = this.ghostTimes.filter((x) => tMs - x < 1000)
    this.ghostTimes.push(tMs)
    const spam = this.ghostTimes.length > BALANCE.momentum.spamPressesPerSecond
    this.stats.ghost++
    if (spam) this.combo.breakCombo()
    this.bus.emit("GHOST_PRESS", { lane, spam })
  }

  private resolve(c: RhythmCommand, j: Judgement, deltaMs: number, nowMs: number, pressed?: Lane | number): void {
    if (c.state !== "pending") return
    c.state = "judged"
    c.judgement = j
    c.deltaMs = Math.round(deltaMs)
    c.resolvedMs = nowMs
    this.lastDeltaMs = c.deltaMs
    this.stats[j]++
    const milestone = this.combo.apply(j)
    this.stats.maxCombo = this.combo.maxCombo
    this.stats.maxPerfectStreak = this.combo.maxPerfectStreak
    this.bus.emit("COMMAND_EVALUATED", { command: c, judgement: j, deltaMs: c.deltaMs, pressed: pressed as Lane | undefined })
    this.bus.emit("COMBO_UPDATED", { combo: this.combo.combo, perfectStreak: this.combo.perfectStreak, milestone })
    // hold: a good head starts the hold (already set when the game hears the judgement, so the held
    // action knows it is being held); a column already released after the press breaks it at once
    const headOk = c.kind === "hold" && (j === "perfect" || j === "great" || j === "good")
    if (headOk) c.holding = true
    this.onJudged(c, milestone)
    if (headOk) {
      if (c.holding && !this.isDown(c.lane) && this.lastRelease[c.lane] >= this.lastPress[c.lane]) this.endHold(c, this.lastRelease[c.lane], this.holdResultAt(c, this.lastRelease[c.lane]))
    } else if (c.kind === "hold") {
      c.holdResult = "broken"
      c.holdKept = 0
    }
  }
}
