import { ActionFraming } from "../camera/ActionFraming"
import { CUP } from "../config/cup.config"
import { ChaseProjection } from "../rendering/chase/ChaseProjection"
import { ChaseWorldRenderer } from "../rendering/chase/ChaseWorldRenderer"
import { SideProjection } from "../rendering/side/SideProjection"
import { SideWorldRenderer } from "../rendering/side/SideWorldRenderer"
import { VoxelMatchRenderer } from "../rendering/voxel/VoxelMatchRenderer"
import type { Variant } from "../storage/SettingsStorage"
import { LAST_REPLAY_KEY, recordOf } from "../match/MatchReplay"
import { matchKits } from "../data/kits"
import { webStore } from "../platform/Storage"
import { startMatchMusic } from "../audio/music/MatchMusic"
import type { MusicTransport } from "../audio/music/MusicTransport"
import Phaser from "phaser"
import { webLifecycle } from "../platform/Lifecycle"
import { CATALOG_VERSION } from "../rhythm/playbook/catalog"
import { REVERSE } from "../config/reverse.config"
import { RS, setRenderScale, viewW, viewH } from "../app/RenderScale"
import { services } from "../app/Services"
import { CrowdAudio } from "../audio/CrowdAudio"
import { Announcer } from "../audio/Announcer"
import { MatchHaptics } from "../haptics/MatchHaptics"
import { CameraController } from "../camera/CameraController"
import { cameraTargetFor, cameraZoomFor } from "../camera/CameraFollow"
import { CAMERA } from "../config/camera.config"
import type { DifficultyId } from "../config/difficulty.config"
import { opponentFor, teamById } from "../data"
import { DebugOverlay } from "../debug/DebugOverlay"
import { runDebugCommand } from "../debug/DebugCommands"
import { InputManager } from "../input/InputManager"
import { MatchSession } from "../match/MatchSession"
import { WorldProjection } from "../rendering/WorldProjection"
import { WorldRenderer } from "../rendering/WorldRenderer"
import { THEME } from "../ui/theme/Theme"
import { TOKENS } from "../ui/theme/tokens"
import { hudLayout } from "../ui/layout/HudLayout"
import type { TeamData } from "../types/football"
import type { HUDData } from "./HUDScene"
import { HitParticles } from "../ui/components/HitParticles"
import { FIELD, HALF_W } from "../config/field.config"

export interface MatchSceneData {
  home: string
  away: string
  difficulty: DifficultyId
  duration: number
  tutorial?: boolean
  seed?: number
  /** COPA: the cup match being played (results go back to the cup, not to the Results screen). */
  cup?: { matchId: string; knockout: boolean }
}

/** What a COPA match hands back to the cup screen. */
export interface CupMatchOutcome {
  matchId: string
  score: [number, number]
  extraTime: boolean
  goldenGoal: boolean
}

/**
 * Presentation of a match: owns the session, feeds it real time and input, renders the world
 * and drives the camera. Game rules live in the session, not here.
 */
export class MatchScene extends Phaser.Scene {
  /** 0.10: missed notes per phrase this match (Results → Treino). */
  private phraseMisses = new Map<string, number>()
  private cfg!: MatchSceneData
  private session!: MatchSession
  private proj!: WorldProjection
  private world!: WorldRenderer | ChaseWorldRenderer | SideWorldRenderer | VoxelMatchRenderer
  private voxel: VoxelMatchRenderer | null = null
  private cam!: CameraController
  private input2!: InputManager
  private crowd!: CrowdAudio
  private announcer!: Announcer
  private haptics!: MatchHaptics
  private variant: Variant = "groove"
  /** Gameplay zoom (1 = layout scale); the camera zoom is this × RS. */
  private zoom = 1
  private reverse = false
  /** Landscape Reverse Highway: the play is centred left of the note column (px the camera shifts). */
  private playShift = 0
  private chase: ChaseProjection | null = null
  /** Reborn v0.7.0: fixed 2D side view (the default for the Reverse Highway; ?render=chase = the old one). */
  private side: SideProjection | null = null
  private framing: ActionFraming | null = null
  /** Adaptive match music (Tactical Groove only). */
  music: MusicTransport | null = null
  private debug: DebugOverlay | null = null
  private home!: TeamData
  private away!: TeamData
  private resizeTimer?: Phaser.Time.TimerEvent
  private finishing = false
  /** App lifecycle (platform adapter): hidden tab, lost focus, background → pause. */
  private offSuspend: (() => void) | null = null

