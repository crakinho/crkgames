import type { MatchSession } from "../match/MatchSession"

/** Human-readable snapshot of the simulation (debug overlay and logs). */
export function describeState(session: MatchSession): string[] {
  const s = session.state
  const b = s.ball
  const sp = s.setPiece
  const carrier = s.carrier
  return [
    `fase ${s.phase}${sp ? ` (${sp.kind} ${sp.stage})` : ""}  relógio ${s.minute.toFixed(1)}'  placar ${s.score.join("-")}`,
    `posse ${s.possession ?? "-"}  portador ${carrier ? carrier.name : "-"}  momentum ${s.momentum.toFixed(0)}  combo ${session.rhythm.combo.combo}`,
    `bola ${b.pos.x.toFixed(1)},${b.pos.y.toFixed(1)} z${b.z.toFixed(1)} ${b.state}${b.flight ? " " + b.flight.kind + (b.flight.shotOutcome ? ":" + b.flight.shotOutcome : "") : ""}`,
    `contexto ${s.context}  intensidade ${s.intensity}  sequência de erros ${s.errorStreak}  integridade ${s.integrity.toFixed(0)}  ameaça ${s.threat.toFixed(0)}`,
    `último desvio ${session.rhythm.lastDeltaMs}ms  ghosts ${session.rhythm.stats.ghost}`,
    `estados ${s.players.map((p) => p.ai[0]).join("")}`,
    s.lines ? `groove: setor ${s.sector.index} (lado ${s.sector.side})  rupturas ${s.telemetry.lineBreaks.length}  linhas ${s.lines.map((t) => t.lines.map((l) => l.anchor.toFixed(0)).join("/")).join(" | ")}` : "modo clássico",
  ]
}
