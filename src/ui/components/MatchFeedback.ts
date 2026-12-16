import Phaser from "phaser"
import { THEME, drawPanel } from "../theme/Theme"
import { keepNativeText, textAboveBanner } from "../theme/TextLayer"
import { FONT } from "../theme/Typography"

/**
 * Banners for match events (LATERAL, ESCANTEIO, PÊNALTI...), the goal celebration title and combo
 * milestones. Placed away from the ball lane and the command track.
 */
export class MatchFeedback {
  private bannerBg: Phaser.GameObjects.Graphics
  private banner: Phaser.GameObjects.BitmapText
  private bannerUntil = 0
  private bannerStart = 0
  private goal: Phaser.GameObjects.BitmapText
  private goalSub: Phaser.GameObjects.BitmapText
  private goalStart = -1e9
  private goalCovering = false
  private horizontalReverse = false
  private combo: Phaser.GameObjects.BitmapText
  private comboStart = -1e9
  private w = 480

  constructor(scene: Phaser.Scene) {
    this.bannerBg = scene.add.graphics().setDepth(40)
    textAboveBanner(this.bannerBg, () => this.goalCovering)
    this.banner = scene.add.bitmapText(0, 0, FONT.display, "", 11).setOrigin(0.5, 0.5).setDepth(41).setVisible(false)
    this.goal = scene.add.bitmapText(0, 0, FONT.display, "GOOOL!", 33).setOrigin(0.5, 0.5).setDepth(45).setVisible(false)
    this.goalSub = scene.add.bitmapText(0, 0, FONT.display, "", 11).setOrigin(0.5, 0.5).setDepth(45).setVisible(false)
    this.combo = scene.add.bitmapText(0, 0, FONT.display, "", 11).setOrigin(0.5, 0.5).setDepth(42).setVisible(false)
    // banners pop on every phrase and combo step: animated text stays in the Phaser pass
    keepNativeText(this.banner, this.combo)
  }

  private comboX = 60
  private comboY = 180

  private bannerY = 26
  private goalY = 78

  layout(w: number, comboX = 60, comboY = 180, bannerY = 26, goalY = 78, horizontalReverse = false): void {
    this.horizontalReverse = horizontalReverse
    this.w = w
    this.comboX = comboX
    this.comboY = comboY
    this.bannerY = bannerY
    this.goalY = goalY
  }

  showBanner(text: string, now: number, ms = 1400, color: number = THEME.white): void {
    this.banner.setText(text).setTint(color).setVisible(true)
    this.bannerStart = now
    this.bannerUntil = now + ms
  }

  showGoal(title: string, sub: string, color: number, now: number): void {
    this.goal.setText(title).setTint(color).setVisible(true)
    this.goalSub.setText(sub).setVisible(true)
    this.goalStart = now
  }

  showCombo(n: number, now: number): void {
    this.combo.setText(`COMBO ${n}!`).setTint(THEME.yellow).setVisible(true)
    this.comboStart = now
  }

  update(now: number): "goal" | "banner" | null {
    const gt = (now - this.goalStart) / 2300
    this.goalCovering = gt >= 0 && gt < 1
    const banner = now < this.bannerUntil && !(this.horizontalReverse && this.goalCovering)
    this.bannerBg.clear()
    this.banner.setVisible(banner)
    if (banner) {
      const t = Math.min(1, (now - this.bannerStart) / 120)
      const ww = Math.round((this.banner.width + 16) * t)
      drawPanel(this.bannerBg, Math.round(this.w / 2 - ww / 2), this.bannerY, Math.max(4, ww), 15, THEME.graphite, undefined, THEME.yellow)
      this.banner.setPosition(Math.round(this.w / 2), this.bannerY + 8).setAlpha(t)
    }
    if (this.goalCovering) {
      const s = gt < 0.12 ? 0.4 + (gt / 0.12) * 0.75 : gt < 0.2 ? 1.15 - ((gt - 0.12) / 0.08) * 0.15 : 1
      // angular sports band behind GOOOL: navy slab with a yellow edge, sliding in from the left
      const slide = Math.min(1, gt / 0.1)
      const fade = gt > 0.85 ? (1 - gt) / 0.15 : 1
      const bw2 = Math.round(this.w * 0.92 * slide)
      const x0 = Math.round(this.w / 2 - (this.w * 0.92) / 2)
      const y0 = this.goalY - 20
      const hh = 52
      const V = (x: number, y: number) => ({ x, y }) as Phaser.Math.Vector2
      this.bannerBg.fillStyle(0x101a35, 0.88 * fade).fillPoints([V(x0 + 10, y0), V(x0 + bw2, y0), V(x0 + bw2 - 10, y0 + hh), V(x0, y0 + hh)], true)
      this.bannerBg.fillStyle(0xffd029, fade).fillPoints([V(x0 + 10, y0), V(x0 + bw2, y0), V(x0 + bw2 - 0.6, y0 + 3), V(x0 + 9.4, y0 + 3)], true)
      this.bannerBg.fillStyle(0xffd029, fade).fillPoints([V(x0 + 0.6, y0 + hh - 3), V(x0 + bw2 - 9.4, y0 + hh - 3), V(x0 + bw2 - 10, y0 + hh), V(x0, y0 + hh)], true)
      this.goal.setScale(s).setPosition(Math.round(this.w / 2), this.goalY).setAlpha(gt > 0.85 ? (1 - gt) / 0.15 : 1)
      this.goal.setVisible(Math.floor(now / 90) % 7 !== 0 || gt > 0.3)
      this.goalSub.setPosition(Math.round(this.w / 2), this.goalY + 26).setAlpha(gt > 0.85 ? (1 - gt) / 0.15 : 1).setVisible(gt > 0.15)
    } else {
      this.goal.setVisible(false)
      this.goalSub.setVisible(false)
    }
    const ct = (now - this.comboStart) / 900
    if (ct >= 0 && ct < 1) this.combo.setPosition(this.comboX, this.comboY - Math.round(ct * 8)).setAlpha(1 - ct * ct).setScale(ct < 0.15 ? 1 + ct * 4 : 1.6)
    else this.combo.setVisible(false)
    return this.horizontalReverse ? (this.goalCovering ? "goal" : banner ? "banner" : null) : null
  }
}
