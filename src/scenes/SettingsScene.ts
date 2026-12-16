import { IDENTITIES, IDENTITY_IDS } from "../audio/music/MusicIdentity"
import Phaser from "phaser"
import { scaleForQuality, setRenderScale } from "../app/RenderScale"
import { services } from "../app/Services"
import { hapticSupport } from "../haptics/HapticsManager"
import { GamepadAdapter, PAD_LABELS, familyOf } from "../input/GamepadAdapter"
import type { InputDevice, Quality, Settings, Variant, VibrationLevel } from "../storage/SettingsStorage"
import { MenuBackdrop } from "./MenuBackdrop"
import { MA, metrics, type Metrics } from "../ui/modern/ModernTheme"
import { MAAction, MAButton, MAFocus, MAModal, MASegment, MASlider, MATabs, MAToggle, fitText, header, maText } from "../ui/modern/ModernUI"

type Tab = "audio" | "controles" | "video" | "acess"
type Origin = "menu" | "pause"
type NumKey = "masterVolume" | "sfxVolume" | "crowdVolume" | "musicVolume"

const TABS: { id: Tab; label: string }[] = [
  { id: "audio", label: "Áudio" },
  { id: "controles", label: "Controles" },
  { id: "video", label: "Vídeo" },
  { id: "acess", label: "Acessibilidade" },
]
const DEVICE_NAME: Record<InputDevice, string> = { touch: "Toque", keyboard: "Teclado", gamepad: "Controle" }
const keyName = (code: string) => (code === "Space" ? "ESPAÇO" : code.replace(/^Key|^Digit/, "").toUpperCase())

/** One row of the page: builds its control at (x, y, w, h). */
type Row = (x: number, y: number, w: number, h: number) => void

/**
 * Settings (Modern Arcade UI) in four tabs with the options the game already has — Áudio
 * (volumes, sound, cue, announcer), Controles (device in use, its latency, guided test, special
 * key, controller icons, trigger, remapping), Vídeo (quality, track style) and Acessibilidade
 * (reduced motion, vibration). Every change is saved at once through the settings storage, as
 * before; PADRÕES restores the defaults after a confirmation. Opened from the main menu it returns
 * there; opened from the pause it sits over the frozen match and returns to the pause menu (options
 * the running match reads only at kick-off are greyed out there, or apply from the next match).
 */
export class SettingsScene extends Phaser.Scene {
  private backdrop: MenuBackdrop | null = null
  private tab: Tab = "audio"
  private origin: Origin = "menu"
  private focusTabs = false
  private pad: GamepadAdapter | null = null
  private live: (() => void)[] = []
  private nav!: MAFocus

  constructor() {
    super("Settings")
  }

  init(data: { tab?: Tab; origin?: Origin; focusTabs?: boolean }): void {
    this.tab = TABS.some((t) => t.id === data?.tab) ? data.tab! : "audio"
    this.origin = data?.origin === "pause" ? "pause" : "menu"
    this.focusTabs = !!data?.focusTabs
    this.live = []
  }

  /** Device the player is using now: a controller seen in the menus, else touch or keyboard. */
  private device(): InputDevice {
    const svc = services(this)
    const pads = typeof navigator !== "undefined" && navigator.getGamepads ? [...navigator.getGamepads()].filter((p) => p?.connected) : []
    if (pads.length && svc.menuPad?.lastId) return "gamepad"
    return this.sys.game.device.input.touch ? "touch" : "keyboard"
  }

  private close(): void {
    if (this.origin === "pause") {
      this.scene.stop()
      this.game.events.emit("p90:settings-closed")
    } else this.scene.start("MainMenu")
  }

  private restartOn(tab: Tab, focusTabs = true): void {
    this.time.delayedCall(10, () => this.scene.restart({ tab, origin: this.origin, focusTabs }))
  }

