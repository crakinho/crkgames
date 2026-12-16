import { BEAT_MS } from "../config/music.config"
import { FIELD, HALF_W } from "../config/field.config"
import { SPECIAL, type SpecialKind, type SpecialTier } from "../config/special.config"
import { clamp, pointSegment } from "../core/math/Geometry"
import { beaten, popLoose, steal } from "../football/actions/DefenseActions"
import { executePass } from "../football/actions/PassAction"
import { executeShot, shotDistance } from "../football/actions/ShotAction"
import { AGENCY } from "../config/agency.config"
import { decideFinish, executionOf, shotOpportunity } from "./ShotOpportunity"
import { playUnit } from "./PlayVariation"
import { loftedTime } from "../football/ai/PassTargetSelector"
import { closest } from "../football/ai/TeamAI"
import { loftedVelocity } from "../football/physics/BallPhysics"
import { attackGoalX, progress, shotAngle } from "../football/tactics/FieldZones"
import type { RhythmEngine } from "../rhythm/RhythmEngine"
import type { Judgement, RhythmCommand } from "../types/commands"
import type { ShotOutcome } from "../types/events"
import type { Player } from "../football/entities/Player"
import type { PlannedAction } from "../types/match"
import type { MatchContext } from "./MatchContext"
import type { MatchDirector } from "./MatchDirector"
import { releaseBall } from "./PossessionSystem"

/** Special moves that take the place of a phrase note's own action (the others add to it). */
export const specialReplaces = (kind: SpecialKind): boolean => kind === "power-shot" || kind === "cross" || kind === "vision-pass"

interface Pending {
  kind: SpecialKind
  tier: SpecialTier
  execAt: number
  /** Side that had the ball (or 1 for a save) when the button was pressed. */
  attack: boolean
  /** A pass to a teammate was on its way: the move waits for him to have the ball, until then. */
  deadline: number
}

/**
 * Special meter ("Groove") and the six specials of the first delivery. Perfects, combos, completed
 * holds and special notes charge the meter; when it is full the special button shows which move the
 * play allows (it depends on where the ball is, who has it and the space). The press is judged against
 * the beat and the move starts on the next eighth note. Energy is spent only when the move really
 * starts; if the play changed in between (ball lost, set piece) nothing is spent.
 */
export class SpecialSystem {
  energy = 0
  cooldownUntil = 0
  private pending: Pending | null = null
  private notesToSpecial = 0
  private lastKind: SpecialKind | null = null
  private wasReady = false
  private unsub: (() => void)[] = []

  constructor(private readonly ctx: MatchContext, private readonly rhythm: RhythmEngine, private readonly director: MatchDirector) {
    const [lo, hi] = SPECIAL.specialNoteEvery[rhythm.difficulty.id] ?? [10, 13]
    this.notesToSpecial = ctx.rng.int(lo, hi)
    const bus = ctx.bus
    this.unsub.push(
      bus.on("COMBO_UPDATED", ({ combo }) => {
        if (combo > 0 && combo % 10 === 0) this.add(SPECIAL.comboMilestone)
      }),
      bus.on("HOLD_ENDED", ({ result }) => {
        if (result === "complete") this.add(SPECIAL.holdComplete)
      }),
    )
  }

  dispose(): void {
    this.unsub.forEach((u) => u())
  }

  get ready(): boolean {
    return this.energy >= SPECIAL.max
  }

  /** 0..1 for the meter. */
  get fill(): number {
    return this.energy / SPECIAL.max
  }

  get busy(): boolean {
    return this.pending !== null
  }

  private add(n: number): void {
    this.energy = Math.min(SPECIAL.max, this.energy + n)
  }

  /** Called by the director for every main user note it creates: one in every N becomes a special note. */
  markSpecial(kind: RhythmCommand["kind"]): boolean {
    if (kind === "chord" || kind === "hold") return false
    if (--this.notesToSpecial > 0) return false
    const [lo, hi] = SPECIAL.specialNoteEvery[this.rhythm.difficulty.id] ?? [10, 13]
    this.notesToSpecial = this.ctx.rng.int(lo, hi)
    return true
  }

