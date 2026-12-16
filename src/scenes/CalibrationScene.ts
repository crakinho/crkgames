import Phaser from "phaser"
import { viewW, viewH } from "../app/RenderScale"
import { services } from "../app/Services"
import { LatencyCalibration } from "../rhythm/LatencyCalibration"
import { PixelButton } from "../ui/components/PixelButton"
import { THEME, drawPanel } from "../ui/theme/Theme"
import { TOKENS } from "../ui/theme/tokens"
import { MenuBackdrop } from "./MenuBackdrop"
import { GamepadAdapter } from "../input/GamepadAdapter"
import type { InputDevice } from "../storage/SettingsStorage"
import { FONT, sentence } from "../ui/theme/Typography"

const BEAT_MS = 600
const LEAD_IN = 3
const SAMPLES = 8

/**
 * Guided latency test: a steady beat (sound + flash); the player taps along. The trimmed mean of
 * tap-minus-beat becomes the latency offset subtracted from every press during matches.
 */
/** How early an audio click is handed to the audio clock (ms). */
const CLICK_AHEAD_MS = 120

export class CalibrationScene extends Phaser.Scene {
  private backdrop!: MenuBackdrop
  private beats: number[] = []
  private deltas: number[] = []
  private nextBeat = 0
  private beatIndex = 0
  private running = false
  private ring!: Phaser.GameObjects.Graphics
  private flashAt = -1e9
  private tapAt = -1e9
  private count!: Phaser.GameObjects.BitmapText
  private result!: Phaser.GameObjects.BitmapText
  private actions!: Phaser.GameObjects.Container
  private measured = 0
  /** Clicks handed to the audio clock ahead of their beat (the rest played late, on a frame). */
  scheduledAhead = 0
  private cx = 0
  private cy = 0
  /** Device of the taps: the latency is saved for it (touch, keyboard or controller). */
  private dev: InputDevice = "touch"
  private pad: GamepadAdapter | null = null

  /** Step 1 "visual": flash only (touch latency). Step 2 "audio": sound only (audio delay, e.g. Bluetooth). */
  private mode: "visual" | "audio" = "visual"

  constructor() {
    super("Calibration")
  }

  init(data: { mode?: "visual" | "audio" }): void {
    this.mode = data?.mode ?? "visual"
  }

