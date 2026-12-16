import Phaser from "phaser"
import { MUSIC } from "../../config/music.config"
import type { SettingsStorage } from "../../storage/SettingsStorage"
import type { AudioClockSync } from "../AudioClockSync"
import type { AudioManager } from "../AudioManager"
import { IDENTITIES } from "./MusicIdentity"
import { MusicTransport } from "./MusicTransport"
import { Synth } from "./Synth"

/** The menu's level against the match music (it sits under the interface sounds). */
const MENU_LEVEL = 0.8

/**
 * v0.6.6: the menu music is the Stadium Groove identity in its own lighter arrangement ("menu"
 * mode of the director), synthesized by the same transport and synth as the matches, at the
 * identity's reference tempo. One instance for the whole game: it keeps playing across the menu
 * screens and stops when a match, a Treino, a duel or the champion screen starts. Without Web Audio
 * the old recorded theme is the fallback.
 */
export class MenuMusic {
  private t: MusicTransport | null = null
  private t0 = 0

  constructor(private readonly settings: SettingsStorage, private readonly audio: AudioManager, private readonly sync: AudioClockSync) {}

  get transport(): MusicTransport | null {
    return this.t
  }

  /** Starts once the browser has unlocked audio (idempotent: called by the menu every half second). */
  ensure(game: Phaser.Game): void {
    const sm = game.sound
    if (!(sm instanceof Phaser.Sound.WebAudioSoundManager)) {
      this.audio.loop("menu_theme", 0.35, "music")
      return
    }
    if (this.t || sm.locked) return
    const st = this.settings.data
    const synth = new Synth(sm.context)
    this.t0 = performance.now()
    const sync = this.sync
    const t = new MusicTransport(synth, {
      matchNow: () => performance.now() - this.t0,
      audioNow: sync.attached ? () => sync.audioAt(performance.now()) : undefined,
      running: () => st.audioOn,
      snapshot: () => ({ level: 1, combo: 0, errorStreak: 0, mode: "menu" }),
      pending: () => [],
      cues: () => false,
      audioOffsetMs: () => 0,
      levels: () => ({ master: st.masterVolume, music: st.musicVolume * MUSIC.bus.music * MENU_LEVEL, crowd: 0 }),
      bpm: () => IDENTITIES.stadium.refBpm,
    })
    t.identity = "stadium"
    t.start()
    this.t = t
  }

  /** Stops the scheduler, silences what was already scheduled and releases the nodes. */
  stop(): void {
    this.t?.dispose()
    this.t = null
    this.audio.stopLoop("menu_theme")
  }
}
