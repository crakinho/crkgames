import type { Lane } from "../types/commands"
import type { InputDevice } from "../storage/SettingsStorage"
import { GamepadAdapter, type PadMap, type PadThresholds } from "./GamepadAdapter"
import { KeyboardInput } from "./KeyboardInput"

/** `source`: what pressed the column (touch:<pointerId>, key:<code>, mouse:<button>, pad:<index>:<button>). */
export type PressHandler = (lane: Lane, realTs: number, device: InputDevice, source?: string) => void
export type ReleaseHandler = (lane: Lane, realTs: number, system: boolean, device: InputDevice, source?: string) => void

export interface InputOptions {
  specialKey?: string
  padMap?: PadMap
  thresholds?: PadThresholds
  onSpecial?: (realTs: number, device: InputDevice) => void
  /** A controller disconnected (the match pauses safely). */
  onPadLost?: () => void
  onDevice?: (device: InputDevice) => void
}

/**
 * Single funnel for player input (touch, keyboard and controller). Presses and releases are
 * forwarded with their native timestamps and the device they came from (latency is calibrated per
 * device); judging happens later in the rhythm engine, so frame rate never affects accuracy.
 */
export class InputManager {
  private keyboard: KeyboardInput
  readonly pad: GamepadAdapter
  private listeners: PressHandler[] = []
  private releaseListeners: ReleaseHandler[] = []
  enabled = true
  usedTouch = false
  device: InputDevice = "touch"

  constructor(onPause: () => void, onOther: (code: string) => void, private readonly opts: InputOptions = {}) {
    this.keyboard = new KeyboardInput((l, ts, src) => this.press(l, ts, "keyboard", src), onPause, onOther, (l, ts, src) => this.release(l, ts, false, "keyboard", src), (ts) => this.special(ts, "keyboard"))
    if (opts.specialKey) this.keyboard.specialKey = opts.specialKey
    this.pad = new GamepadAdapter({
      lanePress: (l, ts, src) => this.press(l, ts, "gamepad", src),
      laneRelease: (l, ts, src, system) => this.release(l, ts, system ?? false, "gamepad", src),
      special: (ts) => this.special(ts, "gamepad"),
      pause: onPause,
      any: () => this.use("gamepad"),
      disconnected: () => opts.onPadLost?.(),
    })
    if (opts.padMap) this.pad.map = { ...opts.padMap, lanes: [...opts.padMap.lanes] as PadMap["lanes"] }
    if (opts.thresholds) this.pad.th = { ...opts.thresholds }
    this.pad.start()
  }

  /** Where a mouse click belongs to the interface rather than to a column (set by the scene). */
  set mouseIgnore(fn: (clientX: number, clientY: number) => boolean) {
    this.keyboard.mouseIgnore = fn
  }

  private use(d: InputDevice): void {
    if (d === this.device) return
    this.device = d
    this.opts.onDevice?.(d)
  }

  onPress(fn: PressHandler): void {
    this.listeners.push(fn)
  }

  onRelease(fn: ReleaseHandler): void {
    this.releaseListeners.push(fn)
  }

  /** `touch` kept for the old call sites (HUD buttons pass true). */
  press(lane: Lane, ts: number, device: InputDevice | boolean = "touch", source?: string): void {
    const d: InputDevice = device === true ? "touch" : device === false ? "keyboard" : device
    if (d === "touch") this.usedTouch = true
    this.use(d)
    if (!this.enabled) return
    for (const l of this.listeners) l(lane, ts, d, source)
  }

  /** `system`: the OS cancelled the touch (never penalized). */
  release(lane: Lane, ts: number, system = false, device: InputDevice = "touch", source?: string): void {
    for (const l of this.releaseListeners) l(lane, ts, system, device, source)
  }

  special(ts: number, device: InputDevice = "touch"): void {
    this.use(device)
    if (!this.enabled) return
    this.opts.onSpecial?.(ts, device)
  }

  dispose(): void {
    this.keyboard.dispose()
    this.pad.dispose()
    this.listeners = []
    this.releaseListeners = []
  }
}
