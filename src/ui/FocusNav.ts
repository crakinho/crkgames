import Phaser from "phaser"
import { PixelButton } from "./components/PixelButton"
import { Chooser } from "./components/Chooser"

type Item = PixelButton | Chooser<unknown>

export { handledKeys } from "./handledKeys"
import { handledKeys } from "./handledKeys"

const centerOf = (o: Item): { x: number; y: number } => {
  const m = o.getWorldTransformMatrix()
  if (o instanceof Chooser) return { x: m.tx + o.spanWidth / 2, y: m.ty + o.height / 2 }
  return { x: m.tx, y: m.ty }
}

/**
 * Keyboard and controller navigation for any menu, without wiring each scene: the focusable items
 * (pixel buttons and choosers) are found on screen and the arrows move to the closest one in that
 * direction. Left/right change a chooser; Enter/Space press the button; Escape goes back. Touch
 * keeps working as before (the focus outline only shows once a key or the controller is used).
 */
export class FocusNav {
  private focus: Item | null = null
  private shown = false

  constructor(private readonly scene: Phaser.Scene, private readonly onBack?: () => void) {
    const kb = scene.input.keyboard
    if (!kb) return
    const handler = (e: KeyboardEvent) => {
      if (handledKeys.has(e)) return
      handledKeys.add(e)
      this.key(e.code)
    }
    kb.on("keydown", handler)
    scene.events.once("shutdown", () => kb.off("keydown", handler))
  }

  private items(): Item[] {
    const out: Item[] = []
    const walk = (list: Phaser.GameObjects.GameObject[]) => {
      for (const o of list) {
        if (o instanceof PixelButton || o instanceof Chooser) {
          if ((o as Phaser.GameObjects.Container).visible && o.active && (o.parentContainer?.visible ?? true)) out.push(o as Item)
        } else if (o instanceof Phaser.GameObjects.Container && o.visible) walk(o.list)
      }
    }
    walk(this.scene.children.list)
    return out
  }

  private set(o: Item | null): void {
    if (this.focus && this.focus !== o) this.focus.setFocus(false)
    this.focus = o
    o?.setFocus(true)
  }

  private move(dx: number, dy: number): void {
    const all = this.items()
    if (!all.length) return
    if (!this.focus || !all.includes(this.focus)) {
      // first key: the lowest-right primary button (INICIAR, CONTINUAR...) or the first item
      this.set(all.find((o) => o instanceof PixelButton && o.primary) ?? all[0])
      return
    }
    const a = centerOf(this.focus)
    let best: Item | null = null
    let bs = 1e9
    for (const o of all) {
      if (o === this.focus) continue
      const b = centerOf(o)
      const vx = b.x - a.x
      const vy = b.y - a.y
      const along = dx ? vx * dx : vy * dy
      if (along <= 2) continue
      const across = dx ? Math.abs(vy) : Math.abs(vx)
      const score = along + across * 2.5
      if (score < bs) {
        bs = score
        best = o
      }
    }
    if (best) this.set(best)
  }

  private key(code: string): void {
    const f = this.focus && this.items().includes(this.focus) ? this.focus : null
    if (code === "Escape" || code === "Backspace") {
      this.onBack?.()
      return
    }
    if (!this.shown || !f) {
      this.shown = true
      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "NumpadEnter"].includes(code)) return
      this.move(0, 1)
      // Enter before any focus: the main action of the screen (INICIAR, REVANCHE...)
      const p = this.focus
      if ((code === "Enter" || code === "NumpadEnter") && p instanceof PixelButton && p.primary) {
        p.emit("pointerdown")
        p.emit("pointerup")
      }
      return
    }
    if (code === "ArrowUp") this.move(0, -1)
    else if (code === "ArrowDown") this.move(0, 1)
    else if (code === "ArrowLeft" || code === "ArrowRight") {
      const d = code === "ArrowLeft" ? -1 : 1
      if (f instanceof Chooser && f.step(d)) return
      this.move(d, 0)
    } else if ((code === "Enter" || code === "Space" || code === "NumpadEnter") && f instanceof PixelButton) {
      f.emit("pointerdown")
      f.emit("pointerup")
    }
  }
}