  constructor() {
    super("Match")
  }

  init(data: MatchSceneData): void {
    this.cfg = data
    this.finishing = false
    this.debug = null
  }

  create(): void {
    const svc = services(this)
    // 0.11: the away side (or, failing that, the home side) changes kit when the colours clash
    const kits = matchKits(teamById(this.cfg.home), opponentFor(teamById(this.cfg.home).id, this.cfg.away))
    const home = kits.home
    const away = kits.away
    // ?seed=N (tests and bug reports) fixes the match; otherwise every match is new
    const urlSeed = Number(new URLSearchParams(location.search).get("seed"))
    const seed = this.cfg.seed ?? (Number.isInteger(urlSeed) && urlSeed > 0 ? urlSeed : Date.now() & 0x7fffffff)
    const q = new URLSearchParams(location.search)
    const urlVariant = q.get("variant") ?? (q.get("groove") === "0" ? "classic" : q.get("groove") === "1" ? "groove" : null)
    this.variant = (["reverse", "groove", "classic"].includes(urlVariant ?? "") ? urlVariant : svc.settings.data.variant) as Variant
    const groove = this.variant !== "classic"
    this.session = new MatchSession({ home, away, difficulty: this.cfg.difficulty, durationSec: this.cfg.duration, seed, latencyMs: svc.settings.data.latencyMs, latencyByDevice: svc.settings.data.latencyByDevice, groove, lineFormation: this.variant === "reverse" ? "3-4-3" : undefined, reverse: this.variant === "reverse", mastered: svc.mastery.masteredIds(this.cfg.difficulty), timeRef: svc.audioSync.attached ? svc.audioSync.map : undefined, extraTimeSec: this.cfg.cup?.knockout ? Math.round(this.cfg.duration * CUP.extraTime.fraction) : 0 })
    // 0.10: every phrase played to its last note feeds the mastery of that phrase; a clean one
    // gets a short gold seal on the track (and the first time it becomes DOMINADA, a small notice)
    this.phraseMisses.clear()
    if (!this.cfg.tutorial)
      this.session.bus.on("PHRASE_RESULT", (r) => {
        if (r.misses) this.phraseMisses.set(r.id, (this.phraseMisses.get(r.id) ?? 0) + r.misses)
        const { newlyMastered } = svc.mastery.record(r)
        if (r.completed) this.session.bus.emit("PHRASE_SEAL", { run: r.run, name: r.name, mastered: newlyMastered })
      })
    this.home = home
    this.away = away
    const st = svc.settings.data
    this.input2 = new InputManager(() => this.togglePause(), (code) => this.onKey(code), {
      specialKey: st.specialKey,
      padMap: st.padMap,
      thresholds: { press: st.triggerPress, release: st.triggerRelease },
      onSpecial: (ts, device) => this.session.specialReal(ts, device),
      // a controller that drops out mid-match pauses the game (fair resume with countdown)
      onPadLost: () => {
        if (this.session.lifecycle.state === "running") this.pause()
      },
      onDevice: (d) => this.game.events.emit("input-device", d),
    })
    if (!this.sys.game.device.input.touch) this.input2.device = "keyboard"
    // mouse clicks on the pause and special buttons stay interface clicks, not column presses
    this.input2.mouseIgnore = (x, y) => (this.scene.get("HUD") as unknown as { uiAt?: (x: number, y: number) => boolean }).uiAt?.(x, y) ?? false
    this.input2.onPress((t, ts, device, src) => this.session.pressReal(t, ts, device, src))
    this.input2.onRelease((t, ts, system, device, src) => this.session.releaseReal(t, ts, system, device, src))
    this.crowd = new CrowdAudio(svc.audio, this.session.bus)
    this.announcer = new Announcer(svc.audio, this.session.bus)
    // vibration: the controller when it is the device in use, else the phone (never on keyboard)
    svc.haptics.getPad = () => this.input2.pad.activePad()
    const target = (d: string) => (svc.haptics.target = d === "gamepad" ? "pad" : d === "touch" ? "phone" : "none")
    target(this.input2.device)
    this.game.events.on("input-device", target)
    this.events.once("shutdown", () => this.game.events.off("input-device", target))
    this.haptics = new MatchHaptics(svc.haptics, this.session.bus, this.session.rhythm)
    if (groove) this.music = startMatchMusic(this, this.session, svc.settings, svc.audioSync)
    svc.menuMusic.stop()
    this.session.bus.on("MATCH_FINISHED", () => this.finish())
    this.bindHighlights()
    this.buildPresentation()
    this.offSuspend = webLifecycle.onSuspend(() => this.pause())
    this.scale.on("resize", this.onResize, this)
    this.events.once("shutdown", () => this.cleanup())
    this.session.begin(performance.now())
  }

