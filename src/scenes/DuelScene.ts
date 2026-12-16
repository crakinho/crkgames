import Phaser from "phaser"
import { viewW, viewH } from "../app/RenderScale"
import { services } from "../app/Services"
import { DIFFICULTIES } from "../config/difficulty.config"
import { MUSIC } from "../config/music.config"
import { MusicTransport } from "../audio/music/MusicTransport"
import { identityOf } from "../audio/music/MusicIdentity"
import { Synth } from "../audio/music/Synth"
import { RhythmDuel , type DuelTurnResult } from "../cup/duel"
import { teamById } from "../data"
import { InputManager } from "../input/InputManager"
import { laneActionsFor } from "../rhythm/ActionContextResolver"
import { TrainingSession, type LoopResult } from "../training/TrainingSession"
import { LANES, type Lane } from "../types/commands"
import { ActionButton } from "../ui/components/ActionButton"
import { ReverseHighway } from "../ui/components/ReverseHighway"
import { RhythmTrack } from "../ui/components/RhythmTrack"
import { hudLayout } from "../ui/layout/HudLayout"
import { THEME, drawPanel } from "../ui/theme/Theme"
import { MenuBackdrop } from "./MenuBackdrop"
import { FONT } from "../ui/theme/Typography"

export interface DuelSceneData {
  matchId: string
  /** The CPU team. */
  opponent: string
  /** Carried between turns (the scene restarts for each turn). */
  duel?: RhythmDuel
}

/** What the duel hands back to the cup. */
export interface DuelOutcome {
  matchId: string
  winnerSide: 0 | 1
  hits: [number, number]
  rounds: number
  byPrecision: boolean
}

/** Pause after a turn's verdict before the next turn (ms). */
const VERDICT_MS = 1100

/**
 * DUELO DE RITMO (COPA): a knockout still level after the golden-goal extra time. Alternate sudden
 * death on the rhythm engine of the Treino: one short phrase for the player (any note below BOM
 * fails it), then the CPU's turn (it plays the phrase by itself and may miss a note). The scene
 * restarts for every turn; the rules live in RhythmDuel.
 */
export class DuelScene extends Phaser.Scene {
  private d!: DuelSceneData
  private duel!: RhythmDuel
  /** The CPU's simulated turn (null on the player's turn). */
  private cpuTurn: DuelTurnResult | null = null
  private session: TrainingSession | null = null
  private track: ReverseHighway | RhythmTrack | null = null
  private buttons: ActionButton[] = []
  private input2: InputManager | null = null
  private music: MusicTransport | null = null
  private realStart = 0
  private countText!: Phaser.GameObjects.BitmapText
  private verdict!: Phaser.GameObjects.BitmapText
  private lastBeat = -1
  private done = false
  private backdrop!: MenuBackdrop

  constructor() {
    super("Duel")
  }

  init(data: DuelSceneData): void {
    this.d = data
    this.session = null
    this.track = null
    this.buttons = []
    this.input2 = null
    this.music = null
    this.lastBeat = -1
    this.done = false
  }

