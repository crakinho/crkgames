import { AUDIO } from "../config/audio.config"
import type { EventBus } from "../core/EventBus"
import type { MatchState } from "../match/MatchState"
import type { GameEvents } from "../types/events"
import { JUDGEMENT_SOUND } from "./SoundRegistry"
import type { AudioManager } from "./AudioManager"
import { MUSIC, STEP_MS } from "../config/music.config"
import { chordAt } from "./music/HarmonicEngine"

/** v0.4.1: back to the v0.3 presence (0.9), a small step down per tier keeps them apart. */
const HIT_VOLUME: Partial<Record<string, number>> = { perfect: 0.9, great: 0.85, good: 0.8 }

/**
 * Match sound director: crowd bed that heats up with momentum and danger, reactions to chances,
 * ball contacts, whistles and judgement feedback.
 */
export class CrowdAudio {
  private unsub: (() => void)[] = []
  private heat = 0
  private readyShown = false
  /** Turn of the chord tone used by the next hit sound (variation, no randomness). */
  private hitTurn = 0

  constructor(private readonly audio: AudioManager, bus: EventBus<GameEvents>) {
    const a = audio
    this.unsub.push(
      bus.on("COMMAND_EVALUATED", ({ judgement, command }) => {
        // v0.4: the hit sounds are keyed to A; they land on a tone of the chord of that bar
        // (root, third or fifth in turn: three subtle variations); errors stay audible but dull.
        const hit = judgement === "perfect" || judgement === "great" || judgement === "good"
        const chord = chordAt(Math.floor(command.idealMs / (STEP_MS * 16)))
        const tones = [0, chord.tones[1] ?? 4, chord.tones[2] ?? 7]
        const semis = hit ? (((chord.root + tones[this.hitTurn++ % 3] - MUSIC.tonic) % 12) + 12) % 12 : (((chord.root - MUSIC.tonic) % 12) + 12) % 12
        const detune = (semis > 6 ? semis - 12 : semis) * 100
        a.play(JUDGEMENT_SOUND[judgement], hit ? HIT_VOLUME[judgement] ?? 0.8 : 0.85, detune)
      }),
      bus.on("COMBO_UPDATED", ({ combo }) => {
        if (combo > 0 && combo % 10 === 0) a.play("combo_up")
      }),
      bus.on("PASS_STARTED", ({ lofted }) => a.play("kick_pass", lofted ? 1 : 0.8, lofted ? -200 : 0)),
      bus.on("BALL_TOUCH", ({ kind }) => {
        if (kind === "control") a.play(Math.random() < 0.5 ? "boot" : "boot_b", 0.7)
      }),
      bus.on("SHOT_EXECUTED", () => a.play("kick_shot")),
      bus.on("TACKLE_ATTEMPT", () => a.play("tackle", 0.8)),
      bus.on("SHOT_RESOLVED", ({ outcome }) => {
        if (outcome === "post") a.play("post")
        if (outcome !== "goal") a.play("crowd_ooh", 0.9)
      }),
      bus.on("SET_PIECE_STARTED", ({ kind }) => {
        if (kind === "kickoff") a.play("whistle_long", 0.8)
        else if (kind === "penalty" || kind === "freeKick") a.play("whistle_long", 0.9)
        else a.play("whistle_short", 0.7)
      }),
      bus.on("GOAL_SCORED", () => {
        a.play("crowd_cheer", 1)
        a.play("goal_jingle", 0.8)
        this.heat = 1
      }),
      bus.on("MATCH_FINISHED", () => a.play("whistle_end", 0.9)),
      // Arcade Rush: a hold kept to the end, the special ready / started / refused
      bus.on("HOLD_ENDED", ({ result }) => {
        if (result === "complete") a.play("hold_done", 0.8)
      }),
      bus.on("SPECIAL_READY", ({ kind }) => {
        if (kind && !this.readyShown) a.play("special_ready", 0.9)
        this.readyShown = !!kind
      }),
      bus.on("SPECIAL_ACTIVATED", () => {
        this.readyShown = false
        a.play("special_go", 1)
        this.heat = Math.max(this.heat, 0.8)
      }),
      bus.on("SPECIAL_REJECTED", () => a.play("special_no", 0.8)),
    )
  }

  update(state: MatchState, dt: number): void {
    const target = Math.min(1, Math.abs(state.momentum - 50) / 50 + (state.ball.flight?.kind === "shot" ? 0.5 : 0))
    this.heat += (target - this.heat) * Math.min(1, dt * 1.5)
    this.audio.loop("crowd_calm", AUDIO.crowd.calmVolume * (1 - this.heat * 0.4), "crowd")
    this.audio.loop("crowd_hot", AUDIO.crowd.hotVolume * Math.max(AUDIO.crowd.minHot, this.heat), "crowd")
  }

  dispose(): void {
    this.unsub.forEach((u) => u())
    this.audio.stopLoop("crowd_calm")
    this.audio.stopLoop("crowd_hot")
  }
}
