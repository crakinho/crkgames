import { SHOT, type ShotPrecision } from "../config/shot.config"
import type { DifficultyId } from "../config/difficulty.config"
import type { Lane } from "../types/commands"

/** The open Perfect Shot bar (in MatchState, read by the HUD and the agents). */
export interface ShotBarState {
  planId: number
  lane: Lane
  /** Match time the bar opened (right after the CHUTE note). */
  openAt: number
  /** The beat the marker reaches the middle of the zone. */
  centerMs: number
  /** Half width of the precision zone (ms). */
  halfMs: number
  /** End of the zone: no confirm by then = impreciso. */
  closeAt: number
  /** The CHUTE button was released after the note (a held button cannot confirm). */
  armed: boolean
  /** Confirm press time, once given. */
  pressAt?: number
  /** Context that shaped the zone (shown and logged). */
  tags: string[]
  /** v0.5: the opportunity shown before the bar (band and reason), the one that decides the shot. */
  band?: string
  reason?: string | null
}

export interface ShotContext {
  firstTime: boolean
  distanceM: number
  room: number
  goodBuildUp: boolean
  specialFinish: boolean
}

/** Zone half width for this difficulty and shot context, within the configured limits. */
export function zoneHalfMs(diff: DifficultyId, c: ShotContext): { halfMs: number; tags: string[] } {
  const K = SHOT.context
  let h = SHOT.halfMs[diff]
  const tags: string[] = []
  if (c.firstTime) {
    h *= K.firstTime
    tags.push("DE PRIMEIRA")
  }
  if (c.distanceM > K.farM) {
    h *= K.far
    tags.push("DE LONGE")
  }
  if (c.room < K.markedRoom) {
    h *= K.marked
    tags.push("MARCADO")
  }
  if (c.goodBuildUp) {
    h *= K.goodBuildUp
    tags.push("JOGADA LIMPA")
  }
  if (c.specialFinish) h *= SHOT.specialFinishWiden
  return { halfMs: Math.round(Math.max(K.minHalfMs, Math.min(K.maxHalfMs, h))), tags }
}

/** Where the zone's middle falls: a whole number of beats after the note, never too close to now. */
export function zoneCenter(noteMs: number, now: number, diff: DifficultyId, beatMs: number): number {
  let c = noteMs + SHOT.leadBeats[diff] * beatMs
  while (c - now < SHOT.minTravelBeats * beatMs) c += beatMs
  return c
}

/** Precision of a confirm press (undefined = none given). */
export function precisionOf(pressAt: number | undefined, centerMs: number, halfMs: number): ShotPrecision {
  if (pressAt === undefined) return "impreciso"
  const r = Math.abs(pressAt - centerMs) / halfMs
  const T = SHOT.tiers
  return r <= T.perfeito ? "perfeito" : r <= T.excelente ? "excelente" : r <= T.bom ? "bom" : r <= T.regular ? "regular" : "impreciso"
}