  create(): void {
    const svc = services(this)
    const cup = svc.cup.cup
    if (!cup) {
      this.scene.start("MainMenu")
      return
    }
    this.duel = this.d.duel ?? new RhythmDuel(cup.seed, this.d.matchId, cup.difficulty, this.d.opponent)
    this.backdrop = new MenuBackdrop(this)
    const st = svc.settings.data
    const w = viewW(this)
    const h = viewH(this)
    const duel = this.duel
    const player = duel.turn === "player"
    const phrase = duel.phrase(player ? 0 : 1)
    const s = new TrainingSession({ phrase, variant: "A", difficulty: duel.card, speed: duel.tempo, mode: player ? "loop" : "demo", maxLoops: 1 })
    // the CPU's turn is its simulated execution: the note it misses (if any) is not played
    this.cpuTurn = player ? null : duel.cpuTurn(s.mainNotes)
    if (this.cpuTurn && !this.cpuTurn.ok) s.opts.demoMiss = this.cpuTurn.missNote
    this.session = s
    s.rhythm.latency.offsetMs = st.latencyByDevice?.touch ?? st.latencyMs ?? 0
    const L = hudLayout(w, h, true, true)
    this.add.rectangle(0, 0, w, h, 0x05070f, 0.55).setOrigin(0, 0).setDepth(5)
    this.track = L.track.kind === "reverse" ? new ReverseHighway(this, s.rhythm) : new RhythmTrack(this, s.rhythm, true)
    if (L.track.kind === "reverse") (this.track as ReverseHighway).layout(L.track)
    else if (L.track.kind === "lane") (this.track as RhythmTrack).layout(L.track.x, L.track.y, L.track.w, L.track.h, L.track.zoneX)
    const showKeys = !this.sys.game.device.input.touch
    const press = (lane: Lane, ts: number) => player && this.session?.press(lane, this.toTime(ts))
    const release = (lane: Lane, ts: number) => player && this.session?.release(lane, this.toTime(ts))
    for (const l of LANES) this.buttons.push(new ActionButton(this, l, press, true, release))
    this.buttons.forEach((b, i) => b.layout(L.buttons[i].x, L.buttons[i].y, L.buttons[i].w, L.buttons[i].h, showKeys))
    const actions = laneActionsFor(s.context)
    this.buttons.forEach((b, i) => b.setAction(actions[i]))
    const who = player ? "SUA VEZ" : "VEZ DA CPU"
    const whoColor = player ? THEME.yellow : THEME.red
    if (this.track instanceof ReverseHighway) {
      this.track.setActions(actions)
      // the big turn banner already says whose turn it is
      this.track.setTag("", whoColor, false)
    }
    // duel scoreboard: hits of each side, round, whose turn
    const P = L.orientation === "portrait"
    const me = teamById(svc.cup.cup!.team)
    const cpu = teamById(this.d.opponent)
    const g = this.add.graphics().setDepth(40)
    const bw = P ? 250 : 300
    const bx = Math.round(w / 2 - bw / 2)
    drawPanel(g, bx, 4, bw, 40, THEME.graphite, undefined, whoColor)
    this.add.bitmapText(w / 2, 13, FONT.label, `DUELO DE RITMO  RODADA ${duel.round}${duel.tempo > 1 ? `  ${Math.round(duel.tempo * 100)}%` : ""}`, 8).setOrigin(0.5, 0.5).setDepth(41).setTint(THEME.yellow)
    this.add.image(bx + 16, 30, "ui", me.crest).setDepth(41)
    this.add.image(bx + bw - 16, 30, "ui", cpu.crest).setDepth(41)
    this.add.bitmapText(bx + 30, 30, FONT.label, me.short, 11).setOrigin(0, 0.5).setDepth(41)
    this.add.bitmapText(bx + bw - 30, 30, FONT.label, cpu.short, 11).setOrigin(1, 0.5).setDepth(41)
    this.add.bitmapText(w / 2, 30, FONT.display, `${duel.hits[0]} - ${duel.hits[1]}`, 18).setOrigin(0.5, 0.5).setDepth(41)
    // turn banner, big and in the turn's colour (also over the track in landscape)
    const turnY = P ? 62 : 56
    this.add.bitmapText(w / 2, turnY, FONT.display, who, P ? 22 : 18).setOrigin(0.5, 0.5).setDepth(41).setTint(whoColor)
    this.add.bitmapText(w / 2, turnY + (P ? 18 : 15), FONT.label, `${phrase.name}  ${DIFFICULTIES[duel.card].label}`, 8).setOrigin(0.5, 0.5).setDepth(41).setAlpha(0.8)
    this.countText = this.add.bitmapText(w / 2, h * 0.32, FONT.display, "", 44).setOrigin(0.5, 0.5).setDepth(90).setTint(whoColor)
    this.verdict = this.add.bitmapText(w / 2, h * 0.4, FONT.display, "", 26).setOrigin(0.5, 0.5).setDepth(91).setVisible(false)
    s.bus.on("COMMAND_EVALUATED", ({ judgement, command }) => {
      this.track?.judge(judgement, performance.now(), command)
      const kind = judgement === "perfect" ? "perfect" : judgement === "great" || judgement === "good" ? "hit" : "miss"
      this.buttons[command.lane]?.result(kind)
      if (command.kind === "chord" && command.lane2 !== undefined) this.buttons[command.lane2]?.result(kind)
    })
    s.bus.on("INPUT_PRESSED", ({ lane }) => {
      this.buttons[lane].flash()
      this.buttons[lane].held = true
      this.track?.onPress(lane, performance.now())
    })
    s.bus.on("INPUT_RELEASED", ({ lane }) => {
      this.buttons[lane].held = false
      this.track?.onRelease(lane)
    })
    s.bus.on("HOLD_ENDED", ({ command, result }) => this.track?.onHoldEnded?.(command, result, performance.now()))
    s.bus.on("TRAINING_LOOP", (r) => this.onTurn(r))
    // keyboard / controller (touch goes through the buttons); the CPU's turn ignores the player
    this.input2 = new InputManager(() => this.leave(), () => {}, { specialKey: st.specialKey, padMap: st.padMap, thresholds: { press: st.triggerPress, release: st.triggerRelease } })
    this.input2.onPress((l, ts, device) => {
      if (!player || !this.session) return
      this.session.rhythm.latency.offsetMs = st.latencyByDevice?.[device] ?? st.latencyMs ?? 0
      this.session.press(l, this.toTime(ts))
    })
    this.input2.onRelease((l, ts) => player && this.session?.release(l, this.toTime(ts)))
    this.input2.mouseIgnore = () => this.input.hitTestPointer(this.input.activePointer).some((o) => !this.buttons.some((b) => b.zone === o))
    this.startMusic()
    svc.menuMusic.stop()
    this.realStart = this.master(performance.now())
    this.events.once("shutdown", () => this.teardown())
  }

