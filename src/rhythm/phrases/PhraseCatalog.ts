import type { ActionId, Judgement } from "../../types/commands"

/**
 * Rhythmic phrases: one phrase is the stages of one football move, not a string of animations.
 * Each spec states its context, when the football allows it (precondition), its steps, how long
 * it may last after its last step (deadline), what each step does (effect) and how it is
 * cancelled. Every phrase uses the same cancellation policy: a step whose football moment is gone
 * (possession lost, receiver changed, carrier stopped) is cancelled silently — no penalty, no
 * streak, no combo break — and the rest of the phrase goes with it, so no orphan notes remain.
 */

/** What a step does in the move. */
export type StepRole =
  /** set-up touch before a pass or a shot (AJEITA): its timing changes the precision of what follows */
  | "prep"
  /** the action itself (the main note of the plan) */
  | "exec"
  /** the receiver's first touch when the ball arrives (DOMÍNIO) */
  | "recv"
  /** a touch of the ball during a run */
  | "touch"
  /** a feint during a run or a second feint (FINTA) */
  | "feint"
  /** closing the carrier down before the tackle (MARCAÇÃO) */
  | "close"
  /** v0.6.1 pairs: a second defender tackles the carrier while the first one holds his note (DESARME) */
  | "tackle"
  /** v0.6.1 pairs: a second defender covers the passing lane (COBERTURA) */
  | "cover"
  /** v0.6.1 pairs: the passer runs on into space after his pass (TOCA E SAI) */
  | "follow"

export type PhraseSpecId =
  | "passe"
  | "passe-preparado"
  | "chute-preparado"
  | "de-primeira"
  | "arrancada"
  | "arrancada-tecnica"
  | "arrancada-finta"
  | "finta-dupla"
  | "sequencia"
  | "recuperacao"
  | "pressao-total"
  | "dobra"
  | "frase"
  | "passe-finta"
  | "mira-ajeita"
  | "marca-desarme"
  | "pressao-carrinho"
  | "corpo-cobertura"
  | "toca-e-sai"
  | "desarme-cobertura"
  | "marca-corpo"

export interface PhraseSpec {
  label: string
  context: "attack" | "defense"
  /** Main action the phrase decorates. */
  action: ActionId | ActionId[]
  /** Steps in order (documentation and tests; the planner builds the times). */
  steps: StepRole[]
  /** The football condition the planner checks before building it. */
  precondition: string
  /** What the steps change on the field. */
  effect: string
  /** A phrase is over this long after its last step (ms); pending steps are then cancelled. */
  deadlinePadMs: number
}

