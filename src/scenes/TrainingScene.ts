import Phaser from "phaser"
import { bindLaneSurface, reverseLaneAt } from "../input/TouchInput"
import { MA, fillBox, metrics } from "../ui/modern/ModernTheme"
import { viewW, viewH } from "../app/RenderScale"
import { services } from "../app/Services"
import { DIFFICULTIES, type DifficultyId } from "../config/difficulty.config"
import { MUSIC } from "../config/music.config"
import { MusicTransport } from "../audio/music/MusicTransport"
import { Synth } from "../audio/music/Synth"
import { IDENTITIES, IDENTITY_IDS, type IdentityId } from "../audio/music/MusicIdentity"
import { InputManager } from "../input/InputManager"
import { laneActionsFor } from "../rhythm/ActionContextResolver"
import { PHRASES_09 as CATALOG_PHRASES } from "../rhythm/playbook/catalog"
import { previewPhrase, PREVIEW_ID } from "../training/preview"

// the editor's phrase (?treino=previa) joins the list first; it never counts for mastery
const PREVIEW = previewPhrase()
const PHRASES_09 = PREVIEW ? [PREVIEW, ...CATALOG_PHRASES] : CATALOG_PHRASES
import { masteryOf, type MasteryLevel } from "../rhythm/playbook/Mastery"
import { SCHOOLS, type School } from "../rhythm/playbook/profiles"
import { TEAMS } from "../data"
import { filterLabel, phrasesOf, type TrainingFilter } from "../training/filters"
import type { PhraseDef } from "../rhythm/playbook/types"
import { webStore } from "../platform/Storage"
import { TrainingSession, type LoopResult, type TrainingMode } from "../training/TrainingSession"
import { LANES, type Lane } from "../types/commands"
import { ActionButton } from "../ui/components/ActionButton"
import { Chooser } from "../ui/components/Chooser"
import { ComboCounter } from "../ui/components/ComboCounter"
import { PixelButton } from "../ui/components/PixelButton"
import { ReverseHighway } from "../ui/components/ReverseHighway"
import { RhythmTrack } from "../ui/components/RhythmTrack"
import { FocusNav } from "../ui/FocusNav"
import { hudLayout } from "../ui/layout/HudLayout"
import { THEME } from "../ui/theme/Theme"
import { TOKENS } from "../ui/theme/tokens"
import { MenuBackdrop } from "./MenuBackdrop"
import type { MatchSceneData } from "./MatchScene"
import { FONT } from "../ui/theme/Typography"

/** What the Treino remembers between visits (device storage). */

interface TrainingPrefs {
  school: TrainingFilter
  phrase: string
  difficulty: DifficultyId
  speed: number
  variant: string
  /** v0.6.6: musical identity of the practice (the three can be tried here). */
  music?: IdentityId
}

export interface TrainingSceneData {
  /** Practice view straight away (otherwise the setup). */
  play?: TrainingMode
  /** Preselect this phrase (from the results screen). */
  phrase?: string
  difficulty?: DifficultyId
  /** The match to go back to with the same settings (Results → Treino → JOGAR). */
  match?: MatchSceneData
}

const PREFS_KEY = "perfect90.training.v1"
const SPEEDS = [0.5, 0.75, 1]
const LEVEL_LABEL: Record<MasteryLevel, string> = { nova: "NOVA", aprendendo: "APRENDENDO", consistente: "CONSISTENTE", dominada: "DOMINADA" }
const LEVEL_COLOR: Record<MasteryLevel, number> = { nova: THEME.dim, aprendendo: THEME.white, consistente: THEME.blue, dominada: THEME.yellow }

function loadPrefs(): TrainingPrefs {
  const d: TrainingPrefs = { school: "todas", phrase: PHRASES_09[0].id, difficulty: "normal", speed: 1, variant: "A" }
  try {
    const raw = webStore.get(PREFS_KEY)
    if (!raw) return d
    const p = JSON.parse(raw) as Partial<TrainingPrefs>
    return {
      school: p.school && (p.school === "todas" || p.school in SCHOOLS || (p.school.startsWith("team:") && TEAMS.some((t) => `team:${t.id}` === p.school))) ? p.school : d.school,
      phrase: PHRASES_09.some((x) => x.id === p.phrase) ? p.phrase! : d.phrase,
      difficulty: p.difficulty && p.difficulty in DIFFICULTIES ? p.difficulty : d.difficulty,
      speed: SPEEDS.includes(p.speed ?? 0) ? p.speed! : d.speed,
      variant: typeof p.variant === "string" ? p.variant : "A",
      music: IDENTITY_IDS.includes(p.music as IdentityId) ? p.music : undefined,
    }
  } catch {
    return d
  }
}

