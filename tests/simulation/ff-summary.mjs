// Summary of the Football First measurements: node tests/simulation/ff-summary.mjs before.json [after.json]
import { readFileSync } from "node:fs"

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
const f = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "-")

function summary(rows) {
  const groups = {}
  for (const r of rows) (groups[r.difficulty] ??= []).push(r)
  const out = {}
  const cells = {}
  for (const r of rows) (cells[r.difficulty + "/" + r.profile] ??= []).push(r)
  for (const [k, g] of Object.entries(cells)) {
    out["celula " + k] = `gols ${f(mean(g.map((r) => r.goals[0])))}x${f(mean(g.map((r) => r.goals[1])))} · chutes ${f(mean(g.map((r) => r.shots[0])), 1)}x${f(mean(g.map((r) => r.shots[1])), 1)} · GC ${f(mean(g.map((r) => r.bigChances[0])), 1)}x${f(mean(g.map((r) => r.bigChances[1])), 1)} · sem pên ${f((g.filter((r) => r.penalties.length === 0).length / g.length) * 100, 0)}%`
  }
  for (const [k, g] of Object.entries({ ...groups, todas: rows })) {
    const pens = g.flatMap((r) => r.penalties)
    const scored = pens.filter((p) => p.outcome === "goal").length
    const holds = [0, 1, 2, 3].map((l) => mean(g.map((r) => r.holdsLane[l] / Math.max(1, r.notesLane[l]))))
    const causes = {}
    for (const r of g) for (const [c, n] of Object.entries(r.foulCauses ?? {})) causes[c] = (causes[c] ?? 0) + n
    const byProfile = {}
    for (const r of g) (byProfile[r.profile] ??= []).push(r)
    const rec = [{}, {}]
    for (const r of g) for (const sd of [0, 1]) for (const [c, n] of Object.entries(r.recoveries?.[sd] ?? {})) rec[sd][c] = +(((rec[sd][c] ?? 0) + n / g.length)).toFixed(2)
    out[k] = {
      ataquesUsuario: f(mean(g.map((r) => r.attacks?.[0] ?? NaN)), 1),
      ataquesCPU: f(mean(g.map((r) => r.attacks?.[1] ?? NaN)), 1),
      movimentosCPU: f(mean(g.map((r) => r.cpuMoves ?? NaN)), 1),
      possesCPU: f(mean(g.map((r) => r.cpuPossessions)), 1),
      duracaoPosseCPU: f(mean(g.map((r) => r.cpuPossessionS)), 1) + " s",
      recuperacoesUsuarioPorPartida: rec[0],
      recuperacoesCPUPorPartida: rec[1],
      partidas: g.length,
      golsUsuario: f(mean(g.map((r) => r.goals[0]))),
      golsCPU: f(mean(g.map((r) => r.goals[1]))),
      golsTotal: f(mean(g.map((r) => r.goals[0] + r.goals[1]))),
      chutesUsuario: f(mean(g.map((r) => r.shots[0])), 1),
      chutesCPU: f(mean(g.map((r) => r.shots[1])), 1),
      grandesChancesUsuario: f(mean(g.map((r) => r.bigChances[0])), 1),
      grandesChancesCPU: f(mean(g.map((r) => r.bigChances[1])), 1),
      alternancias: f(mean(g.map((r) => r.alternations)), 1),
      posseUsuario: f(mean(g.map((r) => r.possessionShare)) * 100, 0) + "%",
      faltas: f(mean(g.map((r) => r.fouls)), 2),
      penaltisPorPartida: f(pens.length / g.length, 2),
      semPenalti: f((g.filter((r) => r.penalties.length === 0).length / g.length) * 100, 0) + "%",
      penaltisUsuario: pens.filter((p) => p.side === 0).length,
      penaltisCPU: pens.filter((p) => p.side === 1).length,
      conversao: pens.length ? f((scored / pens.length) * 100, 0) + "%" : "-",
      conversaoPorTier: Object.fromEntries(Object.entries(pens.reduce((a, p) => ((a[p.tier ?? "?"] ??= [0, 0]), a[p.tier ?? "?"][0]++, p.outcome === "goal" && a[p.tier ?? "?"][1]++, a), {})).map(([t, [n, g2]]) => [t, `${g2}/${n}`])),
      faltasDuplicadas: g.reduce((a, r) => a + r.duplicateFouls, 0),
      holdPorPista: holds.map((h) => f(h * 100, 1) + "%"),
      holdElegiveisPorPista: [0, 1, 2, 3].map((l) => f(mean(g.filter((r) => r.holdShare).map((r) => r.holdShare[l])) * 100, 1) + "%"),
      holdPorAcao: g.reduce((a, r) => { for (const [k, n] of Object.entries(r.holdBy ?? {})) a[k] = (a[k] ?? 0) + n; return a }, {}),
      acordes: f(mean(g.map((r) => r.chords)), 1),
      causasFalta: causes,
      golsBolaRolando: f(mean(g.map((r) => (r.openGoals ? r.openGoals[0] + r.openGoals[1] : NaN)))),
      golsBolaRolandoUsuarioCPU: f(mean(g.map((r) => r.openGoals?.[0] ?? NaN))) + " x " + f(mean(g.map((r) => r.openGoals?.[1] ?? NaN))),
      jogadasCPUContidas: f(mean(g.map((r) => r.movesHeld ?? NaN)), 2),
      jogadasCPUEncerradas: f(mean(g.map((r) => r.movesStopped ?? NaN)), 2),
      ultimoPasse: f(mean(g.map((r) => r.finalBalls?.[0] ?? NaN)), 2) + " x " + f(mean(g.map((r) => r.finalBalls?.[1] ?? NaN)), 2),
      faixasChute: [0, 1].map((sd) => { const a = {}; for (const r of g) for (const [k, n] of Object.entries(r.bands?.[sd] ?? {})) a[k] = +((a[k] ?? 0) + n / g.length).toFixed(2); return a }),
      origensFinalizacao: [0, 1].map((sd) => { const a = {}; for (const r of g) for (const [k, n] of Object.entries(r.finishes?.[sd] ?? {})) a[k] = +((a[k] ?? 0) + n / g.length).toFixed(2); return a }),
      pares: g.reduce((a, r) => { for (const [k, n] of Object.entries(r.pairs ?? {})) a[k] = +((a[k] ?? 0) + n / g.length).toFixed(2); return a }, {}),
      notasCanceladas: f(mean(g.map((r) => r.cancelled)), 1),
      placares: Object.entries(g.reduce((a, r) => { const k = r.goals[0] + "-" + r.goals[1]; a[k] = (a[k] ?? 0) + 1; return a }, {})).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k, n]) => k + ":" + n).join(" "),
      semGolCPU: f((g.filter((r) => r.goals[1] === 0).length / g.length) * 100, 0) + "%",
      zeroAZero: g.filter((r) => r.goals[0] + r.goals[1] === 0).length,
      porPerfil: Object.fromEntries(Object.entries(byProfile).map(([p, rr]) => [p, `gols ${f(mean(rr.map((r) => r.goals[0])))}x${f(mean(rr.map((r) => r.goals[1])))} · chutes ${f(mean(rr.map((r) => r.shots[0])), 1)}x${f(mean(rr.map((r) => r.shots[1])), 1)} · pên ${f(mean(rr.map((r) => r.penalties.length)), 2)}`])),
    }
  }
  return out
}

for (const file of process.argv.slice(2)) {
  console.log("=== " + file)
  console.log(JSON.stringify(summary(JSON.parse(readFileSync(file, "utf8"))), null, 1))
}
