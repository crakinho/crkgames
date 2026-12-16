import { writeFileSync } from "node:fs"
import { it } from "vitest"
import { DIFFICULTIES, type DifficultyId } from "../../src/config/difficulty.config"
import { MusicalCommandScheduler } from "../../src/rhythm/MusicalCommandScheduler"
import { deliberateDefensiveErrors, playMatch, type AgentKind } from "./agents"
import { MatchMetrics } from "./metrics"

/**
 * Evidence report (REPORT=1 npm run sim:report): every agent profile on every difficulty,
 * both simulations, written to docs/SIM_REPORT.md. Skipped in the normal test run.
 */
const SEEDS = [1, 2, 3]
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const f1 = (x: number) => x.toFixed(1)

it.runIf(process.env.REPORT === "1")("simulation report", () => {
  const out: string[] = ["# Relatório de simulação", "", "Partidas headless de 3 minutos, seeds " + SEEDS.join(", ") + ". Gerado por `npm run sim:report`.", ""]
  for (const groove of [true, false]) {
    out.push(`## ${groove ? "Tactical Groove (0.4)" : "Clássico (0.3)"}`, "")
    out.push("| Dificuldade | Agente | Placar (média) | Gols pró / contra | Chutes pró / contra | Rupturas de linha (pró / contra) | 1ª ameaça (s) | Recuperação média (s) | Intervalo entre notas méd / máx (ms) | Notas na grade | Aglomeração média / máx (≤10 m) | Maior passo (m) |", "|---|---|---|---|---|---|---|---|---|---|---|---|")
    for (const d of ["easy", "normal", "hard"] as DifficultyId[]) {
      const grid = new MusicalCommandScheduler(d)
      for (const a of ["perfect", "good", "intermediate", "absent", "random", "spam"] as AgentKind[]) {
        const rows = SEEDS.map((seed) => {
          let m: MatchMetrics | null = null
          let onGrid = 0
          let notes = 0
          const s = playMatch(a, seed, d, 180, 1000 / 60, groove, (ss) => {
            if (!m) {
              m = new MatchMetrics(ss)
              ss.bus.on("COMMAND_CREATED", ({ command }) => {
                notes++
                if (grid.onGrid(command.idealMs)) onGrid++
              })
            }
            m.sample()
          })
          const sum = s.summary()
          const t = s.state.telemetry
          return { sum, t, m: m!, grid: notes ? onGrid / notes : 0 }
        })
        const g0 = rows.map((r) => r.sum.score[0])
        const g1 = rows.map((r) => r.sum.score[1])
        const gaps = rows.flatMap((r) => r.t.noteGaps)
        out.push(`| ${DIFFICULTIES[d].label} | ${a} | ${rows.map((r) => r.sum.score.join("–")).join(", ")} | ${f1(avg(g0))} / ${f1(avg(g1))} | ${f1(avg(rows.map((r) => r.sum.teams[0].shots)))} / ${f1(avg(rows.map((r) => r.sum.teams[1].shots)))} | ${f1(avg(rows.map((r) => r.t.lineBreaks.filter((x) => x.side === 0).length)))} / ${f1(avg(rows.map((r) => r.t.lineBreaks.filter((x) => x.side === 1).length)))} | ${rows.map((r) => (r.m.threatFirstMs < 0 ? "—" : f1(r.m.threatFirstMs / 1000))).join(", ")} | ${f1(avg(rows.flatMap((r) => r.m.recoveries)) / 1000)} | ${Math.round(avg(gaps))} / ${gaps.length ? Math.max(...gaps) : 0} | ${groove ? Math.round(avg(rows.map((r) => r.grid)) * 100) + "%" : "—"} | ${f1(avg(rows.map((r) => r.m.crowdAvg)))} / ${Math.max(...rows.map((r) => r.m.crowdMax))} | ${Math.max(...rows.map((r) => r.m.maxStep)).toFixed(2)} |`)
      }
    }
    out.push("")
  }
  out.push("## Erros defensivos deliberados (Tactical Groove)", "", "Agente perfeito que erra N notas defensivas seguidas e depois volta a acertar; 6 seeds. C = chance clara, G = gol, ✓ = defesa crítica perfeita segurou.", "", "| Dificuldade | N | Defesa crítica falha | Defesa crítica perfeita |", "|---|---|---|---|")
  const W: Record<DifficultyId, number> = { easy: 22000, normal: 17000, hard: 14000 }
  for (const d of ["easy", "normal", "hard"] as DifficultyId[])
    for (let n = 1; n <= 6; n++) {
      const fail = [1, 2, 3, 4, 5, 6].map((seed) => deliberateDefensiveErrors(n, seed, d, true, W[d]))
      const ok = [1, 2, 3, 4, 5, 6].map((seed) => deliberateDefensiveErrors(n, seed, d, false, W[d]))
      const cell = (xs: typeof fail) => xs.map((x) => (x.chance ? "C" : "·") + (x.goal ? "G" : x.saveResult === "catch" ? "✓" : "·")).join(" ")
      out.push(`| ${DIFFICULTIES[d].label} | ${n} | ${cell(fail)} | ${cell(ok)} |`)
    }
  writeFileSync("docs/SIM_REPORT.md", out.join("\n") + "\n")
  console.log(out.join("\n"))
}, 900_000)