export const PHRASES: Record<PhraseSpecId, PhraseSpec> = {
  passe: {
    label: "PASSE",
    context: "attack",
    action: "pass",
    steps: ["exec", "recv"],
    precondition: "a receiver and time between the pass and the arrival for a first touch",
    effect: "a clean first touch is ready at once; a heavy one costs time and lets the marker in",
    deadlinePadMs: 600,
  },
  "passe-preparado": {
    label: "AJEITA E PASSA",
    context: "attack",
    action: "pass",
    steps: ["prep", "exec", "recv"],
    precondition: "the passer already has the ball and no marker within 1.6 m",
    effect: "prep on time keeps a ÓTIMO/BOM pass on target and speeds it up; a bad prep makes even a perfect pass imprecise",
    deadlinePadMs: 600,
  },
  "chute-preparado": {
    label: "AJEITA E CHUTA",
    context: "attack",
    action: "shot",
    steps: ["prep", "exec"],
    precondition: "the shooter has the ball, a non-first-time shot and no marker within 1.6 m",
    effect: "a perfect set-up raises the goal chance (×1.15), a bad one lowers it (×0.6)",
    deadlinePadMs: 400,
  },
  "de-primeira": {
    label: "DE PRIMEIRA",
    context: "attack",
    action: "shot",
    steps: ["exec"],
    precondition: "first-time finish after a pass (PASSE + CHUTE chord)",
    effect: "the chord is the finish",
    deadlinePadMs: 400,
  },
  "arrancada-tecnica": {
    label: "ARRANCADA TÉCNICA",
    context: "attack",
    action: "carry",
    steps: ["exec"],
    precondition: "an opponent within 9 m ahead of the carrier (CONDUÇÃO + DRIBLE chord)",
    effect: "a good chord leaves the marker behind and the carrier bursts past him",
    deadlinePadMs: 400,
  },
  arrancada: {
    label: "ARRANCADA",
    context: "attack",
    action: "carry",
    steps: ["exec"],
    precondition: "room to run for at least a beat",
    effect: "the carrier accelerates while the column is held; releasing early slows him down (no lock)",
    deadlinePadMs: 400,
  },
  "arrancada-finta": {
    label: "ARRANCADA + FINTA",
    context: "attack",
    action: "carry",
    steps: ["exec", "feint"],
    precondition: "a hold of two beats or more and a marker ahead; the feint uses the other thumb while holding",
    effect: "the feint during the sprint leaves the closest marker behind; a missed one slows the run",
    deadlinePadMs: 400,
  },
  "finta-dupla": {
    label: "FINTA DUPLA",
    context: "attack",
    action: "dribble",
    steps: ["exec", "feint"],
    precondition: "room for a second feint before the next action",
    effect: "the second feint beats the closest marker; a missed one lets him close in or take the ball",
    deadlinePadMs: 400,
  },
  sequencia: {
    label: "SEQUÊNCIA",
    context: "attack",
    action: ["carry", "dribble"],
    steps: ["exec", "touch", "feint", "touch"],
    precondition: "a run long enough for 3+ touches",
    effect: "each touch keeps the pace; each feint beats a marker; a lost touch slows and invites pressure",
    deadlinePadMs: 400,
  },
  recuperacao: {
    label: "RECUPERAÇÃO",
    context: "defense",
    action: ["duel", "slide", "press"],
    steps: ["close", "close", "exec"],
    precondition: "an opponent carrier to close down before the tackle",
    effect: "each MARCAÇÃO on time brings the defender to the carrier; a missed one leaves him a step behind",
    deadlinePadMs: 400,
  },
  "pressao-total": {
    label: "PRESSÃO TOTAL",
    context: "defense",
    action: "press",
    steps: ["exec"],
    precondition: "an opponent build-up near the user's block",
    effect: "the block steps up while held; complete = integrity up, early release = integrity down",
    deadlinePadMs: 400,
  },
  dobra: {
    label: "DOBRA",
    context: "defense",
    action: ["duel", "press"],
    steps: ["exec"],
    precondition: "a second user defender within 9 m of the carrier (PRESSÃO + DISPUTA chord)",
    effect: "two defenders on the carrier: the answer counts one tier better",
    deadlinePadMs: 400,
  },
  // ---- v0.6.1 pairs: two columns, one per thumb, each judged on its own (never three or four at once)
  "passe-finta": {
    label: "FINTA E PASSA",
    context: "attack",
    action: "pass",
    steps: ["exec", "feint"],
    precondition: "HOLD + TAP: a held pass (the passer sets his body) and a marker within 6 m; the feint uses the other thumb",
    effect: "the feint on time leaves the marker behind before the ball goes; a missed one changes nothing in the pass",
    deadlinePadMs: 400,
  },
  "mira-ajeita": {
    label: "MIRA E AJEITA",
    context: "attack",
    action: "shot",
    steps: ["exec", "prep"],
    precondition: "HOLD + TAP: a held shot (not first time) while the shooter has the ball; the set-up touch uses the other thumb",
    effect: "the touch is the set-up of the strike (same rule as AJEITA E CHUTA): on time adds to the execution, missed takes from it",
    deadlinePadMs: 400,
  },
  "marca-desarme": {
    label: "MARCA E DESARMA",
    context: "defense",
    action: "mark",
    steps: ["exec", "tackle"],
    precondition: "HOLD + TAP: MARCAÇÃO held on the receiver and a second defender within 9 m of the carrier; the tackle uses the other thumb",
    effect: "the second defender goes in on the carrier: on time he slows him and puts pressure on the move (never a ball won without the mark)",
    deadlinePadMs: 400,
  },
  "pressao-carrinho": {
    label: "PRESSÃO E CARRINHO",
    context: "defense",
    action: "press",
    steps: ["exec", "tackle"],
    precondition: "HOLD + TAP: PRESSÃO held and a second defender within 9 m of the carrier; the slide uses the other thumb",
    effect: "the slide of the second defender slows the carrier and puts pressure on the move",
    deadlinePadMs: 400,
  },
  "corpo-cobertura": {
    label: "CORPO E COBERTURA",
    context: "defense",
    action: ["duel", "slide"],
    steps: ["exec", "cover"],
    precondition: "HOLD + TAP: DISPUTA / CARRINHO held and a free defender to cover; the cover uses the other thumb",
    effect: "the free defender closes the passing lane to the carrier's nearest team-mate",
    deadlinePadMs: 400,
  },
  "toca-e-sai": {
    label: "TOCA E SAI",
    context: "attack",
    action: "pass",
    steps: ["exec", "follow"],
    precondition: "TAP + TAP: a pass with room ahead of the passer; the second tap uses the other thumb right after",
    effect: "the passer runs on into the space past his marker (a return ball becomes possible); missed, he stays",
    deadlinePadMs: 400,
  },
  "desarme-cobertura": {
    label: "DESARMA E COBRE",
    context: "defense",
    action: ["duel", "slide"],
    steps: ["exec", "cover"],
    precondition: "TAP + TAP: a tackle and a free defender; the cover uses the other thumb right after",
    effect: "the free defender closes the passing lane to the carrier's nearest team-mate",
    deadlinePadMs: 400,
  },
  "marca-corpo": {
    label: "MARCA E SEGURA",
    context: "defense",
    action: "mark",
    steps: ["exec", "tackle"],
    precondition: "HOLD + HOLD (Difícil): MARCAÇÃO held on the receiver while a second defender holds DISPUTA shoulder to shoulder with the carrier",
    effect: "while both are held the carrier cannot run at full speed; the shoulder kept to the tail rebuilds the shape (never a ball won without the mark)",
    deadlinePadMs: 400,
  },
  frase: {
    label: "FRASE",
    context: "attack",
    action: ["pass", "carry", "shot", "dribble", "mark", "press", "slide", "duel", "save"],
    steps: ["prep", "exec", "recv", "touch", "feint", "close"],
    precondition: "an authored phrase of the Rhythm Playbook chosen by context (PlaybookDirector)",
    effect: "each note is one step of the authored phrase; the phrase ends at a safe point when the play changes",
    deadlinePadMs: 600,
  },
}

/** A phrase running in a match. */
export interface PhraseRecord {
  id: number
  spec: PhraseSpecId
  planId: number
  /** Note ids of every step, main note included. */
  stepIds: number[]
  deadlineMs: number
  status: "active" | "done" | "cancelled"
  /** Judgement of the set-up step (prep), read by the pass and shot decisions. */
  prep?: Judgement
}

export const isHit = (j: Judgement | undefined): boolean => j === "perfect" || j === "great" || j === "good"