  create(): void {
    const svc = services(this)
    this.backdrop = new MenuBackdrop(this)
    const P = this.backdrop.portrait
    const w = viewW(this)
    const h = viewH(this)
    this.cx = Math.round(w / 2)
    this.cy = Math.round(h * (P ? 0.42 : 0.47))
    const ui = this.add.container(0, 0).setDepth(100)
    const g = this.add.graphics()
    drawPanel(g, this.cx - (P ? 131 : 170), 14, P ? 262 : 340, P ? h - 28 : 242, THEME.graphite, undefined, THEME.yellow)
    ui.add(g)
    ui.add(this.add.bitmapText(this.cx, 30, FONT.display, "CALIBRAR", 22).setOrigin(0.5).setTint(THEME.yellow))
    ui.add(this.add.bitmapText(this.cx, 52, FONT.body, sentence(this.mode === "visual" ? "1/2 · TOQUE NO PISCA" : "2/2 · TOQUE NO SOM"), 8).setOrigin(0.5).setAlpha(0.75))
    this.ring = this.add.graphics()
    ui.add(this.ring)
    this.count = this.add.bitmapText(this.cx, this.cy, FONT.display, "", 22).setOrigin(0.5)
    ui.add(this.count)
    this.result = this.add.bitmapText(this.cx, this.cy + (P ? 70 : 58), FONT.display, "", 11).setOrigin(0.5).setTint(THEME.yellow)
    ui.add(this.result)
    this.actions = this.add.container(0, 0)
    ui.add(this.actions)
    const by = P ? h - 40 : 232
    const bx = P ? 84 : 100
    const bw = P ? 76 : 88
    this.actions.add(new PixelButton(this, this.cx - bx, by, { width: bw, height: 22, label: "REPETIR", color: THEME.panel, onClick: () => this.start() }))
    this.actions.add(new PixelButton(this, this.cx, by, { width: bw, height: 22, label: "SALVAR", color: THEME.yellow, textColor: THEME.ink, onClick: () => {
      if (this.mode === "visual") {
        svc.settings.setLatency(this.dev, Math.max(-150, Math.min(150, this.measured)))
        svc.audio.play("ui_click")
        this.scene.start("Calibration", { mode: "audio" })
        return
      }
      // audio delay beyond the touch latency and the delay the device already reports
      const ctx = (this.sound as Phaser.Sound.WebAudioSoundManager).context as (AudioContext & { outputLatency?: number }) | undefined
      // clicks scheduled on the heard audio clock already include the latency the device reports
      const reported = svc.audioSync.attached ? 0 : ((ctx?.outputLatency ?? ctx?.baseLatency ?? 0) as number) * 1000
      svc.settings.set("audioOffsetMs", Math.round(Math.max(-100, Math.min(400, this.measured - svc.settings.latencyFor(this.dev) - reported))))
      this.scene.start("Settings")
    } }))
    ui.add(new PixelButton(this, this.cx + bx, by, { width: bw, height: 22, label: "VOLTAR", color: THEME.panel, onClick: () => this.scene.start("Settings") }))
    // a tap anywhere outside the buttons, or any lane key / space, counts
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (p.y < by - 16) {
        // a mouse button is the computer's controls (calibrated with the keys); a finger is touch
        this.dev = (p.event as PointerEvent | undefined)?.pointerType === "mouse" ? "keyboard" : "touch"
        this.tap(p.event.timeStamp)
      }
    })
    this.input.keyboard?.on("keydown", (e: KeyboardEvent) => {
      if (["KeyA", "KeyS", "KeyD", "KeyF", "Space"].includes(e.code) && !e.repeat) {
        this.dev = "keyboard"
        this.tap(e.timeStamp)
      }
      if (e.code === "Escape") this.scene.start("Settings")
      // Enter / controller A once the test is done: save (or repeat when it was irregular)
      if (e.code === "Enter" && !this.running) {
        const b = (this.actions.list[1] as PixelButton).visible ? this.actions.list[1] : this.actions.list[0]
        b.emit("pointerdown")
        b.emit("pointerup")
      }
    })
    // controller: any column button (or the special) taps along, with the pad's own timestamps
    const st = svc.settings.data
    this.pad = new GamepadAdapter({
      lanePress: (_l, ts) => {
        this.dev = "gamepad"
        this.tap(ts)
      },
      laneRelease: () => {},
      special: (ts) => {
        this.dev = "gamepad"
        this.tap(ts)
      },
      pause: () => {},
    })
    this.pad.map = { lanes: [...st.padMap.lanes] as [number, number, number, number], special: st.padMap.special, pause: st.padMap.pause }
    this.pad.th = { press: st.triggerPress, release: st.triggerRelease }
    this.pad.start()
    this.events.once("shutdown", () => {
      this.pad?.dispose()
      this.pad = null
    })
    this.start()
  }

  private start(): void {
    this.beats = []
    this.deltas = []
    this.beatIndex = 0
    this.nextBeat = performance.now() + 700
    this.running = true
    this.actions.list[0] && (this.actions.list[0] as PixelButton).setVisible(false)
    this.actions.list[1] && (this.actions.list[1] as PixelButton).setVisible(false)
    this.result.setText("")
    this.count.setText("")
  }

  private tap(ts: number): void {
    this.tapAt = performance.now()
    if (!this.running || this.beatIndex <= LEAD_IN) return
    const near = this.beats.reduce((best, b) => (Math.abs(ts - b) < Math.abs(ts - best) ? b : best), -1e9)
    const d = ts - near
    if (Math.abs(d) > BEAT_MS * 0.45) return
    this.deltas.push(d)
    this.count.setText(`${this.deltas.length}/${SAMPLES}`)
    if (this.deltas.length >= SAMPLES) this.finish()
  }

  private finish(): void {
    this.running = false
    this.measured = LatencyCalibration.fromSamples(this.deltas)
    this.count.setText(`${this.measured > 0 ? "+" : ""}${this.measured} MS`)
    const spread = Math.max(...this.deltas) - Math.min(...this.deltas)
    this.result.setText(spread > 220 ? "IRREGULAR: REPITA" : "")
    ;(this.actions.list[0] as PixelButton).setVisible(true)
    ;(this.actions.list[1] as PixelButton).setVisible(spread <= 220)
  }

  update(_t: number, delta: number): void {
    this.backdrop.update(delta)
    const now = performance.now()
    // audio step: each click is scheduled on the audio clock a little ahead, so it sounds exactly on
    // its beat (played from the frame loop it would be up to a frame late, and that lateness would
    // end up inside the measured delay). Visual step: the beat is when the flash is drawn.
    const sync = services(this).audioSync
    const ahead = this.mode === "audio" && sync.attached ? CLICK_AHEAD_MS : 0
    if (this.running && now + ahead >= this.nextBeat) {
      this.beats.push(this.mode === "visual" ? now : this.nextBeat)
      this.beatIndex++
      if (this.mode === "visual") this.flashAt = now
      else if (services(this).audio.playAt(this.beatIndex <= LEAD_IN ? "count" : "ui_click", this.nextBeat, sync.attached ? (p) => sync.audioAt(p) : null, 1)) this.scheduledAhead++
      if (this.beatIndex <= LEAD_IN) this.count.setText(this.mode === "visual" ? String(LEAD_IN - this.beatIndex + 1) : "")
      else if (this.beatIndex === LEAD_IN + 1) this.count.setText(`0/${SAMPLES}`)
      this.nextBeat += BEAT_MS
      if (this.beatIndex > LEAD_IN + SAMPLES + 6) this.finish()
    }
    const k = Math.max(0, 1 - (now - this.flashAt) / 220)
    const t = Math.max(0, 1 - (now - this.tapAt) / 160)
    const r = 34 + k * 6
    this.ring.clear()
    this.ring.fillStyle(TOKENS.color.graphite, 0.9).fillCircle(this.cx, this.cy, r + 4)
    this.ring.lineStyle(3, TOKENS.lane[0], 0.35 + k * 0.65).strokeCircle(this.cx, this.cy, r)
    if (t > 0) this.ring.fillStyle(THEME.white, 0.25 * t).fillCircle(this.cx, this.cy, r - 3)
  }
}
