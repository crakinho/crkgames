import { LANE_KEY_LABEL } from "../types/commands"
import Phaser from "phaser"
import { bindLaneSurface, reverseLaneAt } from "../input/TouchInput"
import { viewW, viewH } from "../app/RenderScale"
import { services } from "../app/Services"
import type { MatchSession } from "../match/MatchSession"
import { LANES, type Lane } from "../types/commands"
import { laneActionsFor } from "../rhythm/ActionContextResolver"
import { TOKENS } from "../ui/theme/tokens"
import type { SetPieceKind } from "../types/match"
import { ActionButton } from "../ui/components/ActionButton"
import { ComboCounter } from "../ui/components/ComboCounter"
import { SpecialButton } from "../ui/components/SpecialButton"
import { SPECIAL } from "../config/special.config"
import { PAD_LABELS, familyOf } from "../input/GamepadAdapter"
import { MatchFeedback } from "../ui/components/MatchFeedback"
import { MomentumBar } from "../ui/components/MomentumBar"
import { RhythmTrack } from "../ui/components/RhythmTrack"
import { RhythmHighway } from "../ui/components/RhythmHighway"
import { ReverseHighway } from "../ui/components/ReverseHighway"
import { ShotBarView } from "../ui/components/ShotBarView"
import { hudLayout, type HudLayout } from "../ui/layout/HudLayout"
import { Scoreboard } from "../ui/components/Scoreboard"
import { TutorialGuide } from "../ui/components/TutorialGuide"
import { THEME, drawPanel } from "../ui/theme/Theme"
import { fillConvex } from "../ui/draw/Shapes"
import { SignalsView, type UiProposal } from "../ui/signals/SignalsView"
import { FONT } from "../ui/theme/Typography"
import { PauseMenu } from "../ui/modern/PauseMenu"

/**
 * 0.12 §21: proposal B (Rhythm Performance) was approved and is the default.
 * ?ui=a|c keep the other prototypes for comparison; ?ui=off shows the 0.11 HUD.
 */
const uiProposal = (): UiProposal | null => {
  const v = new URLSearchParams(location.search).get("ui")
  if (v === "off") return null
  return v === "a" || v === "c" ? v : "b"
}

export interface HUDData {
  session: MatchSession
  press: (lane: Lane, ts: number, source?: string) => void
  release: (lane: Lane, ts: number, system: boolean, source?: string) => void
  reducedMotion: boolean
  /** Reverse Highway layout (portrait only). */
  reverse?: boolean
  /** Reverse Highway variant (portrait or landscape): arcade skin for the whole HUD. */
  arcade?: boolean
  onPause: () => void
  /** Special button (Arcade Rush); absent in the variants without specials. */
  special?: (ts: number) => void
  /** Input device in use, and the controller id (for its button labels). */
  device?: () => "touch" | "keyboard" | "gamepad"
  padId?: () => string
  onResume: () => void
  onRestart: () => void
  onQuit: () => void
  tutorial: boolean
  /** COPA match (leaving it does not count it). */
  cup?: boolean
}

const SET_PIECE_LABEL: Record<SetPieceKind, string> = {
  kickoff: "SAÍDA DE BOLA",
  throwIn: "LATERAL",
  corner: "ESCANTEIO",
  goalKick: "TIRO DE META",
  freeKick: "FALTA",
  penalty: "PÊNALTI!",
}

/** Fixed interface layer over the match: never moves with the camera. */
export class HUDScene extends Phaser.Scene {
  private cfg!: HUDData
  private buttons: ActionButton[] = []
  private track!: RhythmTrack | RhythmHighway | ReverseHighway
  private L!: HudLayout
  private momentum!: MomentumBar
  private combo!: ComboCounter
  private board!: Scoreboard
  private feedback!: MatchFeedback
  private guide: TutorialGuide | null = null
  private pauseBtn!: Phaser.GameObjects.Zone
  private pauseIcon!: Phaser.GameObjects.Graphics
  private pauseMenu!: PauseMenu
  private countdown!: Phaser.GameObjects.BitmapText
  private lastCount = -1
  private unsub: (() => void)[] = []
  private lastReal = 0
  private ctxTag!: Phaser.GameObjects.BitmapText
  private specialBtn: SpecialButton | null = null
  /** 0.12 UI proposal prototype (only with ?ui=). */
  signals: SignalsView | null = null