/**
 * TREINO: one phrase at a time, away from the match (no opponent, no score). Setup: school,
 * phrase (with its mastery), difficulty, speed and variation; then VER (the phrase plays itself)
 * or TREINAR (loop, with early/late feedback). Full-speed loops count for the phrase's mastery.
 */
export class TrainingScene extends Phaser.Scene {
  private backdrop!: MenuBackdrop
  private data0: TrainingSceneData = {}
  private prefs!: TrainingPrefs
  // practice view
  private session: TrainingSession | null = null
  private track: ReverseHighway | RhythmTrack | null = null
  private buttons: ActionButton[] = []
  private combo: ComboCounter | null = null
  private input2: InputManager | null = null
  private music: MusicTransport | null = null
  private realStart = 0
  private timing!: Phaser.GameObjects.BitmapText
  private loopText!: Phaser.GameObjects.BitmapText
  private countText!: Phaser.GameObjects.BitmapText
  private lastBeat = -1

  constructor() {
    super("Training")
  }

  init(data: TrainingSceneData): void {
    this.data0 = data ?? {}
    this.session = null
    this.track = null
    this.buttons = []
    this.combo = null
    this.input2 = null
    this.music = null
    this.lastBeat = -1
  }

  create(): void {
    this.prefs = loadPrefs()
    if (PREVIEW && !this.data0.phrase) {
      this.prefs.phrase = PREVIEW.id
      this.prefs.school = "todas"
    }
    if (this.data0.phrase && PHRASES_09.some((p) => p.id === this.data0.phrase)) {
      this.prefs.phrase = this.data0.phrase
      this.prefs.school = "todas"
    }
    if (this.data0.difficulty) this.prefs.difficulty = this.data0.difficulty
    this.backdrop = new MenuBackdrop(this)
    if (this.data0.play) this.buildPractice(this.data0.play)
    else this.buildSetup()
    this.events.once("shutdown", () => this.teardown())
  }

  /** The phrases of a filter; "TODAS" also lists the editor's preview phrase when there is one. */
  private listOf(f: TrainingFilter): PhraseDef[] {
    return f === "todas" ? PHRASES_09 : phrasesOf(f)
  }

  private savePrefs(): void {
    webStore.set(PREFS_KEY, JSON.stringify(this.prefs))
  }

  private get phrase(): PhraseDef {
    return PHRASES_09.find((p) => p.id === this.prefs.phrase) ?? PHRASES_09[0]
  }

