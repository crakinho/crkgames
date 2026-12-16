import { BEAT_MS, MUSIC } from "../config/music.config"
import { TEMPO, thumbOf } from "../config/tempo.config"
import { PAIRS } from "../config/pairs.config"
import { ACTION_LANE } from "../types/commands"
import { PhrasePlanner, type Decoration, type SubNote } from "../rhythm/PhrasePlanner"
import { PHRASES, isHit, type PhraseRecord, type StepRole } from "../rhythm/phrases/PhraseCatalog"
import { beaten, steal } from "../football/actions/DefenseActions"
import { integrityHit } from "./DefensiveIntegritySystem"
import { lanesOf, type HoldResult } from "../types/commands"
import { MusicalCommandScheduler } from "../rhythm/MusicalCommandScheduler"
import { BALANCE } from "../config/balance.config"
import { tierOf, type ActionResult, type Tier } from "../football/actions/ActionTier"
import { executeCpuCarry, executeUserCarry } from "../football/actions/CarryAction"
import { executeCpuDribble, executeUserDribble } from "../football/actions/DribbleAction"
import { decideCpuPass, decideUserPass, executeKeeperRelease, executePass } from "../football/actions/PassAction"
import { formScore, formWindow } from "./FormSystem"
import { decideCpuShot, decideUserShot, executeShot, isClearChance, shotDistance, shotPressure } from "../football/actions/ShotAction"
import { closest } from "../football/ai/TeamAI"
import { shotAngle } from "../football/tactics/FieldZones"
import type { MatchEventManager } from "../events/MatchEventManager"
import { aggressionFor, chooseDefense, contextOf, draftActions, draftPenetration, type ActionDraft } from "../rhythm/CommandGenerator"
import { chainStillValid, isLocked } from "../rhythm/CommandValidator"
import { updateContext } from "../rhythm/ActionContextResolver"
import type { RhythmEngine } from "../rhythm/RhythmEngine"
import type { ActionId, RhythmCommand } from "../types/commands"
import type { ShotOutcome } from "../types/events"
import type { TeamSide, Vec2 } from "../types/football"
import type { PlannedAction, SetPiece } from "../types/match"
import { integrityGain } from "./DefensiveIntegritySystem"
import { defenseChance, looseChance } from "./DefenseOpportunity"
import type { MatchContext } from "./MatchContext"
import { addMomentum } from "./MomentumSystem"
import { givePossession, releaseBall } from "./PossessionSystem"
import { earliestFit, fits, onGrid, type ThumbNote } from "../rhythm/ThumbRules"
import { specialReplaces, type SpecialSystem } from "./SpecialSystem"
import { PlaybookDirector, type PhraseContext } from "../rhythm/playbook/PlaybookDirector"
import { PHRASES_09 } from "../rhythm/playbook/catalog"
import { ACT_ACTION, type PhraseSide } from "../rhythm/playbook/types"
import { PLAYBOOK } from "../config/playbook.config"
import { draftKind } from "../rhythm/CommandGenerator"
import { SHOT, type ShotPrecision } from "../config/shot.config"
import { COMPETITIVE } from "../config/competitive.config"
import { precisionOf, zoneCenter, zoneHalfMs } from "./ShotBar"
import type { Lane } from "../types/commands"
import { progress } from "../football/tactics/FieldZones"
import { FIELD, HALF_W } from "../config/field.config"
import type { ActionKind, SetPieceKind } from "../types/match"
import { AGENCY } from "../config/agency.config"
import { HOLD } from "../config/hold.config"
import { teamFootball, type TeamFootball } from "../config/teamFootball.config"
import { BAND_LABEL, shotOpportunity, type ShotCause, type ShotDecision, type ShotOpportunity } from "./ShotOpportunity"
import { cleanBuildUp } from "../football/actions/ShotAction"
import { passLaneGap } from "../football/actions/PassAction"
import { HARD_STOPS, isCommitted } from "../rhythm/Commitment"
import type { HoldResult as HoldEnd } from "../types/commands"

type NewCommandLike = Parameters<RhythmEngine["create"]>[1]

/**
 * v0.6.1: the pair a decorated note makes with its phrase notes, if any: a note of the other thumb
 * inside the hold (HOLD + TAP, or HOLD + HOLD when it is held too), or a companion marked TAP + TAP.
 */
function pairKind(dc: Decoration, t: number, lane: number): SubNote["pair"] | undefined {
  const end = dc.kind === "hold" ? t + (dc.holdMs ?? 0) : t
  for (const x of dc.subs) {
    if (dc.kind === "hold" && x.t > t && x.t < end && thumbOf(ACTION_LANE[x.action]) !== thumbOf(lane)) return x.holdMs ? "hold-hold" : "hold-tap"
    if (x.pair === "tap-tap") return "tap-tap"
  }
  return undefined
}

/** v0.6.1: phrases that are rhythmic pairs (one column of each thumb). */
const PAIR_SPECS: string[] = ["arrancada-finta", "passe-finta", "mira-ajeita", "marca-desarme", "pressao-carrinho", "corpo-cobertura", "toca-e-sai", "desarme-cobertura", "marca-corpo"]

interface Waiting {
  plan: PlannedAction
  tier: Tier | null
  deadline: number
  /** Latest time the deadline may be pushed to while the athlete reaches a loose ball. */
  extendCap?: number
  /** Latest time the deadline may be pushed to while the ball is on its way to the athlete. */
  feedCap?: number
  /** 0.14 Perfect Shot: precision of the confirm, once the bar is over (undefined while open or without a bar). */
  precision?: ShotPrecision
  /** v0.5: the shooting opportunity shown before the bar: the same evaluation decides the shot. */
  opp?: ShotOpportunity
  /** v0.5 expanded holds: how the hold ended (PASSE / CHUTE / DRIBLE act at the tail). */
  held?: { result: HoldEnd; kept: number }
  /** v0.5: CHUTE held to the tail (chute potente) / DRIBLE held to the tail (ball protected). */
  power?: boolean
  protect?: boolean
}

/** One step up / down the execution tiers (holds: the benefit or the early release, applied once). */
const TIER_ORDER: Tier[] = ["awful", "bad", "good", "great", "perfect"]
const tierStep = (t: Tier | null, d: number): Tier | null => (t === null || t === "bad" || t === "awful" ? t : TIER_ORDER[Math.max(2, Math.min(4, TIER_ORDER.indexOf(t) + d))])

/** What a held note does while it is down (v0.5): the athlete it moves and how. */
interface HoldFx {
  cmdId: number
  kind: "aim" | "shield" | "track" | "shoulder" | "recover"
  actorId: number
  targetId: number
  chance: boolean
}

/** v0.6.1: results of a CPU run that a right defence held up (the ball kept, the run cut short). */
const HELD_UP = new Set(["contained", "slowed", "forced-back"])
/** v0.6.1: finish contexts kept on the plan (how the chance was built: telemetry and causes). */
const KEEP_CONTEXT = new Set(["cutback", "cross", "long-shot", "rebound"])
/** v0.6.1: shot results that leave the ball alive near goal (a rebound may follow). */
const LIVE_SHOT = new Set(["shot-parry", "shot-rebound", "shot-post", "shot-block"])

/** Result words of a shot (feedback). */
const SHOT_WORD: Record<string, string> = { wide: "FORA", post: "NA TRAVE", block: "BLOQUEADO", catch: "DEFENDIDO", parry: "ESPALMADO", rebound: "REBOTE" }

/**
 * Reads the match continuously and plans the next actions of whichever team has the ball,
 * predicting where the play will be when each note is due. In attack the user gets PASSE,
 * CONDUÇÃO, CHUTE or DRIBLE; in defense every opponent action gets a contextual MARCAÇÃO,
 * PRESSÃO, CARRINHO or DISPUTA (and the goalkeeper's DEFESA in critical moments); loose balls
 * become a DISPUTA. When the play changes the remaining chain is cancelled without penalty.
 */
export class MatchDirector {
  private nextId = 1
  private waiting: Waiting[] = []
  private runCount = 0
  private restartPlanId = -1
  /**
   * v0.6.2: the keeper's time on the ball in active play (his own failed pass still rolling counts
   * as his). One count per sequence: a missed note or a new plan never renews it. Cleared when
   * another player touches the ball, the phase changes or the match ends.
   */
  private gkHold: { id: number; elapsed: number; last: number; limit: number; noted: boolean; fired: boolean } | null = null
  private unsub: (() => void)[] = []
  private counterLeft = 0
  private lastShotMs = -1e9
  private lastShotBySide: [number, number] = [-1e9, -1e9]
  private cpuScoredLast = false
  /** v0.6: since when the CPU has had the ball in this possession (-1: it has not). */
  private cpuSince = -1
  /** v0.6: the CPU's attacking move is under way (it goes on until a finish or the ball is lost). */
  private cpuMoveOn = false
  /** v0.6: the CPU's last shot closed its own move (its cooldown does not hold back a broken defence). */
  private lastCpuShotMove = false
  /** v0.6.1: the last shot (side, time, whether the ball stayed alive near goal, whether it was itself a rebound). */
  private lastLive = { side: 0 as TeamSide, at: -1e9, live: false, rebound: false }
  /** v0.6.1: passes played in the current possession (finish origins). */
  private possPasses = 0
  /** v0.6.1: runs of the current move a right defence has held up. */
  private moveHeld = 0
  private recentDefense: ActionId[] = []
  private lastIdeal = -1
  private possessionSince = 0
  private possessionSide: TeamSide | null = null
  private lastContext = "SET_PIECE"
  /** Tactical Groove: musical grid for notes and phrase breathers (null in the classic mode). */
  private readonly grid: MusicalCommandScheduler | null
  private breatherUntil = 0
  private burstLeft = 0
  /** Reverse Highway: input types per note, and the end of the current hold (no other note before it). */
  private readonly phrases: PhrasePlanner | null
  private holdUntil = 0
  private nextPhrase = 1
  /** Phrase input types (holds, chords, steps): on in the Reverse Highway in both orientations. */
  private phrasesOn = true
  /** Arcade Rush specials (Reverse Highway): special notes, the press, the big save, the cross finish. */
  special: SpecialSystem | null = null
  /** Rhythm Playbook (0.9, Reverse Highway): authored phrases chosen by context ("frase primeiro"). */
  readonly playbook: PlaybookDirector | null
  /** Team rhythmic profiles: the user's team shapes his attacking phrases, the opponent's what he defends. */
  attackWeight?: (p: import("../rhythm/playbook/types").PhraseDef) => number
  defenseWeight?: (p: import("../rhythm/playbook/types").PhraseDef) => number

  constructor(private readonly ctx: MatchContext, private readonly rhythm: RhythmEngine, private readonly events: MatchEventManager) {
    const s = ctx.state
    const tp = TEMPO[rhythm.difficulty.id]
    this.grid = s.lines ? new MusicalCommandScheduler(rhythm.difficulty.id, undefined, ctx.reverse ? tp.subdivision : undefined) : null
    this.phrases = ctx.reverse && this.grid ? new PhrasePlanner(tp, ctx.rng, this.grid.unitMs, BEAT_MS) : null
    this.playbook = ctx.reverse && this.grid && PLAYBOOK.enabled ? new PlaybookDirector(PHRASES_09, rhythm.difficulty.id, ctx.rng) : null
    if (this.grid) {
      // phrases: after a finish, a won ball or a line break the game breathes, then accelerates
      this.unsub.push(
        ctx.bus.on("SHOT_EXECUTED", () => (this.breatherUntil = s.timeMs + BALANCE.phrases.afterShotMs)),
        ctx.bus.on("LINE_BROKEN", ({ side }) => {
          if (side === 0) this.burstLeft = BALANCE.phrases.burstActions
        }),
        ctx.bus.on("POSSESSION_CHANGED", () => (this.breatherUntil = Math.max(this.breatherUntil, s.timeMs + BALANCE.phrases.afterTurnoverMs))),
      )
    }
    this.unsub.push(
      ctx.bus.on("POSSESSION_CHANGED", ({ side }) => {
        // v0.6.1: a ball won in open play is a counter-attack: the CPU goes forward almost at once
        // (a restart still builds from the back). Football, not a bonus: the same for every score.
        const counter = side === 1 && s.phase === "play" && !s.carrier?.isKeeper
        this.cpuSince = side === 1 ? s.timeMs - (counter ? this.cpuAttackMs() * this.teamPlan.counter : 0) : -1
        this.setMove(false)
        this.possPasses = 0
      }),
      ctx.bus.on("SHOT_EXECUTED", ({ side }) => {
        if (side === 1) this.setMove(false)
      }),
      ctx.bus.on("SHOT_RESOLVED", ({ side, outcome }) => {
        if (side === 1) this.cpuScoredLast = outcome === "goal"
        // v0.5: the cause is told only after the ball really resolved, and only when it matches
        // what happened (otherwise only the result: no invented reason)
        const pc = this.pendingCause
        this.pendingCause = null
        if (!pc || pc.side !== side || outcome === "goal" && side === 0) return
        if (pc.outcome === outcome && pc.text) this.say(pc.text, side === 0 ? "bad" : outcome === "goal" ? "bad" : "good")
        else if (side === 0 && SHOT_WORD[outcome]) this.say(SHOT_WORD[outcome], "bad")
      }),
      // v0.5: a note that was already on the track left it while the ball was alive (should never happen)
      ctx.bus.on("COMMAND_CANCELLED", ({ command, reason }) => {
        const why = reason.replace(/^fade:/, "")
        if (!HARD_STOPS.has(why) && (command.resolvedMs ?? 0) >= command.idealMs - this.rhythm.difficulty.leadMs * 1.02) ctx.state.telemetry.committedDropped++
      }),
      // v0.5: what the user's defending really did (recoveries, closed lines)
      ctx.bus.on("DEFENSIVE_ACTION", ({ result, action }) => {
        if (result === "won" || result === "intercept") this.say("POSSE RECUPERADA", "good")
        else if (action === "mark" && result === "contained") this.say("LINHA FECHADA", "good")
      }),
      ctx.bus.on("POSSESSION_CHANGED", ({ side }) => {
        // the phrase belongs to the side that had the ball: it ends here, its pending notes fade
        this.endPhrase("posse")
        const chain = this.chain()
        if (chain.length && chain[0].side !== side) this.invalidate("posse")
        if (this.possessionSide !== null && side !== this.possessionSide) {
          s.telemetry.possessions.push({ side: this.possessionSide, ms: s.timeMs - this.possessionSince })
          s.telemetry.turnovers++
        }
        // a recovery in open play starts a counter-attack and rebuilds part of the shape
        if (side === 0 && this.possessionSide === 1 && s.phase === "play") {
          this.counterLeft = 3
          integrityGain(ctx, BALANCE.integrity.onRecovery)
        }
        this.possessionSide = side
        this.possessionSince = s.timeMs
      }),
      ctx.bus.on("COMMAND_CREATED", ({ command }) => {
        const t = s.telemetry
        t.actions[command.action] = (t.actions[command.action] ?? 0) + 1
        if (command.action2) t.actions[command.action2] = (t.actions[command.action2] ?? 0) + 1
        const k = command.kind ?? "tap"
        t.kinds[k] = (t.kinds[k] ?? 0) + 1
        if (s.phase === "play") {
          for (let i = 0; i < lanesOf(command).length; i++) t.notes.push(command.idealMs)
          t.groups.push(command.idealMs)
        }
        if (s.phase === "play" && this.lastIdeal > 0 && command.idealMs > this.lastIdeal) t.noteGaps.push(Math.round(command.idealMs - this.lastIdeal))
        this.lastIdeal = Math.max(this.lastIdeal, command.idealMs)
      }),
      ctx.bus.on("SET_PIECE_STARTED", () => {
        this.lastIdeal = -1
      }),
    )
  }