  /** A screen point (client coordinates) over the pause or special button: a click there is not a column. */
  uiAt(clientX: number, clientY: number): boolean {
    // paused: every click belongs to the pause menu (a column press would swallow the button's click)
    if (this.pauseMenu?.visible) return true
    const c = this.game.canvas.getBoundingClientRect()
    const cam = this.cameras.main
    const x = ((clientX - c.left) * (this.scale.width / c.width)) / cam.zoom + cam.scrollX
    const y = ((clientY - c.top) * (this.scale.height / c.height)) / cam.zoom + cam.scrollY
    const hit = (o?: Phaser.GameObjects.Zone | null) => !!o && o.active && o.getBounds().contains(x, y)
    return hit(this.pauseBtn) || hit(this.specialBtn?.zone)
  }
  private lastDevice = ""
  private shotBar: ShotBarView | null = null

  constructor() {
    super("HUD")
  }

  init(data: HUDData): void {
    this.cfg = data
    this.buttons = []
  }

  create(): void {
    const s = this.cfg.session
    const teams = s.state.teams
    this.L = hudLayout(viewW(this), viewH(this), !!this.cfg.reverse, true)
    this.track = this.L.track.kind === "highway" ? new RhythmHighway(this, s.rhythm) : this.L.track.kind === "reverse" ? new ReverseHighway(this, s.rhythm) : new RhythmTrack(this, s.rhythm, !!this.cfg.arcade)
    this.track.grid = s.state.lines !== null
    this.shotBar = this.L.track.kind === "reverse" ? new ShotBarView(this, s) : null
    const glossy = this.L.track.kind === "reverse" || !!this.cfg.arcade
    const kitOf = (t: (typeof teams)[number]) => (glossy && t.data.arcade ? t.data.arcade.kit : t.data.kit).shirt
    this.momentum = new MomentumBar(this, kitOf(teams[0]), kitOf(teams[1]), teams[0].data.short, teams[1].data.short, glossy)
    this.combo = new ComboCounter(this, glossy, this.L.track.kind !== "reverse")
    this.board = new Scoreboard(this, teams[0].data, teams[1].data, glossy, this.L.playX, this.L.board)
    this.feedback = new MatchFeedback(this)
    for (const l of LANES) this.buttons.push(new ActionButton(this, l, this.cfg.press, glossy, this.cfg.release))
    // v0.7.1: the whole visible track is a touch surface too (same press route as the buttons)
    bindLaneSurface(this, (x, y) => (this.L.track.kind === "reverse" && s.lifecycle.state !== "paused" && !this.pauseMenu?.visible ? reverseLaneAt(this.L.track, x, y) : null), this.cfg.press)
    this.ctxTag = this.add.bitmapText(0, 0, FONT.label, "", 11).setOrigin(1, 1).setDepth(30)
    if (s.special && this.cfg.special) {
      const press = this.cfg.special
      this.specialBtn = new SpecialButton(this, (ts) => press(ts))
    }
    this.combo.onMilestone = (m) => this.feedback.showBanner(m.label, performance.now(), 900 + m.grow * 500, m.color)
    this.pauseIcon = this.add.graphics()
    this.pauseBtn = this.add.zone(0, 0, 28, 24).setOrigin(0, 0).setInteractive()
    this.pauseBtn.on("pointerdown", () => this.cfg.onPause())
    this.countdown = this.add.bitmapText(0, 0, FONT.display, "", 44).setOrigin(0.5, 0.5).setDepth(90).setVisible(false)
    this.pauseMenu = new PauseMenu(this, s, {
      resume: () => this.cfg.onResume(),
      restart: () => this.cfg.onRestart(),
      quit: () => this.cfg.onQuit(),
      cup: !!this.cfg.cup,
      settings: (done) => this.openSettings(done),
    })
    const ui = uiProposal()
    this.signals = ui ? new SignalsView(this, s, ui) : null
    if (this.cfg.tutorial) this.guide = new TutorialGuide(this, s.bus, s.rhythm)
    const bus = s.bus
    this.unsub.push(
      bus.on("COMMAND_EVALUATED", ({ judgement, command }) => {
        this.track.judge(judgement, performance.now(), command)
        const kind = judgement === "perfect" ? "perfect" : judgement === "great" || judgement === "good" ? "hit" : "miss"
        this.buttons[command.lane]?.result(kind)
        if (command.kind === "chord" && command.lane2 !== undefined) this.buttons[command.lane2]?.result(kind)
      }),
      bus.on("PHRASE_SEAL", ({ name, mastered }) => {
        if (this.track instanceof ReverseHighway || this.track instanceof RhythmTrack) this.track.seal(name, mastered)
      }),
      bus.on("PHRASE_STARTED", ({ name, atMs }) => {
        if (this.track instanceof ReverseHighway || this.track instanceof RhythmTrack) this.track.phrase(name, atMs)
      }),
      bus.on("HOLD_ENDED", ({ command, result }) => this.track.onHoldEnded?.(command, result, performance.now())),
      bus.on("INPUT_RELEASED", ({ lane }) => {
        this.buttons[lane].held = false
        if (this.track instanceof ReverseHighway || this.track instanceof RhythmTrack) this.track.onRelease(lane)
      }),
      bus.on("INPUT_PRESSED", ({ lane }) => {
        this.buttons[lane].flash()
        this.buttons[lane].held = true
        this.track.onPress(lane, performance.now())
        // v0.4: no click on every press: the judgement sound and the musical answer already say it
      }),
      bus.on("COMBO_UPDATED", ({ combo }) => {
        if (combo > 0 && combo % 10 === 0 && !glossy) this.feedback.showCombo(combo, performance.now())
      }),
      bus.on("SET_PIECE_STARTED", ({ kind, side }) => {
        if (kind === "kickoff" && s.state.score[0] + s.state.score[1] === 0 && s.state.timeMs < 100) return
        this.feedback.showBanner(SET_PIECE_LABEL[kind], performance.now(), kind === "penalty" ? 2200 : 1300, side === 0 ? THEME.yellow : THEME.white)
      }),
      bus.on("FOUL_COMMITTED", ({ penalty }) => this.feedback.showBanner(penalty ? "PÊNALTI!" : "FALTA", performance.now(), 1600, THEME.red)),
      bus.on("GOAL_SCORED", ({ side, scorerId }) => {
        const sc = s.state.player(scorerId)
        this.feedback.showGoal(side === 0 ? "GOOOL!" : "GOL DELES", sc ? `${sc.data.number} ${sc.name}  ${Math.max(1, Math.ceil(s.state.minute))}'` : "", side === 0 ? THEME.yellow : THEME.red, performance.now())
      }),
      bus.on("SHOT_RESOLVED", ({ outcome }) => {
        const txt: Record<string, string> = { post: "NA TRAVE!", catch: "DEFESAÇA", parry: "ESPALMOU", wide: "PRA FORA", block: "BLOQUEADO" }
        if (txt[outcome]) this.feedback.showBanner(txt[outcome], performance.now(), 1000)
      }),
      bus.on("MATCH_FINISHED", () => this.feedback.showBanner(s.state.goldenGoalScored ? "GOL DE OURO!" : "FIM DE JOGO", performance.now(), 3000, THEME.yellow)),
      bus.on("EXTRA_TIME", () => this.feedback.showBanner("PRORROGAÇÃO: GOL DE OURO", performance.now(), 2600, THEME.yellow)),
      bus.on("SPECIAL_ACTIVATED", ({ kind }) => {
        this.specialBtn?.flash(performance.now())
        this.feedback.showBanner(SPECIAL.name[kind], performance.now(), 1300, 0xffc61f)
      }),
      bus.on("SPECIAL_REJECTED", () => this.specialBtn?.reject(performance.now())),
    )
    this.layout()
    this.events.once("shutdown", () => this.cleanup())
  }

