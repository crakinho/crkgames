import { AudioManager } from "../audio/AudioManager"
import { HapticsManager } from "../haptics/HapticsManager"
import { SettingsStorage } from "../storage/SettingsStorage"
import { StatisticsStorage } from "../storage/StatisticsStorage"
import type { Services } from "./Services"
import { MasteryStore } from "../rhythm/playbook/Mastery"
import { AudioClockSync } from "../audio/AudioClockSync"
import { CupStorage } from "../cup/CupStorage"
import { MenuMusic } from "../audio/music/MenuMusic"

/** Creates the shared services. Debug mode: ?debug=1 in the URL (never on by default). */
export function createServices(): Services {
  const settings = new SettingsStorage()
  const params = new URLSearchParams(location.search)
  const audio = new AudioManager(settings)
  const audioSync = new AudioClockSync()
  return {
    settings,
    stats: new StatisticsStorage(),
    cup: new CupStorage(),
    mastery: new MasteryStore(),
    audio,
    audioSync,
    menuMusic: new MenuMusic(settings, audio, audioSync),
    haptics: new HapticsManager(settings),
    debug: params.get("debug") === "1",
  }
}