  create(): void {
    const svc = services(this)
    const st = svc.settings
    const m = metrics(this)
    const inPause = this.origin === "pause"
    if (inPause) {
      // over the frozen match: a dim layer that takes every tap
      this.backdrop = null
      this.add.rectangle(0, 0, m.w, m.h, MA.color.base, 0.92).setOrigin(0, 0).setInteractive()
      const close = () => this.close()
      this.scale.once("resize", close)
      this.events.once("shutdown", () => this.scale.off("resize", close))
    } else this.backdrop = new MenuBackdrop(this, "full")
    const ui = this.add.container(0, 0).setDepth(100)
    this.nav = new MAFocus(this, () => this.close())
    const top = header(this, ui, m, { back: () => this.close(), right: inPause ? "PARTIDA PAUSADA · SALVO NA HORA" : "SALVO AUTOMATICAMENTE" })

    const cw = Math.min(m.w - m.pad * 2, m.px(m.portrait ? 520 : 900))
    const x0 = Math.round((m.w - cw) / 2)
    let y = top + m.px(12)
    if (m.portrait) {
      const title = maText(this, x0, y, "display", m.size.title, "Configurações")
      fitText(title, cw)
      ui.add(title)
      y += title.height + m.px(10)
    }
    const tabs = new MATabs(this, x0, y, cw, m.hit, m, TABS.map((t) => t.label), TABS.findIndex((t) => t.id === this.tab), (i) => {
      svc.audio.play("ui_click")
      this.restartOn(TABS[i].id)
    })
    ui.add(tabs)
    y += m.hit + m.px(8)

    // bottom: restore the defaults (with a confirmation) and CONCLUIR
    const ctaH = Math.max(m.hit, m.px(50))
    const bottomY = m.h - m.px(12) - ctaH - (m.portrait ? m.hit + m.px(4) : 0)
    const restoreW = m.portrait ? cw : Math.round(cw * 0.48)
    const ctaW = m.portrait ? cw : cw - restoreW - m.px(16)
    const restore = new MAButton(this, x0, m.portrait ? bottomY : m.h - m.px(12) - ctaH + (ctaH - m.hit) / 2, restoreW, m.hit, m, {
      kind: "row",
      label: "Restaurar padrões",
      arrow: false,
      onClick: () =>
        new MAModal(this, m, this.nav, {
          title: "Restaurar padrões?",
          body: "Volumes, latência, controles, vídeo e acessibilidade voltam ao padrão. Equipes, dificuldade e progresso são mantidos.",
          confirm: "Restaurar padrões",
          danger: true,
          onConfirm: () => {
            st.restoreDefaults()
            svc.haptics.stop()
            this.restartOn(this.tab, false)
          },
        }),
    })
    const done = new MAButton(this, m.portrait ? x0 : x0 + restoreW + m.px(16), m.h - m.px(12) - ctaH, ctaW, ctaH, m, { kind: "cta", label: inPause ? "VOLTAR À PAUSA" : "CONCLUIR", onClick: () => this.close() })
    ui.add([restore, done])

    // ------------------------------------------------------------- the page
    const rows = this.rows(m, ui, inPause)
    const areaTop = y
    const areaBottom = (m.portrait ? bottomY : m.h - m.px(12) - ctaH) - m.px(8)
    const rowH = m.hit
    const cols = !m.portrait && rows.length * rowH > areaBottom - areaTop ? 2 : 1
    const per = Math.ceil(rows.length / cols)
    const colGap = m.px(24)
    const colW = (cw - colGap * (cols - 1)) / cols
    rows.forEach((r, i) => r(x0 + Math.floor(i / per) * (colW + colGap), areaTop + (i % per) * rowH, colW, rowH))

    this.nav.start(this.focusTabs ? tabs : done)
    this.events.once("shutdown", () => {
      this.pad?.dispose()
      this.pad = null
      const mp = services(this).menuPad
      if (mp) mp.suspended = false
    })
  }

  /** The rows of the current tab. */
  private rows(m: Metrics, ui: Phaser.GameObjects.Container, inPause: boolean): Row[] {
    const svc = services(this)
    const st = svc.settings
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      ui.add(o)
      return o
    }
    const vol = (label: string, k: NumKey): Row => (x, y, w, h) =>
      add(new MASlider(this, x, y, w, h, m, label, { min: 0, max: 1, step: 0.1 }, () => st.data[k], (v) => st.set(k, Math.round(v * 10) / 10), (v) => `${Math.round(v * 10)}`))
    const toggle = (label: string, key: "audioOn" | "audioCues" | "announcer" | "reducedMotion" | "vibration", names: [string, string], after?: (v: boolean) => void, disabled = false): Row => (x, y, w, h) => {
      const t = add(new MAToggle(this, x, y, w, h, m, label, () => st.data[key], (v) => {
        st.set(key, v)
        svc.audio.play("ui_click")
        after?.(v)
      }, names))
      if (disabled) t.setDisabled(true)
    }
    /** A label on the left and a segmented choice on the right. */
    const choice = <T,>(label: string, options: { label: string; value: T }[], value: T, onChange: (v: T) => void, disabled = false): Row => (x, y, w, h) => {
      const g = this.add.graphics()
      g.fillStyle(MA.color.line, MA.alpha.line).fillRect(x, y + h - 1, w, 1)
      const segW = Math.min(Math.round(w * 0.6), m.px(300))
      const l = maText(this, x + m.px(6), y + h / 2, "body", m.size.body, label).setOrigin(0, 0.5)
      fitText(l, w - segW - m.px(16))
      const seg = new MASegment<T>(this, x + w - segW, y + m.px(5), segW, h - m.px(10), m, options, value, (v) => {
        svc.audio.play("ui_click")
        onChange(v)
      })
      ui.add([g, l, seg])
      if (disabled) {
        seg.setDisabled(true)
        l.setAlpha(MA.alpha.disabled)
      }
    }
    const action = (label: string, value: string, run: (self: MAAction) => void, disabled = false): Row => (x, y, w, h) => {
      const a = add(new MAAction(this, x, y, w, h, m, label, value, run))
      if (disabled) a.setDisabled(true)
    }
    const info = (label: string, value: string): Row => (x, y, w, h) => {
      const g = this.add.graphics()
      g.fillStyle(MA.color.line, MA.alpha.line).fillRect(x, y + h - 1, w, 1)
      const l = maText(this, x + m.px(6), y + h / 2, "body", m.size.body, label).setOrigin(0, 0.5)
      const v = maText(this, x + w - m.px(6), y + h / 2, "label", m.size.label, value, MA.color.primary).setOrigin(1, 0.5)
      fitText(v, w - l.width - m.px(20))
      ui.add([g, l, v])
    }