  /** World, camera, debug and HUD for the current screen shape (landscape or portrait). */
  private buildPresentation(): void {
    const w = viewW(this)
    const h = viewH(this)
    // Reverse Highway in both orientations: camera behind the team, notes rising in the middle
    this.reverse = this.variant === "reverse"
    // the same phrases (holds, chords, steps) in both orientations: only layout and projection change
    this.session.director.setPhrases(this.variant === "reverse")
    const L = hudLayout(w, h, this.reverse, true)
    this.playShift = L.playX !== undefined ? w / 2 - L.playX : 0
    this.proj = new WorldProjection(L.orientation)
    this.side = null
    const render = new URLSearchParams(location.search).get("render")
    if (render !== "side" && render !== "chase" && !this.voxel) {
      try {
        this.voxel = new VoxelMatchRenderer(this, this.session.state, [this.home, this.away], this.reverse)
      } catch (error) {
        // Older browsers without WebGL 2 keep the playable Reborn presentation.
        console.warn("Voxel renderer unavailable", error)
      }
    }
    const sideView = this.reverse && render !== "chase"
    if (this.voxel) {
      this.chase = null
      this.framing = null
      this.voxel.resize(L)
      this.voxel.reduced = services(this).settings.data.reducedMotion
      this.world = this.voxel
    } else if (sideView) {
      // Reborn v0.7.0: one renderer only (the chase renderer is not built at all)
      this.chase = null
      this.framing = null
      const hitY = "hitY" in L.track ? L.track.hitY : Math.round(h * 0.5)
      this.side = new SideProjection(w, h, hitY)
      const sw = new SideWorldRenderer(this, this.side, this.session.state, [this.home, this.away], RS)
      sw.reduced = services(this).settings.data.reducedMotion
      this.world = sw
    } else if (this.reverse) {
      // Reverse Highway: camera-relative perspective, full-screen pitch, fixed camera
      this.chase = new ChaseProjection(w, h, L.orientation === "landscape" ? REVERSE.landscapeHitFrac : REVERSE.hitFrac)
      this.framing = new ActionFraming(this.chase)
      this.framing.snap(this.session.state, this.session.alpha)
      const cw = new ChaseWorldRenderer(this, this.chase, this.session.state, [this.home, this.away])
      cw.reduced = services(this).settings.data.reducedMotion
      this.world = cw
    } else {
      this.chase = null
      this.framing = null
      this.world = new WorldRenderer(this, this.proj, this.session.state, [this.home, this.away], this.variant === "reverse")
      this.world.reduced = services(this).settings.data.reducedMotion
    }
    // the football has its own viewport: the command area never covers the pitch
    this.cameras.main.setViewport(L.view.x * RS, L.view.y * RS, L.view.w * RS, L.view.h * RS)
    this.zoom = 1
    if (this.reverse || this.voxel) this.cameras.main.setOrigin(0, 0).setZoom(RS)
    else this.cameras.main.setOrigin(0.5, 0.5).setZoom(RS)
    this.cam = new CameraController(L.view.w, L.view.h, { minX: 0, maxX: this.proj.width, minY: -110, maxY: this.proj.height + 40 })
    this.cam.bias = 0
    const b = this.session.state.ball.pos
    const c = this.proj.project(b.x, b.y)
    this.cam.snap(c.x, c.y)
    this.cameras.main.setBackgroundColor(this.voxel ? "rgba(0,0,0,0)" : THEME.graphite)
    if (this.voxel) this.cameras.main.setViewport(0, 0, w * RS, h * RS).setScroll(0, 0)
    if (this.reverse && !this.side && !this.voxel) {
      this.cam.snap(w / 2, h / 2)
      this.cameras.main.setScroll(0, 0)
    }
    if (!this.voxel || !this.debug) {
      this.debug = services(this).debug ? new DebugOverlay(this, this.session, this.voxel ?? this.side ?? this.chase ?? this.proj, this.cam) : null
    }
    const hud: HUDData = {
      session: this.session,
      press: (t, ts, src) => this.input2.press(t, ts, true, src),
      release: (t, ts, system, src) => this.input2.release(t, ts, system, "touch", src),
      special: this.session.special ? (ts) => this.input2.special(ts, "touch") : undefined,
      device: () => this.input2.device,
      padId: () => this.input2.pad.activeId,
      onPause: () => this.pause(),
      onResume: () => this.session.resume(performance.now()),
      onRestart: () => this.restart(),
      onQuit: () => this.quit(),
      tutorial: !!this.cfg.tutorial,
      cup: !!this.cfg.cup,
      reducedMotion: services(this).settings.data.reducedMotion,
      reverse: this.reverse,
      arcade: this.variant === "reverse",
    }
    this.scene.launch("HUD", hud)
    this.scene.bringToTop("HUD")
  }

