/** Physical button / highway column (stable position, key and color). */
export type Lane = 0 | 1 | 2 | 3
export const LANES: readonly Lane[] = [0, 1, 2, 3]
/** Computer controls per column (0.11): two keys, then the left and right mouse buttons. */
export const LANE_KEYS = ["A", "S", "ESQ", "DIR"] as const
/** What the column buttons show on a computer: the key, or a small mouse with that button filled. */
export const LANE_KEY_LABEL = ["A", "S", "MOUSE_L", "MOUSE_R"] as const
/** The same, spelled out for the tutorial. */
export const LANE_KEY_HINT = ["TECLA A", "TECLA S", "MOUSE ESQ", "MOUSE DIR"] as const

/**
 * Semantic action of a note. Four buttons carry eight actions (plus the goalkeeper save in a
 * critical moment); the meaning of each column depends on possession and context.
 */
export type ActionId = "pass" | "carry" | "shot" | "dribble" | "mark" | "press" | "slide" | "duel" | "save"

export type ContextKind = "ATTACK" | "DEFENSE" | "CONTESTED" | "SET_PIECE" | "CRITICAL_SAVE"

export const ACTION_LANE: Record<ActionId, Lane> = { pass: 0, carry: 1, shot: 2, dribble: 3, mark: 0, press: 1, slide: 2, duel: 3, save: 3 }

/** What each column means in each context (labels and icons on buttons and receivers). */
export const LANE_ACTIONS: Record<"attack" | "defense" | "critical", readonly [ActionId, ActionId, ActionId, ActionId]> = {
  attack: ["pass", "carry", "shot", "dribble"],
  defense: ["mark", "press", "slide", "duel"],
  critical: ["mark", "press", "slide", "save"],
}

export const ACTION_LABEL: Record<ActionId, string> = {
  pass: "PASSE",
  carry: "CONDUÇÃO",
  shot: "CHUTE",
  dribble: "DRIBLE",
  mark: "MARCAÇÃO",
  press: "PRESSÃO",
  slide: "CARRINHO",
  duel: "DISPUTA",
  save: "DEFESA",
}

export const isDefensiveAction = (a: ActionId): boolean => a === "mark" || a === "press" || a === "slide" || a === "duel" || a === "save"

/** perfect=PERFEITO, great=ÓTIMO, good=BOM, miss=ERRO (timing), wrong=ERRO (button), fail=FALHOU (no press). */
export type Judgement = "perfect" | "great" | "good" | "miss" | "wrong" | "fail"

export const JUDGEMENT_LABEL: Record<Judgement, string> = {
  perfect: "PERFEITO",
  great: "ÓTIMO",
  good: "BOM",
  /** Right button, timing outside BOM: the action still happens, weak. */
  miss: "RUIM",
  wrong: "ERRO",
  fail: "FALHOU",
}

export const isSuccess = (j: Judgement): boolean => j === "perfect" || j === "great" || j === "good"

export type CommandState = "pending" | "judged" | "cancelled"

/**
 * Input type of a note (Reverse Highway). tap: one press. hold: press at the head and keep it down
 * until the tail crosses the receiver. double: two separate presses of the same column. chord:
 * two connected columns pressed in the same window. burst: one note of a fast 3–6 note phrase.
 */
export type NoteKind = "tap" | "hold" | "double" | "chord" | "burst"

/** Result of a hold: kept to the tail, released early, or ended by the system (pause, cancel). */
export type HoldResult = "complete" | "broken" | "system"

/** Note contract: semantic action, column, context, ideal instant, window scale, actor and target. */
export interface RhythmCommand {
  id: number
  action: ActionId
  lane: Lane
  context: ContextKind
  createdMs: number
  idealMs: number
  state: CommandState
  judgement?: Judgement
  deltaMs?: number
  actorId: number
  targetId: number
  planId: number
  /** Planned consequence, shown in debug. */
  consequence: string
  /** Tighter windows for special challenges (penalties). */
  windowScale: number
  resolvedMs?: number
  cancelReason?: string
  /** Input type (default tap). */
  kind?: NoteKind
  /** main: executes its plan. sub: part of a phrase (burst touch, second feint, lead-in) with its own small effect. */
  role?: "main" | "sub"
  /** Notes of one phrase (double, burst, lead-in + action) share an id; index from 0. */
  phraseId?: number
  phraseIndex?: number
  phraseSize?: number
  /** Role of this note in its phrase (prep, exec, recv, touch, feint, close). */
  step?: import("../rhythm/phrases/PhraseCatalog").StepRole
  /** hold: duration from head to tail (ms). */
  holdMs?: number
  /** hold: head judged and the column is still down. */
  holding?: boolean
  holdResult?: HoldResult
  /** hold: fraction of the hold kept (0..1). */
  holdKept?: number
  /** chord: second column and its action. */
  lane2?: Lane
  action2?: ActionId
  /** chord: first column pressed while waiting for the second finger. */
  chordFirst?: { lane: Lane; tMs: number }
  /** Short label shown with special notes (e.g. "DE PRIMEIRA", "DOBRA"). */
  tag?: string
  /** Special note (gold outline, star): a hit charges the special meter a lot. */
  special?: boolean
  /** 0.11 P2: defensive note with a chance to win the ball (a ball mark on the note). */
  chance?: boolean
  /**
   * v0.5 Rhythm Commitment: the play behind this note is gone, but the note was already on the
   * track. It stays exactly as shown (column, beat, kind, action) and is judged for rhythm only:
   * no tactical effect, no error streak (the reason it lost its play).
   */
  voided?: string
}

/** Columns a note asks for. */
export const lanesOf = (c: RhythmCommand): Lane[] => (c.kind === "chord" && c.lane2 !== undefined ? [c.lane, c.lane2] : [c.lane])

export interface InputPress {
  lane: Lane
  /** Match time of the press in ms. */
  tMs: number
}
