import type { Judgement } from "../types/commands"

/** Arcade Rush specials: football moves, never magic. Every value of the system lives here. */
export type SpecialKind = "power-shot" | "cross" | "super-run" | "vision-pass" | "total-press" | "monster-save"

export const SPECIAL = {
  /** Energy needed (the meter is 0..max). */
  max: 100,
  /** Charge per judged note (main notes and phrase steps alike). Misses never drain the meter. */
  charge: { perfect: 1.3, great: 0.6, good: 0.2, miss: 0, wrong: 0, fail: 0 } as Record<Judgement, number>,
  /** Special notes (gold outline, star): one in every N main notes, by difficulty. */
  specialNoteEvery: { easy: [8, 11], normal: [10, 13], hard: [12, 15] } as Record<string, [number, number]>,
  specialNote: { perfect: 16, great: 12, good: 7, miss: 0, wrong: 0, fail: 0 } as Record<Judgement, number>,
  /** Hold kept to the end, and combo milestones (every 10). */
  holdComplete: 4,
  comboMilestone: 5,
  /** After a special nothing can be activated for this long (the meter starts from zero anyway). */
  cooldownMs: 6000,
  /**
   * The press is judged against the nearest beat (perfect / great windows of the difficulty, scaled);
   * the move itself starts on the next eighth note, so it lands with the music.
   */
  beatWindowScale: 1.2,
  /**
   * Power shot (v0.6, no roll): the strike is judged like any finish (shot opportunity × execution),
   * with the power bonus; `speed`: extra ball speed. Offered between minDist and maxDist.
   */
  powerShot: { speed: 1.3, minDist: 12, maxDist: 33, minAngle: 0.22 },
  /** Cross: wing (distance from the middle) and depth (progress) where it is offered. */
  cross: { wingFrom: 15, minProgress: 68, offset: { perfect: 0, great: 0.8, good: 1.8 }, finishBoost: { perfect: 0.3, great: 0.2, good: 0.1 } },
  superRun: { ms: { perfect: 2000, great: 1700, good: 1400 }, speed: 1.4, beatRadius: 4.5 },
  visionPass: { minAhead: 12, maxDist: 42, speed: 1.15 },
  /**
   * Total press (v0.6, no roll): the nearest presser wins the ball when its reach (by tier, metres)
   * covers the gap to the carrier; from behind the carrier and against a carrier with support close
   * it needs more. Just short of it the ball is knocked loose (a dividida); further, nothing.
   */
  totalPress: { ms: { perfect: 3800, great: 3200, good: 2600 }, pressers: 3, reach: { perfect: 3, great: 2.4, good: 1.8 }, behindCost: 0.9, supportCost: 0.5, supportM: 3, contestM: 0.6 },
  /**
   * Goalkeeper (v0.6, no roll): a shot that was going in is kept out when its quality (the shot
   * opportunity, 0..1) stays under the tier's limit. The perfect save covers everything but the
   * cleanest chances. Caught when it is a clean, reachable ball for a perfect or great save; parried
   * when it is struck hard, out of his reach or met with a lesser save.
   */
  monsterSave: { ms: 4000, keepBelow: { perfect: 0.8, great: 0.56, good: 0.34 }, catchBelow: 0.45, hardBall: 22, reachM: 1.2, dangerDist: 24 },
  label: {
    "power-shot": "BOMBA",
    cross: "CRUZA",
    "super-run": "TURBO",
    "vision-pass": "VISÃO",
    "total-press": "PRESSÃO",
    "monster-save": "DEFESA",
  } as Record<SpecialKind, string>,
  name: {
    "power-shot": "CHUTE POTENTE",
    cross: "CRUZAMENTO NA MEDIDA",
    "super-run": "CORRIDA SUPER",
    "vision-pass": "PASSE VISIONÁRIO",
    "total-press": "PRESSÃO TOTAL",
    "monster-save": "DEFESA MONSTRA",
  } as Record<SpecialKind, string>,
} as const

export type SpecialTier = "perfect" | "great" | "good"