  /** Charge from a judged note; misses during a CORRIDA SUPER lose the ball (the risk of the move). */
  onJudged(c: RhythmCommand): void {
    const j = c.judgement
    if (!j) return
    this.add((c.special ? SPECIAL.specialNote[j] : 0) + SPECIAL.charge[j])
    const s = this.ctx.state
    const ok = j === "perfect" || j === "great" || j === "good"
    if (!ok && s.timeMs < s.special.turboUntil && s.ball.ownerId === s.special.turboId) this.loseTurbo()
  }

  /** The move the play allows right now (null: nothing sensible, the button stays off). */
  candidate(): SpecialKind | null {
    const s = this.ctx.state
    if (s.phase !== "play") return null
    const b = s.ball
    // a shot coming at our goal, or a clear chance being prepared: the goalkeeper's moment
    const shotIn = b.flight?.kind === "shot" && b.flight.fromSide === 1 && s.timeMs < b.flight.protectedUntil
    if (shotIn || (this.director.critical && s.possession === 1)) return "monster-save"
    // a pass of ours on its way: the move is read for the teammate who will receive it
    const carrier = s.carrier ?? this.incoming()
    if (!carrier) return null
    if (carrier.side === 1) {
      if (Math.abs(carrier.pos.x - attackGoalX(1)) < SPECIAL.monsterSave.dangerDist && Math.abs(carrier.pos.y - HALF_W) < 20) return "monster-save"
      return "total-press"
    }
    if (carrier.isKeeper) return this.visionReceiver(carrier) ? "vision-pass" : null
    const p = carrier.pos
    const pr = progress(0, p.x)
    const d = shotDistance(0, p)
    const PS = SPECIAL.powerShot
    const ok: SpecialKind[] = []
    if (pr >= SPECIAL.cross.minProgress && Math.abs(p.y - HALF_W) >= SPECIAL.cross.wingFrom && this.crossReceiver(carrier)) ok.push("cross")
    if (d >= PS.minDist && d <= PS.maxDist && shotAngle(0, p) >= PS.minAngle) ok.push("power-shot")
    if (this.visionReceiver(carrier)) ok.push("vision-pass")
    ok.push("super-run")
    // 0.11: the team's own move when the play allows it; otherwise the one the play asks for. The
    // run is always possible, so a team of the run only prefers it to the deep pass (it still crosses
    // from the wing and shoots in range)
    const own = s.teams[0].data.rhythm?.special
    if (own === "super-run") return ok.find((k) => k !== "vision-pass")!
    return own && ok.includes(own) ? own : ok[0]
  }

  /** Our teammate a pass is travelling to (the ball is not his yet). */
  private incoming(): Player | null {
    const s = this.ctx.state
    const f = s.ball.flight
    if (s.ball.ownerId >= 0 || !f || f.kind !== "pass" || f.fromSide !== 0 || f.intendedId < 0 || s.timeMs > f.protectedUntil) return null
    const p = s.player(f.intendedId)
    return p && p.side === 0 ? p : null
  }

  /**
   * Button pressed at match time t. Returns null when accepted, or why it was refused (no energy
   * is spent on a refused press).
   */
  activate(t: number): string | null {
    const reject = (reason: string) => {
      this.ctx.bus.emit("SPECIAL_REJECTED", { reason })
      return reason
    }
    if (this.pending) return reject("em andamento")
    if (!this.ready) return reject("sem energia")
    if (t < this.cooldownUntil) return reject("recarga")
    const kind = this.candidate()
    if (!kind) return reject("sem jogada")
    // the press against the nearest beat; the move starts on the next eighth note
    const beat = BEAT_MS
    const k = Math.round(t / beat)
    const off = Math.abs(t - k * beat)
    const d = this.rhythm.difficulty
    const tier: SpecialTier = off <= d.perfectMs * SPECIAL.beatWindowScale ? "perfect" : off <= d.greatMs * SPECIAL.beatWindowScale ? "great" : "good"
    const eighth = beat / 2
    const execAt = Math.ceil((t + 30) / eighth) * eighth
    this.pending = { kind, tier, execAt, attack: kind !== "total-press" && kind !== "monster-save", deadline: t + 1600 }
    return null
  }