  /** Settings over the paused match; the pause menu waits under them and gets the focus back. */
  private settingsDone: (() => void) | null = null

  private openSettings(done: () => void): void {
    this.input.enabled = false
    this.settingsDone = () => {
      this.settingsDone = null
      this.input.enabled = true
      done()
    }
    this.game.events.once("p90:settings-closed", this.settingsDone)
    this.scene.launch("Settings", { origin: "pause" })
    this.scene.bringToTop("Settings")
  }

  /** Escape / back while paused: true when the pause menu used it (a confirmation or the settings were open). */
  menuBack(): boolean {
    return this.pauseMenu?.back() ?? false
  }

  private layout(): void {
    const w = viewW(this)
    const h = viewH(this)
    const L = this.L
    const showKeys = !this.sys.game.device.input.touch
    const trackBottom = L.track.kind === "reverse" ? L.track.bottomY : undefined
    this.buttons.forEach((b, i) => b.layout(L.buttons[i].x, L.buttons[i].y, L.buttons[i].w, L.buttons[i].h, showKeys, trackBottom))
    if (L.track.kind === "lane") (this.track as RhythmTrack).layout(L.track.x, L.track.y, L.track.w, L.track.h, L.track.zoneX)
    else if (L.track.kind === "reverse") {
      ;(this.track as ReverseHighway).layout(L.track)
      this.shotBar?.layout(L.track, L)
    }
    else (this.track as RhythmHighway).layout(L.track, w, L.view.y + L.view.h, h)
    // landscape: the context word sits left of the special button
    if (L.track.kind === "lane") this.ctxTag.setPosition(w - 6 - (this.specialBtn ? 42 : 0), L.track.y - 2)
    else this.ctxTag.setVisible(false)
    this.momentum.layout(L.momentum.x, L.momentum.y, L.momentum.w)
    this.combo.layout(L.combo.x, L.combo.y)
    if (this.specialBtn) {
      // portrait: right of the receivers (mirror of the combo); landscape: above the right end of the track
      const sp = L.special ?? { x: w - 22, y: L.momentum.y - 2, r: 13 }
      this.specialBtn.layout(sp.x, sp.y, sp.r, "")
    }
    this.lastDevice = ""
    // banners and GOL centred on the play (landscape Reverse Highway: the pitch area left of the column)
    this.feedback.layout(L.playX !== undefined ? L.playX * 2 : w, 46, L.combo.y - (L.track.kind === "lane" ? 10 : -14), L.banner, L.goalY, L.orientation === "landscape" && L.track.kind === "reverse")
    this.pauseBtn.setPosition(w - 30, 2)
    this.pauseIcon.clear()
    if (L.track.kind === "reverse") {
      // arcade: small navy chamfered plate matching the score bug
      const px = w - 24, py = 4, pw = 20, ph = 20, k = 4
      const v = [px + k, py, px + pw - k, py, px + pw, py + k, px + pw, py + ph - k, px + pw - k, py + ph, px + k, py + ph, px, py + ph - k, px, py + k]
      fillConvex(this.pauseIcon.setDepth(30).fillStyle(0x0d1430, 1), v)
      this.pauseIcon.fillStyle(0x22336b, 1).fillRect(px + 2, py + 2, pw - 4, 7)
      this.pauseIcon.fillStyle(THEME.white, 1).fillRect(px + 6.5, py + 6, 2.5, 8).fillRect(px + 11, py + 6, 2.5, 8)
    } else {
      drawPanel(this.pauseIcon, w - 26, 4, 22, 18, THEME.graphite)
      this.pauseIcon.fillStyle(THEME.white, 1).fillRect(w - 19, 9, 3, 8).fillRect(w - 13, 9, 3, 8)
    }
    // countdown in its own free spot above the track (never over the receivers or the state chip)
    this.countdown.setPosition(L.zones?.countdownX ?? (L.track.kind === "reverse" ? L.track.cx : w / 2), L.zones ? L.zones.countdownY : Math.round(h * 0.37))
    if (this.signals) {
      this.signals.rightInset = this.specialBtn ? 42 : 0
      this.signals.layout(L)
    }
  }

