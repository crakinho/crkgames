import type { DifficultyId } from "./difficulty.config"
import type { ShotPrecision } from "./shot.config"

/**
 * v0.5 Player Agency: decisive outcomes come from rules the player can read, never from a roll
 * after the note. Same situation + same judgement + same execution = same outcome.
 *
 * Shots: the opportunity (distance, angle, defenders, keeper) gives a quality 0..1 and a band
 * (DIFÍCIL / FAVORÁVEL / CHANCE CLARA); the execution (note + precision bar) gives a score 0..1.
 * A goal needs execution >= need(quality), with need falling as the quality rises (monotonic).
 */
export const AGENCY = {
  shot: {
    /**
     * v0.6.1: special moments. The Perfect Shot bar opens only for a CHANCE CLARA (or a chance made by
     * a broken defence); any other strike is a conventional one, judged by its note with this
     * precision (it can score: a well-struck shot from a good position beats the keeper). The keeper's
     * critical save (presentation, danger) likewise only for a CHANCE CLARA: other shots in the box
     * still get the DEFESA note, so a right defence can always stop them.
     */
    barBands: ["clara"] as string[],
    plainPrecision: "excelente" as ShotPrecision,
    criticalBands: ["clara"] as string[],
    /** Quality from the geometry: 1 at `nearM` or closer, 0 at `farM`; × angle and pressure factors. */
    nearM: 9,
    farM: 30,
    /** Quality bands (lower bounds). */
    bands: { clara: 0.56, favoravel: 0.34 },
    /**
     * v0.6.1: a defender within 2.4 m counts as pressure when he is goal-side of the shooter, i.e. at
     * most `trailM` behind him toward his own half, or right on him (`onHimM`): a beaten defender
     * chasing from behind does not block the strike.
     */
    trailM: 0.8,
    onHimM: 1.2,
    /** need(q) = needBase − needSlope × q (+ the level's keeper), clamped to [needMin, ∞). */
    needBase: 1.3,
    needSlope: 0.8,
    needMin: 0.5,
    /** The opposing keeper and back line by level (added to the need: harder keeper = cleaner strike). */
    keeper: { easy: -0.06, normal: 0.03, hard: 0.08 } as Record<DifficultyId, number>,
    /** Execution score of the CHUTE note and of the precision bar (monotonic). */
    tierScore: { perfect: 1, great: 0.86, good: 0.68, bad: 0.3, awful: 0 },
    precisionScore: { perfeito: 1, excelente: 0.93, bom: 0.8, regular: 0.6, impreciso: 0.2 } as Record<ShotPrecision, number>,
    /** Below this execution the strike itself is the dominant cause (FORA — MIRA IMPRECISA). */
    wildBelow: 0.45,
    /** Build-up: a clean, varied play (no error in the last main notes) adds this to the quality. */
    cleanBuildUp: 0.06,
    /** Set-up touch (AJEITA) before the shot: perfect adds, missed takes from the execution. */
    prepPerfect: 0.05,
    prepMissed: 0.12,
    /** A held CHUTE kept to the tail (chute potente): the keeper has less time. */
    powerBonus: 0.05,
    /** Special cross finish without a bar: a cleaner contact. */
    specialFinish: 0.12,
  },
  /** Opponent shots against the user's DEFESA (critical note): outcome per judgement. */
  cpu: {
    /** Execution of the opponent's finish by level (for shots the user did not answer with DEFESA). */
    finish: { easy: 0.62, normal: 0.74, hard: 0.86 } as Record<DifficultyId, number>,
    /** CARRINHO on the shooter judged BOM: the finish loses this much. */
    slideGood: 0.25,
  },
  penalty: {
    /** Execution (tier score) the user needs to score from the spot; PERFEITO always scores. */
    need: { easy: 0.6, normal: 0.9, hard: 0.95 } as Record<DifficultyId, number>,
    /** v0.6: the timing window of the kick, against an open-play note (0.8 before: too forgiving). */
    window: 0.62,
    /** The keeper's DEFESA against an opponent penalty: BOM saves only on Fácil. */
    goodSaves: { easy: true, normal: false, hard: false } as Record<DifficultyId, boolean>,
  },
  pass: {
    /** ÓTIMO / BOM pass: cut out only when an opponent stands this close (m) to its line (0 = never). */
    cutGreat: { easy: 0, normal: 0, hard: 1.1 } as Record<DifficultyId, number>,
    cutGood: { easy: 0, normal: 1.3, hard: 2 } as Record<DifficultyId, number>,
    /** A poor pass at the turnover streak: intercepted when an opponent is this close to the line, otherwise short (a dividida). */
    errorCut: 2.2,
    /** Time for a short outfield pass to leave the passer's feet and invite a challenge. */
    weakReclaimMs: 350,
  },
  /**
   * v0.6.2 keeper on the ball. A failed pass of the keeper rolled a metre and he gathered it back on
   * the next step, so a keeper without input kept the ball while the clock ran. Now:
   * - `releaseGuardMs`: he cannot gather his own pass or release while it leaves his feet;
   * - `maxMs`: his time on the ball (active play only, one count per sequence: missed notes and
   *   new plans never renew it). The first note of his distribution always gets its chance: the
   *   limit is pushed to that note plus the judgement window (`graceMs` more);
   * - a right note already judged (or a held pass) keeps its advantage up to `busyCapMs` more;
   * - when it runs out: a long release `releaseM` upfield that nobody owns (a dividida), worse than
   *   a pass that reaches its man.
   */
  keeperHold: {
    maxMs: { easy: 5000, normal: 4000, hard: 3500 } as Record<DifficultyId, number>,
    graceMs: 150,
    busyCapMs: 1500,
    releaseGuardMs: 500,
    releaseM: 38,
  },
  /** Error streak: penalty growth on momentum (one layer of consequence, capped low). */
  streak: { growth: 0.3, cap: 1.8 },
  /** User attacking initiative: never below `min` (combo is a small capped bonus). */
  initiative: { base: 0.42, momentum: 1 / 140, comboStep: 0.004, comboCap: 20, min: 0.32, max: 0.76 },
  /**
   * v0.6 Football First: the CPU builds its own attacks, whoever is on the other side. After
   * `buildMs` of one possession (the ball beyond its own third) it plays the attacking move: a
   * ball in behind or a run into the box, then the finish. Every step of it is defended as usual
   * (the user's notes, with the chance read from positions); the score and the clock move the
   * team: behind it goes sooner, and sooner still late on; ahead late on, it keeps the ball.
   */
  cpuAttack: {
    /** v0.6.1: shorter (5000 / 3200 / 2400 in v0.6): the CPU reached the last third about 2.7 times a match on Normal. */
    buildMs: { easy: 4200, normal: 2600, hard: 2000 } as Record<DifficultyId, number>,
    /** Multipliers of that time: behind, behind late on (on top), ahead late on. */
    behind: 0.8,
    behindLate: 0.8,
    aheadLate: 1.6,
    /** Last part of the match (fraction of the duration) for the clock adjustments. */
    lateFrom: 0.7,
    /** Progress (0..100 toward the user's goal) the ball needs before the move. */
    minProgress: 25,
    /** v0.6.1: one run of the move covers at most this much (m); the next step is planned from where it ends. */
    maxRunM: 20,
    /** How far from goal (m) the move's run ends before the finish (closer than a broken-line run). */
    runTo: [10, 14] as [number, number],
    /** Quality taken from the move's finish per right defensive note along it. */
    pressure: { perfect: 0.16, great: 0.11, good: 0.06 } as Record<"perfect" | "great" | "good", number>,
    /**
     * v0.6.1: a run of the move held up by a right defence (contained, slowed, pushed back) no
     * longer ends in a hopeless shot from where the carrier was stopped (35–70 m in v0.6): the move
     * starts again from there, and after `maxHeld` hold-ups the defence has ended it (the CPU builds again).
     */
    maxHeld: 3,
    /** v0.6.1: after winning the ball in open play this fraction of the build-up time counts as done (counter-attack). */
    counter: 0.75,
    /** The move's runs are planned and run at this × of the run speed (planned at 1.2, run at 1.0–1.15 in v0.6). */
    runSpeed: 1.2,
  },
  /**
   * v0.6.1: the last pass before a finish, for both sides. Near goal a carrier with a team-mate in a
   * clearly better position (read with the same evaluation that decides shots) and an open lane to
   * him plays the ball across instead of shooting marked: the team-mate finishes first time.
   */
  finalBall: {
    /** The team-mate's chance must beat the carrier's by this much, and be at least FAVORÁVEL. */
    gain: 0.14,
    /** No opponent (keeper excluded) this close to the pass line. */
    laneM: 1.7,
    /** Longest pass (m) and the farthest team-mate from goal (m). */
    maxPassM: 24,
    maxGoalM: 19,
  },
  /** v0.6.1 rebound: the follow-up of a shot that stayed alive, struck by the side that shot, inside the box. */
  rebound: { withinMs: 5000, afterMs: 600, maxM: 17 },
  /**
   * v0.6.1: forwards attack the box while their team attacks there (a move under way, or the
   * carrier in the last third): near post, far post, penalty spot, edge of the box. Positions in
   * metres from the goal line and from the centre of the goal (toward the ball's side: +).
   */
  boxRuns: {
    fromProgress: 64,
    spots: [
      { x: 10.5, y: -1.5 },
      { x: 7, y: 5 },
      { x: 8, y: -6.5 },
      { x: 16.5, y: 2 },
    ] as { x: number; y: number }[],
  },
  /** Shot range for the user's classic (non-authored) notes, independent of momentum. */
  userShotRangeM: 19,
  /** Cause messages (presentation). */
  feedbackMs: 1500,
}
