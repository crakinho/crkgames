import { webVibration } from "../platform/Vibration"
import Phaser from "phaser"
import { AUDIO, type SoundKey } from "../config/audio.config"
import type { SettingsStorage } from "../storage/SettingsStorage"

type Playable = Phaser.Sound.WebAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.NoAudioSound

/**
 * Single entry point for sound. Respects mobile autoplay rules: Phaser unlocks the context on the
 * first touch/click, and loops only start once that happened.
 */
export class AudioManager {
  private loops = new Map<string, Playable>()
  private game: Phaser.Game | null = null
  private speaking: Playable | null = null
  /** v0.6: last start of each effect, and effects left out as duplicates (diagnostics). */
  private lastAt = new Map<string, number>()
  deduped = 0

  constructor(private readonly settings: SettingsStorage) {}

  attach(game: Phaser.Game): void {
    this.game = game
  }

  private get sound(): Phaser.Sound.BaseSoundManager | null {
    return this.game?.sound ?? null
  }

  get enabled(): boolean {
    return this.settings.data.audioOn
  }

  /**
   * Plays a sound at a precise performance-time instant on the audio clock (calibration clicks,
   * count-ins). `audioAt` converts performance ms to AudioContext seconds (AudioClockSync); without
   * it, or too late to schedule, the sound plays now. Returns whether it was scheduled ahead.
   */
  playAt(key: SoundKey, atPerfMs: number, audioAt: ((perfMs: number) => number) | null, volume = 1): boolean {
    const s = this.sound
    if (!s || !this.enabled || s.locked) return false
    if (!this.game!.cache.audio.exists(key)) return false
    const ctx = s instanceof Phaser.Sound.WebAudioSoundManager ? s.context : null
    const at = audioAt ? audioAt(atPerfMs) : NaN
    const delay = ctx && Number.isFinite(at) ? at - ctx.currentTime : 0
    s.play(key, { volume: volume * this.settings.data.sfxVolume * this.settings.data.masterVolume * AUDIO.sfx.volume, delay: Math.max(0, delay) })
    return delay > 0
  }

  play(key: SoundKey, volume = 1, detune = 0): void {
    const s = this.sound
    if (!s || !this.enabled || s.locked) return
    if (!this.game!.cache.audio.exists(key)) return
    // v0.6: the same effect twice within a few milliseconds (both fingers of a chord, two events of
    // one contact) is one sound: started twice it only doubles the level of the same wave
    const now = performance.now()
    if (now - (this.lastAt.get(key) ?? -1e9) < AUDIO.sfx.dedupMs) {
      this.deduped++
      return
    }
    this.lastAt.set(key, now)
    s.play(key, { volume: volume * this.settings.data.sfxVolume * this.settings.data.masterVolume * AUDIO.sfx.volume, detune })
  }

  /**
   * Announcer channel: one line at a time. A new line cuts the one playing only when `force` is set
   * (the goal call); otherwise it is dropped while the voice is busy. Returns whether it played.
   */
  voice(key: SoundKey, force = false, volume = 1): boolean {
    const s = this.sound
    if (!s || !this.enabled || !this.settings.data.announcer || s.locked) return false
    if (!this.game!.cache.audio.exists(key)) return false
    if (this.speaking?.isPlaying) {
      if (!force) return false
      this.speaking.stop()
    }
    this.speaking?.destroy()
    const snd = s.add(key) as Playable
    this.speaking = snd
    snd.play({ volume: volume * this.settings.data.sfxVolume * this.settings.data.masterVolume * AUDIO.voice.volume })
    snd.once("complete", () => {
      if (this.speaking === snd) this.speaking = null
      snd.destroy()
    })
    return true
  }

  loop(key: SoundKey, volume: number, kind: "crowd" | "music"): void {
    const s = this.sound
    if (!s || !this.game!.cache.audio.exists(key)) return
    let snd = this.loops.get(key)
    if (!snd) {
      snd = s.add(key, { loop: true, volume: 0 }) as Playable
      this.loops.set(key, snd)
    }
    const base = kind === "crowd" ? this.settings.data.crowdVolume : this.settings.data.musicVolume
    const v = this.enabled ? volume * base * this.settings.data.masterVolume : 0
    if (!snd.isPlaying && !s.locked) snd.play()
    ;(snd as Phaser.Sound.WebAudioSound).setVolume?.(v)
  }

  stopLoop(key: SoundKey): void {
    const snd = this.loops.get(key)
    if (snd) {
      snd.stop()
      snd.destroy()
      this.loops.delete(key)
    }
  }

  stopAll(): void {
    this.speaking?.stop()
    for (const k of [...this.loops.keys()]) this.stopLoop(k as SoundKey)
  }

  vibrate(ms: number | number[]): void {
    if (!this.settings.data.vibration) return
    webVibration.vibrate(ms)
  }
}
