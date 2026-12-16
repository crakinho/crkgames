import Phaser from "phaser"
import { viewW } from "../../app/RenderScale"
import type { TeamData } from "../../types/football"
import { THEME, drawPanel } from "../theme/Theme"
import { FONT } from "../theme/Typography"

/** TV-style score bug: crests, short names, score and the 90-minute clock. */
export class Scoreboard {
  private g: Phaser.GameObjects.Graphics
  private score: Phaser.GameObjects.BitmapText
  private clock: Phaser.GameObjects.BitmapText
  private items: Phaser.GameObjects.GameObject[] = []
  private lastScore = ""
  private lastClock = ""
  private flashUntil = 0
  private glossy = false

  /** Glossy bug: everything lives in one container, so the layout can scale and anchor it (v0.4). */
  private box: Phaser.GameObjects.Container | null = null

  constructor(scene: Phaser.Scene, home: TeamData, away: TeamData, glossy = false, centerX?: number, place?: { left?: number; cx?: number; y: number; scale: number }) {
    if (glossy) {
      // Reverse Highway: arcade TV bug (2x art) — team-colored wings, white score plate, clock.
      // Drawn in local coordinates (left edge at 0, top at 0), then placed by the container.
      const cx = 109
      const x = cx - 107
      const y = 0
      const hc = parseInt((home.arcade?.kit.shirt ?? home.kit.shirt).slice(1), 16)
      const ac = parseInt((away.arcade?.kit.shirt ?? away.kit.shirt).slice(1), 16)
      this.g = scene.add.graphics().setDepth(30.5)
      // team color glows into the navy from each outer end
      this.g.fillGradientStyle(hc, hc, hc, hc, 0.85, 0, 0.85, 0).fillRect(x + 2, y + 2, 60, 22)
      this.g.fillGradientStyle(ac, ac, ac, ac, 0, 0.85, 0, 0.85).fillRect(x + 124, y + 2, 60, 22)
      this.g.fillStyle(hc, 1).fillRect(x + 4, y + 22, 78, 1.5)
      this.g.fillStyle(ac, 1).fillRect(x + 132, y + 22, 50, 1.5)
      const name = (tx: number, txt: string, o: number) => {
        const sh = scene.add.bitmapText(tx + 0.5, y + 13.5, FONT.label, txt, 11).setOrigin(o, 0.5).setTint(0x0d1430).setDepth(31)
        const t = scene.add.bitmapText(tx, y + 12.5, FONT.label, txt, 11).setOrigin(o, 0.5).setDepth(31.1)
        this.items.push(sh, t)
      }
      this.items.push(
        scene.add.image(cx, y, "uirev", "rscore").setOrigin(0.5, 0).setScale(0.5).setDepth(30),
        scene.add.image(x + 13, y + 13, "ui", home.crest).setDepth(31),
        scene.add.image(x + 171, y + 13, "ui", away.crest).setDepth(31),
      )
      name(x + 24, home.short, 0)
      name(x + 160, away.short, 1)
      this.score = scene.add.bitmapText(cx, y + 12.5, FONT.display, "0-0", 11).setOrigin(0.5, 0.5).setTint(0x0d1430).setScale(2).setDepth(31)
      this.clock = scene.add.bitmapText(x + 198, y + 13, FONT.display, "0'", 11).setOrigin(0.5, 0.5).setTint(0xffd029).setDepth(31)
      this.glossy = true
      // container order = old depth order: plate, wings, crests / names, score, clock
      const plate = this.items[this.items.length - 7]
      const rest = this.items.filter((o) => o !== plate)
      const k = place?.scale ?? 1
      const left = place?.left ?? Math.round((place?.cx ?? centerX ?? viewW(scene) / 2) - 109 * k)
      this.box = scene.add.container(left, place?.y ?? 3, [plate, this.g, ...rest, this.score, this.clock]).setScale(k).setDepth(30)
      return
    }
    const x = 4
    const y = 4
    this.g = scene.add.graphics()
    drawPanel(this.g, x, y, 122, 18, THEME.graphite)
    drawPanel(this.g, x + 124, y, 30, 18, THEME.white)
    this.g.fillStyle(parseInt(home.kit.shirt.slice(1), 16), 1).fillRect(x + 2, y + 15, 52, 2)
    this.g.fillStyle(parseInt(away.kit.shirt.slice(1), 16), 1).fillRect(x + 68, y + 15, 52, 2)
    this.items.push(
      scene.add.image(x + 11, y + 9, "ui", home.crest).setScale(0.75),
      scene.add.bitmapText(x + 20, y + 9, FONT.label, home.short, 11).setOrigin(0, 0.5),
      scene.add.bitmapText(x + 102, y + 9, FONT.label, away.short, 11).setOrigin(1, 0.5),
      scene.add.image(x + 111, y + 9, "ui", away.crest).setScale(0.75),
    )
    this.score = scene.add.bitmapText(x + 61, y + 9, FONT.display, "0-0", 11).setOrigin(0.5, 0.5).setTint(THEME.yellow)
    this.clock = scene.add.bitmapText(x + 139, y + 9, FONT.display, "0'", 11).setOrigin(0.5, 0.5).setTint(THEME.ink)
  }

  update(score: [number, number], minute: number, now: number): void {
    const s = `${score[0]}-${score[1]}`
    if (s !== this.lastScore) {
      if (this.lastScore) this.flashUntil = now + 1400
      this.lastScore = s
      this.score.setText(s)
    }
    const flash = now < this.flashUntil && Math.floor(now / 120) % 2 === 0
    this.score.setTint(this.glossy ? (flash ? 0xff3f8f : 0x101a35) : flash ? THEME.white : THEME.yellow)
    const c = `${Math.floor(minute)}'`
    if (c !== this.lastClock) {
      this.lastClock = c
      this.clock.setText(c)
    }
  }

  destroy(): void {
    this.items.forEach((i) => i.destroy())
    this.g.destroy()
    this.score.destroy()
    this.clock.destroy()
    this.box?.destroy()
  }
}
