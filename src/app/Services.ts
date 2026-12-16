import type Phaser from "phaser"
import type { AudioManager } from "../audio/AudioManager"
import type { SettingsStorage } from "../storage/SettingsStorage"
import type { StatisticsStorage } from "../storage/StatisticsStorage"

/** App-wide services, created once by GameApp and shared through the game registry. */
export interface Services {
  settings: SettingsStorage
  stats: StatisticsStorage
  /** COPA: the cup in progress and the titles per team. */
  cup: import("../cup/CupStorage").CupStorage
  /** 0.10: phrase mastery per difficulty (Treino and the match seal). */
  mastery: import("../rhythm/playbook/Mastery").MasteryStore
  audio: AudioManager
  /** 0.10: the audio clock as the time reference (master time for matches, Treino, calibration). */
  audioSync: import("../audio/AudioClockSync").AudioClockSync
  haptics: import("../haptics/HapticsManager").HapticsManager
  /** v0.6.6: the menu music (Stadium Groove, light arrangement), shared by every menu screen. */
  menuMusic: import("../audio/music/MenuMusic").MenuMusic
  /** Controller in the menus (set by GameApp). */
  menuPad?: import("../input/MenuPad").MenuPad
  debug: boolean
}

export const services = (scene: Phaser.Scene): Services => scene.registry.get("services") as Services
