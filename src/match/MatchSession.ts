import { PLAYBOOK } from "../config/playbook.config"
import { TACTICS, teamTactics } from "../config/tactics.config"
import { TacticalProgression } from "../football/tactics/TacticalProgression"
import { BALANCE } from "../config/balance.config"
import { TEMPO, PACE } from "../config/tempo.config"
import { MUSIC, setTempo } from "../config/music.config"
import { DIFFICULTIES, type DifficultyId } from "../config/difficulty.config"
import { GAME } from "../config/game.config"
import { EventBus } from "../core/EventBus"
import { GameClock } from "../core/GameClock"
import { GameLifecycle } from "../core/GameLifecycle"
import { SeededRandom } from "../core/SeededRandom"
import { SimulationClock } from "../core/SimulationClock"
import { MatchEventManager } from "../events/MatchEventManager"
import { RhythmEngine } from "../rhythm/RhythmEngine"
import { ACTION_LANE, isDefensiveAction, type Lane } from "../types/commands"
import type { GameEvents } from "../types/events"
import type { TeamData } from "../types/football"
import { MatchDirector } from "./MatchDirector"
import { SpecialSystem } from "./SpecialSystem"
import type { MatchContext } from "./MatchContext"
import { MatchSimulation } from "./MatchSimulation"
import { MatchState } from "./MatchState"
import { addMomentum, momentumForJudgement } from "./MomentumSystem"
import { applyJudgementToStreak, streakMultiplier } from "./ErrorStreakSystem"
import { recordForm } from "./FormSystem"
import { integrityGain, integrityHit, integrityTick, recompositionFactor } from "./DefensiveIntegritySystem"
import { updateThreat } from "./ThreatSystem"
import { accuracyOf, possessionShare, type MatchSummary } from "./MatchStatistics"
import type { ReplayInput } from "./MatchReplay"
import { ScoreKeeper, evaluate } from "./Evaluation"
import { profileWeights } from "../rhythm/playbook/profiles"
import { PhraseTracker } from "../rhythm/playbook/PhraseTracker"
import { PlayAnnouncer } from "../presentation/MatchSignals"
import { PHRASES_09 } from "../rhythm/playbook/catalog"

export interface MatchOptions {
  home: TeamData
  away: TeamData
  difficulty: DifficultyId
  durationSec: number
  seed: number
  latencyMs?: number
  /** Input delay per device (touch / keyboard / controller); falls back to latencyMs. */
  latencyByDevice?: Partial<Record<"touch" | "keyboard" | "gamepad", number>>
  /** Tactical Groove variant (elastic lines, musical grid). Default on; false = v0.3 simulation. */
  groove?: boolean
  /** Same line formation for both teams (Reverse Highway uses 3-4-3). */
  lineFormation?: string
  /** Reverse Highway: tempo profile per difficulty (BPM, density, athlete pace, windows) and phrase input types. */
  reverse?: boolean
  /** 0.10: phrases the player masters at this difficulty (their variation B comes back). */
  mastered?: string[]
  /** Reference time for real timestamps (audio-disciplined master time; identity when absent). */
  timeRef?: (real: number) => number
  /** COPA knockout: a level match gets this much extra time with golden goal (default none). */
  extraTimeSec?: number
}

/**
 * Composition root of one match. Data flow:
 * input -> RhythmEngine (timing) -> MatchDirector (resolver) -> MatchSimulation -> MatchState -> events.
 * The same class runs in the browser (real time) and headless tests (`advance`).
 */
/**
 * Input timestamps must share the performance.now() clock. Some browsers stamp touch events on
 * another base (epoch, or a boot-relative clock): anything implausible falls back to "now".
 */
function sane(ts: number): number {
  const now = performance.now()
  return Number.isFinite(ts) && ts <= now + 5 && ts > now - 500 ? ts : now
}