  /** Rotating the phone pauses (fair resume with countdown) and rebuilds the presentation. */
  private onResize(): void {
    if (this.finishing) return
    this.resizeTimer?.remove()
    this.resizeTimer = this.time.delayedCall(120, () => {
      if (this.session.lifecycle.state === "running" && this.session.state.phase !== "finished") this.session.pause()
      this.scene.stop("HUD")
      if (!this.voxel) this.children.removeAll(true)
      this.cameras.main.setViewport(0, 0, viewW(this) * RS, viewH(this) * RS)
      this.time.delayedCall(30, () => {
        this.buildPresentation()
        // an automatic quality switch resumes by itself (with the usual countdown)
        if (this.autoResume) {
          this.autoResume = false
          if (this.session.lifecycle.state === "paused") this.session.resume(performance.now())
        }
      })
    })
  }

  /** Set by the automatic quality switch: resume after the rebuild instead of waiting on the pause menu. */
  private autoResume = false

  private onKey(code: string): void {
    if (!this.debug) return
    if (code === "Backquote" || code === "F2") this.debug.toggle()
    const r = runDebugCommand(this.session, code)
    if (r) this.debug.note = "debug: " + r
  }

  pause(): void {
    if (this.finishing) return
    this.session.pause()
  }

  private togglePause(): void {
    if (this.session.lifecycle.state === "paused") {
      // a confirmation or the settings open over the pause take the key first
      const hud = this.scene.get("HUD") as unknown as { menuBack?: () => boolean } | null
      if (hud?.menuBack?.()) return
      this.session.resume(performance.now())
    } else this.pause()
  }

