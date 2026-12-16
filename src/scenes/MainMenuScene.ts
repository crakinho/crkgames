import Phaser from "phaser"
import { services } from "../app/Services"
import { MenuBackdrop } from "./MenuBackdrop"
import { sentence } from "../ui/theme/Typography"
import { APP_VERSION, MA, drawSignature, metrics, reduced } from "../ui/modern/ModernTheme"
import { MenuLogo } from "../ui/modern/MenuLogo"
import { MAButton, MAFocus, footer, header, maText, type IconName } from "../ui/modern/ModernUI"

/** The title is announced once per session. */
let titleCalled = false

/**
 * Main menu (Modern Arcade UI): brand header, the logo with the short phrase and the rhythm
 * signature over the stadium at dusk, and one left column with JOGAR AGORA and the other modes as
 * rows, the stadium free on the right. Como jogar is a secondary action of the header. On screens
 * too short for the phrase under a legible logo, the phrase moves to the footer.
 */
export class MainMenuScene extends Phaser.Scene {
  private backdrop!: MenuBackdrop
  private musicTick = 0
  private logo: MenuLogo | null = null

  constructor() {
    super("MainMenu")
  }

  create(): void {
    const svc = services(this)
    this.backdrop = new MenuBackdrop(this, "side")
    this.callTitle()
    const m = metrics(this)
    const desktop = !m.portrait && m.h >= m.px(560)
    if (desktop) {
      m.pad = Math.round(m.w * 0.047)
      m.size = { ...m.size, body: 8, label: 7, cta: 11, small: 6 }
    }
    const ui = this.add.container(0, 0).setScrollFactor(0).setDepth(100)
    const go = (key: string, data?: object) => {
      svc.audio.play("ui_click")
      this.scene.start(key, data)
    }
    // short landscape screens (a phone lying down) get slimmer bars so the block keeps its logo
    const short = !m.portrait && !desktop
    const top = header(this, ui, m, { left: "CRK GAMES", leftAccent: "/ FOOTBALL ARCADE", height: short ? m.hit : undefined })
    // Como jogar stays one tap away as a secondary action of the header
    const helpW = Math.max(Math.round(m.px(124)), m.size.label * 12)
    const help = new MAButton(this, m.w - m.pad - helpW + m.px(6), 0, helpW, top - 1, m, { kind: "back", icon: "help", label: "COMO JOGAR", onClick: () => go("Tutorial") })
    ui.add(help)

    const rows: { label: string; icon: IconName; sub?: string; go: () => void }[] = [
      { label: "Copa do Mundo", icon: "cup", sub: svc.cup.cup ? "Continuar a copa em andamento" : undefined, go: () => (svc.cup.cup ? go("Cup") : go("TeamSelect", { mode: "cup" })) },
      { label: "Treinamento", icon: "target", go: () => go("Training") },
      { label: "Estatísticas", icon: "bars", go: () => go("Statistics") },
      { label: "Configurações", icon: "sliders", go: () => go("Settings", { origin: "menu" }) },
    ]
    const PHRASE = "A PERFEIÇÃO CONSTRÓI A JOGADA. A JOGADA CONSTRÓI O GOL."
    const footH = short ? Math.round(m.px(28)) : undefined
    const colW = m.portrait ? m.w - m.pad * 2 : Math.round(m.w * (desktop ? 0.33 : 0.43))
    const menuX = m.pad
    const gap = short ? m.px(6) : m.px(12)
    const rowH = desktop ? Math.max(m.hit, 20) : m.hit
    const ctaH = desktop ? Math.max(25, m.hit) : Math.max(m.hit, m.px(52))
    const menuH = ctaH + gap + rows.length * rowH
    const margin = short ? m.px(4) : m.px(16)

    // brand: logo, the short phrase and the signature, at the top of the same column
    const logo = (this.logo = new MenuLogo(this, ui, reduced(this)))
    const phrase = maText(this, 0, 0, "body", m.size.body, sentence(PHRASE), MA.color.muted).setMaxWidth(colW)
    const sig = this.add.graphics()
    ui.add([phrase, sig])
    const sigH = Math.max(2, m.px(5))
    const footTop = m.h - (footH ?? Math.max(m.px(34), m.size.small * 2.6))
    const avail = footTop - top - margin * 2
    const brandGap = short ? m.px(12) : m.px(24)
    const fixed = (withPhrase: boolean) => (withPhrase ? m.px(8) + phrase.height : 0) + m.px(short ? 8 : 12) + sigH + brandGap + menuH
    const maxLogo = Math.min(m.h * (desktop ? 0.23 : 0.17), colW / MenuLogo.aspect)
    // the phrase moves to the footer only when the column cannot hold it under a legible logo
    const withPhrase = avail - fixed(true) >= Math.min(maxLogo, m.px(56))
    phrase.setVisible(withPhrase)
    const logoH = Math.max(0, Math.min(maxLogo, avail - fixed(withPhrase)))
    const blockH = logoH + fixed(withPhrase)
    footer(this, ui, m, withPhrase ? "FOOTBALL MEETS RHYTHM." : PHRASE, APP_VERSION, footH)

    // portrait: the brand high and the menu near the thumb; landscape: one block, centred
    const space = Math.max(0, avail - blockH)
    const y0 = top + margin + (m.portrait ? Math.min(space * 0.35, m.px(40)) : space / 2)
    const lh = logo.layout(menuX - m.px(4), y0, colW, logoH)
    let y = y0 + lh
    if (withPhrase) {
      phrase.setPosition(Math.round(menuX), Math.round(y + m.px(8)))
      y = phrase.y + phrase.height
    }
    drawSignature(sig, menuX, y + m.px(short ? 8 : 12), Math.max(8, m.px(26)), sigH, Math.max(2, m.px(4)))
    if (m.portrait) {
      // portrait puts the brand over the bright sky: a local shade behind it keeps the phrase legible
      const shade = this.add.graphics().setDepth(-1)
      const sy = top
      const sh = y + m.px(12) + sigH + m.px(20) - sy
      shade.fillGradientStyle(MA.color.base, MA.color.base, MA.color.base, MA.color.base, 0.7, 0.25, 0.7, 0.25).fillRect(0, sy, m.w, sh)
      ui.addAt(shade, 0)
      phrase.setTint(MA.color.text)
    }
    y += m.px(short ? 8 : 12) + sigH + brandGap
    const menuY = m.portrait ? Math.max(y, footTop - margin - menuH - Math.min(space * 0.25, m.px(32))) : y

    const cta = new MAButton(this, menuX, menuY, colW, ctaH, m, { kind: "cta", label: "JOGAR AGORA", onClick: () => go("TeamSelect") })
    ui.add(cta)
    rows.forEach((r, i) => ui.add(new MAButton(this, menuX, menuY + ctaH + gap + i * rowH, colW, rowH, m, { kind: "row", label: r.label, icon: r.icon, sub: r.sub, onClick: r.go })))
    const nav = new MAFocus(this)
    nav.start(cta)
  }

  /** The title call, once per session, as soon as the browser lets sound play. */
  private callTitle(): void {
    if (titleCalled) return
    const go = () => {
      if (titleCalled) return
      titleCalled = services(this).audio.voice("vox_title")
    }
    if (this.sound.locked) this.sound.once(Phaser.Sound.Events.UNLOCKED, () => {
        if (this.sys.isActive()) this.time.delayedCall(150, go)
      })
    else this.time.delayedCall(250, go)
  }

  update(_t: number, delta: number): void {
    this.backdrop.update(delta)
    this.logo?.update(this.time.now)
    this.musicTick -= delta
    if (this.musicTick <= 0) {
      this.musicTick = 500
      services(this).menuMusic.ensure(this.game)
    }
  }
}

