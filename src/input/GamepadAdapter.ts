import type { Lane } from "../types/commands"

/**
 * Gamepad layer (Gamepad API). Polled on a short timer, it turns button and trigger states into
 * press/release events with timestamps on the performance.now() clock, like touch and keyboard.
 *
 * Default (standard mapping): the four shoulder buttons are the four columns, so four fingers
 * work independently — LT / L2 = column 1, LB / L1 = 2, RB / R1 = 3, RT / R2 = 4; Y / Triangle =
 * special; Menu / Options = pause. Analog triggers use hysteresis (press at 0.55, release at
 * 0.35 by default) so a half-pressed trigger never flickers. Sticks are never used.
 */
export interface PadMap {
  /** Button index for each column. */
  lanes: [number, number, number, number]
  special: number
  pause: number
}

export const STANDARD_MAP: PadMap = { lanes: [6, 4, 5, 7], special: 3, pause: 9 }

export type PadFamily = "xbox" | "playstation"

export const PAD_LABELS: Record<PadFamily, { lanes: [string, string, string, string]; special: string; pause: string; confirm: string; back: string }> = {
  xbox: { lanes: ["LT", "LB", "RB", "RT"], special: "Y", pause: "MENU", confirm: "A", back: "B" },
  playstation: { lanes: ["L2", "L1", "R1", "R2"], special: "△", pause: "OPTIONS", confirm: "✕", back: "○" },
}

/** Guess the family from the id the browser reports (not always reliable: the user can pick it). */
export function familyOf(id: string): PadFamily {
  // Sony pads often report only "Wireless Controller" plus the vendor 054c
  if (/054c|playstation|dualsense|dualshock/i.test(id)) return "playstation"
  return /wireless controller/i.test(id) && !/xbox|045e/i.test(id) ? "playstation" : "xbox"
}

export interface PadThresholds {
  press: number
  release: number
}

/** Pressed state of one button with hysteresis (pure: unit tested). */
export function nextPressed(was: boolean, value: number, digital: boolean, th: PadThresholds): boolean {
  if (digital && value >= 0.99) return true
  return was ? value > th.release : value >= th.press
}

export interface PadCallbacks {
  /** `source` = pad:<index>:<button> (v0.6.1: each button is its own source of the column). */
  lanePress: (lane: Lane, ts: number, source: string) => void
  /** `system`: the pad went away (never penalized). */
  laneRelease: (lane: Lane, ts: number, source: string, system?: boolean) => void
  special: (ts: number) => void
  pause: () => void
  /** Any button, for remapping (index) and the active-device display. */
  any?: (index: number, pad: Gamepad) => void
  connected?: (pad: Gamepad) => void
  disconnected?: (pad: Gamepad) => void
}

type GetPads = () => (Gamepad | null)[]

export class GamepadAdapter {
  map: PadMap = { ...STANDARD_MAP, lanes: [...STANDARD_MAP.lanes] as PadMap["lanes"] }
  th: PadThresholds = { press: 0.55, release: 0.35 }
  /** Only events, no lanes (menus, remapping). */
  lanesOn = true
  private down = new Map<string, boolean>()
  /** v0.6.1: the column each held button pressed, so its release goes to that column even after a remap. */
  private pressedLane = new Map<string, Lane>()
  private timer: number | null = null
  private activeIndex = -1
  activeId = ""

  constructor(private readonly cb: PadCallbacks, private readonly getPads: GetPads = () => (typeof navigator !== "undefined" && navigator.getGamepads ? [...navigator.getGamepads()] : [])) {
    if (typeof window !== "undefined") {
      window.addEventListener("gamepadconnected", this.onConnect)
      window.addEventListener("gamepaddisconnected", this.onDisconnect)
    }
  }

  private onConnect = (e: Event) => {
    const pad = (e as GamepadEvent).gamepad
    this.idleUntil = 0
    this.cb.connected?.(pad)
  }

  private onDisconnect = (e: Event) => {
    const pad = (e as GamepadEvent).gamepad
    // anything held on that pad is released (as a system release: never penalized)
    for (const key of [...this.down.keys()]) {
      if (!key.startsWith(pad.index + ":")) continue
      const lane = this.pressedLane.get(key)
      if (this.down.get(key) && lane !== undefined) this.cb.laneRelease(lane, performance.now(), "pad:" + key, true)
      this.pressedLane.delete(key)
      this.down.delete(key)
    }
    if (pad.index === this.activeIndex) {
      this.activeIndex = -1
      this.activeId = ""
    }
    this.cb.disconnected?.(pad)
  }

  /** Starts polling (every 4 ms: the browser updates pads at its own rate, this keeps the delay low). */
  start(): void {
    if (this.timer !== null || typeof window === "undefined") return
    this.timer = window.setInterval(() => this.poll(), 4)
  }

  stop(): void {
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null
  }

  get connected(): boolean {
    return this.getPads().some((p) => !!p && p.connected)
  }

  /** No pad seen: look again only after this (polling every 4 ms costs nothing then). */
  private idleUntil = 0

  /** One read of every pad; edges become events. Exposed for tests. */
  poll(now = performance.now()): void {
    if (now < this.idleUntil) return
    const pads = this.getPads()
    if (!pads.some((p) => p && p.connected)) {
      this.idleUntil = now + 400
      return
    }
    for (const pad of pads) {
      if (!pad || !pad.connected) continue
      // the pad's own timestamp when it is on our clock and recent, else now
      const ts = pad.timestamp && pad.timestamp <= now + 2 && pad.timestamp > now - 100 ? pad.timestamp : now
      pad.buttons.forEach((b, i) => {
        const key = pad.index + ":" + i
        const was = this.down.get(key) ?? false
        const analog = i === 6 || i === 7 || (b.value > 0 && b.value < 1)
        const is = analog ? nextPressed(was, b.value, false, this.th) : b.pressed || b.value >= this.th.press
        if (is === was) return
        this.down.set(key, is)
        if (is) {
          this.activeIndex = pad.index
          this.activeId = pad.id
          this.cb.any?.(i, pad)
        }
        // a release goes to the column the button pressed (a remap while held never leaves a column stuck)
        const held = this.pressedLane.get(key)
        if (!is && held !== undefined) {
          this.pressedLane.delete(key)
          this.cb.laneRelease(held, ts, "pad:" + key)
          return
        }
        const lane = this.map.lanes.indexOf(i)
        if (lane >= 0 && this.lanesOn) {
          if (is) {
            this.pressedLane.set(key, lane as Lane)
            this.cb.lanePress(lane as Lane, ts, "pad:" + key)
          }
          return
        }
        if (!is) return
        if (i === this.map.special) this.cb.special(ts)
        else if (i === this.map.pause) this.cb.pause()
      })
    }
  }

  /** Pad used last (for vibration and icons). */
  activePad(): Gamepad | null {
    if (this.activeIndex < 0) return null
    return this.getPads().find((p) => p && p.index === this.activeIndex) ?? null
  }

  dispose(): void {
    this.stop()
    if (typeof window !== "undefined") {
      window.removeEventListener("gamepadconnected", this.onConnect)
      window.removeEventListener("gamepaddisconnected", this.onDisconnect)
    }
  }
}
