import { AUDIO } from "../config/audio.config"
import type { EventBus } from "../core/EventBus"
import type { MatchState } from "../match/MatchState"
import type { GameEvents } from "../types/events"
import { JUDGEMENT_SOUND } from "./SoundRegistry"
import type { AudioManager } from "./AudioManager"
import { MUSIC, STEP_MS } from "../config/music.config"
import { chordAt } from "./music/HarmonicEngine"

/**
 * v0.7.0: a correct press no longer plays the v0.4 judgement samples ("hit_perfect/great/good"): the
 * button's sound is its musical answer (the approved sound lab's instruments, MusicTransport). Errors
 * keep a short dull sample, at the lab's level relative to the football effects (no harmony: no reward).
 */
const ERROR_VOLUME = 0.6

/**
 * Match sound director: crowd bed that heats up with momentum and danger, reactions to chances,
 * ball contacts, whistles and judgement feedback.
 */
export class CrowdAudio {
  private unsub: (() => void)[] = []
  private heat = 0
  private readyShown = false

  constructor(private readonly audio: AudioManager, bus: EventBus<GameEvents>) {
    const a = audio
    this.unsub.push(
      bus.on("COMMAND_EVALUATED", ({ judgement, command }) => {
        const hit = judgement === "perfect" || judgement === "great" || judgement === "good"
        if (hit) return
        // errors: brief and dull, on the root of the bar's chord (never a harmony)
        const chord = chordAt(Math.floor(command.idealMs / (STEP_MS * 16)))
        const semis = (((chord.root - MUSIC.tonic) % 12) + 12) % 12
        a.play(JUDGEMENT_SOUND[judgement], ERROR_VOLUME, (semis > 6 ? semis - 12 : semis) * 100)
      }),
      bus.on("COMBO_UPDATED", ({ combo }) => {
        if (combo > 0 && combo % 10 === 0) a.play("combo_up")
      }),
      bus.on("PASS_STARTED", ({ lofted }) => a.play("kick_pass", lofted ? 1 : 0.8, lofted ? -200 : 0)),
      bus.on("BALL_TOUCH", ({ kind }) => {
        // v0.7.0 mix: the touch on the ball was lost (-35 dB short-term RMS, a quiet sample): about -30 dB
        if (kind === "control") a.play(Math.random() < 0.5 ? "boot" : "boot_b", 1.6)
      }),
      // v0.7.0 mix: shot and tackle were the loudest effects (-16.6 / -22.3 dB): a little down
      bus.on("SHOT_EXECUTED", () => a.play("kick_shot", 0.72)),
      bus.on("TACKLE_ATTEMPT", () => a.play("tackle", 0.7)),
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
        a.play("special_go", 0.75)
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