  update(): void {
    const s = this.ctx.state
    const now = s.timeMs
    const ready = this.ready && now >= this.cooldownUntil
    const cand = ready ? this.candidate() : null
    if (ready !== this.wasReady || cand !== this.lastKind) {
      this.wasReady = ready
      this.lastKind = cand
      this.ctx.bus.emit("SPECIAL_READY", { kind: cand })
    }
    if (s.special.turboId >= 0 && now >= s.special.turboUntil) {
      this.ctx.bus.emit("SPECIAL_ENDED", { kind: "super-run", result: s.ball.ownerId === s.special.turboId ? "kept" : "lost" })
      s.special.turboId = -1
    }
    const p = this.pending
    if (!p || now < p.execAt) return
    // 0.10: a note already hit right is waiting to happen: it goes first, the special right after
    if (this.director.hasJudgedWaiting() && now < p.deadline) {
      p.execAt += BEAT_MS / 4
      return
    }
    // our pass is still travelling: wait for the receiver (on the next eighth notes), not forever
    if (p.attack && s.ball.ownerId < 0 && this.incoming() && now < p.deadline) {
      p.execAt += BEAT_MS / 2
      return
    }
    this.pending = null
    const again = this.candidate()
    // the play changed between the press and the beat: the press is void, nothing is spent
    const sameSide = again !== null && (again === "total-press" || again === "monster-save") === !p.attack
    if (!sameSide) {
      this.ctx.bus.emit("SPECIAL_REJECTED", { reason: "lance mudou" })
      return
    }
    const kind = again === p.kind ? p.kind : again!
    if (!this.execute(kind, p.tier)) {
      this.ctx.bus.emit("SPECIAL_REJECTED", { reason: "sem jogada" })
      return
    }
    this.energy = 0
    this.cooldownUntil = now + SPECIAL.cooldownMs
    s.special.musicUntil = now + BEAT_MS * 8
    this.ctx.bus.emit("SPECIAL_ACTIVATED", { kind, tier: p.tier, atMs: now })
  }

  /**
   * Rhythm Playbook: the gold note of a special phrase was hit with the meter full, so the phrase's
   * own move happens on that note (no button). Shots, crosses and vision passes replace the note's
   * action; the turbo, the press and the big save add to it. False: not ready, or no play for it
   * (the note then keeps its normal action and the meter is not spent).
   */
  fromPhrase(kind: SpecialKind, j: Judgement | SpecialTier | "bad" | "awful" | undefined): boolean {
    const s = this.ctx.state
    const tier: SpecialTier | null = j === "perfect" ? "perfect" : j === "great" ? "great" : j === "good" ? "good" : null
    if (!tier || !this.ready || this.pending || s.timeMs < this.cooldownUntil) return false
    const ok = kind === "super-run" ? this.superRun(tier, true) : this.execute(kind, tier)
    if (!ok) return false
    this.energy = 0
    this.cooldownUntil = s.timeMs + SPECIAL.cooldownMs
    s.special.musicUntil = s.timeMs + BEAT_MS * 8
    s.telemetry.playbook.specials++
    this.ctx.bus.emit("SPECIAL_ACTIVATED", { kind, tier, atMs: s.timeMs })
    return true
  }

  // ------------------------------------------------------------------ moves
  private execute(kind: SpecialKind, tier: SpecialTier): boolean {
    switch (kind) {
      case "power-shot":
        return this.powerShot(tier)
      case "cross":
        return this.cross(tier)
      case "super-run":
        return this.superRun(tier)
      case "vision-pass":
        return this.visionPass(tier)
      case "total-press":
        return this.totalPress(tier)
      case "monster-save":
        return this.monsterSave(tier)
    }
  }

  private plan(actor: Player, kind: PlannedAction["kind"], target: { x: number; y: number }, receiverId = -1): PlannedAction {
    const now = this.ctx.state.timeMs
    return { id: -1, side: actor.side, kind, actorId: actor.id, receiverId, target: { ...target }, lofted: false, firstTime: false, idealMs: now, createdMs: now, commandId: -1, defenderId: -1, context: "special", arrivalMs: now, status: "done" }
  }

