/**
 * Rhythm Playbook (0.9): how the phrase director chooses and joins phrases. Starting values,
 * checked with the playbook simulation (tests/simulation/playbook.test.ts).
 */
export const PLAYBOOK = {
  /** Off: the 0.8 note drafting (comparisons in the simulations). */
  enabled: true as boolean,
  /** Phrases start on these boundaries (beats): 2 = every half bar. */
  boundaryBeats: 0.5,
  /** Anti-repetition: a phrase id is penalised for this many phrases, a family for this many. */
  cooldownPhrases: 4,
  cooldownFamilies: 2,
  /** Below this many valid candidates the repetition penalties fade out (never blocks the only option). */
  relaxBelow: 4,
  weights: {
    finishNearGoal: 2.2,
    buildDeep: 1.5,
    dribbleMarker: 1.5,
    counter: 2.5,
    special: 2,
    criticalClose: 1.5,
    exit: 1.8,
    repeatId: 0.05,
    repeatFamily: 0.2,
  },
  /**
   * 0.11 team style: weight on the eligible phrases of a team's main and second school (applied
   * after the context filter; a phrase belongs to a school by how far its trait rises above the
   * average of its side). Brief: 1.5 / 1.25. 0.11 P2 final values, calibrated by simulation
   * (8 teams × 7 opponents, two seed sets; docs/REPORT_0.11.md): 3 / 2.
   */
  teamWeights: { primary: 3, secondary: 2 },
  /** 0.11: special phrases preparing the team's own special move come up this much more. */
  teamSpecial: 1.5,
  /** A segment published later than its phrase time by more than this (ms) ends the phrase there. */
  lateToleranceMs: 120,
  /** 0.10: …or this many steps (eighths), whichever is longer: the note stays on its beat. */
  lateToleranceSteps: 1,
  /** The last action of a phrase lasts at most this many steps (its run, its pass): the next phrase follows. */
  lastTailSteps: 3,
  /** Shot plausibility for a CH of a phrase (m / angle); specials use their own range. */
  shot: { maxDist: 26, minAngle: 0.18 },
  /** Opponent carrier this close to our goal (m): critical phrases (goalkeeper) instead of recovery. */
  criticalDistance: 24,
}