  // ------------------------------------------------------------------ setup
  private buildSetup(): void {
    const svc = services(this)
    const P = this.backdrop.portrait
    const ui = this.add.container(0, 0).setDepth(100)
    const hit = metrics(this).hit
    const w = viewW(this)
    const h = viewH(this)
    const cx = Math.round(w / 2)
    const panel = this.add.graphics()
    const panelW = Math.min(w - 10, P ? 262 : 400)
    fillBox(panel, cx - panelW / 2, 8, panelW, h - 16, MA.color.base, 0.94)
    ui.add(panel)
    ui.add(this.add.bitmapText(cx, P ? 26 : 24, FONT.display, "TREINO", 22).setOrigin(0.5, 0.5).setTint(MA.color.primary))
    // v0.6.6: a sixth row (TRILHA); the landscape rows close up a little to make room for it
    const rows = P ? [0.17, 0.31, 0.46, 0.58, 0.70, 0.82].map(t => Math.round(h * t)) : [42, 76, 100, 134, 168, 202]
    const labelX = P ? cx - 121 : cx - 185
    const label = (y: number, text: string) => ui.add(this.add.bitmapText(labelX, P ? y - 26 : y, FONT.label, text, 8).setOrigin(0, 0.5).setTint(MA.color.primary))
    const valueX = P ? cx : cx + 20
    const arrow = (x: number, y: number, t: string, cb: () => void) => ui.add(new PixelButton(this, x, y, { skin: "modern", width: Math.max(hit, 20), height: Math.max(hit, 20), label: t, color: THEME.panel, onClick: cb }))
    // school
    label(rows[0], "SELEÇÃO OU ESCOLA")
    const schoolText = this.add.bitmapText(valueX, rows[0], FONT.display, "", 11).setOrigin(0.5, 0.5)
    ui.add(schoolText)
    // phrase + mastery
    label(rows[1], "FRASE")
    const phraseText = this.add.bitmapText(valueX, rows[1] - 4, FONT.display, "", 11).setOrigin(0.5, 0.5)
    const levelText = this.add.bitmapText(valueX, rows[1] + 10, FONT.label, "", 8).setOrigin(0.5, 0.5)
    ui.add([phraseText, levelText])
    const span = P ? 108 : 120
    const schools: TrainingFilter[] = ["todas", ...TEAMS.map((t) => `team:${t.id}` as const), ...(Object.keys(SCHOOLS) as School[])]
    let variantChooser: Chooser<string> | null = null
    const paint = () => {
      schoolText.setText(filterLabel(this.prefs.school))
      const list = this.listOf(this.prefs.school)
      if (!list.some((p) => p.id === this.prefs.phrase)) this.prefs.phrase = list[0].id
      const p = this.phrase
      phraseText.setText(p.name)
      const m = masteryOf(svc.mastery.get(this.prefs.difficulty, p.id))
      levelText.setText(m.level === "nova" ? LEVEL_LABEL.nova : `${LEVEL_LABEL[m.level]}  ${m.score}`).setTint(LEVEL_COLOR[m.level])
      if (!p.variants?.some((v) => v.id === this.prefs.variant)) this.prefs.variant = "A"
      variantChooser?.destroy()
      variantChooser = null
      if (p.variants?.length) {
        variantChooser = new Chooser<string>(this, P ? cx - 121 : cx - 100, rows[4], ["A", ...p.variants.map((v) => v.id)].map((v) => ({ label: v, value: v })), this.prefs.variant, P ? 78 : 80, (v) => {
          this.prefs.variant = v
          this.savePrefs()
        }, true, hit)
        ui.add(variantChooser)
      }
      varLabel.setVisible(!!variantChooser)
      this.savePrefs()
    }
    arrow(valueX - span, rows[0], "<", () => {
      this.prefs.school = schools[(schools.indexOf(this.prefs.school) + schools.length - 1) % schools.length]
      svc.audio.play("ui_click")
      paint()
    })
    arrow(valueX + span, rows[0], ">", () => {
      this.prefs.school = schools[(schools.indexOf(this.prefs.school) + 1) % schools.length]
      svc.audio.play("ui_click")
      paint()
    })
    const stepPhrase = (d: number) => {
      const list = this.listOf(this.prefs.school)
      const i = list.findIndex((p) => p.id === this.prefs.phrase)
      this.prefs.phrase = list[(i + d + list.length) % list.length].id
      svc.audio.play("ui_click")
      paint()
    }
    arrow(valueX - span, rows[1], "<", () => stepPhrase(-1))
    arrow(valueX + span, rows[1], ">", () => stepPhrase(1))
    // difficulty, speed, variation
    const chipX = P ? cx - 121 : cx - 100
    const chipW = P ? 78 : 80
    const chipLabel = (y: number, text: string) => ui.add(this.add.bitmapText(labelX, P ? y - 12 : y + hit / 2, FONT.label, text, 8).setOrigin(0, 0.5).setTint(MA.color.primary))
    chipLabel(rows[2], "DIFICULDADE")
    ui.add(new Chooser<DifficultyId>(this, chipX, rows[2], (Object.keys(DIFFICULTIES) as DifficultyId[]).map((k) => ({ label: DIFFICULTIES[k].label, value: k })), this.prefs.difficulty, chipW, (v) => {
      this.prefs.difficulty = v
      paint()
    }, true, hit))
    chipLabel(rows[3], "VELOCIDADE")
    ui.add(new Chooser<number>(this, chipX, rows[3], SPEEDS.map((s) => ({ label: `${Math.round(s * 100)}%`, value: s })), this.prefs.speed, chipW, (v) => {
      this.prefs.speed = v
      this.savePrefs()
    }, true, hit))
    const varLabel = this.add.bitmapText(labelX, P ? rows[4] - 12 : rows[4] + hit / 2, FONT.label, "VARIAÇÃO", 8).setOrigin(0, 0.5).setTint(MA.color.primary)
    ui.add(varLabel)
    chipLabel(rows[5], "TRILHA")
    ui.add(new Chooser<IdentityId>(this, chipX, rows[5], IDENTITY_IDS.map((k) => ({ label: IDENTITIES[k].short, value: k })), this.prefs.music ?? svc.settings.data.musicIdentity, chipW, (v) => {
      this.prefs.music = v
      this.savePrefs()
    }, true, hit))
    paint()
    // buttons
    const by = P ? h - 32 : 250
    const back = () => {
      if (this.data0.match) this.scene.start("Match", this.data0.match)
      else this.scene.start("MainMenu")
    }
    ui.add(new PixelButton(this, P ? cx - 84 : cx - 120, by, { skin: "modern", width: P ? 70 : 90, height: Math.max(hit, 22), label: this.data0.match ? "JOGAR" : "VOLTAR", color: THEME.panel, onClick: back }))
    ui.add(new PixelButton(this, P ? cx - 4 : cx - 10, by, { skin: "modern", width: P ? 70 : 100, height: Math.max(hit, 22), label: "VER", color: THEME.panel, onClick: () => this.go("demo") }))
    ui.add(new PixelButton(this, P ? cx + 82 : cx + 112, by, { skin: "modern", width: P ? 84 : 110, height: Math.max(hit, 24), label: "TREINAR", color: THEME.yellow, textColor: THEME.ink, onClick: () => this.go("loop") }))
    new FocusNav(this, back)
  }

