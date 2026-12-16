import { TACTICS, type CpuTactics } from "../config/tactics.config"
import { createTeamLines, type TeamLines } from "../football/tactics/LineCoordinator"
import { createJobs, type TeamJobs } from "../football/ai/Choreography"
import { BALANCE } from "../config/balance.config"
import { FIELD, HALF_L, HALF_W } from "../config/field.config"
import { Ball } from "../football/entities/Ball"
import { Player } from "../football/entities/Player"
import { Team } from "../football/entities/Team"
import { Formation } from "../football/tactics/Formation"
import type { ContextKind, Judgement } from "../types/commands"
import type { TeamData, TeamSide } from "../types/football"
import type { MatchPhase, PlannedAction, SetPiece, TeamStats } from "../types/match"
import type { PhraseRecord } from "../rhythm/phrases/PhraseCatalog"
import type { ShotBarState } from "./ShotBar"

const emptyStats = (): TeamStats => ({ shots: 0, onTarget: 0, passes: 0, passesCompleted: 0, tackles: 0, tacklesWon: 0, possessionMs: 0, fouls: 0, corners: 0 })

/**
 * Single source of truth for the match. Systems mutate it; presentation only reads it.
 * Player ids: 0-10 belong to side 0 (human), 11-21 to side 1 (opponent).
 */