  dispose(): void {
    this.unsub.forEach((u) => u())
  }

  get plans(): PlannedAction[] {
    return this.ctx.state.plans
  }

  private chain(): PlannedAction[] {
    return this.plans.filter((p) => p.status === "planned" || p.status === "waiting").sort((a, b) => a.idealMs - b.idealMs)
  }

  // ---------------------------------------------------------------- v0.5 Rhythm Commitment
  private voidedNow = 0
  private lastSay: Record<string, number> = {}
  /** Held notes acting on the play (v0.5 expanded holds), by command id. */
  private holdFx = new Map<number, HoldFx>()
  /** The cause of the last shot, shown once the ball has really resolved (SHOT_RESOLVED). */
  private pendingCause: { side: TeamSide; outcome: ShotOutcome; text: string | null } | null = null

  /**
   * Takes one note off a play that is gone. Still hidden: cancelled neutrally (it was never shown).
   * Already on the track (or being held): it stays exactly as shown and is judged for rhythm only.
   */
  private retire(id: number, reason: string): boolean {
    const s = this.ctx.state
    const c = this.rhythm.queue.get(id)
    if (!c || (c.state !== "pending" && !c.holding)) return false
    if (isCommitted(c, s.timeMs, this.rhythm.difficulty.leadMs)) {
      if (c.voided) return true
      c.voided = reason
      s.telemetry.voided++
      this.voidedNow++
      this.ctx.bus.emit("COMMAND_VOIDED", { command: c, reason })
      return true
    }
    this.rhythm.cancel(id, "fade:" + reason, s.timeMs)
    return false
  }

  /** After a batch of retirements: the player reads why the notes on the track no longer play. */
  private flushVoided(): void {
    if (!this.voidedNow) return
    this.voidedNow = 0
    this.say("JOGADA INTERROMPIDA", "info")
  }

  /** One short cause message (the same text within 2.5 s is not repeated). */
  private say(text: string, tone: "good" | "bad" | "info"): void {
    const s = this.ctx.state
    if (s.timeMs - (this.lastSay[text] ?? -1e9) < 2500) return
    this.lastSay[text] = s.timeMs
    s.telemetry.causes[text] = (s.telemetry.causes[text] ?? 0) + 1
    this.ctx.bus.emit("PLAY_FEEDBACK", { text, tone })
  }

  /** Musical floor of the next context: the first beat after the kept (voided) notes, held tails included. */
  private voidFloor(): number {
    let end = -1
    for (const c of this.rhythm.queue.items) if (c.voided && (c.state === "pending" || c.holding)) end = Math.max(end, c.idealMs + (c.kind === "hold" ? (c.holdMs ?? 0) : 0))
    return end < 0 ? 0 : Math.ceil((end + this.thumbUnit) / BEAT_MS) * BEAT_MS
  }

  /**
   * Stops every pending plan. `hard` (the ball is dead: goal, foul, restart): every note leaves
   * neutrally. Otherwise (possession changed, a play undone) notes already on the track stay and are
   * judged for rhythm only; hidden ones are replanned freely. Never a penalty, never a streak change.
   */
  invalidate(reason: string, keepId = -1, hard = HARD_STOPS.has(reason)): void {
    const s = this.ctx.state
    const now = s.timeMs
    for (const p of this.plans) {
      if (p.id === keepId || (p.status !== "planned" && p.status !== "waiting")) continue
      p.status = "cancelled"
      if (p.move) s.telemetry.audit.push({ kind: "cpu-move-" + p.kind, side: 1, atMs: now, quality: 0, threshold: 0, result: "cancelado:" + reason })
      if (hard) {
        if (p.commandId > 0) this.rhythm.cancel(p.commandId, isLocked(p, now, BALANCE.director.invalidateLockMs) ? "fade:" + reason : reason, now)
        for (const id of p.subIds ?? []) this.rhythm.cancel(id, "fade:" + reason, now)
      } else for (const id of [p.commandId, ...(p.subIds ?? [])]) if (id > 0) this.retire(id, reason)
      for (const id of [p.receiverId, p.defenderId, p.actorId]) {
        const pl = s.player(id)
        if (pl && (pl.ai === "receive" || pl.ai === "contest") && s.ball.flight?.intendedId !== pl.id) pl.ai = "formation"
      }
      if (p.kind === "duel" && s.ball.flight?.intendedId === -2) s.ball.flight = null
    }
    this.waiting = this.waiting.filter((w) => w.plan.id === keepId)
    if (hard) this.holdFx.clear()
    this.prune()
    this.endPhrase(reason)
    // a special replaces the play by its own choice: nothing to explain
    if (reason === "especial" || reason === "contido") this.voidedNow = 0
    else this.flushVoided()
  }

  /** Ends the running authored phrase (completed, or cut because the play changed). */
  private endPhrase(reason: string): void {
    const pb = this.playbook
    const a = pb?.active
    if (!pb || !a) return
    const s = this.ctx.state
    const why = reason.replace(/^fade:/, "")
    s.telemetry.playbook.ended[why] = (s.telemetry.playbook.ended[why] ?? 0) + 1
    const intact = why === "fim" && a.slides === 0 && a.subsDropped === 0
    const f = s.telemetry.playbook.fidelity
    f.runs++
    if (intact) f.intact++
    if (a.slides) f.slid++
    if (a.subsDropped) f.dropped++
    if (why !== "fim") f.cut++
    this.ctx.bus.emit("PHRASE_ENDED", { run: a.run, id: a.def.id, reason: why, ok: a.misses === 0 && why === "fim", variant: a.variant, intact, segments: a.segments.length, done: a.next })
    pb.end(why)
  }

  private prune(): void {
    const s = this.ctx.state
    for (let i = s.plans.length - 1; i >= 0; i--) if (s.plans[i].status === "done" || s.plans[i].status === "cancelled") s.plans.splice(i, 1)
  }

  /** Rhythm judgement arrived for one of our commands. */
  onJudged(c: RhythmCommand): void {
    // v0.5: a kept note whose play is gone: rhythm only (the session already credited it)
    if (c.voided) return
    if (c.role === "sub") {
      this.applySub(c)
      return
    }
    const plan = this.plans.find((p) => p.id === c.planId)
    if (!plan || plan.status !== "planned") return
    plan.status = "waiting"
    let tier = tierOf(c.judgement)
    // DOBRA: two defenders on the carrier make a good answer better
    if (c.kind === "chord" && c.tag === "DOBRA" && tier && tier !== "perfect" && tier !== "bad" && tier !== "awful") tier = tier === "good" ? "great" : "perfect"
    if (c.kind === "chord" && c.tag === "DOBRA" && tier && tier !== "bad" && tier !== "awful") this.doubleTeam(plan)
    if (c.kind === "chord" && c.tag === "ARRANCADA TÉCNICA" && tier && tier !== "bad" && tier !== "awful") this.technicalBurst(plan)
    this.playbook?.judged(c.id, isHit(c.judgement))
    // gold note of a special phrase: the turbo, the press and the big save start on the hit;
    // shots, crosses and vision passes take the place of the action when it executes
    // (0.10: after this note joins the waiting list, so the move never cancels the note that called it)
    // v0.5: a held PASSE / CHUTE / DRIBLE acts at the tail: it waits for the hold too
    this.waiting.push({ plan, tier, deadline: this.ctx.state.timeMs + 900 + (plan.holdMs ?? 0) })
    // a held CHUTE opens the bar only when the hold is over (the preparation comes first)
    const heldShot = c.kind === "hold" && !!plan.holdMs && c.holding !== false && tier !== "bad" && tier !== "awful"
    if (plan.kind === "shot" && !heldShot && this.barFor(plan) && tier && tier !== "bad" && tier !== "awful" && !(plan.phraseSpecial && specialReplaces(plan.phraseSpecial))) this.openShotBar(plan, c)
    if (plan.phraseSpecial && this.special) {
      if (!isHit(c.judgement)) plan.phraseSpecial = undefined
      else if (!specialReplaces(plan.phraseSpecial)) {
        this.special.fromPhrase(plan.phraseSpecial, c.judgement)
        plan.phraseSpecial = undefined
      }
    }
    this.tryExecuteWaiting()
    if (c.kind === "hold" && c.holding) this.holdStarted(c, plan)
  }

  // ---------------------------------------------------------------- Perfect Shot (0.14)
  /** Does this user shot get the precision bar? (Reverse Highway, open play: penalties keep their own rule.) */
  private barFor(plan: PlannedAction): boolean {
    return SHOT.enabled && !!this.ctx.reverse && plan.side === 0 && plan.context !== "penalty" && plan.bar !== false
  }

  /** Time kept free of notes after a user shot note, so the bar never meets a mandatory note. */
  private barReserveMs(): number {
    const id = this.rhythm.difficulty.id
    return SHOT.leadBeats[id] * BEAT_MS + SHOT.context.maxHalfMs + (this.grid?.unitMs ?? 120)
  }

  /** v0.5: the opportunity of a user shot as the player reads it now (band + one reason before the bar). */
  shotPreview(planId: number): ShotOpportunity | null {
    const s = this.ctx.state
    const plan = this.plans.find((p) => p.id === planId)
    if (!plan || plan.kind !== "shot" || plan.side !== 0) return null
    const shooter = s.player(plan.actorId)
    // a first-time finish is struck where the ball arrives; otherwise where the shooter is
    const from = plan.firstTime || !shooter ? plan.target : shooter.pos
    return shotOpportunity(s, 0, from, cleanBuildUp(s, plan.commandId))
  }

  private openShotBar(plan: PlannedAction, c: RhythmCommand, noteMs = c.idealMs): void {
    const s = this.ctx.state
    const now = s.timeMs
    const id = this.rhythm.difficulty.id
    const shooter = s.player(plan.actorId)
    const from = shooter ? { x: shooter.pos.x, y: shooter.pos.y } : { x: s.ball.pos.x, y: s.ball.pos.y }
    // v0.5: frozen here: what the bar shows is what decides the shot
    const opp = shotOpportunity(s, 0, plan.firstTime ? plan.target : from, cleanBuildUp(s, c.id))
    const js = formWindow(s, c.id)
    const { halfMs, tags } = zoneHalfMs(id, {
      firstTime: !!plan.firstTime,
      distanceM: shotDistance(0, from),
      room: shotPressure(s, 0, from),
      goodBuildUp: js.length >= BALANCE.form.window && js.every((j) => j === "perfect" || j === "great"),
      specialFinish: plan.id === s.special.finishPlanId,
    })
    const centerMs = zoneCenter(noteMs, now, id, BEAT_MS)
    const band = BAND_LABEL[opp.band]
    const bar = { planId: plan.id, lane: ACTION_LANE.shot as Lane, openAt: now, centerMs, halfMs, closeAt: centerMs + halfMs, armed: !this.rhythm.isDown(ACTION_LANE.shot as Lane), tags, band, reason: opp.reason }
    s.shotBar = bar
    s.telemetry.shotBars.opened++
    const w = this.waiting.find((x) => x.plan === plan)
    if (w) {
      w.deadline = Math.max(w.deadline, bar.closeAt + 900)
      w.opp = opp
    }
    this.ctx.bus.emit("SHOT_BAR_OPENED", { planId: plan.id, centerMs, halfMs, closeAt: bar.closeAt, tags, band, reason: opp.reason })
  }

  /** A press on a column: true when it was the Perfect Shot confirm (or a repeat of it), kept off the track. */
  shotBarPress(lane: Lane, t: number): boolean {
    const bar = this.ctx.state.shotBar
    if (!bar || lane !== bar.lane) return false
    // the CHUTE note itself, still held, can never confirm; one try only (later presses do nothing)
    if (bar.armed && bar.pressAt === undefined) bar.pressAt = t
    return true
  }

  /** A release: the CHUTE button let go after the note arms the confirm. */
  shotBarRelease(lane: Lane): void {
    const bar = this.ctx.state.shotBar
    if (bar && lane === bar.lane) bar.armed = true
  }

  /** Ends the bar: judged on the confirm (or its absence), or cancelled when the play is gone. */
  private tickShotBar(): void {
    const s = this.ctx.state
    const bar = s.shotBar
    if (!bar) return
    const w = this.waiting.find((x) => x.plan.id === bar.planId)
    const plan = this.plans.find((p) => p.id === bar.planId)
    const alive = !!w && !!plan && plan.status === "waiting" && s.possession !== 1
    if (!alive) return this.closeShotBar("cancelado", null)
    if (bar.pressAt === undefined && s.timeMs <= bar.closeAt) return
    const tier = precisionOf(bar.pressAt, bar.centerMs, bar.halfMs)
    w!.precision = tier
    this.closeShotBar(tier, bar.pressAt === undefined ? null : Math.round(bar.pressAt - bar.centerMs))
  }

  private closeShotBar(tier: ShotPrecision | "cancelado", offsetMs: number | null): void {
    const s = this.ctx.state
    const bar = s.shotBar!
    s.shotBar = null
    const r = s.telemetry.shotBars.results
    r[tier] = (r[tier] ?? 0) + 1
    if (offsetMs !== null) s.telemetry.shotBars.offsets.push(offsetMs)
    this.ctx.bus.emit("SHOT_BAR_RESOLVED", { planId: bar.planId, tier, offsetMs })
  }

  /** ARRANCADA TÉCNICA: the marker ahead is left behind and the carrier bursts for a moment. */
  private technicalBurst(plan: PlannedAction): void {
    const s = this.ctx.state
    const p = s.player(plan.actorId)
    if (!p || s.ball.ownerId !== p.id) return
    const opp = this.opponentAhead(p, 9)
    if (opp) {
      beaten(this.ctx, opp, "duel")
      opp.setAnim("fall", s.timeMs, 320)
    }
    p.cap = Math.min(p.maxSpeed * 1.25, Math.max(p.cap, p.maxSpeed))
  }

  // ---------------------------------------------------------------- phrases (Reverse Highway)
  /** Distance of the user's answering defender from where his action happens (receiver for MARCAÇÃO, passer otherwise). */
  private defenseGap(plan: PlannedAction): number {
    const s = this.ctx.state
    const d = s.player(plan.defenderId)
    if (!d) return 0
    const at = plan.defAction === "mark" ? plan.target : (s.player(plan.actorId)?.pos ?? plan.target)
    return Math.hypot(d.pos.x - at.x, d.pos.y - at.y)
  }

  /** Two-thumb spacing of this difficulty and the grid step the notes snap to. */
  private get thumbGaps() {
    return TEMPO[this.rhythm.difficulty.id].thumb
  }
  private get thumbUnit(): number {
    return this.grid?.unitMs ?? 50
  }

  /** Notes still to be played (pending or being held), as the thumbs will meet them. */
  private thumbNotes(): ThumbNote[] {
    const out: ThumbNote[] = []
    const now = this.ctx.state.timeMs
    for (const c of this.rhythm.queue.items) {
      // v0.6.1: a hold keeps its thumb until its planned tail, released early or not, so the next notes
      // never depend on the moment of a release (frame-rate independent planning)
      const heldSpan = c.state === "judged" && c.kind === "hold" && !!c.holdMs && c.idealMs + c.holdMs > now
      if (c.state !== "pending" && !c.holding && !heldSpan) continue
      out.push({ t: c.idealMs, lanes: c.lane2 !== undefined && c.kind === "chord" ? [c.lane, c.lane2] : [c.lane], until: c.kind === "hold" && c.holdMs ? c.idealMs + c.holdMs : undefined })
    }
    return out
  }