  /** CHUTE POTENTE: short wind-up, a fast ball; the keeper can still save or parry it. */
  private powerShot(tier: SpecialTier): boolean {
    const s = this.ctx.state
    const c = s.carrier
    if (!c || c.side !== 0) return false
    const from = { x: s.ball.pos.x, y: s.ball.pos.y }
    // v0.6: judged like any finish (opportunity × execution, with the power bonus), never a roll
    const opp = shotOpportunity(s, 0, from)
    const exec = executionOf(tier, undefined, undefined, true)
    const decision = decideFinish(opp, exec, AGENCY.shot.keeper[this.ctx.difficulty.id])
    const outcome: ShotOutcome = decision.outcome
    s.telemetry.audit.push({ kind: "power-shot", side: 0, atMs: s.timeMs, quality: +opp.quality.toFixed(3), threshold: +decision.need.toFixed(3), result: outcome })
    this.director.invalidate("especial")
    const plan = { ...this.plan(c, "shot", from), power: SPECIAL.powerShot.speed }
    executeShot(this.ctx, plan, outcome, false)
    s.telemetry.shotLog.push({ side: 0, tier, form: 1, context: "special", outcome })
    return true
  }

  private crossReceiver(carrier: Player): Player | null {
    const s = this.ctx.state
    const gx = attackGoalX(0)
    const mates = s.teamPlayers(0).filter((m) => m.id !== carrier.id && !m.isKeeper && Math.abs(m.pos.x - gx) < 22 && Math.abs(m.pos.y - HALF_W) < 14)
    if (!mates.length) return null
    // the one with most room around him
    let best: Player | null = null
    let bs = -1e9
    for (const m of mates) {
      const opp = closest(s.teamPlayers(1).filter((o) => !o.isKeeper), m.pos.x, m.pos.y, 1)[0]
      const room = opp ? Math.hypot(opp.pos.x - m.pos.x, opp.pos.y - m.pos.y) : 10
      const score = room - Math.abs(m.pos.x - (gx - 9)) * 0.3
      if (score > bs) {
        bs = score
        best = m
      }
    }
    return best
  }

  /** CRUZAMENTO NA MEDIDA: a lofted ball onto a teammate's run in the box; his first-time finish is the next note. */
  private cross(tier: SpecialTier): boolean {
    const s = this.ctx.state
    const c = s.carrier
    if (!c || c.side !== 0) return false
    const rcv = this.crossReceiver(c)
    if (!rcv) return false
    const b = s.ball
    const now = s.timeMs
    const gx = attackGoalX(0)
    const off = SPECIAL.cross.offset[tier]
    // a less precise cross lands off the run by `off` metres (direction read from the play)
    const a = playUnit(s, 31) * Math.PI * 2
    // meet the ball between the penalty spot and the six-yard box, on his side of the goal
    const land = { x: clamp(rcv.pos.x + 2.5, gx - 12, gx - 6) + Math.cos(a) * off, y: clamp(rcv.pos.y, HALF_W - 7, HALF_W + 7) + Math.sin(a) * off }
    const from = { x: b.pos.x, y: b.pos.y }
    const d = Math.max(4, Math.hypot(land.x - from.x, land.y - from.y))
    // the cross hangs long enough for the finishing note to travel up the track
    const travel = Math.max(loftedTime(d), (this.rhythm.difficulty.leadMs + 80) / 1000)
    this.director.invalidate("especial")
    releaseBall(this.ctx)
    const v = loftedVelocity(d, travel)
    b.vx = ((land.x - from.x) / d) * v.h
    b.vy = ((land.y - from.y) / d) * v.h
    b.vz = v.vz
    b.state = "airPass"
    b.lastTouchId = c.id
    b.lastTouchSide = 0
    const arrival = now + travel * 1000
    b.flight = { kind: "pass", intendedId: rcv.id, protectedUntil: arrival + 600, fromSide: 0 }
    rcv.ai = "receive"
    rcv.target.x = land.x
    rcv.target.y = land.y
    rcv.arriveBy = arrival - 80
    rcv.cap = rcv.maxSpeed
    c.facing = Math.atan2(land.y - from.y, land.x - from.x)
    c.setAnim("pass", now, 280)
    s.stats[0].passes++
    this.ctx.bus.emit("PASS_STARTED", { from: c.id, to: rcv.id, lofted: true, quality: "complete" })
    const plan = this.director.planFinish(rcv, land, arrival)
    if (plan) {
      s.special.finishPlanId = plan.id
      s.special.finishBoost = SPECIAL.cross.finishBoost[tier]
    }
    return true
  }