export class MatchSession {
  readonly bus = new EventBus<GameEvents>()
  readonly ctx: MatchContext
  readonly state: MatchState
  readonly rhythm: RhythmEngine
  readonly events: MatchEventManager
  readonly sim: MatchSimulation
  readonly director: MatchDirector
  readonly progression: TacticalProgression
  /** Arcade Rush special meter and moves (Reverse Highway only; null in the other variants). */
  readonly special: SpecialSystem | null
  readonly clock: GameClock
  readonly simClock = new SimulationClock(GAME.stepMs)
  readonly lifecycle = new GameLifecycle()
  private started = false
  /** Every input as the match received it (deterministic replay, MatchReplay). */
  readonly inputs: ReplayInput[] = []
  /** Performance score (judged notes, combo, holds, specials). */
  readonly scoring: ScoreKeeper
  /** 0.10: follows each phrase run to its last note (PHRASE_RESULT, mastery). */
  readonly tracker: PhraseTracker
  /** 0.12: what the player reads about the combined plays (presentation only, on the music clock). */
  readonly plays: PlayAnnouncer
  private log(k: ReplayInput["k"], t: number, lane?: Lane, src?: string): void {
    if (this.inputs.length < 20000) this.inputs.push({ at: this.state.timeMs, k, lane, t, lat: this.rhythm.latency.offsetMs, ...(src ? { src } : {}) })
  }

  constructor(readonly options: MatchOptions) {
    this.clock = new GameClock(undefined, options.timeRef)
    const base = DIFFICULTIES[options.difficulty]
    const tp = TEMPO[options.difficulty]
    // tempo and pace are set before anything reads them (players' speed, the musical grid)
    setTempo(options.reverse ? tp.bpm : MUSIC.bpm)
    PACE.athletes = options.reverse ? tp.athletes : 1
    Object.assign(PACE, options.reverse ? tp.pace : { ball: 1, accel: 1, carry: 1, stoppage: 1, anim: 1 })
    const difficulty = options.reverse
      ? { ...base, leadMs: tp.leadMs, perfectMs: tp.perfectMs, greatMs: tp.greatMs, maxMs: tp.maxMs, earlyMissMs: tp.earlyMissMs, cpm: tp.cpm, spacingMs: 0 }
      : base
    this.state = new MatchState(options.home, options.away, options.durationSec * 1000, options.seed, options.groove ?? true, options.lineFormation)
    this.state.extraTimeMs = Math.max(0, (options.extraTimeSec ?? 0) * 1000)
    this.state.tactics = teamTactics(TACTICS[options.difficulty], options.away.style)
    this.ctx = { state: this.state, bus: this.bus, rng: new SeededRandom(options.seed), difficulty, reverse: !!options.reverse }
    this.rhythm = new RhythmEngine(difficulty, this.bus)
    this.rhythm.deferReleases = true
    this.rhythm.latency.offsetMs = options.latencyMs ?? 0
    this.scoring = new ScoreKeeper(this.bus, () => this.rhythm.combo.combo)
    this.events = new MatchEventManager(this.ctx, {
      onReady: (sp) => this.director.planRestart(sp),
      onInterrupt: (reason) => {
        this.director?.invalidate(reason)
        this.rhythm.cancelAll(reason, this.state.timeMs)
      },
    })
    this.sim = new MatchSimulation(this.ctx, this.events)
    this.director = new MatchDirector(this.ctx, this.rhythm, this.events)
    this.progression = new TacticalProgression(this.ctx)
    this.special = options.reverse ? new SpecialSystem(this.ctx, this.rhythm, this.director) : null
    this.director.special = this.special
    if (this.director.playbook) this.director.playbook.mastered = new Set(options.mastered ?? [])
    this.tracker = new PhraseTracker(this.bus, options.difficulty)
    this.plays = new PlayAnnouncer(this.bus, () => this.renderTimeMs)
    const tw = { primary: PLAYBOOK.teamWeights.primary, secondary: PLAYBOOK.teamWeights.secondary, special: PLAYBOOK.teamSpecial }
    this.director.attackWeight = profileWeights(options.home.rhythm, PHRASES_09, tw)
    // our defensive notes follow the style we face, and our own defensive school if it is WALL
    const theirs = profileWeights(options.away.rhythm, PHRASES_09, tw)
    const ours = options.home.rhythm?.schools.includes("wall") ? profileWeights({ schools: ["wall", options.home.rhythm.schools.find((x) => x !== "wall")!] }, PHRASES_09, { ...tw, special: 1 }) : undefined
    this.director.defenseWeight = theirs && ours ? (p) => theirs(p) * ours(p) : theirs ?? ours
    this.rhythm.onJudged = (c, milestone) => {
      const j = c.judgement!
      // v0.5 Rhythm Commitment: a kept note whose play is gone counts for rhythm only (combo and
      // score, already given by the engine): no form, no streak, no momentum, no tactical effect
      if (c.voided) return
      this.special?.onJudged(c)
      const defensive = isDefensiveAction(c.action)
      // phrase notes (touches, first touches, closing down) have their own football effect, combo
      // and momentum, but never move the error streak: the consequences follow the main actions
      if (c.role === "sub") {
        addMomentum(this.ctx, momentumForJudgement(j, this.rhythm.combo.combo, difficulty.penaltyScale) * 0.5)
        this.director.onJudged(c)
        return
      }
      recordForm(this.state, c.id, j)
      const streak = applyJudgementToStreak(this.ctx, j, !defensive)
      const ok = j === "perfect" || j === "great" || j === "good"
      if (defensive) {
        if (ok) integrityGain(this.ctx)
        else integrityHit(this.ctx)
      }
      if (defensive && !ok && this.state.possession === 1 && streak === difficulty.consequences.defensiveChanceStreak) this.director.escalate()
      const base = momentumForJudgement(j, this.rhythm.combo.combo, difficulty.penaltyScale)
      addMomentum(this.ctx, base < 0 ? base * streakMultiplier(streak) : base)
      if (milestone) addMomentum(this.ctx, BALANCE.momentum.perfectStreakBonus)
      this.director.onJudged(c)
    }
    this.rhythm.onHoldEnded = (c, result, kept) => {
      const t = this.state.telemetry.holds
      t[result]++
      // v0.5: an early release is paid once, by the action itself (classic holds keep their momentum cost)
      const classic = c.action === "carry" || c.action === "press"
      if (c.voided) {
        // rhythm only
      } else if (result === "broken" && classic) addMomentum(this.ctx, BALANCE.momentum.ghostPress * 2 * difficulty.penaltyScale)
      else if (result === "complete") addMomentum(this.ctx, 1.5)
      this.director.onHoldEnded(c, result, kept)
    }
    this.bus.on("GHOST_PRESS", ({ spam }) => addMomentum(this.ctx, spam ? BALANCE.momentum.spamPress * difficulty.penaltyScale : BALANCE.momentum.ghostPress))
  }