  /** Judgement of the set-up step (AJEITA) of a plan's phrase, if it had one and it was played. */
  private prepOf(plan: PlannedAction) {
    return plan.phraseId === undefined ? undefined : this.ctx.state.phrases.find((ph) => ph.id === plan.phraseId)?.prep
  }

  /** The phrase a note belongs to. */
  private phraseOf(c: RhythmCommand): PhraseRecord | undefined {
    return c.phraseId === undefined ? undefined : this.ctx.state.phrases.find((ph) => ph.id === c.phraseId)
  }

  /**
   * Is the football moment of this step still there? Checked before a step's effect and while
   * its note is on the way: the passer / carrier must still have the ball (or have it coming), the
   * receiver must still be the target of the pass, and closing down needs an opponent carrier.
   */
  private stepStillValid(c: RhythmCommand): boolean {
    const s = this.ctx.state
    const b = s.ball
    const plan = this.plans.find((p) => p.id === c.planId)
    const step = c.step ?? (c.action === "mark" ? "close" : c.consequence === "domínio" ? "recv" : "touch")
    // closing down and the second defender of a pair need the opponent still on the ball
    if (step === "close" || step === "tackle" || step === "cover") return s.possession === 1
    if (s.possession === 1) return false
    if (step === "recv") return b.ownerId === c.actorId || b.flight?.intendedId === c.actorId || (!!plan && plan.status !== "cancelled" && plan.status !== "done")
    if (step === "prep") return !!plan && (plan.status === "planned" || plan.status === "waiting") && (b.ownerId === c.actorId || b.flight?.intendedId === c.actorId)
    // touches and feints happen during the carrier's own run
    return b.ownerId === c.actorId || (!!plan && plan.status !== "cancelled")
  }

  /** Cancels the remaining steps of a phrase without any penalty. */
  private dropPhrase(ph: PhraseRecord, reason: string): void {
    for (const id of ph.stepIds) {
      const q = this.rhythm.queue.get(id)
      if (q && q.state === "pending" && q.role === "sub") {
        if (PAIR_SPECS.includes(ph.spec)) this.ctx.state.telemetry.pairNotes.dropped++
        // v0.5: a step already on the track stays (rhythm only); a hidden one is dropped silently
        if (!this.retire(id, reason)) this.ctx.state.telemetry.phrases.stepsCancelled++
      }
    }
    ph.status = "cancelled"
    this.flushVoided()
  }

  /** Revalidates the steps of every phrase in progress (each frame) and closes finished ones. */
  private validatePhrases(): void {
    const s = this.ctx.state
    const now = s.timeMs
    const lead = this.rhythm.difficulty.leadMs
    for (const ph of s.phrases) {
      if (ph.status !== "active") continue
      const pending = ph.stepIds.map((id) => this.rhythm.queue.get(id)).filter((q): q is RhythmCommand => !!q && q.state === "pending")
      if (!pending.length) {
        const all = ph.stepIds.map((id) => this.rhythm.queue.get(id))
        if (all.every((q) => !q || q.state === "judged")) s.telemetry.phrases.completed++
        ph.status = "done"
        continue
      }
      if (now > ph.deadlineMs) {
        this.dropPhrase(ph, "prazo")
        continue
      }
      // a step coming up whose moment is gone takes the rest of the phrase with it
      if (pending.some((q) => q.role === "sub" && q.idealMs - now < lead && !this.stepStillValid(q))) this.dropPhrase(ph, "frase")
    }
  }

  /** One step of a phrase (set-up, first touch, touch, feint, closing down): a small, visible effect on the play. */
  private applySub(c: RhythmCommand): void {
    const s = this.ctx.state
    const now = s.timeMs
    const p = s.player(c.actorId)
    if (!p) return
    const ph = this.phraseOf(c)
    // the moment is gone (possession changed, receiver changed): no effect, and the rest of the phrase goes silently
    if (!this.stepStillValid(c)) {
      if (ph) this.dropPhrase(ph, "frase")
      return
    }
    const ok = isHit(c.judgement)
    if (c.step === "tackle" || c.step === "cover" || c.step === "follow") {
      this.applyPairStep(c, p, ok)
      return
    }
    if (c.step === "prep") {
      // AJEITA: read by the pass / shot decision of the same plan
      if (ph) ph.prep = c.judgement
      if (ok) s.telemetry.phrases.prepHits++
      else s.telemetry.phrases.prepMisses++
      if (!ok) {
        // a heavy set-up touch: the ball runs a little and the closest marker steps in
        p.controlReadyAt = Math.max(p.controlReadyAt, now + 160)
        const o = this.nearestOpponent(p, 8)
        if (o) {
          o.target.x = p.pos.x
          o.target.y = p.pos.y
          o.cap = Math.max(o.cap, o.maxSpeed)
        }
      }
      return
    }
    if (c.action === "mark") {
      // recuperação organizada: the defender closes the carrier down before the tackle
      const carrier = s.carrier
      if (ok && carrier) {
        p.ai = "formation"
        p.target.x = carrier.pos.x + (carrier.side === 1 ? -1.2 : 1.2)
        p.target.y = carrier.pos.y
        p.cap = p.maxSpeed * 1.3
      } else if (!ok) p.stunUntil = Math.max(p.stunUntil, now + 260)
      return
    }
    if (c.consequence === "domínio") {
      // first touch: a clean one is ready at once; a heavy one costs time and lets the marker in
      if (ok) p.controlReadyAt = Math.min(p.controlReadyAt, now + 60)
      else {
        p.controlReadyAt = Math.max(p.controlReadyAt, now + 380)
        const o = this.nearestOpponent(p, 7)
        if (o) {
          o.target.x = p.pos.x
          o.target.y = p.pos.y
          o.cap = o.maxSpeed
        }
      }
      return
    }
    if (s.ball.ownerId !== p.id) return
    const opp = this.nearestOpponent(p, c.step === "feint" ? 6 : 4.5)
    if (ok) {
      if (c.action === "dribble" && opp) {
        // a feint that lands leaves the closest marker behind
        beaten(this.ctx, opp, "duel")
        opp.setAnim("fall", now, 300)
      } else p.cap = Math.min(p.cap * 1.08, p.maxSpeed * 1.25)
      return
    }
    // a lost touch: the run slows and the marker closes in; on the hardest level the ball can go
    p.cap *= 0.8
    if (opp) {
      opp.target.x = p.pos.x
      opp.target.y = p.pos.y
      const close = Math.hypot(opp.pos.x - p.pos.x, opp.pos.y - p.pos.y) < 2.6
      // v0.5: a missed touch with the marker on top of him costs the ball only after a run of
      // errors (the streak the level allows); one error is a problem to recover from, not a roll
      if (close && s.errorStreak >= this.ctx.difficulty.consequences.offensiveTurnoverStreak) {
        steal(this.ctx, opp, p, "tackle", "toque perdido após erros seguidos")
        this.invalidate("toque perdido")
      }
    }
  }

  /**
   * v0.6.1 companion note of a pair. DESARME: the second defender goes in on the carrier and slows
   * him (held, HOLD + HOLD: shoulder to shoulder until the tail); never a ball won by this note alone.
   * COBERTURA: the free defender steps into the passing lane to the carrier's nearest team-mate.
   * TOCA E SAI: the passer runs on into the space past his marker. A missed note leaves the athlete
   * a step behind (no other penalty); a note whose moment is gone was already dropped silently.
   */
  private applyPairStep(c: RhythmCommand, p: import("../football/entities/Player").Player, ok: boolean): void {
    const s = this.ctx.state
    const now = s.timeMs
    if (ok) s.telemetry.pairNotes.hit++
    else s.telemetry.pairNotes.miss++
    if (!ok) {
      p.stunUntil = Math.max(p.stunUntil, now + 220)
      return
    }
    const carrier = s.carrier
    if (c.step === "follow") {
      const dir = p.side === 0 ? 1 : -1
      p.ai = "formation"
      p.target.x = Math.max(2, Math.min(FIELD.length - 2, p.pos.x + dir * 9))
      p.target.y = p.pos.y
      p.cap = Math.max(p.cap, p.maxSpeed * 1.15)
      return
    }
    if (!carrier || carrier.side !== 1) return
    if (c.step === "tackle") {
      p.ai = "formation"
      p.target.x = carrier.pos.x + (carrier.side === 1 ? -0.9 : 0.9)
      p.target.y = carrier.pos.y
      p.cap = Math.max(p.cap, p.maxSpeed * 1.3)
      if (Math.hypot(p.pos.x - carrier.pos.x, p.pos.y - carrier.pos.y) <= PAIRS.helperReach) this.slows.push({ id: carrier.id, until: now + PAIRS.slowMs, k: PAIRS.tackleSlow })
      // HOLD + HOLD: shoulder to shoulder while held (no ball won: the chance of the note is off)
      if (c.kind === "hold" && c.holding) this.holdFx.set(c.id, { cmdId: c.id, kind: "shoulder", actorId: p.id, targetId: carrier.id, chance: false })
      return
    }
    // COBERTURA: between the carrier and his nearest team-mate, a little closer to the team-mate
    const mates = s.teamPlayers(1).filter((q) => !q.isKeeper && q.id !== carrier.id)
    const [m] = closest(mates, carrier.pos.x, carrier.pos.y, 1)
    if (!m) return
    p.ai = "formation"
    p.target.x = carrier.pos.x + (m.pos.x - carrier.pos.x) * 0.6
    p.target.y = carrier.pos.y + (m.pos.y - carrier.pos.y) * 0.6
    p.cap = Math.max(p.cap, p.maxSpeed * 1.2)
  }

  private nearestOpponent(p: { pos: Vec2; side: TeamSide }, maxD: number) {
    const opps = this.ctx.state.teamPlayers(p.side === 0 ? 1 : 0).filter((q) => !q.isKeeper)
    const [o] = closest(opps, p.pos.x, p.pos.y, 1)
    return o && Math.hypot(o.pos.x - p.pos.x, o.pos.y - p.pos.y) <= maxD ? o : null
  }

  /** The actor has the ball when his note comes: he has it now, or it ends his own run just before. */
  private hasBallAt(actorId: number, prev: PlannedAction | null): boolean {
    const s = this.ctx.state
    const before = prev ?? this.chain().slice(-1)[0]
    if (!before) return s.ball.ownerId === actorId
    return before.actorId === actorId && (before.kind === "carry" || before.kind === "dribble")
  }

  private opponentNear(at: Vec2, side: TeamSide, maxD: number): boolean {
    return this.ctx.state.teamPlayers(side === 0 ? 1 : 0).some((o) => !o.isKeeper && Math.hypot(o.pos.x - at.x, o.pos.y - at.y) < maxD)
  }

  /** Closest opponent in front of the carrier (toward the goal he attacks) within maxD. */
  private opponentAhead(p: { pos: Vec2; side: TeamSide }, maxD: number) {
    const dir = p.side === 0 ? 1 : -1
    let best: ReturnType<MatchDirector["nearestOpponent"]> = null
    let bd = maxD
    for (const o of this.ctx.state.teamPlayers(p.side === 0 ? 1 : 0)) {
      if (o.isKeeper || (o.pos.x - p.pos.x) * dir < -0.5) continue
      const d = Math.hypot(o.pos.x - p.pos.x, o.pos.y - p.pos.y)
      if (d < bd) {
        bd = d
        best = o
      }
    }
    return best
  }

  /** DOBRA: the second closest user defender joins the tackle. */
  private doubleTeam(plan: PlannedAction): void {
    const s = this.ctx.state
    const carrier = s.player(plan.actorId)
    if (!carrier) return
    const helpers = closest(s.teamPlayers(0).filter((q) => !q.isKeeper && q.id !== plan.defenderId), carrier.pos.x, carrier.pos.y, 1)
    const h = helpers[0]
    if (!h) return
    h.ai = "formation"
    h.target.x = carrier.pos.x - 1
    h.target.y = carrier.pos.y + (h.pos.y > carrier.pos.y ? 1 : -1)
    h.cap = h.maxSpeed * 1.3
  }

  /** ARRANCADA in progress: the carrier accelerates for as long as the column stays down. */
  private sprint: { cmdId: number; actorId: number; startMs: number; baseCap: number } | null = null

  /**
   * Hold started (its head was hit). Attack: CONDUÇÃO = arrancada; PASSE = preparing a long ball;
   * CHUTE = setting up a powerful strike; DRIBLE = shielding the ball. Defense: PRESSÃO = pressão
   * coletiva; MARCAÇÃO = tracking and closing; DISPUTA = a long body challenge.
   */
  private holdStarted(c: RhythmCommand, plan: PlannedAction): void {
    const s = this.ctx.state
    if (c.action === "carry") {
      const p = s.player(plan.actorId)
      if (p) this.sprint = { cmdId: c.id, actorId: p.id, startMs: s.timeMs, baseCap: p.cap }
      return
    }
    if (c.action === "press") {
      const b = s.ball.pos
      for (const q of s.teamPlayers(0)) {
        if (q.isKeeper || Math.hypot(q.pos.x - b.x, q.pos.y - b.y) > 16) continue
        q.cap = Math.max(q.cap, q.maxSpeed * 1.1)
        q.target.x = q.pos.x + (b.x - q.pos.x) * 0.35
        q.target.y = q.pos.y + (b.y - q.pos.y) * 0.35
      }
      return
    }
    if (c.action === "pass" || c.action === "shot") this.holdFx.set(c.id, { cmdId: c.id, kind: "aim", actorId: plan.actorId, targetId: -1, chance: false })
    else if (c.action === "dribble") this.holdFx.set(c.id, { cmdId: c.id, kind: "shield", actorId: plan.actorId, targetId: -1, chance: false })
    else if (c.action === "mark") this.holdFx.set(c.id, { cmdId: c.id, kind: "track", actorId: c.actorId, targetId: plan.kind === "pass" ? plan.receiverId : plan.actorId, chance: false })
    else if (c.action === "duel") this.holdFx.set(c.id, { cmdId: c.id, kind: "shoulder", actorId: c.actorId, targetId: plan.actorId, chance: plan.defChance !== false })
    else if (c.action === "slide") this.holdFx.set(c.id, { cmdId: c.id, kind: "recover", actorId: c.actorId, targetId: plan.actorId, chance: false })
  }

  /**
   * v0.6 HOLD in the four lanes (HOLD config): keeps every lane's share of holds in its band, by
   * the count so far (no roll). Only plain main notes in open play are touched.
   */
  private balanceHold(action: ActionId, plan: PlannedAction, dc: Decoration | null): Decoration | null {
    const s = this.ctx.state
    if (!this.grid || s.phase !== "play" || plan.critical || plan.context === "penalty" || dc?.action2 || (dc && dc.kind !== "tap" && dc.kind !== "hold") || !HOLD.actions.includes(action)) return dc
    const h = s.telemetry.holdLanes
    const lane = ACTION_LANE[action]
    h.eligible[lane]++
    const share = h.made[lane] / Math.max(1, h.eligible[lane] - 1)
    let gen = dc?.kind === "hold" ? (dc.spec ? "frase" : "playbook") : ""
    if (h.eligible[lane] > HOLD.warmup) {
      // free notes take the holds up to the target; a tap of an authored phrase only while the lane is
      // short of the band (its rhythm is the phrase: a hold there can push the next step)
      if ((!dc || dc.kind === "tap") && share < (dc?.spec ? HOLD.phraseTarget : HOLD.target)) {
        dc = { ...(dc ?? { subs: [] }), kind: "hold", holdMs: (dc?.spec ? HOLD.phraseBeats : HOLD.beats) * BEAT_MS, tag: dc?.tag ?? HOLD.tag[action] }
        gen = "balanço"
      } else if (dc?.kind === "hold" && share > HOLD.max - HOLD.margin) {
        dc = { ...dc, kind: "tap", holdMs: undefined }
        gen = ""
      }
    }
    if (dc?.kind === "hold") {
      h.made[lane]++
      h.by[`${action}:${gen}`] = (h.by[`${action}:${gen}`] ?? 0) + 1
    }
    return dc
  }

