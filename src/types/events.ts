import type { ContextKind, Judgement, Lane, RhythmCommand } from "./commands"
import type { TeamSide, Vec2 } from "./football"
import type { SetPieceKind } from "./match"
import type { ShotPrecision } from "../config/shot.config"

export type ShotOutcome = "goal" | "catch" | "parry" | "rebound" | "block" | "post" | "wide"

/** Domain events. Rendering, audio and HUD only react to these and read snapshots. */
/** How one phrase run went (0.10 mastery). */
export interface PhraseResult {
  run: number
  id: string
  name: string
  variant: string
  difficulty: string
  /** Notes judged (faded notes never count). */
  notes: number
  hits: number
  perfect: number
  misses: number
  /** Weighted accuracy 0..100 of this run. */
  accuracy: number
  /** The phrase was played to its end (not cut by the play) with every note hit. */
  completed: boolean
  /** Ended by the play (possession, set piece...): not an attempt for mastery. */
  cut: boolean
}

export interface GameEvents {
  /** Arcade Rush specials (SpecialSystem). */
  SPECIAL_READY: { kind: import("../config/special.config").SpecialKind | null }
  SPECIAL_ACTIVATED: { kind: import("../config/special.config").SpecialKind; tier: import("../config/special.config").SpecialTier; atMs: number }
  SPECIAL_REJECTED: { reason: string }
  PHRASE_STARTED: {
    run: number; id: string; name: string; family: string; category: string; side: string; atMs: number; beats: number; signature: string; variant: string
    /** 0.12: main actions of the run's chart in order (one per football action, chords with both), for the play preview. */
    steps?: { action: import("./commands").ActionId; action2?: import("./commands").ActionId; kind: string }[]
  }
  PHRASE_ENDED: { run: number; id: string; reason: string; ok: boolean; variant: string; intact: boolean; segments: number; done: number }
  /** 0.10: notes published for a phrase run (mastery tracking). */
  PHRASE_NOTES: { run: number; ids: number[] }
  /** 0.10: every note of a phrase run was judged or faded: how it went. */
  PHRASE_RESULT: PhraseResult
  /** Training: one loop of the phrase is over. */
  TRAINING_LOOP: import("../training/TrainingSession").LoopResult
  /** UI: a phrase was played clean (gold seal); mastered = it just became DOMINADA. */
  PHRASE_SEAL: { run: number; name: string; mastered: boolean }
  SPECIAL_ENDED: { kind: import("../config/special.config").SpecialKind; result: string }
  COMMAND_CREATED: { command: RhythmCommand }
  COMMAND_EVALUATED: { command: RhythmCommand; judgement: Judgement; deltaMs: number; pressed?: Lane }
  COMMAND_CANCELLED: { command: RhythmCommand; reason: string }
  /** Raw press, emitted immediately (before chord detection) for instant feedback. */
  INPUT_PRESSED: { lane: Lane }
  /** Column released (hold tails, button feedback). */
  INPUT_RELEASED: { lane: Lane }
  /** A hold ended: kept to the tail, released early, or ended by the system without penalty. */
  HOLD_ENDED: { command: RhythmCommand; result: import("./commands").HoldResult; kept: number }
  GHOST_PRESS: { lane: Lane; spam: boolean }
  CONTEXT_CHANGED: { from: ContextKind; to: ContextKind; label: string }
  ERROR_STREAK: { streak: number; offensive: boolean }
  DANGER: { level: "clear-chance" | "critical"; byId: number }
  CRITICAL_SAVE: { stage: "start" | "resolved"; result?: string }
  DEFENSIVE_ACTION: { action: string; playerId: number; targetId: number; result: string }
  COMBO_UPDATED: { combo: number; perfectStreak: number; milestone: boolean }
  MOMENTUM_CHANGED: { value: number; delta: number }
  POSSESSION_CHANGED: { side: TeamSide | null; playerId: number | null }
  LINE_BROKEN: { side: TeamSide; lines: string[]; receiverId: number }
  SECTOR_CHANGED: { side: TeamSide; from: number; to: number }
  PASS_STARTED: { from: number; to: number; lofted: boolean; quality: string }
  PASS_COMPLETED: { from: number; to: number }
  DRIBBLE_STARTED: { playerId: number; quality: string; skill?: boolean }
  TACKLE_ATTEMPT: { playerId: number; targetId: number; result: string }
  SHOT_EXECUTED: { playerId: number; side: TeamSide; outcome: ShotOutcome; from: Vec2 }
  SHOT_RESOLVED: { side: TeamSide; outcome: ShotOutcome }
  /** 0.14 Perfect Shot: the precision bar opened over the CHUTE receiver. */
  SHOT_BAR_OPENED: { planId: number; centerMs: number; halfMs: number; closeAt: number; tags: string[]; band?: string; reason?: string | null }
  /** v0.5: one short message about the real cause of a result (or JOGADA INTERROMPIDA). */
  PLAY_FEEDBACK: { text: string; tone: "good" | "bad" | "info" }
  /** v0.5: a note already on the track lost its play; it stays and is judged for rhythm only. */
  COMMAND_VOIDED: { command: RhythmCommand; reason: string }
  /** 0.14 Perfect Shot: confirm judged (or none given, or the play was undone: "cancelado"). */
  SHOT_BAR_RESOLVED: { planId: number; tier: ShotPrecision | "cancelado"; offsetMs: number | null }
  BALL_OUT: { kind: SetPieceKind; side: TeamSide; at: Vec2 }
  BALL_TOUCH: { playerId: number; kind: "pass" | "shot" | "control" | "header" }
  FOUL_COMMITTED: { by: number; on: number; at: Vec2; penalty: boolean }
  SET_PIECE_STARTED: { kind: SetPieceKind; side: TeamSide; spot: Vec2; cause: string }
  SET_PIECE_TAKEN: { kind: SetPieceKind; side: TeamSide }
  GOAL_SCORED: { side: TeamSide; scorerId: number; score: [number, number] }
  KICKOFF: { side: TeamSide }
  MATCH_PAUSED: { paused: boolean }
  MATCH_FINISHED: { score: [number, number] }
  /** COPA knockout: regular time ended level, extra time with golden goal begins. */
  EXTRA_TIME: { durationMs: number }
}

export type GameEventName = keyof GameEvents