  update(): void {
    const s = this.cfg.session
    const real = performance.now()
    const dt = Math.min(0.1, (real - (this.lastReal || real)) / 1000)
    this.lastReal = real
    const now = s.renderTimeMs
    const next = this.track.next()
    // columns switch meaning together with the queue: the earliest pending note sets the context
    const ctx = next ? next.context : s.state.context
    const actions = laneActionsFor(ctx)
    this.buttons.forEach((b, i) => b.setAction(actions[i]))
    const counter = ctx === "ATTACK" && s.state.intensity === "counter"
    const tag = ctx === "ATTACK" ? (counter ? "CONTRA-ATAQUE" : "ATAQUE") : ctx === "DEFENSE" ? "DEFESA" : ctx === "CONTESTED" ? "DISPUTA" : ctx === "CRITICAL_SAVE" ? "DEFESA CRÍTICA" : "BOLA PARADA"
    const tagColor = ctx === "ATTACK" ? TOKENS.color.yellow : ctx === "DEFENSE" ? TOKENS.color.blue : ctx === "CRITICAL_SAVE" ? TOKENS.color.danger : TOKENS.color.white
    if (!(this.track instanceof RhythmTrack)) {
      this.track.setActions(actions)
      this.track.setTag(tag, tagColor, ctx === "CRITICAL_SAVE")
    } else {
      if (this.ctxTag.text !== tag) this.ctxTag.setText(tag)
      this.ctxTag.setTint(tagColor)
    }
    for (const b of this.buttons) b.sustain = s.rhythm.queue.items.some((c) => c.holding && c.lane === b.lane)
    for (const b of this.buttons) b.update(!!next && next.lane === b.lane && next.idealMs - now < s.rhythm.difficulty.leadMs * 0.35)
    // the precision bar runs first: it decides whether the critical DEFESA note is drawn as a bar
    this.shotBar?.update(now, real, this.cfg.reducedMotion)
    if (this.track instanceof ReverseHighway) this.track.hideId = this.shotBar?.hideId ?? -1
    if (this.signals) this.signals.suppress = !!this.shotBar?.active
    this.track.update(now, real, this.cfg.reducedMotion)
    // prototype: the proposal shows the state itself (the old tag would say it twice)
    const centerBanner = this.feedback.update(real)
    this.signals?.update(now, real, (v) => {
      if (this.track instanceof RhythmTrack) this.ctxTag.setVisible(v)
      else this.track.setTag(v ? tag : "", tagColor, ctx === "CRITICAL_SAVE")
    }, centerBanner)
    this.momentum.update(s.state.momentum, dt, real)
    this.combo.update(s.rhythm.combo.combo, real)
    if (this.specialBtn && s.special) this.specialBtn.update(real, now, s.special.fill, s.special.ready ? s.special.candidate() : s.special.candidate(), now < s.special.cooldownUntil, this.cfg.reducedMotion)
    this.updateDeviceLabels()
    this.board.update(s.state.score, s.state.minute, real)
    this.guide?.update(s.state, viewW(this), this.L.banner)
    const lc = s.lifecycle
    this.pauseMenu.update(lc.state === "paused")
    // the controller drives the pause menu like the other menus (A confirms, B goes back)
    const pad = services(this).menuPad
    if (pad) pad.overlay = this.pauseMenu.visible
    const left = lc.countdownLeft(real)
    if (lc.state === "countdown") {
      const n = Math.ceil(left / 1000)
      this.countdown.setVisible(true).setText(String(n)).setTint(THEME.yellow)
      if (n !== this.lastCount) {
        this.lastCount = n
        services(this).audio.play("count")
      }
    } else {
      if (this.lastCount > 0) services(this).audio.play("count_go")
      this.lastCount = -1
      this.countdown.setVisible(false)
    }
  }