  /**
   * v0.6.1 rhythmic pairs (PAIRS config, PhraseCatalog): a companion note on the other thumb, with its
   * own football meaning, added only when the play allows it. HOLD + TAP (a tap inside the hold),
   * TAP + TAP (a second tap one grid step later) and, on Difícil, HOLD + HOLD (a second hold that
   * starts a step later and ends with the first). Deterministic: a pair is made while the kind is under
   * its rate of the pairs the play offered so far (no roll), at least `minGapMs` after the last one.
   * Never on critical saves, penalties, set pieces, chords or 3+ columns.
   */
  private pairOffered: Record<string, number> = {}
  private pairMade: Record<string, number> = {}
  private lastPairMs = -Infinity

  private addPair(action: ActionId, plan: PlannedAction, dc: Decoration | null, d: ActionDraft, t: number, attack: boolean, mainDefender: number): Decoration | null {
    const s = this.ctx.state
    const id = this.rhythm.difficulty.id
    if (!this.grid || !this.phrasesOn || s.phase !== "play" || plan.critical || plan.context === "penalty" || action === "save" || dc?.kind === "chord" || dc?.kind === "burst" || dc?.kind === "double") return dc
    // a pair already built by the phrase (ARRANCADA + FINTA, an authored Playbook phrase) counts as one
    if (dc && (dc.subs.some((x) => x.pair) || pairKind(dc, t, ACTION_LANE[action]))) {
      this.lastPairMs = t
      return dc
    }
    if (t - this.lastPairMs < PAIRS.minGapMs[id]) return dc
    const unit = this.grid.unitMs
    const rates = PAIRS.rates[id]
    const lane = ACTION_LANE[action]
    const other = (a: ActionId) => thumbOf(ACTION_LANE[a]) !== thumbOf(lane)
    const carrier = s.player(d.actor.id)
    // the second user defender closest to the carrier (not the one answering)
    const helper = !attack && carrier ? closest(s.teamPlayers(0).filter((q) => !q.isKeeper && q.id !== mainDefender), carrier.pos.x, carrier.pos.y, 1)[0] : undefined
    const helperNear = !!helper && !!carrier && Math.hypot(helper.pos.x - carrier.pos.x, helper.pos.y - carrier.pos.y) <= PAIRS.helperReach
    const offer = (kind: string): boolean => {
      const rate = kind === "hold-tap" ? rates.holdTap : kind === "tap-tap" ? rates.tapTap : rates.holdHold
      if (rate <= 0) return false
      const n = (this.pairOffered[kind] = (this.pairOffered[kind] ?? 0) + 1)
      const made = this.pairMade[kind] ?? 0
      return made / n < rate
    }
    const build = (kind: SubNote["pair"] & string, spec: Decoration["spec"], sub: SubNote, base: Decoration): Decoration => {
      this.pairMade[kind] = (this.pairMade[kind] ?? 0) + 1
      this.lastPairMs = t
      return { ...base, spec, subs: [...base.subs, { ...sub, pair: kind }] }
    }
    const holdMs = dc?.kind === "hold" ? (dc.holdMs ?? 0) : 0
    if (holdMs >= PAIRS.minHoldSteps * unit && PAIRS.holdTapActions[id].includes(action)) {
      // the companion inside the hold: halfway, on the grid, never on the head or the tail
      const tc = t + Math.max(unit, Math.round(holdMs / 2 / unit) * unit)
      if (tc > t + holdMs - unit * 0.5) return dc
      const spec = dc!.spec
      // nothing else of the phrase inside the hold (a first touch, a touch of a run)
      const busy = dc!.subs.some((x) => x.t > t && x.t < t + holdMs + unit)
      if (attack) {
        if (action === "carry" && (!spec || spec === "arrancada") && !busy && this.opponentAhead(d.actor, 9) && other("dribble") && offer("hold-tap"))
          return build("hold-tap", "arrancada-finta", { t: tc, action: "dribble", kind: "tap", role: "feint" }, dc!)
        if (action === "pass" && (!spec || spec === "passe" || spec === "passe-preparado") && !busy && this.nearestOpponent(d.actor, 6) && other("dribble") && offer("hold-tap"))
          return build("hold-tap", "passe-finta", { t: tc, action: "dribble", kind: "tap", role: "feint" }, dc!)
        if (action === "shot" && !d.firstTime && !dc!.subs.some((x) => x.role === "prep") && other("carry") && offer("hold-tap"))
          return build("hold-tap", "mira-ajeita", { t: tc, action: "carry", kind: "tap", role: "prep" }, dc!)
        return dc
      }
      if (!helper || !helperNear || busy) return dc
      // HOLD + HOLD (Difícil): the second defender holds DISPUTA shoulder to shoulder while the mark is held
      if (action === "mark" && other("duel") && t + holdMs - (t + unit) >= 2 * unit && offer("hold-hold"))
        return build("hold-hold", "marca-corpo", { t: t + unit, action: "duel", kind: "hold", role: "tackle", holdMs: holdMs - unit, actorId: helper.id }, dc!)
      if (action === "mark" && other("duel") && offer("hold-tap")) {
        // close to the carrier: DISPUTA; coming from further away: CARRINHO
        const far = !!carrier && Math.hypot(helper.pos.x - carrier.pos.x, helper.pos.y - carrier.pos.y) > 4.5
        return build("hold-tap", "marca-desarme", { t: tc, action: far ? "slide" : "duel", kind: "tap", role: "tackle", actorId: helper.id }, dc!)
      }
      if (action === "press" && other("slide") && offer("hold-tap"))
        return build("hold-tap", "pressao-carrinho", { t: tc, action: "slide", kind: "tap", role: "tackle", actorId: helper.id }, dc!)
      if ((action === "duel" || action === "slide") && other("mark") && offer("hold-tap"))
        return build("hold-tap", "corpo-cobertura", { t: tc, action: "mark", kind: "tap", role: "cover", actorId: helper.id }, dc!)
      return dc
    }
    // TAP + TAP: the second tap one grid step later (never closer than the cross-thumb gap)
    if (dc && (dc.kind !== "tap" || dc.spec || dc.subs.length)) return dc
    const tc = t + Math.max(unit, onGrid(this.thumbGaps.cross, unit))
    const base: Decoration = dc ?? { kind: "tap", subs: [] }
    if (attack && action === "pass" && d.receiver && other("dribble") && !this.opponentAhead(d.actor, 5) && offer("tap-tap"))
      return build("tap-tap", "toca-e-sai", { t: tc, action: "dribble", kind: "tap", role: "follow" }, base)
    if (!attack && (action === "duel" || action === "slide") && helper && helperNear && other("mark") && offer("tap-tap"))
      return build("tap-tap", "desarme-cobertura", { t: tc, action: "mark", kind: "tap", role: "cover", actorId: helper.id }, base)
    return dc
  }

  /** Timed slow-downs of a carrier (DESARME of a pair on time). */
  private slows: { id: number; until: number; k: number }[] = []

  /** Continuous response of held notes: arrancada ramps up; the others keep their athlete busy. */
  private holdTick(): void {
    const s = this.ctx.state
    for (const fx of this.holdFx.values()) {
      const c = this.rhythm.queue.get(fx.cmdId)
      const p = s.player(fx.actorId)
      if (!c || !p || c.voided || (c.state === "judged" && !c.holding)) {
        this.holdFx.delete(fx.cmdId)
        continue
      }
      if (!c.holding) continue
      const q = s.player(fx.targetId)
      if (fx.kind === "aim" || fx.kind === "shield") {
        // the passer / shooter sets his body; the dribbler shields the ball, slowing down
        if (s.ball.ownerId === p.id) p.cap = Math.min(p.cap, p.maxSpeed * (fx.kind === "aim" ? 0.5 : 0.55))
      } else if (q && fx.kind === "track") {
        // goal-side of his man, following him (the user defends the goal at x = 0)
        p.ai = "formation"
        p.target.x = q.pos.x - 1.6
        p.target.y = q.pos.y
        p.cap = Math.max(p.cap, p.maxSpeed)
      } else if (q && fx.kind === "shoulder" && s.ball.ownerId === q.id && Math.hypot(p.pos.x - q.pos.x, p.pos.y - q.pos.y) < 2.6) {
        // shoulder to shoulder: the carrier cannot get away at full speed
        p.ai = "formation"
        p.target.x = q.pos.x
        p.target.y = q.pos.y
        q.cap = Math.min(q.cap, q.maxSpeed * 0.75)
      }
    }
    if (this.slows.length) {
      this.slows = this.slows.filter((x) => x.until > s.timeMs)
      for (const x of this.slows) {
        const q = s.player(x.id)
        if (q && s.ball.ownerId === q.id) q.cap = Math.min(q.cap, q.maxSpeed * x.k)
      }
    }
    const sp = this.sprint
    if (!sp) return
    const c = this.rhythm.queue.get(sp.cmdId)
    const p = s.player(sp.actorId)
    if (!c || c.voided || (c.state === "judged" && !c.holding) || !p || s.ball.ownerId !== p.id) {
      this.sprint = null
      return
    }
    if (!c.holding) return
    const ramp = Math.min(1, (s.timeMs - sp.startMs) / 500)
    p.cap = Math.max(sp.baseCap, p.maxSpeed * (1 + 0.3 * ramp))
  }

  /** Hold finished: kept to the tail pays off; released early weakens the action without stopping the player. */
  onHoldEnded(c: RhythmCommand, result: HoldResult, kept: number): void {
    const s = this.ctx.state
    if (this.sprint?.cmdId === c.id) this.sprint = null
    const fx = this.holdFx.get(c.id)
    this.holdFx.delete(c.id)
    if (c.voided) return
    if (result === "complete") s.telemetry.holdLanes.done[c.lane]++
    if (fx?.kind === "recover") {
      // CARRINHO held to the tail: the defender is straight back on his feet (no time on the ground)
      const p = s.player(fx.actorId)
      if (result === "complete" && p && p.stunUntil > s.timeMs) {
        p.stunUntil = s.timeMs
        this.say("CARRINHO — DE PÉ RÁPIDO", "good")
      }
      return
    }
    // PASSE / CHUTE / DRIBLE held: the action happens now, at the tail, with what the hold earned
    const w = this.waiting.find((x) => x.plan.commandId === c.id && !!x.plan.holdMs)
    if (w) {
      w.held = { result, kept }
      if (result === "complete") {
        if (w.plan.kind === "pass") w.tier = tierStep(w.tier, 1)
        else if (w.plan.kind === "shot") w.power = true
        else if (w.plan.kind === "dribble") w.protect = true
      } else if (result === "broken" && kept < 0.5) w.tier = tierStep(w.tier, -1)
      if (w.plan.kind === "shot" && this.barFor(w.plan) && w.tier && w.tier !== "bad" && w.tier !== "awful" && !(w.plan.phraseSpecial && specialReplaces(w.plan.phraseSpecial)) && !s.shotBar) this.openShotBar(w.plan, c, c.idealMs + (c.holdMs ?? 0))
      return
    }
    if (result === "system") return
    if (fx?.kind === "track") {
      // MARCAÇÃO kept to the tail: the line is closed and the shape rebuilt (no extra loss when released)
      if (result === "complete") {
        integrityGain(this.ctx)
        this.say("LINHA FECHADA", "good")
      }
      return
    }
    if (fx?.kind === "shoulder" && c.role === "sub") {
      // HOLD + HOLD: the shoulder of the second defender kept to the tail rebuilds the shape
      if (result === "complete") integrityGain(this.ctx)
      return
    }
    if (fx?.kind === "shoulder") {
      // DISPUTA kept to the tail: the ball is won only if the chance was there and he is still on him
      const def = s.player(fx.actorId)
      const q = s.player(fx.targetId)
      if (result === "complete" && fx.chance && def && q && s.ball.ownerId === q.id && Math.hypot(def.pos.x - q.pos.x, def.pos.y - q.pos.y) <= 1.9) {
        steal(this.ctx, def, q, "tackle", "DISPUTA segurada")
        this.invalidate("posse")
      }
      return
    }
    if (c.action === "carry") {
      const p = s.player(c.actorId)
      if (!p || s.ball.ownerId !== p.id) return
      if (result === "broken") {
        // the sprint fades: back to a jog, a shorter run (the earlier the release, the shorter); the marker gets back
        const k = Math.max(0, Math.min(1, kept))
        p.cap = p.maxSpeed * (0.85 + 0.15 * k)
        p.target.x = p.pos.x + (p.target.x - p.pos.x) * (0.45 + 0.4 * k)
        p.target.y = p.pos.y + (p.target.y - p.pos.y) * (0.45 + 0.4 * k)
      }
      return
    }
    if (c.action === "press") {
      if (result === "complete") integrityGain(this.ctx)
      else integrityHit(this.ctx)
    }
  }

  /**
   * The user's defensive errors reached the clear-chance streak: the opponent stops building and
   * goes straight for goal. Planned opponent notes that are not yet close to the zone are
   * cancelled neutrally and replaced by the penetration.
   */
  escalate(): void {
    const s = this.ctx.state
    const now = s.timeMs
    const lead = this.rhythm.difficulty.leadMs
    for (const p of this.chain()) {
      if (p.side !== 1 || p.status !== "planned" || isLocked(p, now, BALANCE.director.invalidateLockMs + 300)) continue
      // v0.5: notes already on the track are promised: the escalation only replans hidden ones
      const shown = [p.commandId, ...(p.subIds ?? [])].some((id) => {
        const c = id > 0 ? this.rhythm.queue.get(id) : undefined
        return !!c && isCommitted(c, now, lead)
      })
      if (shown) continue
      p.status = "cancelled"
      if (p.commandId > 0) this.rhythm.cancel(p.commandId, "escalada", now)
      for (const id of p.subIds ?? []) this.rhythm.cancel(id, "escalada", now)
    }
    this.prune()
  }

  /**
   * Turns phrase input types on (Reverse Highway, both orientations) or off (Groove and Classic
   * tracks). Turning them off makes pending holds and chords plain taps, so nothing on screen asks
   * for an input it cannot show.
   */
  setPhrases(on: boolean): void {
    this.phrasesOn = on
    if (on) return
    for (const c of this.rhythm.queue.items) {
      if (c.state !== "pending") continue
      if (c.kind === "hold" || c.kind === "chord") {
        c.kind = "tap"
        c.lane2 = undefined
        c.action2 = undefined
        c.chordFirst = undefined
        c.holdMs = undefined
      }
    }
    this.holdUntil = 0
  }

  /** True when the next note is the goalkeeper's critical save. */
  get critical(): boolean {
    const first = this.chain().find((p) => p.commandId > 0)
    return !!first && !!first.critical
  }