  /** Begins the match with the kickoff of the human team. */
  begin(realNow = 0): void {
    if (this.started) return
    this.started = true
    this.events.startKickoff(0)
    this.clock.start(realNow)
  }

  // ---------------------------------------------------------------- browser loop
  frame(realNow: number): void {
    if (this.lifecycle.update(realNow)) this.clock.start(realNow)
    if (this.lifecycle.state !== "running") {
      this.clock.advance(realNow)
      return
    }
    this.clock.advance(realNow)
    this.runUntil(this.clock.now)
  }

  /** Calibrated delay of the device a press came from. */
  private latencyOf(device?: "touch" | "keyboard" | "gamepad"): number {
    const m = this.options.latencyByDevice
    return (device && m?.[device]) ?? this.options.latencyMs ?? 0
  }

  /** `source`: what pressed the column (pointer, key, button): each one holds the column on its own (v0.6.1). */
  pressReal(lane: Lane, realTs: number, device?: "touch" | "keyboard" | "gamepad", source?: string): void {
    if (this.lifecycle.state !== "running" || this.state.phase === "finished") return
    this.rhythm.latency.offsetMs = this.latencyOf(device)
    const t = this.clock.toMatch(sane(realTs))
    this.log("p", t, lane, source)
    if (this.director.shotBarPress(lane, t)) return
    this.rhythm.press(lane, t, source)
  }