export class MatchState {
  readonly teams: [Team, Team]
  readonly players: Player[] = []
  readonly ball: Ball
  readonly formations: [Formation, Formation]
  score: [number, number] = [0, 0]
  phase: MatchPhase = "kickoff"
  phaseSince = 0
  /** Simulation time (ms), always advancing while not paused. */
  timeMs = 0
  /** Active play time (ms); stops during set-piece preparation and celebrations. */
  clockMs = 0
  possession: TeamSide | null = null
  carrierId = -1
  momentum: number = BALANCE.momentum.start
  setPiece: SetPiece | null = null
  readonly stats: [TeamStats, TeamStats] = [emptyStats(), emptyStats()]
  readonly plans: PlannedAction[] = []
  /**
   * Arcade Rush specials in progress (SpecialSystem): the turbo carrier, the coordinated press and
   * the goalkeeper's big save, read by the AI and the director.
   */
  readonly special = {
    turboId: -1,
    turboUntil: 0,
    pressUntil: 0,
    pressTier: "good" as "perfect" | "great" | "good",
    saveUntil: 0,
    saveTier: "good" as "perfect" | "great" | "good",
    /** Plan of the finish set up by a special cross, and its extra goal chance. */
    finishPlanId: -1,
    finishBoost: 0,
    /** The band plays fuller until then (music signature of a special). */
    musicUntil: 0,
  }
  /** Transition after a change of possession: the side that just won the ball attacks the space for a few seconds. */
  transition: { side: TeamSide | null; until: number } = { side: null, until: 0 }
  /** 0.10: the opponent's tactics for this difficulty (set by the session; easy = the 0.9 behaviour). */
  tactics: CpuTactics = TACTICS.easy
  /** Rhythmic phrases in progress and recently finished (PhraseCatalog). */
  readonly phrases: PhraseRecord[] = []
  /** v0.6: cause of the next change of possession (set by the action that wins the ball). */
  recoveryCause: string | null = null
  /** v0.6: pressure the user put on the CPU's current attacking move (taken from its finish quality). */
  movePressure = 0
  /** v0.6.1: the side whose attacking move is under way (its forwards attack the box), or null. */
  boxRun: TeamSide | null = null
  /** v0.6: the current possession already reached the last third (counted as an attack). */
  attackMarked = false
  lastFoulMs = -1e9
  lastPenaltyMs = -1e9
  lastScorerId = -1
  finished = false
  /** Play context driving which actions the four columns mean. */
  context: ContextKind = "SET_PIECE"
  contextSince = 0
  /** Last main judgements with their note ids (FormSystem). */
  readonly form: { id: number; j: Judgement }[] = []
  /** Consecutive valid errors (kept across possession changes). */
  errorStreak = 0
  /** Defensive organization 0..100 (100 = compact, recomposed). */
  integrity: number = BALANCE.integrity.start
  /** Immediate danger 0..100 near the user's goal (independent of momentum). */
  threat = 0
  /** Intensity phase used for pacing. */
  intensity: "buildUp" | "counter" | "pressure" | "chance" | "contested" = "buildUp"
  /** Speed factor of user defenders while the defensive shape is broken. */
  defenseSpeedFactor = 1
  /** Pace / variety telemetry. */
  readonly telemetry = {
    noteGaps: [] as number[],
    /** Individual notes (a chord counts as two) and input groups, with their match times. */
    notes: [] as number[],
    groups: [] as number[],
    kinds: {} as Record<string, number>,
    holds: { complete: 0, broken: 0, system: 0 },
    /** Phrases built per spec, steps cancelled by revalidation (silent), phrases that ended with every step played. */
    phrases: { built: {} as Record<string, number>, stepsCancelled: 0, completed: 0, prepHits: 0, prepMisses: 0 },
    /** 0.10: notes the director faded before anyone could hit them (pass that will not arrive). Neutral, not judged. */
    neutralEarly: 0,
    /** v0.5 Rhythm Commitment: notes already on the track whose play was gone, kept and judged for rhythm only. */
    voided: 0,
    /** v0.6.2: keeper releases forced by his time on the ball (AGENCY.keeperHold). */
    keeperReleases: 0,
    /** v0.5: notes that left the track before being judged while the ball was in play (should stay 0). */
    committedDropped: 0,
    /** v0.5: cause messages shown (text → count). */
    causes: {} as Record<string, number>,
    /** 0.10: CPU long shots taken from beyond the critical distance (tactics). */
    longShots: 0,
    /** Rhythm Playbook: phrases started (ids in order), how they ended, slides and notes outside phrases. */
    playbook: { fidelity: { runs: 0, intact: 0, slid: 0, dropped: 0, cut: 0 }, started: [] as { id: string; family: string; atMs: number; beats: number; variant: string }[], ended: {} as Record<string, number>, slides: 0, fallbackNotes: 0, phraseNotes: 0, goldNotes: 0, specials: 0 },
    actions: {} as Record<string, number>,
    possessions: [] as { side: TeamSide; ms: number }[],
    chances: [] as { side: TeamSide; atMs: number; streak: number }[],
    /** Every shot: side, judgement tier, build-up form (0..1), context and outcome. */
    /** How each goal went in: flight kind and decided shot outcome ("shot:goal" is the normal case). */
    goalSources: [] as string[],
    shotLog: [] as { side: number; tier: string; form: number; context: string; outcome: string; precision?: string; chance?: number }[],
    /** 0.14 Perfect Shot: bars opened, how each ended (precision tier or "cancelado") and confirm offsets (ms). */
    shotBars: { opened: 0, results: {} as Record<string, number>, offsets: [] as number[] },
    criticalSaves: [] as string[],
    turnovers: 0,
    lineBreaks: [] as { side: TeamSide; atMs: number; lines: number }[],
    threatAt: [] as number[],
    /**
     * v0.6: every audited resolution (specials, saves, rebounds, recoveries): what was decided, the
     * quality the rules read, the limit it had to reach and the result.
     */
    audit: [] as { kind: string; side: TeamSide; atMs: number; quality: number; threshold: number; result: string }[],
    /** v0.6: every infraction checked: id, who on whom, beneficiary side, cause, spot, whether it was a penalty, what was given. */
    fouls: [] as { id: number; atMs: number; by: number; on: number; side: TeamSide; cause: string; x: number; y: number; penalty: boolean; result: string }[],
    /** v0.6: attacking moves the CPU started from its own build-up. */
    cpuMoves: 0,
    /** v0.6: how each side won the ball back (cause → count), per side. */
    recoveries: [{}, {}] as [Record<string, number>, Record<string, number>],
    /** v0.6: possession changes and attacks (an attack = a possession that reached the final third). */
    attacks: [0, 0] as [number, number],
    /** v0.6: holds generated / completed per lane (0..3), and simultaneous inputs (combos) by kind. */
    /** v0.6: main notes eligible for a hold per lane, holds made and kept to the tail, holds by action:generator. */
    holdLanes: { eligible: [0, 0, 0, 0], made: [0, 0, 0, 0], done: [0, 0, 0, 0], by: {} as Record<string, number> },
    combos: {} as Record<string, number>,
    /**
     * v0.6.1: how each side's finishes were built (origin → count, per side), CPU moves held up by a
     * right defence and moves the defence ended, final balls chosen over a marked shot.
     */
    finishes: [{}, {}] as [Record<string, number>, Record<string, number>],
    movesHeld: 0,
    movesStopped: 0,
    finalBalls: [0, 0] as [number, number],
    /**
     * v0.6.1 rhythmic pairs (two columns, one per thumb): built per kind:spec ("hold-tap:marca-desarme"),
     * the companion notes hit / missed / cancelled with no penalty, and pairs offered by the play.
     */
    pairs: {} as Record<string, number>,
    pairNotes: { hit: 0, miss: 0, dropped: 0 },
  }

