import type Phaser from "phaser"

/**
 * Controller in the menus: the d-pad (or the left stick) moves, A / Cross confirms, B / Circle goes
 * back, Menu / Options also confirms. They become the same keys the keyboard uses (arrows, Enter,
 * Escape), so every menu that works with the keyboard works with a controller. Off during a match
 * (the match reads the controller itself).
 */
export class MenuPad {
  private timer: number | null = null
  private down = new Map<string, boolean>()
  private repeatAt = new Map<string, number>()
  /** Last frame a controller was used here (for the device shown in the options). */
  lastId = ""
  /** Remapping in progress: buttons are read by the options screen, not turned into keys. */
  suspended = false
  /**
   * The pause menu (and the settings opened from it) is up over the match: the controller drives
   * it too. Menu / Options stays the match's pause button there, so only A confirms.
   */
  overlay = false

  constructor(private readonly game: Phaser.Game) {}

  start(): void {
    if (this.timer !== null || typeof window === "undefined" || !navigator.getGamepads) return
    this.timer = window.setInterval(() => this.poll(), 30)
  }

  private active(): boolean {
    if (this.overlay) return true
    const sm = this.game.scene
    return !(sm.isActive("Match") || sm.isActive("HUD"))
  }

  private send(code: string): void {
    window.dispatchEvent(new KeyboardEvent("keydown", { code, key: code }))
    window.dispatchEvent(new KeyboardEvent("keyup", { code, key: code }))
  }

  poll(now = performance.now()): void {
    const pads = [...navigator.getGamepads()].filter((p): p is Gamepad => !!p && p.connected)
    if (!pads.length) return
    const menus = this.active()
    for (const pad of pads) {
      const ax = pad.axes[0] ?? 0
      const ay = pad.axes[1] ?? 0
      const b = (i: number) => !!pad.buttons[i]?.pressed
      const state: Record<string, boolean> = {
        ArrowUp: b(12) || ay < -0.6,
        ArrowDown: b(13) || ay > 0.6,
        ArrowLeft: b(14) || ax < -0.6,
        ArrowRight: b(15) || ax > 0.6,
        Enter: b(0) || (!this.overlay && b(9)),
        Escape: b(1),
      }
      for (const [code, on] of Object.entries(state)) {
        const key = pad.index + code
        const was = this.down.get(key) ?? false
        this.down.set(key, on)
        if (on) this.lastId = pad.id
        if (!menus || this.suspended) continue
        if (on && !was) {
          this.send(code)
          this.repeatAt.set(key, now + 380)
        } else if (on && code.startsWith("Arrow") && now >= (this.repeatAt.get(key) ?? 1e15)) {
          // held direction repeats, like a keyboard
          this.send(code)
          this.repeatAt.set(key, now + 140)
        }
      }
    }
  }

  dispose(): void {
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null
  }
}
