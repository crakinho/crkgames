import { BEAT_MS } from "../config/music.config"
import { HAPTICS } from "../config/haptics.config"
import type { EventBus } from "../core/EventBus"
import type { RhythmEngine } from "../rhythm/RhythmEngine"
import type { GameEvents } from "../types/events"
import { milestoneFor } from "../ui/components/ComboCounter"
import type { HapticsManager } from "./HapticsManager"

/**
 * Match vibration: what each event feels like (HAPTICS patterns). Results of notes, holds that tick
 * with the beat while kept down, chords, combo milestones, the special getting ready and each
 * special's signature, the post, saves and goals. Nothing vibrates continuously.
 */
export class MatchHaptics {
  private unsub: (() => void)[] = []
  private lastBeat = -1
  private readyShown = false

  constructor(private readonly h: HapticsManager, bus: EventBus<GameEvents>, private readonly rhythm: RhythmEngine) {
    this.unsub.push(
      bus.on("COMMAND_EVALUATED", ({ judgement, command }) => {
        const ok = judgement === "perfect" || judgement === "great" || judgement === "good"
        if (!ok) h.named("miss")
        else if (command.kind === "chord") h.named("chord")
        else if (command.kind === "hold") h.named("holdStart")
        else h.named(judgement === "perfect" ? "perfect" : "good")
      }),
      bus.on("HOLD_ENDED", ({ result }) => {
        if (result === "complete") h.named("holdDone")
        else if (result === "broken") h.named("holdBroken")
      }),
      bus.on("COMBO_UPDATED", ({ combo }) => {
        if (milestoneFor(combo)) h.named("combo")
      }),
      bus.on("SPECIAL_READY", ({ kind }) => {
        if (kind && !this.readyShown) h.named("specialReady")
        this.readyShown = !!kind
      }),
      bus.on("SPECIAL_ACTIVATED", ({ kind }) => {
        this.readyShown = false
        h.play(HAPTICS.special[kind])
      }),
      bus.on("SHOT_RESOLVED", ({ outcome }) => {
        if (outcome === "post") h.named("post")
      }),
      bus.on("CRITICAL_SAVE", ({ stage }) => {
        if (stage === "start") h.named("critical")
      }),
      bus.on("GOAL_SCORED", ({ side }) => h.named(side === 0 ? "goalFor" : "goalAgainst")),
      bus.on("MATCH_PAUSED", ({ paused }) => {
        if (paused) h.stop()
      }),
    )
  }

  /** Holds kept down: one small pulse on every beat. */
  update(matchMs: number): void {
    const b = Math.floor(matchMs / BEAT_MS)
    if (b === this.lastBeat) return
    this.lastBeat = b
    if (this.rhythm.queue.items.some((c) => c.kind === "hold" && c.holding)) this.h.named("holdTick")
  }

  dispose(): void {
    this.unsub.forEach((u) => u())
    this.h.stop()
  }
}
