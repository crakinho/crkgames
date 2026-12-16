import { FIELD, HALF_W } from "../config/field.config"
import { givePossession } from "../match/PossessionSystem"
import { scoreGoal } from "../match/GoalSystem"
import { setMomentum } from "../match/MomentumSystem"
import type { MatchSession } from "../match/MatchSession"
import { other } from "../types/football"

/** Development-only shortcuts (debug mode): force events and states. Keys 1-9. */
export function runDebugCommand(session: MatchSession, code: string): string | null {
  const s = session.state
  const ev = session.events
  const ctx = session.ctx
  switch (code) {
    case "Digit1":
      scoreGoal(ctx, 0, s.teams[0].players[8].id)
      ev.startGoal(0, s.teams[0].players[8].id)
      return "gol forçado"
    case "Digit2":
      ev.startSetPiece("corner", 0, { x: FIELD.length, y: 2 }, "debug")
      return "escanteio"
    case "Digit3":
      ev.startSetPiece("throwIn", 0, { x: s.ball.pos.x, y: 0 }, "debug")
      return "lateral"
    case "Digit4":
      ev.startSetPiece("goalKick", 0, { x: 0, y: HALF_W }, "debug")
      return "tiro de meta"
    case "Digit5":
      ev.startFoul(0, { x: 70, y: 30 }, false)
      return "falta"
    case "Digit6":
      ev.startFoul(0, { x: 95, y: HALF_W }, true)
      return "pênalti"
    case "Digit7": {
      const side = other(s.possession ?? 1)
      const p = s.teams[side].players[6]
      s.ball.place({ x: p.pos.x + 0.5, y: p.pos.y })
      givePossession(ctx, p)
      return "posse trocada"
    }
    case "Digit8":
      setMomentum(ctx, 100)
      return "momentum 100"
    case "Digit9":
      setMomentum(ctx, 0)
      return "momentum 0"
    case "Digit0":
      // jumps to the end of the current period (regular time, or the extra time)
      s.clockMs = s.durationMs + (s.goldenGoal ? s.extraTimeMs : 0)
      return "fim do tempo"
  }
  return null
}