  /** Keys on the buttons follow the device in use: A S ESQ DIR (keys + mouse buttons), LT LB RB RT / L2 L1 R1 R2, or nothing on touch. */
  private updateDeviceLabels(): void {
    const dev = this.cfg.device?.() ?? (this.sys.game.device.input.touch ? "touch" : "keyboard")
    const icons = services(this).settings.data.padIcons
    const fam = dev === "gamepad" ? (icons === "auto" ? familyOf(this.cfg.padId?.() ?? "") : icons) : null
    const sig = dev + ":" + (fam ?? "")
    if (sig === this.lastDevice) return
    this.lastDevice = sig
    const keyName = (code: string) => (code === "Space" ? "ESP" : code.replace(/^Key|^Digit/, ""))
    if (dev === "gamepad" && fam) {
      const L = PAD_LABELS[fam]
      this.buttons.forEach((b, i) => b.setKeyLabel(L.lanes[i]))
      this.specialBtn?.setKeyLabel(L.special)
      if (this.shotBar) this.shotBar.keys = [...L.lanes]
    } else if (dev === "keyboard") {
      this.buttons.forEach((b, i) => b.setKeyLabel(LANE_KEY_LABEL[i]))
      this.specialBtn?.setKeyLabel(keyName(services(this).settings.data.specialKey))
      if (this.shotBar) this.shotBar.keys = ["A", "S", "MOUSE ESQ", "MOUSE DIR"]
    } else {
      this.buttons.forEach((b) => b.setKeyLabel(""))
      this.specialBtn?.setKeyLabel("")
      if (this.shotBar) this.shotBar.keys = ["TOQUE", "TOQUE", "TOQUE CHUTE", "TOQUE DEFESA"]
    }
  }

  private cleanup(): void {
    const pad = services(this).menuPad
    if (pad) pad.overlay = false
    if (this.settingsDone) {
      this.game.events.off("p90:settings-closed", this.settingsDone)
      this.settingsDone = null
      if (this.scene.isActive("Settings")) this.scene.stop("Settings")
    }
    this.pauseMenu.destroy()
    this.unsub.forEach((u) => u())
    this.unsub = []
    this.shotBar?.destroy()
    this.shotBar = null
    this.guide?.dispose()
  }
}