  private go(mode: TrainingMode): void {
    services(this).audio.play("ui_click")
    this.savePrefs()
    this.scene.restart({ ...this.data0, play: mode, phrase: this.prefs.phrase, difficulty: this.prefs.difficulty })
  }

  // ------------------------------------------------------------------ practice
  private buildPractice(mode: TrainingMode): void {
    const svc = services(this)
    const st = svc.settings.data
    const w = viewW(this)
    const h = viewH(this)
    const p = this.phrase
    const s = new TrainingSession({ phrase: p, variant: this.prefs.variant, difficulty: this.prefs.difficulty, speed: mode === "demo" ? Math.min(1, this.prefs.speed) : this.prefs.speed, mode })
    this.session = s
    s.rhythm.latency.offsetMs = st.latencyByDevice?.touch ?? st.latencyMs ?? 0
    const L = hudLayout(w, h, true, true)
    this.add.rectangle(0, 0, w, h, 0x05070f, 0.55).setOrigin(0, 0).setDepth(5)
    this.track = L.track.kind === "reverse" ? new ReverseHighway(this, s.rhythm) : new RhythmTrack(this, s.rhythm, true)
    if (L.track.kind === "reverse") (this.track as ReverseHighway).layout(L.track)
    else if (L.track.kind === "lane") (this.track as RhythmTrack).layout(L.track.x, L.track.y, L.track.w, L.track.h, L.track.zoneX)
    const showKeys = !this.sys.game.device.input.touch
    const press = (lane: Lane, ts: number, source?: string) => mode === "loop" && this.session?.press(lane, this.toTime(ts), source)
    const release = (lane: Lane, ts: number, system: boolean, source?: string) => mode === "loop" && this.session?.release(lane, this.toTime(ts), system, source)
    for (const l of LANES) this.buttons.push(new ActionButton(this, l, press, true, release))
    // v0.7.1: touches on the visible track press its columns (same route as the buttons)
    if (L.track.kind === "reverse") {
      const tr = L.track
      bindLaneSurface(this, (x, y) => reverseLaneAt(tr, x, y), press)
    }
    const trackBottom = L.track.kind === "reverse" ? L.track.bottomY : undefined
    this.buttons.forEach((b, i) => b.layout(L.buttons[i].x, L.buttons[i].y, L.buttons[i].w, L.buttons[i].h, showKeys, trackBottom))
    this.combo = new ComboCounter(this, true, L.track.kind !== "reverse")
    this.combo.layout(L.combo.x, L.combo.y)
    const actions = laneActionsFor(s.context)
    this.buttons.forEach((b, i) => b.setAction(actions[i]))
    if (this.track instanceof ReverseHighway) {
      this.track.setActions(actions)
      this.track.setTag(mode === "demo" ? "DEMONSTRAÇÃO" : "TREINO", mode === "demo" ? TOKENS.color.white : TOKENS.color.yellow, false)
    } else this.add.bitmapText(w - 8, (L.track as { y: number }).y - 2, FONT.display, mode === "demo" ? "DEMONSTRAÇÃO" : "TREINO", 11).setOrigin(1, 1).setDepth(40).setTint(mode === "demo" ? TOKENS.color.white : TOKENS.color.yellow)
    // top: phrase, loop result, timing
    const top = L.orientation === "portrait" ? 14 : 12
    this.add.bitmapText(8, top, FONT.display, `${p.name}${this.prefs.variant !== "A" ? " " + this.prefs.variant : ""}`, 11).setOrigin(0, 0.5).setDepth(40).setTint(THEME.yellow)
    this.add.bitmapText(8, top + 13, FONT.label, `${DIFFICULTIES[this.prefs.difficulty].label}  ${Math.round(s.bpm)} BPM${this.prefs.speed < 1 && mode === "loop" ? `  ${Math.round(this.prefs.speed * 100)}%` : ""}`, 8).setOrigin(0, 0.5).setDepth(40).setAlpha(0.8)
    this.loopText = this.add.bitmapText(8, top + 26, FONT.label, "", 8).setOrigin(0, 0.5).setDepth(40)
    const ty = L.track.kind === "reverse" ? (L.track as { hitY: number }).hitY + 34 : h * 0.45
    this.timing = this.add.bitmapText(w / 2, ty, FONT.display, "", 11).setOrigin(0.5, 0.5).setDepth(40)
    this.countText = this.add.bitmapText(w / 2, h * 0.32, FONT.display, "", 44).setOrigin(0.5, 0.5).setDepth(90).setTint(THEME.yellow)
    const exit = new PixelButton(this, w - 34, top + 2, { width: 56, height: 18, label: "SAIR", color: THEME.panel, onClick: () => this.leave() })
    exit.setDepth(60)
    // judgements → track, buttons, combo, timing text
    s.bus.on("COMMAND_EVALUATED", ({ judgement, command, deltaMs }) => {
      this.track?.judge(judgement, performance.now(), command)
      const kind = judgement === "perfect" ? "perfect" : judgement === "great" || judgement === "good" ? "hit" : "miss"
      this.buttons[command.lane]?.result(kind)
      if (command.kind === "chord" && command.lane2 !== undefined) this.buttons[command.lane2]?.result(kind)
      if (mode === "loop") this.showTiming(judgement, deltaMs)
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
    s.bus.on("TRAINING_LOOP", (r) => this.onLoop(r))
    // keyboard / controller (touch goes through the buttons)
    if (mode === "loop") {
      this.input2 = new InputManager(() => this.leave(), () => {}, { specialKey: st.specialKey, padMap: st.padMap, thresholds: { press: st.triggerPress, release: st.triggerRelease } })
      this.input2.onPress((l, ts, device, source) => {
        if (this.session) this.session.rhythm.latency.offsetMs = st.latencyByDevice?.[device] ?? st.latencyMs ?? 0
        this.session?.press(l, this.toTime(ts), source)
      })
      this.input2.onRelease((l, ts, system, _device, source) => this.session?.release(l, this.toTime(ts), system, source))
      // a mouse click on a menu button of this screen is not a column press
      this.input2.mouseIgnore = () => this.input.hitTestPointer(this.input.activePointer).some((o) => !this.buttons.some((b) => b.zone === o))
    } else this.input.keyboard?.on("keydown-ESC", () => this.leave())
    this.startMusic()
    svc.menuMusic.stop()
    this.realStart = this.master(performance.now())
  }

  /** Master time: performance time disciplined to the audio clock (identity without Web Audio). */
  private master(perf: number): number {
    const sync = services(this).audioSync
    return sync.attached ? sync.map(perf) : perf
  }

  private toTime(realTs: number): number {
    const ts = Math.abs(realTs - performance.now()) > 5000 ? performance.now() : realTs
    return this.master(ts) - this.realStart
  }

  /** The groove (calm arrangement) and the family motif at the start of every loop. */
  private startMusic(): void {
    const s = this.session!
    const sm = this.sound
    const st = services(this).settings.data
    if (!(sm instanceof Phaser.Sound.WebAudioSoundManager) || !st.audioOn) return
    const synth = new Synth(sm.context)
    const t = new MusicTransport(synth, {
      // the scheduler's own timer reads the clock now, not at the last frame
      matchNow: () => Math.max(s.timeMs, this.master(performance.now()) - this.realStart),
      audioNow: services(this).audioSync.attached ? () => services(this).audioSync.audioAt(performance.now()) : undefined,
      running: () => true,
      snapshot: () => ({ level: 1, combo: Math.min(9, s.rhythm.combo.combo), errorStreak: 0, mode: "play" }),
      pending: () => s.rhythm.queue.items,
      cues: () => st.audioCues,
      audioOffsetMs: () => st.audioOffsetMs,
      levels: () => ({ master: st.masterVolume, music: st.musicVolume * MUSIC.bus.music * 0.8, crowd: 0 }),
    })
    t.identity = this.prefs.music ?? st.musicIdentity
    s.bus.on("COMMAND_EVALUATED", ({ command }) => t.onJudged(command))
    t.start()
    for (let k = 0; k < 64; k++) t.motif(s.opts.phrase.signature, s.loopStart(k), s.opts.phrase.side !== "attack")
    this.music = t
  }

  private showTiming(judgement: string, deltaMs: number): void {
    if (judgement !== "perfect" && judgement !== "great" && judgement !== "good") {
      this.timing.setText("ERROU").setTint(TOKENS.color.danger)
    } else {
      const d = Math.round(deltaMs)
      const word = Math.abs(d) <= 20 ? "NO TEMPO" : d < 0 ? `CEDO ${-d} MS` : `TARDE ${d} MS`
      this.timing.setText(word).setTint(Math.abs(d) <= 20 ? THEME.yellow : d < 0 ? THEME.blue : THEME.white)
    }
    this.tweens.killTweensOf(this.timing)
    this.timing.setAlpha(1)
    this.tweens.add({ targets: this.timing, alpha: 0, delay: 450, duration: 300 })
  }

  private onLoop(r: LoopResult): void {
    const s = this.session!
    const svc = services(this)
    let extra = ""
    const pr = s.asPhraseResult(r)
    if (pr && s.opts.phrase.id !== PREVIEW_ID) {
      const { newlyMastered, view } = svc.mastery.record(pr)
      extra = newlyMastered ? "  DOMINADA!" : `  ${LEVEL_LABEL[view.level]}`
      if (r.completed) this.track?.seal(s.opts.phrase.name, newlyMastered)
    }
    const d = r.meanDelta
    const lean = !r.hits ? "" : Math.abs(d) <= 20 ? "  NO TEMPO" : d < 0 ? `  CEDO ${-d}` : `  TARDE ${d}`
    this.loopText.setText(`VOLTA ${r.loop + 1}  ${r.accuracy.toFixed(0)}%${lean}${extra}`).setTint(r.completed ? THEME.yellow : THEME.white)
  }

  private leave(): void {
    this.scene.restart({ ...this.data0, play: undefined, phrase: this.prefs.phrase, difficulty: this.prefs.difficulty })
  }

  private teardown(): void {
    this.music?.dispose()
    this.music = null
    this.input2?.dispose()
    this.input2 = null
    this.input.keyboard?.removeAllListeners()
  }

  update(_t: number, delta: number): void {
    this.backdrop.update(delta)
    const s = this.session
    if (!s) return
    const real = performance.now()
    const target = this.master(real) - this.realStart
    if (target > s.timeMs) s.update(target - s.timeMs)
    // count-in: one bar of beats before the first loop; each click goes to the audio clock a little
    // ahead so it sounds on its beat (not on the next frame)
    const left = Math.ceil((s.startMs - s.timeMs) / s.beatMs)
    if (left > 0 && left <= 4) this.countText.setVisible(true).setText(String(left))
    else this.countText.setVisible(false)
    const sync = services(this).audioSync
    const ahead = sync.attached ? 120 : 0
    const k = Math.floor((s.timeMs + ahead) / s.beatMs)
    if (k !== this.lastBeat && k * s.beatMs < s.startMs) {
      // master ms of the beat → performance ms (the audio clock mapping works on performance time)
      const perfAt = this.realStart + k * s.beatMs - (sync.attached ? sync.correction : 0)
      services(this).audio.playAt("count", perfAt, sync.attached ? (p) => sync.audioAt(p) : null, 0.6)
    }
    this.lastBeat = k
    const next = this.track!.next()
    for (const b of this.buttons) b.sustain = s.rhythm.queue.items.some((c) => c.holding && c.lane === b.lane)
    for (const b of this.buttons) b.update(!!next && next.lane === b.lane && next.idealMs - s.timeMs < s.rhythm.difficulty.leadMs * 0.35)
    this.track!.update(s.timeMs, real, services(this).settings.data.reducedMotion)
    this.combo!.update(s.rhythm.combo.combo, real)
  }
}