  /** CORRIDA SUPER: a burst of speed through the lines; a missed note while it lasts loses the ball. */
  private superRun(tier: SpecialTier, keepPlans = false): boolean {
    const s = this.ctx.state
    const c = s.carrier
    if (!c || c.side !== 0 || c.isKeeper) return false
    const now = s.timeMs
    s.special.turboId = c.id
    s.special.turboUntil = now + SPECIAL.superRun.ms[tier]
    if (tier !== "good") {
      for (const o of s.teamPlayers(1)) {
        if (o.isKeeper) continue
        const ahead = o.pos.x - c.pos.x
        if (ahead > -1 && ahead < SPECIAL.superRun.beatRadius && Math.abs(o.pos.y - c.pos.y) < 3) beaten(this.ctx, o, "duel")
      }
    }
    // the plans ahead were made for a slower run (an authored phrase keeps its notes: its run is the turbo)
    if (!keepPlans) this.director.invalidate("especial")
    return true
  }

  private loseTurbo(): void {
    const s = this.ctx.state
    const c = s.player(s.special.turboId)
    s.special.turboUntil = 0
    if (!c || s.ball.ownerId !== c.id) return
    const o = closest(s.teamPlayers(1).filter((p) => !p.isKeeper && s.timeMs >= p.stunUntil), c.pos.x, c.pos.y, 1)[0]
    if (o && Math.hypot(o.pos.x - c.pos.x, o.pos.y - c.pos.y) < 9) {
      steal(this.ctx, o, c, "tackle", "SUPER CORRIDA perdida")
      this.ctx.bus.emit("SPECIAL_ENDED", { kind: "super-run", result: "lost" })
    }
  }

  private visionReceiver(carrier: Player): Player | null {
    const s = this.ctx.state
    const V = SPECIAL.visionPass
    const opps = s.teamPlayers(1).filter((o) => !o.isKeeper)
    let best: Player | null = null
    let bs = -1e9
    for (const m of s.teamPlayers(0)) {
      if (m.id === carrier.id || m.isKeeper) continue
      const ahead = m.pos.x - carrier.pos.x
      const dist = Math.hypot(m.pos.x - carrier.pos.x, m.pos.y - carrier.pos.y)
      if (ahead < V.minAhead || dist > V.maxDist || m.pos.x > FIELD.length - 3) continue
      // a line between them: at least two opponents between the carrier and the receiver
      const between = opps.filter((o) => o.pos.x > carrier.pos.x + 1 && o.pos.x < m.pos.x - 1).length
      if (between < 2) continue
      const lane = opps.filter((o) => {
        const ps = pointSegment(o.pos, carrier.pos, m.pos)
        return ps.t > 0.1 && ps.t < 0.9 && ps.d < 1.2
      }).length
      const nearest = closest(opps, m.pos.x, m.pos.y, 1)[0]
      const room = nearest ? Math.hypot(nearest.pos.x - m.pos.x, nearest.pos.y - m.pos.y) : 10
      const score = ahead * 0.6 + room * 1.5 + between - lane * 6
      if (lane <= 1 && score > bs) {
        bs = score
        best = m
      }
    }
    return best
  }

  /** PASSE VISIONÁRIO: a vertical ball through a line into the run of a teammate. */
  private visionPass(tier: SpecialTier): boolean {
    const s = this.ctx.state
    const c = s.carrier
    if (!c || c.side !== 0) return false
    const rcv = this.visionReceiver(c)
    if (!rcv) return false
    const target = { x: clamp(rcv.pos.x + 5, 3, FIELD.length - 4), y: clamp(rcv.pos.y + (HALF_W - rcv.pos.y) * 0.1, 3, FIELD.width - 3) }
    this.director.invalidate("especial")
    const plan = this.plan(c, "pass", target, rcv.id)
    executePass(this.ctx, plan, tier === "good" ? "poor" : "complete")
    return true
  }

