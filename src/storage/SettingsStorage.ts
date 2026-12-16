import { webStore, type KeyValueStore } from "../platform/Storage"
export type Variant = "reverse" | "groove" | "classic"
export type Quality = "auto" | "alta" | "leve"
export type VibrationLevel = "leve" | "normal" | "forte"
export type InputDevice = "touch" | "keyboard" | "gamepad"
import type { DifficultyId } from "../config/difficulty.config"
import { GAME } from "../config/game.config"
import { IDENTITY_IDS, type IdentityId } from "../audio/music/MusicIdentity"

export interface Settings {
  sfxVolume: number
  crowdVolume: number
  musicVolume: number
  vibration: boolean
  latencyMs: number
  audioOn: boolean
  team: string
  opponent: string
  difficulty: DifficultyId
  duration: number
  tutorialSeen: boolean
  reducedMotion: boolean
  /** Overall volume (music, effects and crowd scale with it). */
  masterVolume: number
  /** Measured audio delay beyond input latency (Bluetooth, TVs), ms. */
  audioOffsetMs: number
  /** Short sound "question" one beat before each note. */
  audioCues: boolean
  /** Match announcer voice (goal, set pieces, saves). */
  announcer: boolean
  /** v0.6.6: musical identity of the matches (chosen before the match, never changed during it). */
  musicIdentity: IdentityId
  /** Match variant: Reverse Highway (0.5, default), Tactical Groove (0.4) or the classic 0.3 simulation. */
  variant: Variant
  /** Version that last chose the default variant (0.5 promoted the Reverse Highway once for everyone). */
  variantSince?: string
  /** Rendering quality: ALTA = 2× detail, LEVE = 1×, AUTO = 2× unless the frame rate stays low. */
  quality: Quality
  /** AUTO measured a low frame rate on this device and switched to 1×. */
  autoLite?: boolean
  /** Vibration strength (phone: pulse length; controller: rumble magnitude). */
  vibrationIntensity: VibrationLevel
  /** Keyboard key (KeyboardEvent.code) for the special. */
  specialKey: string
  /** Controller buttons: four columns, special, pause (standard mapping by default). */
  padMap: { lanes: [number, number, number, number]; special: number; pause: number }
  /** Controller icons on the buttons: detected, or chosen when detection is wrong. */
  padIcons: "auto" | "xbox" | "playstation"
  /** Analog trigger thresholds (press / release, with hysteresis). */
  triggerPress: number
  triggerRelease: number
  /** Measured input delay per device (ms); `latencyMs` is the touch one and stays in sync with it. */
  latencyByDevice: Record<InputDevice, number>
  /** Settings format (migrations). */
  settingsVersion?: number
}

const KEY = "perfect90.settings.v1"
const DEFAULTS: Settings = {
  sfxVolume: 0.8,
  crowdVolume: 0.6,
  musicVolume: 0.5,
  vibration: true,
  latencyMs: 0,
  audioOn: true,
  team: "bra",
  opponent: "arg",
  difficulty: "normal",
  duration: GAME.defaultDuration,
  tutorialSeen: false,
  reducedMotion: false,
  masterVolume: 0.9,
  audioOffsetMs: 0,
  audioCues: true,
  announcer: true,
  musicIdentity: "stadium",
  variant: "reverse",
  variantSince: "0.5",
  quality: "auto",
  vibrationIntensity: "normal",
  specialKey: "Space",
  padMap: { lanes: [6, 4, 5, 7], special: 3, pause: 9 },
  padIcons: "auto",
  triggerPress: 0.55,
  triggerRelease: 0.35,
  latencyByDevice: { touch: 0, keyboard: 0, gamepad: 0 },
  settingsVersion: 2,
}

/** Options that "restore defaults" resets; progress and choices of the match screen are kept. */
const OPTION_KEYS: (keyof Settings)[] = [
  "sfxVolume", "crowdVolume", "musicVolume", "masterVolume", "vibration", "vibrationIntensity", "latencyMs", "latencyByDevice", "audioOffsetMs",
  "audioCues", "announcer", "reducedMotion", "quality", "autoLite", "specialKey", "padMap", "padIcons", "triggerPress", "triggerRelease",
]

/** Reads saved settings of any older format into the current one (pure: unit tested). */
export function migrateSettings(saved: Partial<Settings> | null): Settings {
  const d: Settings = JSON.parse(JSON.stringify(DEFAULTS))
  if (!saved || typeof saved !== "object") return d
  const out: Settings = { ...d, ...saved }
  // 0.5 promotes the Reverse Highway once; a later choice in Settings is kept
  if (saved.variantSince !== "0.5") Object.assign(out, { variant: "reverse", variantSince: "0.5" })
  // 0.8: per-device latency starts from the single value measured before
  if (!saved.latencyByDevice || typeof saved.latencyByDevice !== "object") {
    const l = typeof saved.latencyMs === "number" ? saved.latencyMs : 0
    out.latencyByDevice = { touch: l, keyboard: l, gamepad: l }
  } else out.latencyByDevice = { ...d.latencyByDevice, ...saved.latencyByDevice }
  // broken values never reach the game
  if (!out.padMap || !Array.isArray(out.padMap.lanes) || out.padMap.lanes.length !== 4) out.padMap = { ...d.padMap, lanes: [...d.padMap.lanes] as Settings["padMap"]["lanes"] }
  if (!["leve", "normal", "forte"].includes(out.vibrationIntensity)) out.vibrationIntensity = "normal"
  if (!(IDENTITY_IDS as readonly string[]).includes(out.musicIdentity)) out.musicIdentity = "stadium"
  if (!(out.triggerPress > 0.1 && out.triggerPress < 0.95)) out.triggerPress = d.triggerPress
  if (!(out.triggerRelease > 0.05 && out.triggerRelease < out.triggerPress)) out.triggerRelease = Math.min(d.triggerRelease, out.triggerPress - 0.1)
  out.settingsVersion = 2
  return out
}

/** Local persistence with safe fallbacks (private mode, blocked storage). */
export class SettingsStorage {
  data: Settings

  constructor(private readonly store: KeyValueStore = webStore) {
    this.data = migrateSettings(null)
    try {
      const raw = store.get(KEY)
      if (raw) this.data = migrateSettings(JSON.parse(raw) as Partial<Settings>)
    } catch {
      /* storage unavailable or corrupted: keep defaults */
    }
  }

  /** Back to the default options (team, opponent, difficulty, duration and the tutorial flag are kept). */
  restoreDefaults(): void {
    const d = migrateSettings(null) as unknown as Record<string, unknown>
    const data = this.data as unknown as Record<string, unknown>
    for (const k of OPTION_KEYS) data[k] = JSON.parse(JSON.stringify(d[k] ?? null)) ?? undefined
    this.save()
  }

  /** Latency of a device; setting the touch one keeps the legacy `latencyMs` in sync. */
  latencyFor(dev: InputDevice): number {
    return this.data.latencyByDevice?.[dev] ?? this.data.latencyMs
  }

  setLatency(dev: InputDevice, ms: number): void {
    this.data.latencyByDevice = { ...this.data.latencyByDevice, [dev]: ms }
    if (dev === "touch") this.data.latencyMs = ms
    this.save()
  }

  save(): void {
    this.store.set(KEY, JSON.stringify(this.data))
  }

  set<K extends keyof Settings>(k: K, v: Settings[K]): void {
    this.data[k] = v
    this.save()
  }
}
