import type { Judgement } from "../types/commands"

/** Every gameplay tuning value lives here. Modules read from this object only. */
export const BALANCE = {
  /** Off-ball positioning (TeamAI). */
  ai: {
    /** Carrier closer than this to the goal: one defender covers goal-side of him. */
    coverDistance: 32,
    /** How far in front of the carrier the cover defender stands (m). */
    coverGap: 4.5,
    /** Defenders lean toward the passing lane of the attacker within this distance (m), by this fraction. */
    laneReach: 16,
    laneLean: 0.35,
    /** After winning the ball: front players push this far into the space for transitionMs; the other team runs back. */
    transitionMs: 3500,
    transitionPush: 10,
    /** aggressionFor: user range, opponent base/floor and bonus on transitions. */
    aggression: { userMin: 0.1, userMax: 0.85, cpuBase: 0.55, cpuMin: 0.5, cpuTransition: 0.25 },
  },
  momentum: {
    start: 50,
    afterGoal: 50,
    delta: { perfect: 6, great: 4, good: 1, miss: -4, fail: -12, wrong: -8 } as Record<Judgement, number>,
    /** Bonus every N consecutive PERFEITO. */
    perfectStreakEvery: 5,
    perfectStreakBonus: 3,
    /** Gains grow with the combo: +step per 10 combo, capped. */
    comboGainStep: 0.1,
    comboGainCap: 0.5,
    /** Stray presses with no note nearby. */
    ghostPress: -1,
    spamPress: -3,
    spamPressesPerSecond: 4,
    /** Opponent action that nobody contested. */
    uncontestedCpuAction: -1.5,
    turnoverWon: 3,
  },
  /** Error streak: consecutive valid errors. Cancelled notes never count. */
  streak: {
    /** PERFEITO and ÓTIMO end the streak; BOM only reduces it. */
    resetOn: ["perfect", "great"] as Judgement[],
    goodReduces: 1,
    /** Penalty growth: base × min(1 + growth × (streak − 1), cap). */
    growth: 0.5,
    cap: 3,
  },
  integrity: {
    start: 100,
    /** Recovery per second while the user has the ball or play is stopped. */
    regenPerSecond: 6,
    /** Partial restore when the ball is won back. */
    onRecovery: 18,
  },
  threat: {
    /** Smoothing (per second) toward the computed target. */
    smoothing: 3,
    criticalLevel: 70,
  },
  /**
   * Form: the last `window` main notes, ending at the one that triggers the action (FormSystem).
   * Shots and saves are judged on the whole build-up, so perfection carries the bonuses and penalties.
   */
  form: {
    window: 3,
    weight: { perfect: 1, great: 0.45, good: 0.15, miss: 0, wrong: 0, fail: 0 } as Record<Judgement, number>,
    /**
     * User shot: goal chance × (shotBase + shotGain × form³). PERFEITO ×3 ≈ ×1.05, two PERFEITO + ÓTIMO ≈ ×0.6,
     * PERFEITO + two BOM ≈ ×0.13: a perfect shot alone is not a goal.
     */
    shotBase: 0.05,
    shotGain: 1,
    /** Three PERFEITO in a clear chance: at least this chance; with momentum >= guaranteedMomentum, `flawlessHigh`. */
    /** Set-up touch (AJEITA) before a shot: goal chance × prepPerfect when PERFEITO, × prepMissed when missed. */
    prepPerfect: 1.15,
    prepMissed: 0.6,
    flawlessFloor: 0.4,
    flawlessHigh: 0.62,
    /** Opponent shot (no keeper note): no PERFEITO in the window raises the chance (scaled by difficulty), two or more lower it. */
    cpuNoPerfect: 1.8,
    cpuTwoPerfect: 0.5,
    /** Critical save with no PERFEITO in the window (the save itself included): extra goal chance. */
    saveNoPerfect: { great: 0.22, good: 0.25 } as Partial<Record<Judgement, number>>,
  },
  /** Goalkeeper save in CRITICAL_SAVE: probability the ball goes in, per judgement. */
  criticalSave: {
    goalChance: { perfect: 0, great: 0, good: 0.2, miss: 0.75, wrong: 0.75, fail: 1 } as Record<Judgement, number>,
    /** Extra goal chance on a "good" save once the streak reached the goal threshold. */
    goodAtGoalStreak: 0.45,
  },
  /**
   * 0.11 P2 — defensive opportunity. When a defensive note is shown, the engine decides once
   * whether the athlete can win the ball (distances in metres, at that moment) and draws a ball mark
   * on the note. A correct note always does its job (PRESSÃO hurries, MARCAÇÃO closes, DISPUTA and
   * CARRINHO stop the move); only a marked note wins the ball back.
   */
  defenseChance: {
    /** DISPUTA on the carrier: within this distance and not beaten (goal-side, with `behindTol`). */
    duelReach: 5,
    /** CARRINHO on the carrier: within this distance (from behind it clears the ball instead). */
    slideReach: 5.5,
    /** PRESSÃO: within this distance and goal-side it can force the error. */
    pressReach: 4,
    /** CARRINHO / PRESSÃO / DISPUTA on a pass: this close to the pass line. */
    laneReach: 2.4,
    /** Goal-side: the defender at most this far past the carrier (towards the halfway line). */
    behindTol: 1.5,
    /**
     * The defender closes in while the note travels (measured: the median gap halves between the
     * note appearing and its beat). Reach grows by approachSpeed m/s of the time left, up to
     * approachCapS seconds.
     */
    approachSpeed: 4,
    approachCapS: 1.5,
    /** Loose ball (dividida): the user's athlete at most this much farther than the opponent. */
    looseMargin: 2,
    /** Dividida without the chance: win probability per tier (the note still contests it correctly). */
    looseNoChance: { perfect: 0.6, great: 0.45, good: 0.3, bad: 0.1, awful: 0 },
  },
  /** Pace per intensity phase: multiplies the base gap between notes (lower = faster). */
  intensity: { buildUp: 1, counter: 0.78, pressure: 0.92, chance: 1.05, contested: 0.85 },
  combo: {
    greatIncrements: true,
    goodKeepsCombo: true,
  },
  shot: {
    /** Momentum from which a flawless build-up (three PERFEITO) in a clear chance reaches form.flawlessHigh. */
    guaranteedMomentum: 80,
    /** shotPressure: × per defender within tightRadius of the shooter (max 2), × per body in the lane (max 2), × keeper set. */
    pressure: { tightRadius: 2.4, tight: 0.7, lane: 0.6, keeperSet: 0.85 },
    clearChanceDistance: 17,
    clearChanceHalfWidth: 13,
    maxShotDistance: 26,
    quality: { perfect: 1, great: 0.75, good: 0.45, miss: 0.08, fail: 0.03, wrong: 0.05 } as Record<Judgement, number>,
    cpuBaseFactor: 0.55,
    cpuMomentumFactor: 0.9,
  },
  pass: {
    groundSpeed: 17,
    loftedSpeed: 17,
    rollingDecel: 3.2,
    minTravel: 0.35,
    maxTravel: 1.3,
    goodOffset: 1.6,
    goodControlDelay: 0.25,
  },
  dribble: { distance: [5, 8] as [number, number], speed: 6.2, carrySpeed: 2.6 },
  fouls: {
    onMiss: 0.32,
    onFail: 0.12,
    cpuFoulOnPerfectDribble: 0.14,
    minSecondsBetween: 22,
    minSecondsBetweenPenalties: 45,
    /** v0.6 box infraction on a dribble: the beaten last man still within `contactM` (m), nobody else goal-side within `coverM` across, the dribbler within `corridorM` of the centre line. */
    contactM: 1.1,
    coverM: 9,
    corridorM: 11,
  },
  cpu: {
    /** decideCpuPass: distance (m) of the answering defender — MARCAÇÃO to the receiver, PRESSÃO/DISPUTA to the passer. */
    defenseGap: { near: 4.5, far: 9, pressReach: 6 },
    /** Success chance for an uncontested opponent action, shifted by momentum. */
    uncontestedSuccess: 0.9,
    shootDistance: 23,
    shootDistanceLowMomentum: 26,
    /** Minimum time between two opponent finishes (frequency of opportunities, not punishment):
     *  longer right after an opponent goal, so an absent player does not concede 20. */
    shotCooldownMs: 9000,
    shotCooldownAfterGoalMs: 24000,
  },
  /** Tactical Groove phrases: short windows without new inputs, then a faster burst. */
  phrases: { afterShotMs: 1100, afterTurnoverMs: 450, burstActions: 2, burstGap: 0.8 },
  director: {
    maxChain: 3,
    controlTime: 0.3,
    /** 0.10: a right note keeps waiting this long (ms) at most while its ball is still coming. */
    feedWaitMs: 1600,
    invalidateLockMs: 300,
    recoveryMs: 500,
    setPiecePrepMs: 1800,
    goalCelebrationMs: 2600,
    kickoffPrepMs: 2600,
  },
} as const