  /** PRESSÃO TOTAL: the lines step up together; the closest defenders jump on the carrier and his passes. */
  private totalPress(tier: SpecialTier): boolean {
    const s = this.ctx.state
    const c = s.carrier
    if (!c || c.side !== 1) return false
    const now = s.timeMs
    s.special.pressUntil = now + SPECIAL.totalPress.ms[tier]
    s.special.pressTier = tier
    const near = closest(s.teamPlayers(0).filter((p) => !p.isKeeper && now >= p.stunUntil), c.pos.x, c.pos.y, 1)[0]
    // a defensive note already hit right goes first (it plays with the press boost); no steal over it
    if (!near || this.director.hasJudgedWaiting()) return true
    const T = SPECIAL.totalPress
    const gap = Math.hypot(near.pos.x - c.pos.x, near.pos.y - c.pos.y)
    // v0.6 (no roll): reach of the tier against the gap; from behind the carrier and against a
    // carrier with a teammate close to him it takes more; just short of it the ball is knocked loose
    const ownGoal = attackGoalX(0) === FIELD.length ? 0 : FIELD.length
    const goalSide = Math.abs(near.pos.x - ownGoal) <= Math.abs(c.pos.x - ownGoal) + 0.3
    const support = s.teamPlayers(1).some((m) => m.id !== c.id && !m.isKeeper && Math.hypot(m.pos.x - c.pos.x, m.pos.y - c.pos.y) < T.supportM)
    const need = gap + (goalSide ? 0 : T.behindCost) + (support ? T.supportCost : 0)
    const reach = T.reach[tier]
    const result = reach >= need ? "steal" : reach >= need - T.contestM ? "dividida" : "none"
    s.telemetry.audit.push({ kind: "total-press", side: 0, atMs: now, quality: +reach.toFixed(2), threshold: +need.toFixed(2), result })
    if (result === "steal") {
      this.director.invalidate("especial")
      steal(this.ctx, near, c, "tackle", "PRESSÃO TOTAL")
    } else if (result === "dividida") {
      this.director.invalidate("especial")
      popLoose(this.ctx, c, 0.8)
    }
    return true
  }

  /** DEFESA MONSTRA: the keeper is ready for the next shot; one going in may still be kept out (parry or corner). */
  private monsterSave(tier: SpecialTier): boolean {
    const s = this.ctx.state
    const now = s.timeMs
    s.special.saveUntil = now + SPECIAL.monsterSave.ms
    s.special.saveTier = tier
    const f = s.ball.flight
    if (f?.kind === "shot" && f.fromSide === 1 && f.shotOutcome === "goal") this.keepOut(f)
    return true
  }

  /**
   * A shot against us decided as a goal, with the big save ready (used by the director too). v0.6
   * (no roll): kept out when the quality of the chance stays under the save tier's limit; caught
   * when the ball is clean and in reach for a perfect or great save, parried otherwise.
   * `from`: where the shot was struck (the ball's own origin when it is already flying).
   */
  keepOut(f: { shotOutcome?: ShotOutcome; contactId?: number; from?: { x: number; y: number } }, from?: { x: number; y: number }): boolean {
    const s = this.ctx.state
    if (s.timeMs > s.special.saveUntil) return false
    s.special.saveUntil = 0
    const M = SPECIAL.monsterSave
    const tier = s.special.saveTier
    const b = s.ball
    const origin = from ?? f.from ?? { x: b.pos.x, y: b.pos.y }
    const opp = shotOpportunity(s, 1, origin)
    const limit = M.keepBelow[tier]
    const kept = opp.quality < limit
    let result: ShotOutcome = "goal"
    if (kept) {
      // trajectory: struck hard, or crossing the line out of the keeper's reach, it can only be pushed away
      const gk = s.teams[0].keeper
      const gx = attackGoalX(1)
      const speed = Math.hypot(b.vx, b.vy)
      const yCross = Math.abs(b.vx) > 0.5 ? b.pos.y + b.vy * ((gx - b.pos.x) / b.vx) : HALF_W
      const outOfReach = Math.abs(yCross - gk.pos.y) > M.reachM
      const clean = tier !== "good" && opp.quality < M.catchBelow
      result = clean && speed < M.hardBall && !outOfReach ? "catch" : "parry"
      f.shotOutcome = result
      this.ctx.bus.emit("SPECIAL_ENDED", { kind: "monster-save", result: "saved" })
    }
    s.telemetry.audit.push({ kind: "monster-save", side: 0, atMs: s.timeMs, quality: +opp.quality.toFixed(3), threshold: limit, result })
    return kept
  }

  /** Keep out an opponent shot outcome being decided now (director). */
  saveOutcome(o: ShotOutcome, from?: { x: number; y: number }): ShotOutcome {
    if (o !== "goal") return o
    const box = { shotOutcome: o as ShotOutcome }
    return this.keepOut(box, from) ? box.shotOutcome! : o
  }
}

