import type { SoundKey } from "../config/audio.config"
import type { EventBus } from "../core/EventBus"
import type { GameEvents, ShotOutcome } from "../types/events"
import type { SetPieceKind } from "../types/match"
import type { AudioManager } from "./AudioManager"

const SET_PIECE: Partial<Record<SetPieceKind, SoundKey>> = {
  goalKick: "vox_goalkick",
  corner: "vox_corner",
  throwIn: "vox_throwin",
  freeKick: "vox_freekick",
  penalty: "vox_penalty",
}

const SHOT: Partial<Record<ShotOutcome, SoundKey>> = {
  catch: "vox_save",
  parry: "vox_save",
  post: "vox_post",
  wide: "vox_wide",
}

/** Minimum gap before the same line is called again (throw-ins happen a lot). */
const REPEAT_MS: Partial<Record<SoundKey, number>> = { vox_throwin: 25000, vox_goalkick: 12000, vox_wide: 10000, vox_save: 8000 }

/**
 * Match announcer, 90s console style: short calls on the big moments only (goal, set pieces,
 * saves, the post, kick-off, final whistle). One voice at a time; the goal call cuts anything else.
 */
export class Announcer {
  private unsub: (() => void)[] = []
  private last = new Map<SoundKey, number>()
  private kicked = false
  private disposed = false

  constructor(private readonly audio: AudioManager, bus: EventBus<GameEvents>, private readonly now: () => number = () => performance.now()) {
    this.unsub.push(
      bus.on("SET_PIECE_STARTED", ({ kind }) => {
        if (kind === "kickoff") {
          if (!this.kicked) this.say("vox_kickoff", 0.9)
          this.kicked = true
          return
        }
        const k = SET_PIECE[kind]
        if (k) this.say(k, 0.7)
      }),
      bus.on("SHOT_RESOLVED", ({ outcome }) => {
        const k = SHOT[outcome]
        if (k) this.say(k, 0.35)
      }),
      bus.on("GOAL_SCORED", () => this.say("vox_goal", 0.05, true)),
      bus.on("MATCH_FINISHED", () => this.say("vox_end", 0.6, true)),
    )
  }

  /** Lines are delayed a little so they land after the whistle/kick, like a real call. */
  private say(key: SoundKey, delayS: number, force = false): void {
    const t = this.now()
    const gap = REPEAT_MS[key] ?? 0
    if (gap && t - (this.last.get(key) ?? -Infinity) < gap) return
    this.last.set(key, t)
    setTimeout(() => {
      if (!this.disposed) this.audio.voice(key, force)
    }, delayS * 1000)
  }

  dispose(): void {
    this.unsub.forEach((u) => u())
    this.unsub = []
    this.disposed = true
  }
}
