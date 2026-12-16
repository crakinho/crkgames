import { handledKeys } from "../ui/handledKeys"
import type { Lane } from "../types/commands"

const KEYS: Record<string, Lane> = { KeyA: 0, KeyS: 1 }
/** 0.11: on a computer the third and fourth columns are the mouse buttons (left, right). */
const MOUSE: Record<number, Lane> = { 0: 2, 2: 3 }
/** Bit of each of those buttons in PointerEvent.buttons (left 1, right 2). */
const MOUSE_BIT: Record<number, number> = { 0: 1, 2: 2 }
const MOUSE_EVENTS = ["pointerdown", "pointermove", "pointerup", "pointercancel"] as const

/**
 * Computer: A and S are the first two columns, the left and right mouse buttons the last two
 * (releases end holds); the special has its own key (Space by default, configurable). Mouse clicks
 * count only on the game canvas and not on the pause or special buttons (`mouseIgnore`). Uses
 * native timestamps.
 */
export class KeyboardInput {
  /** True where a mouse click belongs to the interface (pause, special), not to a column. */
  mouseIgnore: (clientX: number, clientY: number) => boolean = () => false
  private mouseDown = new Set<number>()

  private onCanvas = (e: MouseEvent) => e.target instanceof HTMLCanvasElement

  /**
   * The browser sends pointerdown only for the first button down and pointerup only for the last
   * one up: a second button pressed or released while the other is held arrives as a pointermove
   * with a new `buttons` mask. So every mouse pointer event is read as the mask of buttons held now,
   * and each change is a press or a release of its column.
   */
  private mouseHandler = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return
    // the mask of buttons held now. pointerdown/pointerup also name the button that changed: with it
    // the reading stays right where the mask is missing (synthetic events, older engines), and a
    // pointerup releases only its own button
    const changed = MOUSE_BIT[e.button] ?? 0
    let held = 0
    for (const b of this.mouseDown) held |= MOUSE_BIT[b]
    let mask = e.buttons
    if (e.type === "pointerdown") mask = e.buttons | held | changed
    else if (e.type === "pointerup") mask = (e.buttons | held) & ~changed
    else if (e.type === "pointercancel") mask = 0
    for (const key of Object.keys(MOUSE)) {
      const button = Number(key)
      const down = (mask & MOUSE_BIT[button]) !== 0
      const had = this.mouseDown.has(button)
      if (down && !had) {
        // a new press counts only on the game, away from the interface buttons
        if (!this.onCanvas(e) || this.mouseIgnore(e.clientX, e.clientY)) continue
        if (e.type === "pointerdown") e.preventDefault()
        this.mouseDown.add(button)
        this.onPress(MOUSE[button], e.timeStamp, "mouse:" + button)
      } else if (!down && had) {
        this.mouseDown.delete(button)
        this.onRelease(MOUSE[button], e.timeStamp, "mouse:" + button)
      }
    }
  }

  /** The right button is a column, not the browser menu (on the game only). */
  private menuHandler = (e: MouseEvent) => {
    if (this.onCanvas(e)) e.preventDefault()
  }
  /** KeyboardEvent.code of the special. */
  specialKey = "Space"

  private handler = (e: KeyboardEvent) => {
    if (e.repeat) return
    const lane = KEYS[e.code]
    if (lane !== undefined) {
      e.preventDefault()
      this.onPress(lane, e.timeStamp, "key:" + e.code)
      return
    }
    if (e.code === this.specialKey) {
      e.preventDefault()
      this.onSpecial(e.timeStamp)
      return
    }
    // a menu over the paused match (pause menu, its confirmation, the settings) already used this key
    if (handledKeys.has(e)) return
    if (e.code === "Escape" || e.code === "KeyP") this.onPause()
    else this.onOther(e.code)
  }

  private upHandler = (e: KeyboardEvent) => {
    const lane = KEYS[e.code]
    if (lane === undefined) return
    e.preventDefault()
    this.onRelease(lane, e.timeStamp, "key:" + e.code)
  }

  constructor(
    private readonly onPress: (lane: Lane, ts: number, source?: string) => void,
    private readonly onPause: () => void,
    private readonly onOther: (code: string) => void = () => {},
    private readonly onRelease: (lane: Lane, ts: number, source?: string) => void = () => {},
    private readonly onSpecial: (ts: number) => void = () => {},
  ) {
    window.addEventListener("keydown", this.handler)
    window.addEventListener("keyup", this.upHandler)
    for (const type of MOUSE_EVENTS) window.addEventListener(type, this.mouseHandler)
    window.addEventListener("contextmenu", this.menuHandler)
    window.addEventListener("blur", this.blurHandler)
  }

  /** Focus lost: the held buttons are released by the system path (InputManager); forget them here. */
  private blurHandler = () => this.mouseDown.clear()

  dispose(): void {
    window.removeEventListener("keydown", this.handler)
    window.removeEventListener("keyup", this.upHandler)
    for (const type of MOUSE_EVENTS) window.removeEventListener(type, this.mouseHandler)
    window.removeEventListener("contextmenu", this.menuHandler)
    window.removeEventListener("blur", this.blurHandler)
  }
}