  releaseReal(lane: Lane, realTs: number, system = false, device?: "touch" | "keyboard" | "gamepad", source?: string): void {
    this.rhythm.latency.offsetMs = this.latencyOf(device)
    if (this.lifecycle.state !== "running" || this.state.phase === "finished") {
      this.log("rs", this.state.timeMs, lane, source)
      this.rhythm.release(lane, this.state.timeMs, true, source)
      return
    }
    const t = system ? this.state.timeMs : this.clock.toMatch(sane(realTs))
    this.log(system ? "rs" : "r", t, lane, source)
    // the column is up only when no other finger / key / button still holds it
    if (this.rhythm.release(lane, t, system, source)) this.director.shotBarRelease(lane)
  }

  pause(): void {
    if (this.state.phase === "finished") return
    // fingers are off the screen while paused: holds end without penalty
    this.log("ra", this.state.timeMs)
    this.rhythm.releaseAll(this.state.timeMs)
    this.director.shotBarRelease(ACTION_LANE.shot)
    if (this.lifecycle.pause()) {
      this.clock.stop()
      this.bus.emit("MATCH_PAUSED", { paused: true })
    }
  }

  resume(realNow: number): void {
    this.lifecycle.requestResume(realNow)
    this.bus.emit("MATCH_PAUSED", { paused: false })
  }

  /** Special button (touch, key, gamepad): real timestamp, same clock as the lanes. */
  specialReal(realTs: number, device?: "touch" | "keyboard" | "gamepad"): string | null {
    if (!this.special || this.lifecycle.state !== "running" || this.state.phase === "finished") return "indisponível"
    const t = this.clock.toMatch(sane(realTs)) - this.latencyOf(device)
    this.log("s", t)
    return this.special.activate(t)
  }

  // ---------------------------------------------------------------- headless loop
  advance(ms: number): void {
    this.clock.advanceBy(ms)
    this.runUntil(this.clock.now)
  }

  press(lane: Lane, tMatchMs: number, source?: string): void {
    if (this.state.phase === "finished") return
    this.log("p", tMatchMs, lane, source)
    if (this.director.shotBarPress(lane, tMatchMs)) return
    this.rhythm.press(lane, tMatchMs, source)
  }

  release(lane: Lane, tMatchMs: number, source?: string): void {
    this.log("r", tMatchMs, lane, source)
    if (this.rhythm.release(lane, tMatchMs, false, source)) this.director.shotBarRelease(lane)
  }

  /** Headless special press at match time t. */
  specialAt(tMatchMs: number): string | null {
    if (!this.special) return "indisponível"
    this.log("s", tMatchMs)
    return this.special.activate(tMatchMs)
  }

  private runUntil(targetMs: number): void {
    this.simClock.setTarget(targetMs)
    while (this.simClock.hasStep()) {
      const dt = this.simClock.step() * 1000
      this.sim.step(dt)
      this.rhythm.update(this.state.timeMs)
      this.director.update()
      this.special?.update()
      integrityTick(this.ctx, dt)
      updateThreat(this.ctx, dt)
      this.state.defenseSpeedFactor = recompositionFactor(this.ctx)
      this.progression.update()
    }
  }

  /** Interpolation factor between the last two simulation steps. */
  get alpha(): number {
    return this.simClock.alpha
  }

  /** Current match time for rendering notes (sub-step precision). */
  get renderTimeMs(): number {
    return this.clock.now
  }

  /** Match time at a real instant (between frames; for the audio scheduler). */
  nowAt(realNow: number): number {
    return this.clock.peek(realNow)
  }

  summary(): MatchSummary {
    const s = this.state
    return {
      score: [s.score[0], s.score[1]],
      teams: [s.stats[0], s.stats[1]],
      rhythm: { ...this.rhythm.stats },
      accuracy: accuracyOf(this.rhythm.stats),
      possession: possessionShare(s.stats[0], s.stats[1]),
      performance: evaluate(this.rhythm.stats, s.telemetry.holds, this.scoring.score, this.scoring.specials),
    }
  }

  dispose(): void {
    this.special?.dispose()
    this.scoring.dispose()
    this.tracker.dispose()
    this.plays.dispose()
    this.director.dispose()
    this.bus.clear()
  }
}