  update(_time: number, delta: number): void {
    const real = performance.now()
    this.session.frame(real)
    if (this.session.lifecycle.state === "running") this.haptics.update(this.session.renderTimeMs)
    this.watchFrameRate(real)
    const s = this.session.state
    const dt = Math.min(0.05, delta / 1000)
    // v0.4: camera first, then the world, from the same interpolated positions: pitch, athletes and
    // ball are projected with this frame's camera (they used to lag it by one frame)
    if (this.framing && this.session.lifecycle.state === "running") this.framing.update(s, dt, this.session.alpha)
    this.world.update(s, this.session.alpha, real)
    this.drawHighlights(real)
    const next = this.nextCommand()
    if (next) this.world.mark(next.actorId, s.timeMs, true, this.laneColor(next.lane))
    else this.world.mark(-1, s.timeMs, false, THEME.white)
    const soon = next && next.idealMs - this.session.renderTimeMs < this.session.rhythm.difficulty.leadMs
    this.world.anticipate(soon ? next.action : null, next?.targetId ?? -1, next ? this.laneColor(next.lane) : THEME.white)
    // anticipation: the striker plants for the kick in the last instants before a shot / pass note
    const strike = next && (next.action === "shot" || next.action === "pass") && next.idealMs - this.session.renderTimeMs < 160 && next.idealMs - this.session.renderTimeMs > -40 && s.ball.ownerId === next.actorId
    this.world.windup(strike && next ? next.actorId : -1)
    this.voxel?.present(s, this.session.alpha)
    if (!this.framing && !this.side && !this.voxel) {
      if (this.session.lifecycle.state === "running") this.cam.update(cameraTargetFor(s, this.proj), dt)
      // same view center as a 1× viewport of the layout size (the camera zooms about its middle)
      const vp = this.cameras.main
      this.cameras.main.setScroll(this.cam.scrollX + this.playShift - (vp.width / RS) * (RS - 1) * 0.5, this.cam.scrollY - (vp.height / RS) * (RS - 1) * 0.5)
    }
    if (this.session.state.lines && !this.framing && !this.side && !this.voxel) {
      const cam = this.cameras.main
      const zt = cameraZoomFor(s, services(this).settings.data.reducedMotion)
      this.zoom += (zt - this.zoom) * Math.min(1, dt * CAMERA.zoom.speed)
      cam.setZoom(this.zoom * RS)
    }
    this.crowd.update(s, dt)
    this.debug?.update(delta)
  }

  /** AUTO quality: one-second frame-rate samples while the match runs. */
  private fpsSamples: number[] = []
  private fpsNextAt = 0
  private fpsFrames = 0

  /**
   * When AUTO quality sees the frame rate stay low (under 42 FPS for 6 s of play), the game
   * switches to 1× rendering once and remembers it for this device. The rebuild pauses and resumes
   * with the usual countdown, so the switch never costs a note.
   */
  private watchFrameRate(now: number): void {
    const st = services(this).settings
    if (st.data.quality !== "auto" || RS <= 1 || this.session.lifecycle.state !== "running" || this.session.state.timeMs < 4000) {
      this.fpsNextAt = now + 1000
      this.fpsFrames = 0
      return
    }
    this.fpsFrames++
    if (now < this.fpsNextAt) return
    this.fpsSamples.push(this.fpsFrames)
    this.fpsFrames = 0
    this.fpsNextAt = now + 1000
    if (this.fpsSamples.length > 6) this.fpsSamples.shift()
    if (this.fpsSamples.length === 6 && this.fpsSamples.reduce((a, b) => a + b, 0) / 6 < 42) {
      // v0.7.1: one step down: device scale → 2× (remembered); still low at 2× → 1× for this session
      if (RS > 2) st.set("autoLite", true)
      this.autoResume = true
      setRenderScale(RS > 2 ? 2 : 1)
      this.fpsSamples = []
      this.game.events.emit("render-scale")
    }
  }

  private laneColor(lane: number): number {
    return this.variant === "reverse" ? REVERSE.lanes[lane] : TOKENS.lane[lane]
  }

  private nextCommand() {
    let best
    for (const c of this.session.rhythm.queue.items) if (c.state === "pending" && (!best || c.idealMs < best.idealMs)) best = c
    return best
  }

  private finish(): void {
    if (this.finishing) return
    this.finishing = true
    const summary = this.session.summary()
    const svc = services(this)
    // records compare like with like: mode, difficulty and the chart version the notes came from
    const key = { mode: this.variant, difficulty: this.cfg.difficulty, chart: this.session.director.playbook ? CATALOG_VERSION : "0.8" }
    const rec = this.cfg.tutorial ? { record: false } : svc.stats.record(summary, key)
    // the last match's replay stays on the device (docs/PLAYBOOK.md: reproducing a match)
    if (!this.cfg.tutorial) webStore.set(LAST_REPLAY_KEY, JSON.stringify(recordOf(this.session)))
    if (this.cfg.tutorial) svc.settings.set("tutorialSeen", true)
    const cup = this.cfg.cup
    const st = this.session.state
    const outcome: CupMatchOutcome | null = cup ? { matchId: cup.matchId, score: [st.score[0], st.score[1]], extraTime: st.goldenGoal, goldenGoal: st.goldenGoalScored } : null
    this.time.delayedCall(2600, () => {
      this.scene.stop("HUD")
      if (outcome) this.scene.start("Cup", { outcome })
      else if (this.cfg.tutorial) this.scene.start("MainMenu")
      else this.scene.start("Results", { summary, home: this.cfg.home, away: this.cfg.away, replay: this.cfg, record: rec, practice: [...this.phraseMisses.entries()].sort((a, b) => b[1] - a[1])[0]?.[0], causes: { ...st.telemetry.causes } })
    })
  }