  update(): void {
    const s = this.ctx.state
    const now = s.timeMs
    const restartReady = s.setPiece?.stage === "ready"
    const contested = this.chain().some((p) => p.kind === "duel")
    updateContext(this.ctx, this.critical, contested, this.counterLeft > 0)
    if (s.context !== this.lastContext) {
      this.lastContext = s.context
      if (s.context === "CRITICAL_SAVE") this.ctx.bus.emit("CRITICAL_SAVE", { stage: "start" })
    }
    s.intensity = s.context === "CRITICAL_SAVE" || s.threat >= BALANCE.threat.criticalLevel ? "chance" : s.context === "CONTESTED" ? "contested" : s.context === "DEFENSE" ? "pressure" : this.counterLeft > 0 ? "counter" : "buildUp"
    this.validatePhrases()
    this.holdTick()
    this.tickShotBar()
    this.keeperClock()
    if (s.phase !== "play" && !restartReady) return
    this.tryExecuteWaiting()
    for (const p of this.chain()) {
      if (p.status === "planned" && p.commandId <= 0 && now >= p.idealMs) {
        p.status = "waiting"
        this.waiting.push({ plan: p, tier: null, deadline: now + 900 })
      }
    }
    this.tryExecuteWaiting()
    const chain = this.chain()
    if (chain.length && !chainStillValid(s, chain) && !this.waiting.some((w) => w.plan === chain[0])) this.invalidate("revalidação")
    if (!restartReady) {
      this.maybeContest()
      this.extend()
    }
  }

  /** v0.6.2: the keeper's time on the ball runs out: one long release (see AGENCY.keeperHold). */
  private keeperClock(): void {
    const s = this.ctx.state
    const now = s.timeMs
    const b = s.ball
    const owner = s.player(b.ownerId)
    const last = s.player(b.lastTouchId)
    const ownLoose = b.ownerId < 0 && !!last?.isKeeper && b.flight?.kind === "pass" && b.flight.fromSide === last.side
    const keeper = owner?.isKeeper ? owner : ownLoose ? last : undefined
    if (s.phase !== "play" || !keeper) {
      this.gkHold = null
      return
    }
    const K = AGENCY.keeperHold
    let g = this.gkHold
    if (!g || g.id !== keeper.id) g = this.gkHold = { id: keeper.id, elapsed: 0, last: now, limit: K.maxMs[this.rhythm.difficulty.id], noted: false, fired: false }
    g.elapsed += now - g.last
    g.last = now
    // the first note of his distribution always gets its chance (lead + judgement window), once
    if (!g.noted) {
      const first = this.chain().find((p) => p.actorId === keeper.id && p.commandId > 0)
      if (first) {
        g.noted = true
        g.limit = Math.max(g.limit, g.elapsed + Math.max(0, first.idealMs - now) + (first.holdMs ?? 0) + this.rhythm.difficulty.maxMs + K.graceMs)
      }
    }
    if (g.fired || g.elapsed < g.limit || owner !== keeper || now < keeper.controlReadyAt) return
    // a right note already judged (or a pass being held) keeps its advantage: it plays first
    const busy =
      this.waiting.some((w) => w.plan.actorId === keeper.id && w.tier !== null && w.tier !== "bad" && w.tier !== "awful") ||
      this.plans.some((p) => p.actorId === keeper.id && (p.status === "planned" || p.status === "waiting") && !!p.holdMs && !!this.rhythm.queue.get(p.commandId)?.holding)
    if (busy && g.elapsed < g.limit + K.busyCapMs) return
    g.fired = true
    this.invalidate("reposição")
    executeKeeperRelease(this.ctx, keeper.id, K.releaseM)
    s.telemetry.keeperReleases++
    this.say("REPOSIÇÃO DO GOLEIRO", "info")
  }

  // ---------------------------------------------------------------- restarts
  planRestart(sp: SetPiece): void {
    const s = this.ctx.state
    this.invalidate("bola parada")
    const taker = s.player(sp.takerId)!
    const ideal = s.timeMs + this.rhythm.difficulty.leadMs + 250
    let drafts: ActionDraft[]
    if (sp.kind === "penalty") drafts = [{ kind: "shot", actor: taker, target: sp.spot, lofted: false, firstTime: false, travel: 0, context: "penalty" }]
    else if (sp.kind === "corner") {
      drafts = draftActions(s, this.ctx.rng, sp.side, taker, sp.spot, 0.8, 2, 1.6).filter((d) => d.context === "cross")
      if (!drafts.length) drafts = draftActions(s, this.ctx.rng, sp.side, taker, sp.spot, 0.5, 2, 1.6, false)
    } else if (sp.kind === "freeKick" && shotDistance(sp.side, sp.spot) < 25 && shotAngle(sp.side, sp.spot) > 0.3) {
      drafts = [{ kind: "shot", actor: taker, target: sp.spot, lofted: false, firstTime: false, travel: 0, context: "free-kick" }]
    } else drafts = draftActions(s, this.ctx.rng, sp.side, taker, sp.spot, sp.kind === "goalKick" || sp.kind === "kickoff" ? 0.2 : 0.4, 2, 1.6, false)
    if (drafts[0]?.kind === "dribble" || drafts[0]?.kind === "carry") drafts = draftActions(s, this.ctx.rng, sp.side, taker, sp.spot, 0.3, 9, 1.6, false)
    // a rehearsed restart of ours: the set-piece phrase starts with the restart itself
    if (this.playbook && sp.side === 0 && sp.kind !== "penalty" && drafts.length) {
      const def = this.playbook.select(this.phraseContext(0, taker, sp.spot, "attack", sp.kind))
      if (def?.pre.setPiece) {
        const now = s.timeMs
        this.startPhrase(def, ideal, now + this.rhythm.difficulty.leadMs * 0.6)
        const pk = this.playbook.peek()!
        if (ACT_ACTION[pk.seg.act] === drafts[0].kind) {
          const plan = this.commitSegment({ ...drafts[0], firstTime: false }, 0, pk.t)
          if (plan) {
            this.restartPlanId = plan.id
            return
          }
        }
        this.endPhrase("lance")
      }
    }
    const plans = this.commit(drafts, sp.side, ideal, sp.kind)
    if (plans.length) this.restartPlanId = plans[0].id
  }

  /** Special cross: the receiver's first-time finish, due when the ball arrives. */
  planFinish(actor: import("../football/entities/Player").Player, target: Vec2, ideal: number): PlannedAction | null {
    const made = this.commit([{ kind: "shot", actor, target: { ...target }, lofted: false, firstTime: true, travel: 0, context: "cross" }], 0, ideal, "cross")
    return made[0] ?? null
  }

  // ---------------------------------------------------------------- planning
  private gapMs(): number {
    const d = this.rhythm.difficulty
    const burst = this.burstLeft > 0 ? BALANCE.phrases.burstGap : 1
    return (60000 / this.ctx.rng.range(d.cpm[0], d.cpm[1])) * BALANCE.intensity[this.ctx.state.intensity] * burst + d.spacingMs
  }

  private extend(): void {
    const s = this.ctx.state
    const now = s.timeMs
    let chain = this.chain()
    const lead = this.rhythm.difficulty.leadMs
    let guard = 0
    while (chain.length < BALANCE.director.maxChain && guard++ < 3) {
      const last = chain[chain.length - 1]
      let actorId: number
      let at: Vec2
      let earliest: number
      let side: TeamSide
      if (!last) {
        const c = s.carrier
        if (!c || s.ball.ownerId < 0) return
        actorId = c.id
        at = { x: c.pos.x, y: c.pos.y }
        side = c.side
        // v0.5: the new context starts on the first beat after the notes still kept on the track
        // (no musical jump, never on top of a promised note)
        earliest = Math.max(now + lead, this.grid && !this.critical ? this.breatherUntil : 0, this.voidFloor())
        // v0.6.1: the CPU's move goes on from where its runner is going, once he gets there
        if (side === 1 && this.cpuMoveOn && c.ai === "dribble" && c.arriveBy > now) {
          at = { x: c.target.x, y: c.target.y }
          earliest = Math.max(earliest, c.arriveBy)
        }
      } else {
        if (last.kind === "shot" || last.kind === "duel") return
        // v0.6.1: after a run of the CPU's move the next step waits for the run to be played (a right
        // defence may hold it up: no finish is shown before it is known where the runner gets to)
        if (last.move && (last.kind === "carry" || last.kind === "dribble" || last.context === "switch")) return
        side = last.side
        if (last.kind === "pass") {
          actorId = last.receiverId
          at = { ...last.target }
          earliest = last.arrivalMs + BALANCE.director.controlTime * 1000
        } else {
          actorId = last.actorId
          at = { ...last.target }
          earliest = last.arrivalMs
        }
      }
      const gap = this.gapMs()
      let ideal = Math.max(earliest, (last ? last.idealMs : now) + gap, now + lead)
      // a hold keeps one thumb busy, and phrase notes keep their space: the next note waits
      if (this.phrases && this.grid) ideal = Math.max(ideal, this.holdUntil + this.grid.unitMs, this.lastIdeal + this.grid.unitMs)
      const actor = s.player(actorId)!
      const aggression = Math.min(1, aggressionFor(s, side, this.rhythm.combo.combo) + (side === 0 && this.counterLeft > 0 ? 0.15 : 0))
      const maxTravel = Math.min(BALANCE.pass.maxTravel, gap / 1000 + 0.3)
      const canShoot = now - this.lastShotMs > 2500 && (side === 0 || now - this.lastShotBySide[1] > (this.cpuScoredLast ? BALANCE.cpu.shotCooldownAfterGoalMs : this.ctx.reverse ? COMPETITIVE.cpuShotCooldownMs[this.rhythm.difficulty.id] : BALANCE.cpu.shotCooldownMs)) && !chain.some((p) => p.kind === "shot")
      let drafts: ActionDraft[] = []
      const cons = this.ctx.difficulty.consequences
      // v0.6: a broken defence opens its chance even right after a shot of the CPU's own move (its
      // cooldown is for the build-up, not for the user's errors)
      const brokenCanShoot = canShoot || (this.lastCpuShotMove && now - this.lastShotMs > 2500 && !chain.some((p) => p.kind === "shot"))
      const broken = side === 1 && s.errorStreak >= cons.defensiveChanceStreak && brokenCanShoot && !actor.isKeeper
      // v0.6: the CPU's own attacking move once its build-up has lasted long enough (no user error needed)
      const move = !broken && side === 1 && canShoot && !actor.isKeeper && s.phase === "play" && (this.cpuMoveOn || (this.cpuSince >= 0 && ideal - this.cpuSince >= this.cpuAttackMs() && progress(1, at.x) >= AGENCY.cpuAttack.minProgress))
      // v0.6.1: the ball came back off the keeper, the post or a body to the side that shot, inside
      // the box: the follow-up is struck at once (the cooldown between attacks does not apply)
      const rebound = !broken && this.reboundFor(side, actor, at, chain)
      if (rebound) {
        if (this.playbook) this.endPhrase("rebote")
        drafts = [{ kind: "shot", actor, target: { ...at }, lofted: false, firstTime: false, travel: 0, context: "rebound" }]
      } else if (move) {
        if (this.playbook) this.endPhrase("ataque")
        const T = s.tactics
        drafts = draftPenetration(s, this.ctx.rng, 1, actor, at, AGENCY.cpuAttack.runTo, this.moveHeld > 0, T.longShotM ? { maxM: T.longShotM, room: T.longShotRoom } : undefined, this.teamPlan.crossFromM, AGENCY.cpuAttack.maxRunM).map((d) => ({ ...d, move: true, context: (d.context === "switch" || KEEP_CONTEXT.has(d.context)) ? d.context : d.context === "clear-chance" ? "final-third" : contextOf(1, d.kind === "shot" ? at : d.target) }))
        // v0.6.1: nothing after a run of the move is planned before the run is played
        // a shot from distance of the move is a long shot too (telemetry, as the playbook's)
        if (drafts.some((d) => d.context === "long-shot")) s.telemetry.longShots++
        const runAt = drafts.findIndex((d) => d.kind === "carry" || d.kind === "dribble")
        if (runAt >= 0) drafts = drafts.slice(0, runAt + 1)
        if (!this.cpuMoveOn) {
          s.movePressure = 0
          s.telemetry.cpuMoves++
          this.moveHeld = 0
        }
        this.setMove(true)
      } else if (this.playbook && s.phase === "play") {
        if (broken) this.endPhrase("quebra")
        else {
          const r = this.playbookStep(side, actor, at, earliest, last ?? null, aggression, canShoot)
          if (r === "made" || r === "again") {
            chain = this.chain()
            continue
          }
          // "free": this note is drafted the classic way (nothing authored fits the play)
          s.telemetry.playbook.fallbackNotes++
        }
      }
      // broken defense: the opponent goes straight for goal
      if (broken) {
        drafts = draftPenetration(s, this.ctx.rng, 1, actor, at)
        if (drafts.some((d) => d.kind === "shot")) {
          s.telemetry.chances.push({ side: 1, atMs: now, streak: s.errorStreak })
          this.ctx.bus.emit("DANGER", { level: "clear-chance", byId: actor.id })
        }
      }
      if (!drafts.length) drafts = draftActions(s, this.ctx.rng, side, actor, at, aggression, this.runCount, maxTravel, canShoot)
      const made = this.commit(drafts, side, ideal, drafts[0].context)
      if (!made.length) return
      chain = this.chain()
    }
  }

  // ---------------------------------------------------------------- Rhythm Playbook
  /** What the play looks like where the next phrase would start. */
  private phraseContext(side: TeamSide, actor: { id: number; pos: Vec2; isKeeper: boolean }, at: Vec2, pside: PhraseSide, setPiece?: SetPieceKind): PhraseContext {
    const s = this.ctx.state
    const dir = side === 0 ? 1 : -1
    const opps = s.teamPlayers(side === 0 ? 1 : 0).filter((o) => !o.isKeeper)
    const ahead = (maxD: number) => opps.some((o) => (o.pos.x - at.x) * dir > -0.5 && Math.hypot(o.pos.x - at.x, o.pos.y - at.y) < maxD)
    const pr = progress(side, at.x)
    return {
      side: pside,
      progress: pr,
      wing: Math.abs(at.y - HALF_W) >= 14,
      marker: ahead(9),
      space: !ahead(6),
      receivers: s.teamPlayers(side).filter((m) => m.id !== actor.id && !m.isKeeper && progress(side, m.pos.x) > pr + 3).length,
      counter: side === 0 && this.counterLeft > 0,
      shot: !actor.isKeeper && shotDistance(side, at) <= PLAYBOOK.shot.maxDist && shotAngle(side, at) >= PLAYBOOK.shot.minAngle,
      danger: shotDistance(1, at),
      setPiece,
      meter: !!this.special?.ready,
      phraseWeight: side === 0 ? this.attackWeight : this.defenseWeight,
    }
  }

  /** The user's athlete for an authored defensive answer. */
  private defenderFor(action: ActionId, d: ActionDraft, at: Vec2): { defender: import("../football/entities/Player").Player; action: ActionId; consequence: string; critical: boolean } {
    const s = this.ctx.state
    if (action === "save") return { defender: s.teams[0].keeper, action, consequence: "defesa do goleiro", critical: true }
    const users = s.teamPlayers(0).filter((p) => !p.isKeeper)
    const where = action === "mark" && d.kind === "pass" ? d.target : at
    const p = closest(users, where.x, where.y, 1)[0]
    const label: Record<string, string> = { duel: "disputa", press: "pressão", slide: "carrinho", mark: "marcação" }
    return { defender: p, action, consequence: label[action] ?? action, critical: false }
  }

