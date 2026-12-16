import { FIELD, HALF_L, HALF_W } from "../config/field.config"
import { clamp } from "../core/math/Geometry"
import { closest } from "../football/ai/TeamAI"
import type { Player } from "../football/entities/Player"
import { attackGoalX, ownGoalX } from "../football/tactics/FieldZones"
import type { MatchState } from "../match/MatchState"
import { other, type TeamSide, type Vec2 } from "../types/football"
import type { SetPieceKind } from "../types/match"

const place = (p: Player, x: number, y: number): void => {
  p.ai = "setPiece"
  p.target.x = clamp(x, -1, FIELD.length + 1)
  p.target.y = clamp(y, -1, FIELD.width + 1)
  p.arriveBy = 0
  p.cap = p.maxSpeed * 0.9
}

/** Chooses who takes a restart. */
export function chooseTaker(state: MatchState, kind: SetPieceKind, side: TeamSide, spot: Vec2): Player {
  const team = state.teamPlayers(side)
  if (kind === "goalKick") return state.teams[side].keeper
  if (kind === "kickoff") return team.find((p) => p.role === "ST") ?? team[9]
  if (kind === "penalty") return team.find((p) => p.role === "ST") ?? team[8]
  if (kind === "corner") {
    const wing = team.filter((p) => p.role === "RW" || p.role === "LW" || p.role === "AM")
    return closest(wing.length ? wing : team, spot.x, spot.y, 1)[0]
  }
  return closest(team.filter((p) => !p.isKeeper), spot.x, spot.y, 1)[0]
}

/** Where the restart is taken from. */
export function restartSpot(kind: SetPieceKind, side: TeamSide, at: Vec2): Vec2 {
  switch (kind) {
    case "kickoff":
      return { x: HALF_L, y: HALF_W }
    case "throwIn":
      return { x: clamp(at.x, 1, FIELD.length - 1), y: at.y < HALF_W ? 0 : FIELD.width }
    case "corner": {
      const gx = attackGoalX(side)
      return { x: gx === 0 ? 0.5 : FIELD.length - 0.5, y: at.y < HALF_W ? 0.5 : FIELD.width - 0.5 }
    }
    case "goalKick": {
      const gx = ownGoalX(side)
      return { x: gx === 0 ? FIELD.goalAreaDepth : FIELD.length - FIELD.goalAreaDepth, y: HALF_W + (at.y < HALF_W ? -4 : 4) }
    }
    case "penalty": {
      const gx = attackGoalX(side)
      return { x: gx === 0 ? FIELD.penaltySpot : FIELD.length - FIELD.penaltySpot, y: HALF_W }
    }
    default:
      return { x: clamp(at.x, 1, FIELD.length - 1), y: clamp(at.y, 1, FIELD.width - 1) }
  }
}

/** Moves players into a believable shape for the restart. The taker walks to the spot. */
export function layoutSetPiece(state: MatchState, kind: SetPieceKind, side: TeamSide, spot: Vec2, taker: Player): void {
  const att = state.teamPlayers(side)
  const def = state.teamPlayers(other(side))
  const dirA = side === 0 ? 1 : -1
  for (const p of state.players) {
    p.ai = "formation"
    p.arriveBy = 0
  }
  const behind = (spot.x - dirA * 0.6) as number
  place(taker, kind === "throwIn" ? spot.x : behind, kind === "throwIn" ? spot.y + (spot.y === 0 ? -0.4 : 0.4) : spot.y)
  if (kind === "kickoff") {
    for (const s of [0, 1] as TeamSide[]) {
      for (const p of state.teamPlayers(s)) {
        if (p === taker) continue
        const pos = state.formations[s].kickoffPosition(p.slot, s, p.role, s === side)
        place(p, pos.x, pos.y)
      }
    }
    return
  }
  if (kind === "corner") {
    const gx = attackGoalX(side)
    const box = att.filter((p) => p !== taker && (p.role === "ST" || p.role === "AM" || p.role === "CM" || p.role === "CB" || p.role === "LW" || p.role === "RW")).slice(0, 5)
    box.forEach((p, i) => place(p, gx - dirA * (6 + (i % 3) * 3), HALF_W - 6 + i * 3))
    const markers = def.filter((p) => !p.isKeeper).sort((a, b) => Math.abs(a.pos.x - gx) - Math.abs(b.pos.x - gx)).slice(0, 6)
    markers.forEach((p, i) => place(p, gx - dirA * (4 + (i % 3) * 3.5), HALF_W - 7 + i * 2.8))
    const gk = state.teams[other(side)].keeper
    place(gk, gx - dirA * 0.8, HALF_W + (spot.y < HALF_W ? -1 : 1))
    return
  }
  if (kind === "penalty") {
    const gx = attackGoalX(side)
    const edge = gx - dirA * (FIELD.penaltyDepth + 2)
    let i = 0
    for (const p of state.players) {
      if (p === taker || p.isKeeper) continue
      place(p, edge - dirA * (i % 2) * 2.5, HALF_W - 18 + (i % 10) * 4)
      i++
    }
    place(state.teams[other(side)].keeper, gx - dirA * 0.4, HALF_W)
    place(state.teams[side].keeper, ownGoalX(side) + dirA * 4, HALF_W)
    place(taker, spot.x - dirA * 1.2, spot.y)
    return
  }
  if (kind === "freeKick") {
    for (const p of def) {
      const d = Math.hypot(p.pos.x - spot.x, p.pos.y - spot.y)
      if (d < 9.2 && !p.isKeeper) {
        const k = 9.5 / Math.max(0.5, d)
        place(p, spot.x + (p.pos.x - spot.x) * k, spot.y + (p.pos.y - spot.y) * k)
      }
    }
  }
}
