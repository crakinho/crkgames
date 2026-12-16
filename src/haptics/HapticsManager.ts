import { HAPTICS, type HapticPattern } from "../config/haptics.config"
import type { SettingsStorage } from "../storage/SettingsStorage"
import { webVibration, type VibrationAdapter } from "../platform/Vibration"

interface Actuator {
  playEffect?: (type: string, p: { startDelay?: number; duration: number; strongMagnitude: number; weakMagnitude: number }) => Promise<unknown>
  reset?: () => Promise<unknown>
  pulse?: (value: number, duration: number) => Promise<unknown>
}

/** What can vibrate here (feature detection; nothing is promised). */
export function hapticSupport(pad: Gamepad | null): { phone: boolean; pad: boolean } {
  const nav = typeof navigator !== "undefined" ? navigator : null
  const act = pad ? ((pad as unknown as { vibrationActuator?: Actuator; hapticActuators?: Actuator[] }).vibrationActuator ?? (pad as unknown as { hapticActuators?: Actuator[] }).hapticActuators?.[0]) : null
  return { phone: !!nav && typeof nav.vibrate === "function", pad: !!act }
}

/**
 * Vibration service, independent of the game: the phone motor (navigator.vibrate) or the rumble of
 * the controller in use (Gamepad vibrationActuator, when the browser exposes it). Strength from the
 * settings, a priority so small pulses never cut a goal, a minimum gap, and everything stopped on
 * pause or focus loss. Any missing support or rejected call is silently ignored.
 */
export class HapticsManager {
  private busyUntil = 0
  private busyPriority = -1
  private lastAt = -1e9
  /** Which motor: the controller when it is the device in use, else the phone. */
  target: "phone" | "pad" | "none" = "phone"

  /** Controller in use (set by the match input). */
  getPad: () => Gamepad | null = () => null

  constructor(private readonly settings: SettingsStorage, private readonly motor: VibrationAdapter = webVibration) {}

  private get enabled(): boolean {
    return this.settings.data.vibration
  }

  /** Total length of a pattern (ms). */
  static lengthOf(p: HapticPattern, phone: boolean): number {
    return phone ? p.phone.reduce((a, b) => a + b, 0) : p.pad.reduce((a, b) => a + b.ms + (b.gap ?? 0), 0)
  }

  /** Plays a pattern unless something more important is still playing; returns whether it played. */
  play(p: HapticPattern | undefined, now = performance.now()): boolean {
    if (!p || !this.enabled || this.target === "none") return false
    if (now < this.busyUntil && p.priority < this.busyPriority) return false
    if (now - this.lastAt < HAPTICS.minGapMs && p.priority <= this.busyPriority && p.priority < 3) return false
    const lv = HAPTICS.intensity[this.settings.data.vibrationIntensity] ?? HAPTICS.intensity.normal
    let ok = false
    if (this.target === "pad") ok = this.rumble(p, lv.pad)
    if (!ok && this.target === "phone") ok = this.buzz(p, lv.phone)
    if (ok) {
      this.lastAt = now
      this.busyUntil = now + HapticsManager.lengthOf(p, this.target !== "pad")
      this.busyPriority = p.priority
    }
    return ok
  }

  named(name: string, now?: number): boolean {
    return this.play(HAPTICS.patterns[name], now)
  }

  private buzz(p: HapticPattern, k: number): boolean {
    try {
      if (!this.motor.available) return false
      // only the "on" pulses get the strength; the gaps keep the rhythm
      return this.motor.vibrate(p.phone.map((ms, i) => (i % 2 === 0 ? Math.max(4, Math.round(ms * k)) : ms)))
    } catch {
      return false
    }
  }

  private rumble(p: HapticPattern, k: number): boolean {
    const pad = this.getPad()
    if (!pad) return false
    const raw = pad as unknown as { vibrationActuator?: Actuator; hapticActuators?: Actuator[] }
    const act = raw.vibrationActuator ?? raw.hapticActuators?.[0]
    if (!act) return false
    let delay = 0
    try {
      for (const q of p.pad) {
        if (act.playEffect) act.playEffect("dual-rumble", { startDelay: delay, duration: q.ms, strongMagnitude: Math.min(1, q.strong * k), weakMagnitude: Math.min(1, q.weak * k) })?.catch?.(() => {})
        else if (act.pulse && delay === 0) act.pulse(Math.min(1, Math.max(q.strong, q.weak) * k), q.ms)?.catch?.(() => {})
        delay += q.ms + (q.gap ?? 0)
      }
      return true
    } catch {
      return false
    }
  }

  /** Stops any vibration now (pause, focus lost, option turned off). */
  stop(): void {
    this.busyUntil = 0
    this.busyPriority = -1
    this.motor.stop()
    try {
      const raw = this.getPad() as unknown as { vibrationActuator?: Actuator } | null
      raw?.vibrationActuator?.reset?.()?.catch?.(() => {})
    } catch {
      /* ignore */
    }
  }
}
