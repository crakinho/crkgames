import type { DifficultyId } from "./difficulty.config"
import type { NoteKind } from "../types/commands"

/**
 * Reverse Highway tempo profiles: the challenge comes from the speed of the football, the density
 * of the phrases and the variety of inputs, not only from small windows. Starting hypotheses,
 * tuned with the density simulation (tests/simulation/density.test.ts).
 */
export interface TempoProfile {
  bpm: number
  /** Main actions per minute while the ball is in play (phrases add their own notes on top). */
  cpm: [number, number]
  /** Athlete top speed multiplier. */
  athletes: number
  /**
   * Arcade Rush (0.8) pace, relative to the 0.7 football: ball speed (passes, shots), athlete
   * acceleration, speed of the carrier with the ball, length of stoppages (kick-off, set pieces,
   * goal celebration) and of animation locks (falls, slides, kicks).
   */
  pace: { ball: number; accel: number; carry: number; stoppage: number; anim: number }
  leadMs: number
  perfectMs: number
  greatMs: number
  maxMs: number
  earlyMissMs: number
  /** Note grid: 1 = beats, 2 = eighths, 4 = sixteenths. */
  subdivision: number
  /** Chance of each special input when the football allows it. */
  types: Record<Exclude<NoteKind, "tap">, number>
  /** Chance of the receiver's first-touch note after a pass, and of closing-down notes before a tackle. */
  touch: number
  leadIn: number
  /** Chance of the set-up touch (AJEITA) before a pass or a shot, and of a feint during a sprint (hold + tap). */
  prep: number
  overlap: number
  /** Notes in a burst (inclusive range). */
  burst: [number, number]
  /** Hold length in beats (inclusive range). */
  holdBeats: [number, number]
  /** Target individual notes per minute of active play (reported by the density test). */
  target: [number, number]
  /**
   * Two-thumb spacing (ms, ThumbRules): alternating thumbs, the same column again, the same thumb
   * moving to its other column. Notes are on the grid, so each gap rounds up to whole grid steps.
   */
  thumb: { cross: number; sameLane: number; sameThumb: number }
}

export const TEMPO: Record<DifficultyId, TempoProfile> = {
  easy: {
    bpm: 102, cpm: [54, 64], athletes: 1.2, leadMs: 1850, perfectMs: 150, greatMs: 290, maxMs: 400, earlyMissMs: 580, subdivision: 2,
    types: { hold: 0.45, double: 0, chord: 0, burst: 0.25 }, touch: 0.85, leadIn: 0.7, prep: 0.6, overlap: 0, burst: [3, 3], holdBeats: [1, 2], target: [50, 70],
    thumb: { cross: 200, sameLane: 280, sameThumb: 420 },
    pace: { ball: 1.2, accel: 1.25, carry: 1.4, stoppage: 0.7, anim: 0.85 },
  },
  normal: {
    bpm: 122, cpm: [74, 88], athletes: 1.45, leadMs: 1400, perfectMs: 120, greatMs: 250, maxMs: 340, earlyMissMs: 500, subdivision: 2,
    types: { hold: 0.55, double: 0.45, chord: 0.75, burst: 0.95 }, touch: 1, leadIn: 1, prep: 0.95, overlap: 1, burst: [4, 7], holdBeats: [2, 3], target: [90, 120],
    thumb: { cross: 140, sameLane: 220, sameThumb: 320 },
    pace: { ball: 1.35, accel: 1.4, carry: 1.6, stoppage: 0.62, anim: 0.78 },
  },
  hard: {
    bpm: 142, cpm: [96, 116], athletes: 1.7, leadMs: 1080, perfectMs: 95, greatMs: 200, maxMs: 270, earlyMissMs: 390, subdivision: 4,
    types: { hold: 0.3, double: 0.4, chord: 0.8, burst: 0.95 }, touch: 1, leadIn: 1, prep: 0.95, overlap: 0.9, burst: [5, 8], holdBeats: [2, 2], target: [130, 180],
    // Difícil (0.8): looser same-thumb spacing, the density comes back; Fácil and Normal keep the 0.7.1 rule
    thumb: { cross: 90, sameLane: 140, sameThumb: 170 },
    pace: { ball: 1.5, accel: 1.55, carry: 1.8, stoppage: 0.55, anim: 0.72 },
  },
}

/** Runtime pace of the match being simulated (1 outside the Reverse Highway). */
export const PACE = { athletes: 1, ball: 1, accel: 1, carry: 1, stoppage: 1, anim: 1 }

/** Thumbs: columns 0–1 belong to the left thumb, 2–3 to the right one. */
export const thumbOf = (lane: number): 0 | 1 => (lane < 2 ? 0 : 1)
