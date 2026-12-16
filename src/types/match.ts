import type { ActionId } from "./commands"
import type { TeamSide, Vec2 } from "./football"

export type MatchPhase = "kickoff" | "play" | "setPiece" | "goal" | "penalty" | "finished"

export type SetPieceKind = "kickoff" | "throwIn" | "corner" | "goalKick" | "freeKick" | "penalty"

export interface SetPiece {
  kind: SetPieceKind
  side: TeamSide
  spot: Vec2
  cause: string
  takerId: number
  /** Match ms when the preparation started and when the restart may happen. */
  startMs: number
  readyMs: number
  stage: "preparing" | "ready" | "taken"
}

/** Ball actions: pass, carry (condução), shot, dribble (drible / skill move), duel (loose-ball dispute). */
export type ActionKind = "pass" | "carry" | "shot" | "dribble" | "duel"

export interface PlannedAction {
  id: number
  /** Rhythm Playbook: the gold note of a special phrase executes this move when the meter is full. */
  phraseSpecial?: import("../config/special.config").SpecialKind
  /** Rhythm Playbook run this action belongs to. */
  phraseRun?: number
  side: TeamSide
  kind: ActionKind
  actorId: number
  receiverId: number
  target: Vec2
  lofted: boolean
  firstTime: boolean
  idealMs: number
  createdMs: number
  /** Rhythm command attached (user action, or user defensive action against an opponent action). */
  commandId: number
  defenderId: number
  /** Defensive action asked from the user against an opponent action. */
  defAction?: ActionId
  /** Opponent shot that triggers the goalkeeper's critical save. */
  critical?: boolean
  /** v0.6.1: user shot with the Perfect Shot bar (special moment); false = a conventional strike. */
  bar?: boolean
  /**
   * 0.11 P2: the user's defensive note had a chance to win the ball when it was shown (frozen
   * then, drawn on the note). A correct note always does what it says; only with this chance can
   * DISPUTA, CARRINHO, PRESSÃO and MARCAÇÃO take the ball.
   */
  defChance?: boolean
  /**
   * v0.6: a step of the CPU's own attacking move. The user's right notes do not take the ball here
   * (only a second defender, DOBRA, can); they press the move, and the finish comes under that pressure.
   */
  move?: boolean
  context: string
  /** Predicted arrival (ms) of the ball at the receiver, for chaining. */
  arrivalMs: number
  status: "planned" | "waiting" | "done" | "cancelled"
  /** Phrase notes attached to this plan (burst touches, second feint, lead-in). */
  subIds?: number[]
  /** Phrase this plan's note belongs to (state.phrases). */
  phraseId?: number
  /** Shot speed multiplier (special power shot). */
  power?: number
  /** v0.5 expanded holds: PASSE / CHUTE / DRIBLE held from the note; the action happens at the tail. */
  holdMs?: number
}

export interface TeamStats {
  shots: number
  onTarget: number
  passes: number
  passesCompleted: number
  tackles: number
  tacklesWon: number
  possessionMs: number
  fouls: number
  corners: number
}

export interface RhythmStats {
  perfect: number
  great: number
  good: number
  miss: number
  wrong: number
  fail: number
  maxCombo: number
  maxPerfectStreak: number
  ghost: number
}