  private restart(): void {
    this.scene.stop("HUD")
    this.scene.restart({ ...this.cfg, seed: undefined })
  }

  private quit(): void {
    this.scene.stop("HUD")
    // COPA: leaving a match does not count it; it is played again from the cup screen
    this.scene.start(this.cfg.cup ? "Cup" : "MainMenu")
  }

  /** Field highlights for the plays that matter: short pixel flashes where they happen (the hit zone never moves). */
  private readonly hl = new HitParticles()
  private hlG: Phaser.GameObjects.Graphics | null = null
  private hlLast = 0
  private hlOff: (() => void)[] = []

  private bindHighlights(): void {
    const bus = this.session.bus
    const s = this.session.state
    const at = (x: number, y: number, z = 0) => (this.voxel ?? this.side ?? this.chase ?? this.proj).project(x, y, z)
    const reduced = () => services(this).settings.data.reducedMotion
    const fx = (kind: Parameters<HitParticles["spawn"]>[0], x: number, y: number, z: number, color: number, light: number) => {
      const p = at(x, y, z)
      this.hl.spawn(kind, performance.now(), p.x, p.y, Math.max(6, 14 * (p.s ?? 1)), color, light, p.x, reduced())
    }
    this.hlOff.push(
      bus.on("GOAL_SCORED", ({ side }) => {
        const gx = side === 0 ? FIELD.length : 0
        for (const dy of [-2.5, 0, 2.5]) fx("perfect", gx, HALF_W + dy, 1.2, side === 0 ? THEME.yellow : THEME.red, 0xffffff)
      }),
      bus.on("SHOT_RESOLVED", ({ outcome }) => {
        if (outcome === "catch" || outcome === "parry" || outcome === "post") fx("great", s.ball.pos.x, s.ball.pos.y, Math.max(0.5, s.ball.z), 0xffffff, 0x9fd7ff)
      }),
      bus.on("LINE_BROKEN", ({ side, receiverId }) => {
        const p = s.player(receiverId)
        if (p && side === 0) fx("great", p.pos.x, p.pos.y, 0.2, 0x20d065, 0x74f0a4)
      }),
      bus.on("DEFENSIVE_ACTION", ({ playerId, result }) => {
        const p = s.player(playerId)
        if (p && p.side === 0 && (result === "won" || result === "intercept" || result === "stopped")) fx("good", p.pos.x, p.pos.y, 0.3, 0xff3f8f, 0xff8fbd)
      }),
      // Visual v0.2/0.3 (presentation only, both renderers): reception cushion, strike flash at the
      // real contact point, keeper parry / post flash
      bus.on("BALL_TOUCH", ({ playerId, kind }) => {
        if (kind === "control") this.world.touch(playerId, s.timeMs)
      }),
      bus.on("PASS_STARTED", () => this.world.strike(s, false)),
      bus.on("SHOT_EXECUTED", () => this.world.strike(s, true)),
      bus.on("SHOT_RESOLVED", ({ outcome }) => this.world.shotResult(s, outcome)),
    )
  }

  private drawHighlights(real: number): void {
    if (!this.hlG || !this.hlG.scene) this.hlG = this.add.graphics().setDepth(9000)
    this.hlG.clear()
    this.hl.draw(this.hlG, real, this.hlLast ? real - this.hlLast : 16)
    this.hlLast = real
  }

  private cleanup(): void {
    this.voxel?.dispose()
    this.voxel = null
    this.hlOff.forEach((u) => u())
    this.hlOff = []
    this.offSuspend?.()
    this.offSuspend = null
    this.scale.off("resize", this.onResize, this)
    this.input2.dispose()
    this.crowd.dispose()
    this.announcer.dispose()
    this.haptics.dispose()
    this.music?.dispose()
    this.music = null
    this.session.dispose()
  }
}
