export interface Vec2 {
  x: number
  y: number
}

/** 0 = the human player's team (attacks +x), 1 = the opponent (attacks -x). */
export type TeamSide = 0 | 1
export const other = (s: TeamSide): TeamSide => (s === 0 ? 1 : 0)
export const attackDir = (s: TeamSide): 1 | -1 => (s === 0 ? 1 : -1)

export type Role = "GK" | "RB" | "CB" | "LB" | "DM" | "CM" | "AM" | "ST" | "RW" | "LW"

export type BodyType = "normal" | "tall" | "stocky"
export type HairStyle = "short" | "buzz" | "afro" | "long" | "topete" | "curly" | "bigode"

export interface PlayerAppearance {
  body: BodyType
  hair: HairStyle
  skin: string
  hairColor: string
}

export interface PlayerData {
  number: number
  name: string
  role: Role
  speed: number
  appearance: PlayerAppearance
}

export interface Kit {
  shirt: string
  shirtShade: string
  trim: string
  shorts: string
  shortsShade: string
  socks: string
  socksShade: string
  gloves?: string
  /** Vertical stripes on the shirt body (big arcade athletes only). */
  stripe?: string
}

/** 0.11: a team's tactical leanings when the CPU plays it (added to the difficulty's tactics). */
export interface TeamStyle {
  /** Forward intent of its passes (added to the CPU's base verticality). */
  vertical: number
  /** Metres added to the distance from its goal where two players press. */
  press: number
  /** Metres added to its long-shot range (only where the difficulty allows long shots). */
  longShot: number
}

export interface TeamData {
  /** Rhythmic identity (Rhythm Playbook): two schools, motif, favoured special. */
  rhythm?: import("../rhythm/playbook/profiles").RhythmProfile
  id: string
  name: string
  short: string
  crest: string
  /** One line for the selection screen (0.11). */
  description?: string
  /** Tactical leanings (0.11). */
  style?: TeamStyle
  /** Alternative kit, worn when the colours clash with the opponent's (0.11). */
  alt?: { kit: Kit; arcade?: Kit }
  /** Set at match time when the alternative kit is worn (sprites are cached per variant). */
  kitVariant?: "alt"
  kit: Kit
  keeperKit: Kit
  /** Saturated kits for the Reverse Highway arcade look (falls back to kit / keeperKit). */
  arcade?: { kit: Kit; keeperKit: Kit }
  formation: string
  /** Line formation for the Tactical Groove mode (see config/formation.config.ts). */
  lineFormation?: string
  players: PlayerData[]
}

export type AnimState =
  | "idle" | "run" | "runBall" | "pass" | "receive" | "shoot" | "slide" | "tackle"
  | "fall" | "header" | "dive" | "celebrate" | "throw" | "ready" | "skill" | "duel" | "guard" | "windup"

export type BallState =
  | "possessed" | "groundPass" | "airPass" | "shot" | "loose" | "contested" | "keeperSave" | "out" | "inGoal" | "dead"

/**
 * 0.12 tactical intention of an athlete (what he is trying to do, for movement and diagnosis):
 * keep his position, offer support, create a passing lane, attack depth, open the width, press,
 * mark a lane, cover, intercept, recover (run back behind the ball) or wait.
 */
export type Intent = "hold" | "support" | "lane" | "depth" | "width" | "press" | "mark" | "cover" | "intercept" | "recover" | "wait" | "ball" | "set"

export type AiState =
  | "formation" | "press" | "contest" | "support" | "receive" | "carry" | "dribble" | "chase"
  | "keeper" | "setPiece" | "celebrate" | "taker" | "recover" | "lunge"