  /** Starts an authored phrase whose first main note is due no earlier than mainAt. */
  private startPhrase(def: import("../rhythm/playbook/types").PhraseDef, mainAt: number, floorSubs: number): void {
    const pb = this.playbook!
    const a = pb.begin(def, 0)
    const first = a.segments[0]
    const firstSub = Math.min(first.step, ...first.subs.map((x) => x.step))
    a.startMs = pb.boundary(Math.max(mainAt - first.step * a.stepMs, floorSubs - firstSub * a.stepMs))
    const s = this.ctx.state
    s.telemetry.playbook.started.push({ id: def.id, family: def.family, atMs: Math.round(a.startMs), beats: def.beats, variant: a.variant })
    if (s.telemetry.playbook.started.length > 400) s.telemetry.playbook.started.shift()
    this.ctx.bus.emit("PHRASE_STARTED", { run: a.run, id: def.id, name: def.name, family: def.family, category: def.category, side: def.side, atMs: a.startMs, beats: def.beats, signature: def.signature, variant: a.variant, steps: a.segments.map((g) => ({ action: ACT_ACTION[g.act], action2: g.act2 ? ACT_ACTION[g.act2] : undefined, kind: g.kind })) })
  }

  /** The decoration (input type and phrase notes) of the next segment of the running phrase. */
  private segmentDeco(): Decoration {
    const pb = this.playbook!
    const a = pb.active!
    const seg = a.segments[a.next]
    const now = this.ctx.state.timeMs
    const minSub = Math.max(now + this.rhythm.difficulty.leadMs * 0.55, this.lastIdeal + this.thumbUnit)
    const subs: SubNote[] = []
    for (const x of seg.subs) {
      const t = pb.at(x.step)
      // a step that could no longer be read in time is left out (the phrase stays playable)
      if (x.step < seg.step && t < minSub) {
        this.ctx.state.telemetry.phrases.stepsCancelled++
        continue
      }
      subs.push({ t, action: ACT_ACTION[x.act], kind: x.kind, role: x.role })
    }
    const tag = seg.kind === "chord" && seg.act === "DU" && seg.act2 === "PR" ? "DOBRA" : seg.kind === "chord" && seg.act === "C" && seg.act2 === "D" ? "ARRANCADA TÉCNICA" : undefined
    return { kind: seg.kind, holdMs: seg.len ? seg.len * a.stepMs : undefined, action2: seg.act2 ? ACT_ACTION[seg.act2] : undefined, tag, spec: "frase", subs, gold: !!seg.special }
  }

  /** Commits the next segment of the running phrase with a draft that matches it. */
  private commitSegment(draft: ActionDraft, side: TeamSide, t: number, defense?: ActionId): PlannedAction | null {
    const pb = this.playbook!
    const a = pb.active!
    const seg = a.segments[a.next]
    const s = this.ctx.state
    const deco = this.segmentDeco()
    const made = this.commit([draft], side, t, draft.context, { deco, defense })
    if (!made.length) return null
    const plan = made[0]
    a.subsDropped += Math.max(0, seg.subs.length - (plan.subIds?.length ?? 0))
    this.ctx.bus.emit("PHRASE_NOTES", { run: a.run, ids: [plan.commandId, ...(plan.subIds ?? [])].filter((id) => id > 0) })
    plan.phraseRun = a.run
    // the thumbs pushed the note later: the rest of the phrase moves with it (its rhythm stays)
    if (plan.idealMs > t + 1) pb.slide(plan.idealMs - t)
    if (seg.special) {
      s.telemetry.playbook.goldNotes++
      if (a.def.special && side === 0 === (a.def.side === "attack")) plan.phraseSpecial = a.def.special
    }
    for (const id of [plan.commandId, ...(plan.subIds ?? [])]) if (id > 0) a.noteIds.add(id)
    s.telemetry.playbook.phraseNotes += 1 + (plan.subIds?.length ?? 0)
    pb.advance()
    if (!pb.peek()) this.endPhrase("fim")
    return plan
  }

  /**
   * Phrase first: the next note of whichever side has the ball comes from an authored phrase.
   * A new phrase is chosen by context at a musical boundary; each of its segments is drafted as the
   * football action it names, revalidated against the play now. When the play does not allow it
   * the phrase ends at that point (no penalty) and the note is drafted the classic way.
   */
  private playbookStep(side: TeamSide, actor: import("../football/entities/Player").Player, at: Vec2, earliest: number, last: PlannedAction | null, aggression: number, canShoot: boolean): "made" | "again" | "free" {
    const pb = this.playbook!
    const s = this.ctx.state
    const now = s.timeMs
    const lead = this.rhythm.difficulty.leadMs
    const unit = this.thumbUnit
    const floor = Math.max(now + lead, this.lastIdeal + unit, this.holdUntil + unit)
    let a = pb.active
    if (a && (a.def.side === "attack") !== (side === 0)) {
      this.endPhrase("posse")
      a = null
    }
    if (!a) {
      // 0.10: on normal/hard the CPU also shoots from distance when its lane is open: a long shot is
      // a critical phrase (the keeper's DEFESA answers it; a perfect one always stops it)
      const T = s.tactics
      const dist = shotDistance(1, at)
      const longShot = !!T.longShotM && dist <= T.longShotM && canShoot && !actor.isKeeper && shotPressure(s, 1, at) >= T.longShotRoom
      const pside: PhraseSide = side === 0 ? "attack" : dist <= PLAYBOOK.criticalDistance || longShot ? "critical" : "defense"
      if (side === 1 && longShot && dist > PLAYBOOK.criticalDistance) s.telemetry.longShots++
      const def = pb.select(this.phraseContext(side, actor, at, pside))
      if (!def) return "free"
      this.startPhrase(def, Math.max(floor, earliest), Math.max(now + lead * 0.6, this.lastIdeal + unit))
      a = pb.active!
    }
    let pk = pb.peek()!
    const seg = pk.seg
    const firstTime = !!seg.firstTime && last?.kind === "pass"
    const need = Math.max(floor, firstTime ? last!.arrivalMs : earliest)
    // 0.10: up to one step late the note keeps its beat (the phrase's rhythm is its identity) and
    // the athlete plays it the moment he is ready; only later than that the phrase moves
    if (need > pk.t + Math.max(PLAYBOOK.lateToleranceMs, a.stepMs * PLAYBOOK.lateToleranceSteps * (a.def.subdivision / 2))) {
      const shift = this.grid ? this.grid.snap(need, 1e9) - pk.t : need - pk.t
      // too late for this action: a safe point ends the phrase there, otherwise the phrase waits
      if (seg.safe && pk.index > 0 && shift > 2 * a.stepMs) {
        this.endPhrase("atraso")
        return "again"
      }
      pb.slide(shift)
      s.telemetry.playbook.slides++
      pk = pb.peek()!
    }
    const t = pk.t
    const until = pk.until
    const recv = seg.subs.find((x) => x.role === "recv")
    const control = BALANCE.director.controlTime
    const nextFirst = a.segments[pk.index + 1]?.firstTime
    let draft: ActionDraft | null
    let defense: ActionId | undefined
    if (side === 0) {
      const kind = ACT_ACTION[seg.act] as ActionKind
      const maxTravel = recv ? (pb.at(recv.step) - t) / 1000 + 0.1 : (until - t) / 1000 - (nextFirst ? 0 : control)
      draft = kind === "shot" && !canShoot ? null : draftKind(s, this.ctx.rng, 0, actor, at, kind, { maxTravel, runMs: until - t, aggression, firstTime, cross: !!nextFirst, shot: PLAYBOOK.shot })
    } else {
      defense = ACT_ACTION[seg.act]
      const gapS = (until - t) / 1000
      if (defense === "save") draft = canShoot ? draftKind(s, this.ctx.rng, 1, actor, at, "shot", { maxTravel: gapS, runMs: until - t, aggression, shot: PLAYBOOK.shot }) : null
      else {
        // the opponent plays on (no shot outside a critical phrase); MARCAÇÃO meets a pass when there is one
        draft = defense === "mark" ? draftKind(s, this.ctx.rng, 1, actor, at, "pass", { maxTravel: Math.min(BALANCE.pass.maxTravel, gapS + 0.3), runMs: until - t, aggression, shot: PLAYBOOK.shot }) : null
        draft ??= draftActions(s, this.ctx.rng, 1, actor, at, aggression, this.runCount, Math.min(BALANCE.pass.maxTravel, gapS + 0.3), false)[0] ?? null
      }
    }
    if (!draft) {
      this.endPhrase("lance")
      return "free"
    }
    return this.commitSegment(draft, side, t, defense) ? "made" : "free"
  }

  /** Loose ball between both teams: a DISPUTA note decides who wins it (no silent claim). */
  private maybeContest(): void {
    const s = this.ctx.state
    const b = s.ball
    if (s.phase !== "play" || b.ownerId >= 0 || this.chain().length) return
    if (b.state === "inGoal" || b.state === "out" || b.state === "dead" || b.z > 1.4 || b.speed > 7) return
    const f = b.flight
    if (f && s.timeMs < f.protectedUntil) return
    const u = closest(s.teamPlayers(0).filter((p) => !p.isKeeper && s.timeMs >= p.stunUntil), b.pos.x, b.pos.y, 1)[0]
    const c = closest(s.teamPlayers(1).filter((p) => !p.isKeeper && s.timeMs >= p.stunUntil), b.pos.x, b.pos.y, 1)[0]
    if (!u || !c) return
    const du = Math.hypot(u.pos.x - b.pos.x, u.pos.y - b.pos.y)
    const dc = Math.hypot(c.pos.x - b.pos.x, c.pos.y - b.pos.y)
    if (du > 15 || dc > 15 || Math.abs(du - dc) > 7) return
    const ideal = s.timeMs + this.rhythm.difficulty.leadMs
    b.vx *= 0.3
    b.vy *= 0.3
    b.flight = { kind: "deflection", intendedId: -2, protectedUntil: ideal + 600, fromSide: b.lastTouchSide }
    this.commit([{ kind: "duel", actor: u, receiver: c, target: { x: b.pos.x, y: b.pos.y }, lofted: false, firstTime: false, travel: 0, context: "dividida" }], 0, ideal, "dividida")
  }

