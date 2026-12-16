import type { Role } from "../../types/football"

export const isDefender = (r: Role): boolean => r === "RB" || r === "CB" || r === "LB"
export const isMidfielder = (r: Role): boolean => r === "DM" || r === "CM" || r === "AM"
export const isForward = (r: Role): boolean => r === "ST" || r === "RW" || r === "LW"
export const isWide = (r: Role): boolean => r === "RB" || r === "LB" || r === "RW" || r === "LW"

/** How far forward a role pushes when the team has the ball (meters). */
export const ATTACK_PUSH: Record<Role, number> = { GK: 0, RB: 14, CB: 8, LB: 14, DM: 10, CM: 14, AM: 16, ST: 16, RW: 18, LW: 18 }
/** Width multiplier when attacking (wingers and fullbacks open the field). */
export const ATTACK_WIDTH: Record<Role, number> = { GK: 1, RB: 1.15, CB: 1, LB: 1.15, DM: 1, CM: 1.05, AM: 1.05, ST: 1, RW: 1.2, LW: 1.2 }