  /** 0.12: who holds each collective job (presser, chaser, cover), per team, with commitment. */
  readonly jobs: [TeamJobs, TeamJobs] = [createJobs(), createJobs()]

  /** Tactical Groove: elastic lines (null in the classic simulation). */
  readonly lines: [TeamLines, TeamLines] | null
  /** Sector of the ball for the team in possession. */
  sector: { side: TeamSide; index: number } = { side: 0, index: 0 }

  constructor(home: TeamData, away: TeamData, readonly durationMs: number, readonly seed: number, readonly groove = true, lineFormation?: string) {
    this.teams = [new Team(0, home), new Team(1, away)]
    this.lines = groove ? [createTeamLines(lineFormation ?? home.lineFormation ?? "4-4-2"), createTeamLines(lineFormation ?? away.lineFormation ?? "4-4-2")] : null
    this.formations = [
      new Formation(home.formation, home.players.map((p) => p.role), this.lines?.[0].formation),
      new Formation(away.formation, away.players.map((p) => p.role), this.lines?.[1].formation),
    ]
    for (const side of [0, 1] as TeamSide[]) {
      const data = this.teams[side].data
      data.players.slice(0, 11).forEach((pd, slot) => {
        const pos = this.formations[side].kickoffPosition(slot, side, pd.role, side === 0)
        const pl = new Player(side * 11 + slot, side, slot, pd, pos)
        this.players.push(pl)
        this.teams[side].players.push(pl)
      })
    }
    this.ball = new Ball({ x: HALF_L, y: HALF_W })
  }

  player(id: number): Player | undefined {
    return id >= 0 ? this.players[id] : undefined
  }

  get carrier(): Player | undefined {
    return this.player(this.carrierId)
  }

  teamPlayers(side: TeamSide): Player[] {
    return this.teams[side].players
  }

  /** 0.14 Perfect Shot: the open precision bar (null when none). */
  shotBar: ShotBarState | null = null

  /** COPA knockout: length of the extra time a level match gets (0 = none, the default). */
  extraTimeMs = 0
  /** Extra time in progress (golden goal: the first goal ends the match). */
  goldenGoal = false
  /** The golden goal was scored. */
  goldenGoalScored = false

  /** Visual match minute 0..90 mapped from active play time (90..120 in extra time). */
  get minute(): number {
    if (this.goldenGoal && this.clockMs > this.durationMs) return Math.min(120, 90 + ((this.clockMs - this.durationMs) / this.extraTimeMs) * 30)
    return Math.min(90, (this.clockMs / this.durationMs) * 90)
  }

  get timeUp(): boolean {
    return this.clockMs >= this.durationMs + (this.goldenGoal ? this.extraTimeMs : 0)
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && x <= FIELD.length && y >= 0 && y <= FIELD.width
  }
}