  private commit(drafts: ActionDraft[], side: TeamSide, ideal: number, context: string, forced?: { deco: Decoration; defense?: ActionId }): PlannedAction[] {
    const s = this.ctx.state
    const now = s.timeMs
    const out: PlannedAction[] = []
    let t = ideal
    let prev: PlannedAction | null = null
    for (const d of drafts) {
      if (prev && prev.kind === "pass") t = d.firstTime ? prev.arrivalMs : Math.max(t, prev.arrivalMs + BALANCE.director.controlTime * 1000)
      else if (prev && (prev.kind === "carry" || prev.kind === "dribble")) t = Math.max(t, prev.arrivalMs)
      if (this.grid) t = this.grid.snap(t, d.firstTime ? MUSIC.snapFirstTimeMs : undefined)
      const arrival = d.kind === "pass" || d.kind === "carry" || d.kind === "dribble" ? t + d.travel * 1000 : t
      const plan: PlannedAction = {
        id: this.nextId++,
        move: d.move,
        side,
        kind: d.kind,
        actorId: d.actor.id,
        receiverId: d.receiver ? d.receiver.id : -1,
        target: { ...d.target },
        lofted: d.lofted,
        firstTime: d.firstTime,
        idealMs: t,
        createdMs: now,
        commandId: 0,
        defenderId: -1,
        context: d.context === "cross" || d.context === "penalty" || d.context === "clear-chance" || d.context === "through-ball" || d.context === "through-run" || KEEP_CONTEXT.has(d.context) ? d.context : context,
        arrivalMs: arrival,
        status: "planned",
      }
      const at = prev ? prev.target : { x: d.actor.pos.x, y: d.actor.pos.y }
      const scale = plan.context === "penalty" ? AGENCY.penalty.window : 1
      const deco = (action: ActionId, attack: boolean): Decoration | null => {
        if (forced) return forced.deco
        if (!this.phrases || !this.phrasesOn || !this.grid || plan.context === "penalty" || s.phase !== "play") return null
        const carrier = d.actor
        const second = !attack && closest(s.teamPlayers(0).filter((q) => !q.isKeeper), carrier.pos.x, carrier.pos.y, 2)
        return this.phrases.decorate({
          action,
          attack,
          t,
          freeUntil: arrival,
          earliestLeadIn: Math.max(now + this.rhythm.difficulty.leadMs * 0.6, this.lastIdeal + this.grid.unitMs, this.holdUntil + this.grid.unitMs, prev ? prev.idealMs + this.grid.unitMs : 0),
          firstTimeShot: d.kind === "shot" && d.firstTime,
          secondDefender: !!second && second.length > 1 && Math.hypot(second[1].pos.x - carrier.pos.x, second[1].pos.y - carrier.pos.y) < 9,
          opponentRun: d.kind === "carry" || d.kind === "dribble",
          arrivalMs: d.kind === "pass" && d.receiver ? arrival : undefined,
          nextFirstTime: drafts[drafts.indexOf(d) + 1]?.firstTime,
          setUpRoom: attack && this.hasBallAt(d.actor.id, prev) && !this.opponentNear(at, d.actor.side, 1.6),
          markerAhead: attack && !!this.opponentAhead(d.actor, 9),
        })
      }
      const decorated = (n: NewCommandLike, dc: Decoration | null) => {
        dc = this.balanceHold(n.action, plan, dc)
        dc = this.addPair(n.action, plan, dc, d, t, side === 0, n.actorId)
        if (dc?.delayMs) {
          // the set-up touch takes time: the action and its arrival move later together
          t += dc.delayMs
          n.idealMs = t
          plan.idealMs = t
          plan.arrivalMs += dc.delayMs
          dc.delayMs = 0
        }
        // two thumbs: the main note waits until it fits the notes already on the track (ThumbRules);
        // the whole phrase moves with it, and the action and its arrival move later together
        const lanes = [ACTION_LANE[n.action], ...(dc?.action2 ? [ACTION_LANE[dc.action2]] : [])]
        const occ = this.thumbNotes()
        const fit = earliestFit(t, lanes, dc?.kind === "hold" ? dc.holdMs : undefined, occ, this.thumbGaps, this.thumbUnit)
        if (fit !== null && fit > t) {
          const shift = fit - t
          t = fit
          n.idealMs = t
          plan.idealMs = t
          plan.arrivalMs += shift
          if (dc) for (const x of dc.subs) x.t += shift
        }
        const special = dc?.gold || (plan.context !== "penalty" && !plan.critical && (this.special?.markSpecial(dc?.kind ?? "tap") ?? false))
        if (special) n.special = true
        if (!dc) return this.rhythm.create(now, n)
        // phrase steps that would still crowd one thumb are left out (the phrase is shorter, never unplayable)
        if (dc.subs.length) {
          const accepted: ThumbNote[] = [...occ, { t, lanes, until: dc.kind === "hold" && dc.holdMs ? t + dc.holdMs : undefined }]
          const keep: SubNote[] = []
          for (const x of [...dc.subs].sort((a, b) => a.t - b.t)) {
            const xl = [ACTION_LANE[x.action]]
            const until = x.holdMs ? x.t + x.holdMs : undefined
            if (fits(x.t, xl, until, accepted, this.thumbGaps)) {
              keep.push(x)
              accepted.push({ t: x.t, lanes: xl, until })
            } else {
              s.telemetry.phrases.stepsCancelled++
              // a pair the play offered but the thumbs could not take (generation failure, measured)
              if (x.pair) s.telemetry.pairs[`falha:${dc.spec ?? "?"}`] = (s.telemetry.pairs[`falha:${dc.spec ?? "?"}`] ?? 0) + 1
            }
          }
          dc.subs = keep
          // a pair whose companion did not fit is a plain phrase again
          if (dc.spec && dc.spec !== "arrancada-finta" && PAIR_SPECS.includes(dc.spec) && !keep.some((x) => x.pair)) dc.spec = undefined
          const pk = pairKind(dc, t, lanes[0])
          if (pk) {
            s.telemetry.pairs[`${pk}:${dc.spec ?? "frase"}`] = (s.telemetry.pairs[`${pk}:${dc.spec ?? "frase"}`] ?? 0) + 1
            // columns of the pair (main + companion) and context (attack / defence)
            const comp = keep.find((x) => x.pair || (dc!.kind === "hold" && x.t > t && thumbOf(ACTION_LANE[x.action]) !== thumbOf(lanes[0])))
            if (comp) s.telemetry.pairs[`pistas:${lanes[0] + 1}+${ACTION_LANE[comp.action] + 1}`] = (s.telemetry.pairs[`pistas:${lanes[0] + 1}+${ACTION_LANE[comp.action] + 1}`] ?? 0) + 1
            s.telemetry.pairs[`contexto:${side === 0 ? "ataque" : "defesa"}`] = (s.telemetry.pairs[`contexto:${side === 0 ? "ataque" : "defesa"}`] ?? 0) + 1
          }
          if (dc.spec === "passe-preparado" && !keep.some((x) => x.role === "prep")) dc.spec = "passe"
          if (dc.spec === "chute-preparado" && !keep.length) dc.spec = undefined
          if (dc.spec === "arrancada-finta" && !keep.length) dc.spec = "arrancada"
        }
        const phraseId = dc.spec || dc.subs.length ? this.nextPhrase++ : undefined
        const before = dc.subs.filter((x) => x.t < t)
        const after = dc.subs.filter((x) => x.t > t)
        const size = dc.subs.length + 1
        const subIds: number[] = []
        const consequenceOf = (role: StepRole) => (role === "prep" ? "ajeita" : role === "recv" ? "domínio" : role === "close" ? "lead-in" : role === "tackle" ? "desarme" : role === "cover" ? "cobertura" : role === "follow" ? "toca e sai" : "toque")
        const PAIR_TAG: Partial<Record<StepRole, string>> = { tackle: "DESARME", cover: "COBERTURA", follow: "TOCA E SAI" }
        const sub = (x: SubNote, index: number) => {
          const recv = x.role === "recv" && d.receiver
          const tag = recv ? "DOMÍNIO" : x.role === "prep" ? "AJEITA" : x.pair ? (PAIR_TAG[x.role] ?? (x.role === "feint" ? "FINTA" : undefined)) : undefined
          return this.rhythm.create(now, { ...n, special: false, chance: false, action: x.action, idealMs: x.t, kind: x.kind, holdMs: x.holdMs, action2: undefined, role: "sub", step: x.role, phraseId, phraseIndex: index, phraseSize: size, consequence: consequenceOf(x.role), actorId: x.actorId ?? (recv ? d.receiver!.id : n.actorId), tag }).id
        }
        before.forEach((x, k) => subIds.push(sub(x, k)))
        const main = this.rhythm.create(now, { ...n, kind: dc.kind, holdMs: dc.holdMs, action2: dc.action2, tag: dc.tag, phraseId, phraseIndex: before.length, phraseSize: size, step: "exec" })
        after.forEach((x, k) => subIds.push(sub(x, before.length + 1 + k)))
        if (subIds.length) plan.subIds = subIds
        if (phraseId !== undefined) {
          const spec = dc.spec ?? (side === 0 ? "passe" : "recuperacao")
          plan.phraseId = phraseId
          const last = Math.max(t + (dc.holdMs ?? 0), ...dc.subs.map((x) => x.t + (x.holdMs ?? 0)))
          s.phrases.push({ id: phraseId, spec, planId: plan.id, stepIds: [...subIds, main.id], deadlineMs: last + PHRASES[spec].deadlinePadMs + this.rhythm.difficulty.maxMs, status: "active" })
          if (s.phrases.length > 40) s.phrases.splice(0, s.phrases.length - 40)
          s.telemetry.phrases.built[spec] = (s.telemetry.phrases.built[spec] ?? 0) + 1
        }
        if (dc.kind === "hold" && dc.holdMs) this.holdUntil = Math.max(this.holdUntil, t + dc.holdMs)
        // v0.5: a held PASSE / CHUTE / DRIBLE prepares at the head and acts at the tail: the ball
        // leaves (and reaches the next man) only after the hold
        if (dc.kind === "hold" && dc.holdMs && (n.action === "pass" || n.action === "shot" || n.action === "dribble")) {
          plan.holdMs = dc.holdMs
          plan.arrivalMs += dc.holdMs
        }
        return main
      }
      if (d.kind === "duel") {
        plan.defenderId = d.receiver!.id
        plan.receiverId = -1
        const fitD = earliestFit(t, [ACTION_LANE.duel], undefined, this.thumbNotes(), this.thumbGaps, this.thumbUnit)
        if (fitD !== null && fitD > t) {
          plan.arrivalMs += fitD - t
          t = fitD
          plan.idealMs = t
        }
        plan.defChance = looseChance(d.actor, d.receiver!, d.target)
        const c = this.rhythm.create(now, { action: "duel", context: "CONTESTED", idealMs: t, actorId: d.actor.id, targetId: d.receiver!.id, planId: plan.id, consequence: "bola dividida", chance: plan.defChance })
        plan.commandId = c.id
      } else if (side === 0) {
        const action = d.kind as ActionId
        // v0.6.1: the Perfect Shot bar is a special moment (CHANCE CLARA, a chance made by a broken defence)
        if (d.kind === "shot" && plan.context !== "penalty") plan.bar = plan.context === "clear-chance" || AGENCY.shot.barBands.includes(shotOpportunity(s, 0, d.firstTime ? d.target : at).band)
        const ctxKind = s.phase === "play" ? "ATTACK" : "SET_PIECE"
        const c = decorated({ action, context: ctxKind, idealMs: t, actorId: d.actor.id, targetId: d.receiver?.id ?? -1, planId: plan.id, consequence: d.kind === "pass" ? `passe p/ ${d.receiver?.name ?? "?"}` : d.kind, windowScale: scale }, deco(action, true))
        plan.commandId = c.id
      } else if (plan.context === "through-ball" || plan.context === "through-run") {
        // the shape is already broken: the through ball itself cannot be defended any more
        plan.defenderId = -1
      } else {
        const def = chooseDefense(s, d, at, this.recentDefense)
        // an authored defensive phrase decides the answer; the athlete is the one who can give it
        if (forced?.defense) Object.assign(def, this.defenderFor(forced.defense, d, at))
        // a chance created by a broken defense always ends in the goalkeeper's critical save
        if (d.kind === "shot" && plan.context === "clear-chance") Object.assign(def, { defender: s.teams[0].keeper, action: "save", consequence: "defesa do goleiro", critical: true })
        // Reverse Highway, NORMAL/HARD: every opponent shot from inside the box is a DEFESA note,
        // even without earlier errors: good defending still has to win the decisive moment
        else if (d.kind === "shot" && this.ctx.reverse && this.rhythm.difficulty.id !== "easy" && isClearChance(1, at))
          // v0.6.1: the DEFESA note stays for every shot in the box; the critical moment only for a CHANCE CLARA
          Object.assign(def, { defender: s.teams[0].keeper, action: "save", consequence: "defesa do goleiro", critical: AGENCY.shot.criticalBands.includes(shotOpportunity(s, 1, d.firstTime ? d.target : at).band) })
        plan.defenderId = def.defender.id
        plan.defAction = def.action
        plan.critical = def.critical || plan.context === "penalty"
        this.recentDefense.push(def.action)
        if (this.recentDefense.length > 4) this.recentDefense.shift()
        const dc = plan.critical && !forced ? null : deco(def.action, false)
        // DOBRA always asks for the tackle (DISPUTA) with PRESSÃO as the second finger
        if (dc?.kind === "chord" && def.action === "press") {
          def.action = "duel"
          plan.defAction = "duel"
        }
        // 0.11 P2: decided now, while the player can see it (DOBRA: two defenders on the carrier)
        plan.defChance = !plan.critical && def.action !== "save" && (dc?.tag === "DOBRA" || (!plan.move && defenseChance(def.action, d.kind, def.defender, at, d.kind === "pass" ? d.target : undefined, t - now)))
        const c = decorated({ action: def.action, context: plan.critical ? "CRITICAL_SAVE" : "DEFENSE", idealMs: t, actorId: def.defender.id, targetId: d.actor.id, planId: plan.id, consequence: def.consequence, windowScale: scale, chance: plan.defChance }, dc)
        plan.commandId = c.id
        if (plan.critical) this.ctx.bus.emit("DANGER", { level: "critical", byId: d.actor.id })
      }
      s.plans.push(plan)
      out.push(plan)
      // Perfect Shot: the bar's time is kept free of notes (they come after it, on the grid)
      if (d.kind === "shot" && this.barFor(plan)) this.holdUntil = Math.max(this.holdUntil, plan.idealMs + this.barReserveMs())
      if (d.kind === "carry" || d.kind === "dribble") this.runCount++
      else this.runCount = 0
      prev = plan
    }
    return out
  }

  // ---------------------------------------------------------------- execution
  private tryExecuteWaiting(): void {
    const s = this.ctx.state
    const now = s.timeMs
    for (const w of [...this.waiting]) {
      const p = w.plan
      if (p.status !== "waiting") {
        this.waiting.splice(this.waiting.indexOf(w), 1)
        continue
      }
      if (p.kind === "duel") {
        this.waiting.splice(this.waiting.indexOf(w), 1)
        this.resolveDuel(p, w.tier)
        continue
      }
      const actor = s.player(p.actorId)!
      const has = s.ball.ownerId === actor.id
      const b = s.ball
      // v0.5 expanded holds: PASSE / CHUTE / DRIBLE held: nothing happens before the tail (never at both ends)
      if (p.holdMs && this.rhythm.queue.get(p.commandId)?.holding) continue
      const firstTimeReach = p.firstTime && b.ownerId < 0 && Math.hypot(b.pos.x - actor.pos.x, b.pos.y - actor.pos.y) < 1.9 && b.z < 2.7
      const incoming = b.flight && b.flight.intendedId === actor.id && now < b.flight.protectedUntil
      // Perfect Shot: the strike waits for the bar (the shooter sets himself; a first-time ball is
      // taken under control and struck when the bar ends)
      const aiming = s.shotBar?.planId === p.id
      if (aiming && (has || firstTimeReach)) {
        if (firstTimeReach && !has) givePossession(this.ctx, actor)
        actor.cap = Math.min(actor.cap, actor.maxSpeed * SHOT.aimSpeed)
        continue
      }
      if (has || firstTimeReach) {
        if (has && now < actor.controlReadyAt) continue
        this.waiting.splice(this.waiting.indexOf(w), 1)
        this.execute(p, w.tier, firstTimeReach && !has, w.precision, w)
        continue
      }
      if (incoming) w.deadline = Math.max(w.deadline, b.flight!.protectedUntil + 100)
      // 0.10: the ball is still coming to him (a pass in the air, or a team-mate about to pass to
      // him): a right note waits for it instead of dying silently (hit without effect)
      if (w.tier && this.feeding(actor.id, p)) w.deadline = Math.max(w.deadline, Math.min(now + 150, (w.feedCap ??= w.deadline + BALANCE.director.feedWaitMs)))
      // a correct press keeps waiting while its athlete is still getting to a loose ball close by
      // (never a silent "nothing happened" for a right press when the ball is about to be his)
      if (b.ownerId < 0 && w.tier && Math.hypot(b.pos.x - actor.pos.x, b.pos.y - actor.pos.y) < 6 && now < (w.extendCap ??= w.deadline + 900)) w.deadline = Math.max(w.deadline, now + 120)
      if (now > w.deadline) {
        this.waiting.splice(this.waiting.indexOf(w), 1)
        p.status = "cancelled"
        if (p.move) s.telemetry.audit.push({ kind: "cpu-move-" + p.kind, side: 1, atMs: now, quality: 0, threshold: 0, result: "cancelado:prazo" })
        this.invalidate("jogada desfeita")
      }
    }
    this.prune()
  }

  /** Is the ball on its way to this athlete (flight to him, or a pending pass of ours to him)? */
  private feeding(actorId: number, self: PlannedAction): boolean {
    const b = this.ctx.state.ball
    if (b.flight && b.flight.intendedId === actorId && b.flight.kind === "pass") return true
    if (b.ownerId < 0) return false
    return this.plans.some((q) => q !== self && q.kind === "pass" && q.receiverId === actorId && q.actorId === b.ownerId && (q.status === "waiting" || q.status === "planned"))
  }

  /** Neutral, immediate cancel of the plans that needed this pass to arrive. */
  private dropReceiverPlans(pass: PlannedAction): void {
    const doomed = new Set<number>([pass.receiverId])
    for (const p of this.chain()) {
      if (p === pass || p.side !== pass.side || !doomed.has(p.actorId)) continue
      if (p.status === "waiting" && this.waiting.some((w) => w.plan === p && w.tier)) continue
      p.status = "cancelled"
      if (p.move) this.ctx.state.telemetry.audit.push({ kind: "cpu-move-" + p.kind, side: 1, atMs: this.ctx.state.timeMs, quality: 0, threshold: 0, result: "cancelado:passe perdido" })
      if (p.kind === "pass") doomed.add(p.receiverId)
      // v0.5: notes already on the track stay (rhythm only); hidden ones leave neutrally
      for (const id of [p.commandId, ...(p.subIds ?? [])]) if (id > 0 && !this.retire(id, "passe perdido")) this.ctx.state.telemetry.neutralEarly++
    }
    this.flushVoided()
    const dropped = this.waiting.length !== this.waiting.filter((w) => w.plan.status !== "cancelled").length || this.plans.some((p) => p.status === "cancelled")
    this.waiting = this.waiting.filter((w) => w.plan.status !== "cancelled")
    this.prune()
    if (dropped) this.endPhrase("passe perdido")
  }

  /** Is a correct note waiting on a plan right now (judged, not executed yet)? */
  hasJudgedWaiting(): boolean {
    return this.waiting.some((w) => w.tier !== null && w.tier !== "bad" && w.tier !== "awful")
  }