    const out: Row[] = []
    if (this.tab === "audio") {
      out.push(vol("Geral", "masterVolume"), vol("Música", "musicVolume"), vol("Efeitos", "sfxVolume"), vol("Torcida", "crowdVolume"))
      out.push(toggle("Som do jogo", "audioOn", ["LIGADO", "MUDO"], (on) => !on && svc.audio.stopAll()))
      out.push(toggle("Dica sonora", "audioCues", ["LIGADA", "DESLIGADA"]))
      out.push(toggle("Narrador", "announcer", ["LIGADO", "DESLIGADO"]))
      // v0.6.6: the match's musical identity, chosen before the match (locked while it is paused)
      out.push(choice("Trilha da partida", IDENTITY_IDS.map((k) => ({ label: IDENTITIES[k].short, value: k })), st.data.musicIdentity, (v) => st.set("musicIdentity", v), inPause))
    } else if (this.tab === "controles") {
      const dev = this.device()
      const fam = st.data.padIcons === "auto" ? familyOf(svc.menuPad?.lastId ?? "") : st.data.padIcons
      const L = PAD_LABELS[fam]
      const mapping = dev === "gamepad" ? `${L.lanes.join(" ")} · ESPECIAL ${L.special === "△" ? "TRIÂNGULO" : L.special}` : dev === "keyboard" ? `A S + MOUSE ESQ DIR · ESPECIAL ${keyName(st.data.specialKey)}` : "ESPECIAL: BOTÃO DA ESTRELA"
      out.push(info(`Em uso: ${DEVICE_NAME[dev]}`, mapping))
      out.push((x, y, w, h) =>
        ui.add(new MASlider(this, x, y, w, h, m, `Latência (${DEVICE_NAME[dev].toLowerCase()})`, { min: -150, max: 150, step: 10 }, () => st.latencyFor(dev), (v) => st.setLatency(dev, v), (v) => `${v > 0 ? "+" : ""}${v} ms`)),
      )
      out.push(action("Teste guiado de latência", "CALIBRAR", () => this.scene.start("Calibration", { mode: "visual" }), inPause))
      out.push(action("Tecla do especial", keyName(st.data.specialKey), (a) => this.grabKey(a)))
      out.push(choice("Ícones do controle", [{ label: "AUTO", value: "auto" }, { label: "XBOX", value: "xbox" }, { label: "PS", value: "playstation" }] as { label: string; value: Settings["padIcons"] }[], st.data.padIcons, (v) => {
        st.set("padIcons", v)
        this.restartOn("controles", false)
      }))
      out.push((x, y, w, h) => {
        const reading = () => {
          const pd = this.pad?.activePad() ?? ([...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected) as Gamepad | undefined)
          if (!pd) return ""
          const lt = pd.buttons[st.data.padMap.lanes[0]]?.value ?? 0
          const rt = pd.buttons[st.data.padMap.lanes[3]]?.value ?? 0
          return ` ${Math.round(lt * 9)}${Math.round(rt * 9)}`
        }
        const s = new MASlider(this, x, y, w, h, m, "Gatilho", { min: 0.25, max: 0.85, step: 0.05 }, () => st.data.triggerPress, (p) => {
          const v = Math.round(p * 100) / 100
          st.set("triggerPress", v)
          st.set("triggerRelease", Math.round((v - 0.2) * 100) / 100)
          if (this.pad) this.pad.th = { press: v, release: v - 0.2 }
        }, (v) => `${Math.round(v * 100)}%${reading()}`)
        ui.add(s)
        // live trigger readout when a controller is connected
        this.live.push(() => s.refresh())
      })
      out.push(action("Remapear controle", "REMAPEAR", (a) => this.remap(a)))
    } else if (this.tab === "video") {
      out.push(choice("Qualidade", [{ label: "AUTO", value: "auto" }, { label: "ALTA", value: "alta" }, { label: "LEVE", value: "leve" }] as { label: string; value: Quality }[], st.data.quality, (q) => {
        st.set("quality", q)
        st.set("autoLite", false)
        setRenderScale(scaleForQuality(q, false))
        this.game.events.emit("render-scale")
        this.time.delayedCall(60, () => this.scene.restart({ tab: "video", origin: this.origin }))
      }, inPause))
      out.push(choice("Pista do ritmo", [{ label: "REVERSE", value: "reverse" }, { label: "GROOVE", value: "groove" }, { label: "CLÁSSICA", value: "classic" }] as { label: string; value: Variant }[], st.data.variant, (v) => st.set("variant", v), inPause))
      if (inPause) out.push(info("Durante a partida", "MUDE PELO MENU PRINCIPAL"))
    } else {
      const sup = hapticSupport(this.pad?.activePad() ?? null)
      const dev = this.device()
      const can = dev === "gamepad" ? sup.pad || sup.phone : sup.phone
      // flashes, particles and camera shake (the notes stay fully readable)
      out.push(toggle("Movimento reduzido", "reducedMotion", ["LIGADO", "DESLIGADO"]))
      out.push(toggle("Vibração", "vibration", ["LIGADA", "DESLIGADA"], (on) => !on && svc.haptics.stop(), !can))
      out.push(choice("Intensidade da vibração", [{ label: "LEVE", value: "leve" }, { label: "NORMAL", value: "normal" }, { label: "FORTE", value: "forte" }] as { label: string; value: VibrationLevel }[], st.data.vibrationIntensity, (v) => st.set("vibrationIntensity", v), !can))
      out.push(action(can ? "Testar vibração" : "Vibração indisponível neste aparelho", "TESTAR", () => {
        svc.haptics.getPad = () => this.pad?.activePad() ?? null
        svc.haptics.target = dev === "gamepad" && sup.pad ? "pad" : "phone"
        svc.haptics.named("test")
      }, !can))
      if (inPause) out.push(info("Durante a partida", "VALE NA PRÓXIMA PARTIDA"))
    }
    return out
  }

  /** Special key: the next key pressed (Escape keeps the current one). */
  private grabKey(a: MAAction): void {
    const st = services(this).settings
    const kb = this.input.keyboard
    a.setValue("APERTE UMA TECLA")
    this.nav.enabled = false
    const grab = (e: KeyboardEvent) => {
      this.time.delayedCall(60, () => (this.nav.enabled = true))
      if (["Escape", "KeyA", "KeyS", "KeyP", "Enter", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
        a.setValue(keyName(st.data.specialKey))
        return
      }
      st.set("specialKey", e.code)
      a.setValue(keyName(e.code))
    }
    this.time.delayedCall(60, () => kb?.once("keydown", grab))
  }

  /** Remapping: press the button for each column, then the special and the pause. */
  private remap(b: MAAction): void {
    const st = services(this).settings
    const pads = [...(navigator.getGamepads?.() ?? [])].filter((p) => p?.connected)
    if (!pads.length) {
      b.setValue("SEM CONTROLE")
      this.time.delayedCall(1400, () => b.active && b.setValue("REMAPEAR"))
      return
    }
    const steps = ["PISTA 1", "PISTA 2", "PISTA 3", "PISTA 4", "ESPECIAL", "PAUSA"]
    // the menu bridge stays quiet while buttons are being captured
    const mp = services(this).menuPad
    if (mp) mp.suspended = true
    const got: number[] = []
    b.setValue(steps[0])
    this.pad?.dispose()
    this.pad = new GamepadAdapter({
      lanePress: () => {},
      laneRelease: () => {},
      special: () => {},
      pause: () => {},
      any: (i) => {
        if (got.includes(i)) return
        got.push(i)
        if (got.length < steps.length) {
          b.setValue(steps[got.length])
          return
        }
        st.set("padMap", { lanes: [got[0], got[1], got[2], got[3]], special: got[4], pause: got[5] })
        b.setValue("SALVO")
        this.pad?.dispose()
        this.pad = null
        this.time.delayedCall(300, () => mp && (mp.suspended = false))
        this.time.delayedCall(1200, () => b.active && b.setValue("REMAPEAR"))
      },
    })
    this.pad.lanesOn = false
    this.pad.map = { lanes: [-1, -1, -1, -1], special: -1, pause: -1 }
    this.pad.start()
  }

  update(_t: number, delta: number): void {
    this.backdrop?.update(delta)
    for (const f of this.live) f()
  }
}

