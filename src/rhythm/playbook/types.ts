import type { DifficultyId } from "../../config/difficulty.config"
import type { SpecialKind } from "../../config/special.config"
import type { ActionId, NoteKind } from "../../types/commands"
import type { SetPieceKind } from "../../types/match"

/**
 * Rhythm Playbook (0.9): authored phrases as versioned data, independent of the renderer.
 * A phrase is a short musical chart (1–8 bars) of semantic football actions; the physical column
 * of each note comes from the action (ACTION_LANE), never the other way round.
 */
export type PhraseCategory = "construcao" | "dribles" | "contra" | "finalizacao" | "recuperacao" | "critica" | "especial" | "bola-parada"

/** Semantic actions in the chart notation (P C CH D attack; M PR CA DU defense; DEF goalkeeper). */
export type Act = "P" | "C" | "CH" | "D" | "M" | "PR" | "CA" | "DU" | "DEF"

export const ACT_ACTION: Record<Act, ActionId> = { P: "pass", C: "carry", CH: "shot", D: "dribble", M: "mark", PR: "press", CA: "slide", DU: "duel", DEF: "save" }
export const ATTACK_ACTS: Act[] = ["P", "C", "CH", "D"]
export const DEFENSE_ACTS: Act[] = ["M", "PR", "CA", "DU", "DEF"]

export type PhraseSide = "attack" | "defense" | "critical"

/** One note of a chart, in steps (subdivisions of the beat) from the start of the phrase. */
export interface ChartNote {
  step: number
  act: Act
  /** Second action of a chord (pressed together). */
  act2?: Act
  /** Hold length in steps. */
  len?: number
  /** Executes the phrase's special (gold note). */
  special?: boolean
  /** Safe interruption point: the phrase may end right before this note. */
  safe?: boolean
}

export interface Chart {
  notes: ChartNote[]
}

/** When a phrase makes sense: read from the match at the moment it is chosen. */
export interface Preconditions {
  /** Progress toward the attacked goal (0 own line .. 105 goal line), of the ball for attack, of the opponent carrier toward our goal for defense. */
  zone?: [number, number]
  /** Ball far from the middle (crosses). */
  wing?: boolean
  /** An opponent within 9 m in front of the carrier (dribbles). */
  marker?: boolean
  /** Nobody within 6 m in front (runs). */
  space?: boolean
  /** At least this many teammates ahead of the ball (passing phrases). */
  receivers?: number
  /** Just won the ball (counter-attacks). */
  counter?: boolean
  /** Shot plausible from where the phrase starts (or will be soon). */
  shot?: boolean
  /** Danger: the opponent carrier this close to our goal (m). */
  danger?: number
  /** Only from a restart of these kinds. */
  setPiece?: SetPieceKind[]
  /** Special meter full. */
  meter?: boolean
}

export interface PhraseDef {
  id: string
  name: string
  category: PhraseCategory
  /** Family: shares the musical motif and counts for anti-repetition. */
  family: string
  version: number
  side: PhraseSide
  /** Length in beats (4/4). */
  beats: number
  meter: "4/4"
  /** Steps per beat in the charts (2 = eighth notes). */
  subdivision: number
  pre: Preconditions
  charts: Record<DifficultyId, Chart>
  /** Where to go next: categories preferred after a clean / a broken phrase. */
  exits: { success: PhraseCategory[]; error: PhraseCategory[] }
  /** Musical motif id (MOTIFS). */
  signature: string
  /** Base selection weight. */
  weight: number
  /** Special phrases: which move the gold note executes. */
  special?: SpecialKind
  /** Fallback phrases are allowed when nothing else is valid. */
  fallback?: boolean
  /**
   * 0.10: authored variations of the same phrase ("B", ...). Each keeps the skeleton of the base
   * chart at every difficulty (main actions, their steps, holds, chords, first-time finishes) and
   * only moves the ornaments (touches, feints, closing-down steps). The base is variation "A".
   */
  variants?: PhraseVariant[]
}

export interface PhraseVariant {
  id: string
  version: number
  charts: Record<DifficultyId, Chart>
}

/** Note kinds the engine knows (tap, hold, double, chord, burst) and the hold + tap overlap. */
export type EngineKind = Exclude<NoteKind, never>

export interface CompiledSub {
  step: number
  act: Act
  kind: "tap" | "double" | "burst"
  role: "recv" | "touch" | "feint" | "close" | "prep"
}

/** A main note and the phrase notes attached to it: one football action. */
export interface Segment {
  step: number
  act: Act
  kind: "tap" | "hold" | "chord" | "double" | "burst"
  act2?: Act
  /** hold length in steps */
  len?: number
  special?: boolean
  safe: boolean
  subs: CompiledSub[]
  /** First-time finish (the ball arrives at this note). */
  firstTime?: boolean
}