  private master(perf: number): number {
    const sync = services(this).audioSync
    return sync.attached ? sync.map(perf) : perf
  }

  private toTime(realTs: number): number {
    const ts = Math.abs(realTs - performance.now()) > 5000 ? performance.now() : realTs
    return this.master(ts) - this.realStart
  }

  private startMusic(): void {
    const s = this.session!
    const sm = this.sound
    const st = services(this).settings.data
    if (!(sm instanceof Phaser.Sound.WebAudioSoundManager) || !st.audioOn) return
    const synth = new Synth(sm.context)
    const t = new MusicTransport(synth, {
      matchNow: () => Math.max(s.timeMs, this.master(performance.now()) - this.realStart),
      audioNow: services(this).audioSync.attached ? () => services(this).audioSync.audioAt(performance.now()) : undefined,
      running: () => true,
      snapshot: () => ({ level: 1, combo: Math.min(9, s.rhythm.combo.combo), errorStreak: 0, mode: "play" }),
      pending: () => s.rhythm.queue.items,
      cues: () => st.audioCues,
      audioOffsetMs: () => st.audioOffsetMs,
      levels: () => ({ master: st.masterVolume, music: st.musicVolume * MUSIC.bus.music * 0.8, crowd: 0 }),
    })
    t.identity = identityOf(st.musicIdentity).id
    s.bus.on("COMMAND_EVALUATED", ({ command }) => t.onJudged(command))
    t.start()
    t.motif(s.opts.phrase.signature, s.loopStart(0), false)
    this.music = t
  }

  /** The turn's phrase is over: verdict, then the next turn or the end of the duel. */
  private onTurn(r: LoopResult): void {
    if (this.done) return
    this.done = true
    const ok = r.completed
    this.verdict.setText(ok ? "ACERTOU!" : "ERROU!").setTint(ok ? THEME.yellow : THEME.red).setVisible(true)
    // timing quality of the turn: the player's own accuracy, or the CPU's simulated one
    const precision = this.cpuTurn ? this.cpuTurn.precision : r.accuracy / 100
    const decided = this.duel.report(ok, precision)
    this.time.delayedCall(VERDICT_MS, () => {
      if (!decided) {
        this.scene.restart({ ...this.d, duel: this.duel })
        return
      }
      const outcome: DuelOutcome = { matchId: this.d.matchId, winnerSide: this.duel.winner!, hits: [this.duel.hits[0], this.duel.hits[1]], rounds: this.duel.round, byPrecision: this.duel.byPrecision }
      this.scene.start("Cup", { duel: outcome })
    })
  }

  /** Leaving the duel: back to the cup; the duel starts over from round 1 next time. */
  private leave(): void {
    this.scene.start("Cup")
  }

  private teardown(): void {
    this.music?.dispose()
    this.music = null
    this.input2?.dispose()
    this.input2 = null
    this.input.keyboard?.removeAllListeners()
  }

  update(_t: number, delta: number): void {
    this.backdrop?.update(delta)
    const s = this.session
    if (!s || !this.track) return
    const real = performance.now()
    const target = this.master(real) - this.realStart
    if (target > s.timeMs) s.update(target - s.timeMs)
    const left = Math.ceil((s.startMs - s.timeMs) / s.beatMs)
    if (left > 0 && left <= 4) this.countText.setVisible(true).setText(String(left))
    else this.countText.setVisible(false)
    const sync = services(this).audioSync
    const ahead = sync.attached ? 120 : 0
    const k = Math.floor((s.timeMs + ahead) / s.beatMs)
    if (k !== this.lastBeat && k * s.beatMs < s.startMs) {
      const perfAt = this.realStart + k * s.beatMs - (sync.attached ? sync.correction : 0)
      services(this).audio.playAt("count", perfAt, sync.attached ? (p) => sync.audioAt(p) : null, 0.6)
    }
    this.lastBeat = k
    const next = this.track.next()
    for (const b of this.buttons) b.sustain = s.rhythm.queue.items.some((c) => c.holding && c.lane === b.lane)
    for (const b of this.buttons) b.update(!!next && next.lane === b.lane && next.idealMs - s.timeMs < s.rhythm.difficulty.leadMs * 0.35)
    this.track.update(s.timeMs, real, services(this).settings.data.reducedMotion)
  }
}