  private resolveDuel(plan: PlannedAction, tier: Tier | null): void {
    const s = this.ctx.state
    const now = s.timeMs
    plan.status = "done"
    const u = s.player(plan.actorId)!
    const c = s.player(plan.defenderId)!
    const t = tier ?? "awful"
    // v0.5 (no roll): a marked dividida (our man close enough) is won by a perfect note; a lesser
    // note wins it when our man really is as close to the ball as theirs. Without the mark only a
    // perfect note from the closer man wins it.
    const b0 = s.ball.pos
    const du = Math.hypot(u.pos.x - b0.x, u.pos.y - b0.y)
    const dc = Math.hypot(c.pos.x - b0.x, c.pos.y - b0.y)
    const marked = plan.defChance !== false
    const userWins = marked
      ? t === "perfect" || (t === "great" && du <= dc + 0.6) || (t === "good" && du + 0.8 <= dc)
      : (t === "perfect" && du <= dc + 0.3) || (t === "great" && du + 0.8 <= dc)
    const winner = userWins ? u : c
    const loser = userWins ? c : u
    winner.setAnim("duel", now, 300)
    loser.setAnim(t === "perfect" || t === "awful" ? "fall" : "duel", now, 420)
    loser.stunUntil = now + 380
    const b = s.ball
    b.flight = null
    const dx = winner.pos.x - b.pos.x
    const dy = winner.pos.y - b.pos.y
    const dist = Math.hypot(dx, dy)
    if (dist > 1.6) {
      // the winner is a few metres away: the ball is poked and rolls to him (never a jump)
      releaseBall(this.ctx)
      const sp = Math.min(16, Math.max(8, dist / 0.35))
      b.vx = (dx / dist) * sp
      b.vy = (dy / dist) * sp
      b.vz = 0
      b.state = "loose"
      b.flight = { kind: "pass", intendedId: winner.id, protectedUntil: now + (dist / sp) * 1000 + 300, fromSide: winner.side }
    } else {
      // close by: the winner gathers it (the ball travels to his feet at the gather speed, no jump)
      b.vx = 0
      b.vy = 0
      givePossession(this.ctx, winner)
    }
    s.stats[0].tackles++
    if (userWins) s.stats[0].tacklesWon++
    this.ctx.bus.emit("DEFENSIVE_ACTION", { action: "duel", playerId: u.id, targetId: c.id, result: userWins ? "won" : "lost" })
  }

  private execute(plan: PlannedAction, tier: Tier | null, header: boolean, precision?: ShotPrecision, w?: Waiting): void {
    const s = this.ctx.state
    const cons = this.ctx.difficulty.consequences
    plan.status = "done"
    if (plan.id === this.restartPlanId) {
      this.restartPlanId = -1
      this.events.taken()
    }
    if (plan.phraseSpecial && this.special) {
      const kind = plan.phraseSpecial
      plan.phraseSpecial = undefined
      if (this.special.fromPhrase(kind, tier ?? undefined)) return
    }
    const user = plan.side === 0
   const turnover = user && ((tier === "awful" && cons.turnoverOnFail) || s.errorStreak >= cons.offensiveTurnoverStreak)
    const penetrate = !user && s.errorStreak >= cons.defensiveChanceStreak
    // v0.6: the CPU's move reaching its finish through a broken defence is the clear chance itself
    if (!user && plan.move && plan.kind === "shot" && penetrate) {
      s.telemetry.chances.push({ side: 1, atMs: s.timeMs, streak: s.errorStreak })
      this.ctx.bus.emit("DANGER", { level: "clear-chance", byId: plan.actorId })
    }
    let result: ActionResult
    if (user && this.counterLeft > 0) this.counterLeft--
    if (user && this.burstLeft > 0) this.burstLeft--
    // PRESSÃO TOTAL: every opponent action meets an organised press (at least the special's tier)
    if (!user && s.timeMs < s.special.pressUntil) {
      const order: Tier[] = ["perfect", "great", "good", "bad", "awful"]
      const pt = s.special.pressTier as Tier
      if (!tier || order.indexOf(pt) < order.indexOf(tier)) tier = pt
      if (!plan.defAction) plan.defAction = "press"
      // the special is its own signal: the organised press may win the ball
      plan.defChance = true
    }
    if (plan.kind === "pass") {
      const pressing = !user && s.timeMs < s.special.pressUntil
      const lane = user ? passLaneGap(s, 0, s.ball.pos, plan.target) : 99
      const outcome = user ? decideUserPass(this.ctx, tier ?? "awful", turnover, this.prepOf(plan), lane) : decideCpuPass(this.ctx, plan.defAction, plan.commandId > 0 || pressing ? tier : null, pressing ? Math.min(this.defenseGap(plan), 3) : this.defenseGap(plan), plan.defChance !== false)
      result = executePass(this.ctx, plan, outcome)
      if (outcome === "complete" || outcome === "poor") this.possPasses++
      // 0.10: the pass will not reach its man (short, out or cut): his next notes fade now,
      // before anyone can hit them for nothing (neutral cancel, not a hit without effect)
      if (outcome === "weak" || outcome === "out" || outcome === "intercept") this.dropReceiverPlans(plan)
      if (!user && outcome === "intercept") addMomentum(this.ctx, BALANCE.momentum.turnoverWon)
      // v0.5: the cause of a user pass that went wrong (only what really decided it)
      if (user && outcome === "intercept") this.say(lane < AGENCY.pass.errorCut ? "INTERCEPTADO — LINHA MARCADA" : "INTERCEPTADO", "bad")
      else if (user && outcome === "weak") this.say("PASSE CURTO — DIVIDIDA", "bad")
      else if (user && plan.holdMs && w?.held?.result === "complete" && outcome === "complete") this.say("PASSE LONGO", "good")
      if (!user) this.ctx.bus.emit("DEFENSIVE_ACTION", { action: plan.defAction ?? "mark", playerId: plan.defenderId, targetId: plan.actorId, result: outcome })
    } else if (plan.kind === "carry") {
      const pressing = !user && s.timeMs < s.special.pressUntil
      result = user ? executeUserCarry(this.ctx, plan, tier ?? "awful", turnover) : executeCpuCarry(this.ctx, plan, plan.commandId > 0 || pressing ? tier : null, penetrate)
    } else if (plan.kind === "dribble") {
      const pressing = !user && s.timeMs < s.special.pressUntil
      result = user ? executeUserDribble(this.ctx, plan, tier ?? "awful", turnover) : executeCpuDribble(this.ctx, plan, plan.commandId > 0 || pressing ? tier : null, penetrate)
    } else {
      const from = { x: s.ball.pos.x, y: s.ball.pos.y }
      let outcome: ShotOutcome
      const chance: { chance: number; decision?: ShotDecision } = { chance: -1 }
      // the finish of a special cross: a cleaner contact (with the Perfect Shot the bar was wider
      // instead: the bonus is given once, never twice); a held CHUTE: a powerful strike
      let extra = w?.power ? AGENCY.shot.powerBonus : 0
      if (user && plan.id === s.special.finishPlanId) {
        if (precision === undefined) extra += AGENCY.shot.specialFinish
        s.special.finishPlanId = -1
      }
      if (!user) this.lastCpuShotMove = !!plan.move
      if (plan.context === "penalty") outcome = this.penaltyOutcome(user, tier)
      else if (user) outcome = decideUserShot(this.ctx, from, tier ?? "awful", plan.commandId, this.prepOf(plan), precision ?? (plan.bar === false ? AGENCY.shot.plainPrecision : undefined), chance, w?.opp, extra)
      else {
        outcome = decideCpuShot(this.ctx, from, plan.defAction, plan.commandId > 0 ? tier : null, s.errorStreak >= cons.defensiveGoalStreak, plan.commandId, plan.move ? s.movePressure : 0)
        s.movePressure = 0
      }
      // DEFESA MONSTRA ready: a shot going in may still be kept out
      if (!user && this.special) outcome = this.special.saveOutcome(outcome, from)
      // v0.5: the real cause, told once the ball has resolved
      this.pendingCause = { side: plan.side, outcome, text: this.shotCauseText(plan, outcome, tier, chance.decision?.cause ?? null) }
      this.lastShotMs = s.timeMs
      s.telemetry.shotLog.push({ side: plan.side, tier: tier ?? "none", form: +formScore(formWindow(s, plan.commandId)).toFixed(2), context: plan.context === "penalty" ? "penalty" : plan.critical ? "critical" : plan.defAction ?? "open", outcome, precision, chance: chance.chance >= 0 ? +chance.chance.toFixed(3) : undefined })
      this.lastShotBySide[plan.side] = s.timeMs
      result = executeShot(this.ctx, plan, outcome, header || (plan.firstTime && s.ball.z > 1.2))
      this.lastLive = { side: plan.side, at: s.timeMs, live: LIVE_SHOT.has(result.detail), rebound: plan.context === "rebound" }
      const origin = this.finishOrigin(plan, from, header || (plan.firstTime && s.ball.z > 1.2))
      s.telemetry.finishes[plan.side][origin] = (s.telemetry.finishes[plan.side][origin] ?? 0) + 1
      if (plan.critical) {
        s.telemetry.criticalSaves.push(`${tier ?? "none"}:${outcome}`)
        this.ctx.bus.emit("CRITICAL_SAVE", { stage: "resolved", result: outcome })
      }
      if (!user && isClearChance(1, from)) s.telemetry.chances.push({ side: 1, atMs: s.timeMs, streak: s.errorStreak })
    }
    if (!user && plan.commandId <= 0 && result.nominal) addMomentum(this.ctx, BALANCE.momentum.uncontestedCpuAction)
    if (result.foul) {
      const fouled = s.player(result.foul.onId)!
      this.invalidate("falta")
      this.ctx.bus.emit("FOUL_COMMITTED", { by: result.foul.byId, on: result.foul.onId, at: result.foul.at, penalty: result.foul.penalty })
      this.events.startFoul(fouled.side, result.foul.at, result.foul.penalty)
      return
    }
    if (plan.move) s.telemetry.audit.push({ kind: "cpu-move-" + plan.kind, side: 1, atMs: s.timeMs, quality: +s.movePressure.toFixed(2), threshold: 0, result: result.detail })
    if (!result.nominal) this.invalidate(result.detail)
    else if (!user && plan.move && (plan.kind === "carry" || plan.kind === "dribble") && HELD_UP.has(result.detail)) this.holdUpMove()
  }

  /**
   * v0.6.1 rebound: the side that just shot has the ball back inside the box within a few seconds of
   * a shot that stayed alive (parried, off the post, blocked). Read from what happened, never a roll;
   * only one follow-up per shot (a rebound of a rebound is no new rule).
   */
  private reboundFor(side: TeamSide, actor: { isKeeper: boolean }, at: Vec2, chain: PlannedAction[]): boolean {
    const L = this.lastLive
    const now = this.ctx.state.timeMs
    return this.ctx.state.phase === "play" && L.live && !L.rebound && L.side === side && now - L.at < AGENCY.rebound.withinMs && now - L.at > AGENCY.rebound.afterMs && !actor.isKeeper && shotDistance(side, at) <= AGENCY.rebound.maxM && shotAngle(side, at) > 0.2 && !chain.some((p) => p.kind === "shot")
  }

  /** v0.6.1: how a finish was built (measured per side: variety of finishes). */
  private finishOrigin(plan: PlannedAction, from: Vec2, header: boolean): string {
    const s = this.ctx.state
    if (plan.context === "penalty") return "pênalti"
    if (plan.context === "free-kick") return "falta"
    if (plan.context === "rebound") return "rebote"
    if (plan.context === "cross") return header ? "cruzamento de cabeça" : "cruzamento"
    if (plan.context === "cutback") return "último passe"
    if (plan.context === "long-shot" || shotDistance(plan.side, from) > 20) return "chute de fora"
    if (s.transition.side === plan.side && s.timeMs < s.transition.until) return "contra-ataque"
    return this.possPasses >= 2 ? "construção por passes" : "jogada individual"
  }

  /** v0.6.1: the CPU's move is under way or over (its forwards attack the box while it lasts). */
  private setMove(on: boolean): void {
    this.cpuMoveOn = on
    this.ctx.state.boxRun = on ? 1 : null
  }

  /**
   * v0.6.1: a right defence held up a run of the CPU's move (contained, slowed, pushed back). The
   * finish planned from the end of that run no longer makes sense from where the carrier was
   * stopped: the rest of the chain leaves (notes already on the track stay, judged for rhythm only)
   * and the move starts again from the real position. After `maxHeld` hold-ups the defence has
   * ended the move: the CPU goes back to building (its clock starts again). Nothing is forced.
   */
  private holdUpMove(): void {
    const s = this.ctx.state
    this.moveHeld++
    s.telemetry.movesHeld++
    this.say("ATAQUE CONTIDO", "good")
    this.invalidate("contido")
    if (this.moveHeld >= AGENCY.cpuAttack.maxHeld) {
      s.telemetry.movesStopped++
      this.setMove(false)
      this.cpuSince = s.timeMs
      this.moveHeld = 0
    }
  }

  /** v0.6.1: the CPU team's tactical identity (teamFootball.config). */
  private get teamPlan(): TeamFootball {
    return (this.teamPlanCache ??= teamFootball(this.ctx.state.teams[1].data))
  }
  private teamPlanCache: TeamFootball | null = null

  /** v0.6: build-up time (ms) the CPU needs before its attacking move (difficulty, score and clock). */
  private cpuAttackMs(): number {
    const s = this.ctx.state
    const A = AGENCY.cpuAttack
    const late = s.timeMs >= s.durationMs * A.lateFrom
    const diff = s.score[1] - s.score[0]
    const tf = this.teamPlan
    let n = A.buildMs[this.rhythm.difficulty.id] * tf.build
    if (diff < 0) n *= A.behind * (late ? A.behindLate : 1)
    else if (diff > 0 && late) n *= tf.aheadLate
    return n
  }

  /** Cause text of a shot (null = show only the result: no cause proven). */
  private shotCauseText(plan: PlannedAction, outcome: ShotOutcome, tier: Tier | null, cause: ShotCause): string | null {
    if (plan.side === 0) {
      if (outcome === "goal") return null
      if (plan.context === "penalty") return outcome === "wide" ? "FORA — MIRA IMPRECISA" : outcome === "parry" ? "DEFENDIDO — FALTOU CANTO" : "DEFENDIDO — COBRANÇA FRACA"
      return cause && SHOT_WORD[outcome] ? `${SHOT_WORD[outcome]} — ${cause}` : null
    }
    // opponent shot: what the user's defending did
    if (outcome !== "goal") return tier && tier !== "bad" && tier !== "awful" ? (outcome === "block" ? "CHUTE BLOQUEADO" : outcome === "rebound" ? "DEFESA — REBOTE" : "GRANDE DEFESA") : null
    if (plan.commandId <= 0 || !tier) return null
    if (tier === "bad" || tier === "awful") {
      const q = this.rhythm.queue.get(plan.commandId)
      // only a real press tells the timing; no press or the wrong column is said as it was
      if (q?.judgement === "fail") return "GOL — SEM DEFESA"
      if (q?.judgement === "wrong") return "GOL — BOTÃO ERRADO"
      const d = q?.deltaMs
      return d === undefined ? "GOL — DEFESA FALHOU" : d > 0 ? "GOL — DEFESA ATRASADA" : "GOL — DEFESA ADIANTADA"
    }
    return "GOL — CHANCE CLARA"
  }

  /** v0.5 penalties (no roll): a perfect kick scores; the level sets how clean the rest must be. */
  private penaltyOutcome(user: boolean, tier: Tier | null): ShotOutcome {
    const t = tier ?? "awful"
    const id = this.rhythm.difficulty.id
    const P = AGENCY.penalty
    if (user) {
      if (t === "perfect") return "goal"
      const sc = AGENCY.shot.tierScore[t]
      // ÓTIMO is in the corner only on Fácil; elsewhere the keeper reaches it (pushed away)
      return sc >= P.need[id] ? "goal" : sc >= 0.8 ? "parry" : sc >= 0.3 ? "catch" : "wide"
    }
    if (t === "perfect") return "catch"
    if (t === "great") return "parry"
    if (t === "good" && P.goodSaves[id]) return "parry"
    return "goal"
  }

  /** Debug helper: summary of the chain. */
  describe(): string[] {
    return this.chain().map((p) => `${p.side === 0 ? "U" : "C"} ${p.kind}${p.defAction ? "/" + p.defAction : ""} #${p.actorId}${p.receiverId >= 0 ? ">" + p.receiverId : ""} @${Math.round(p.idealMs - this.ctx.state.timeMs)}ms ${p.status}${p.critical ? " CRIT" : ""}`)
  }
}
