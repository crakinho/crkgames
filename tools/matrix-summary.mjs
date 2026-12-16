// 0.11 P2 — summary of the 1.512-match team matrix (tests/simulation/team-matrix.test.ts).
// node tools/matrix-summary.mjs <out.json> <shard-prefix> [baseline-prefix]
// Reads <prefix>-<team>.json for the 8 user teams; with a baseline, prints both side by side.
import { readFileSync, writeFileSync, existsSync } from "node:fs"

const [outFile, prefix, basePrefix] = process.argv.slice(2)
const TEAMS = ["bra", "arg", "ger", "ita", "esp", "fra", "jpn", "ned"]
const load = (p) => TEAMS.flatMap((t) => (existsSync(`${p}-${t}.json`) ? JSON.parse(readFileSync(`${p}-${t}.json`, "utf8")).rows : []))
const mean = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0)
const r2 = (x) => +x.toFixed(2)
const r3 = (x) => +x.toFixed(3)

function summarize(rows) {
  const by = (key) => {
    const m = new Map()
    for (const r of rows) {
      const k = key(r)
      m.set(k, [...(m.get(k) ?? []), r])
    }
    return m
  }
  const stats = (rs) => {
    const perf = rs.reduce((a, r) => a + (r.defPerfect ?? 0), 0)
    const chP = rs.reduce((a, r) => a + (r.defChancePerfect ?? 0), 0)
    return {
      n: rs.length,
      win: r3(rs.filter((r) => r.goalsFor > r.goalsAgainst).length / rs.length),
      draw: r3(rs.filter((r) => r.goalsFor === r.goalsAgainst).length / rs.length),
      loss: r3(rs.filter((r) => r.goalsFor < r.goalsAgainst).length / rs.length),
      gf: r2(mean(rs.map((r) => r.goalsFor))),
      ga: r2(mean(rs.map((r) => r.goalsAgainst))),
      accuracy: r2(mean(rs.map((r) => r.accuracy))),
      notesPerMin: r2(mean(rs.map((r) => r.notesPerMin))),
      recoveries: r2(mean(rs.map((r) => r.recoveries ?? 0))),
      defPerfectRecovered: perf ? r3(rs.reduce((a, r) => a + (r.defPerfectRecovered ?? 0), 0) / perf) : null,
      chanceShare: r3(rs.reduce((a, r) => a + (r.defChance ?? 0), 0) / Math.max(1, rs.reduce((a, r) => a + (r.defNotes ?? 0), 0))),
      chancePerfectRecovered: chP ? r3(rs.reduce((a, r) => a + (r.defChancePerfectRecovered ?? 0), 0) / chP) : null,
      savePerfect: rs.reduce((a, r) => a + (r.savePerfect ?? 0), 0),
      savePerfectGoal: rs.reduce((a, r) => a + (r.savePerfectGoal ?? 0), 0),
      wastedShare: r3(rs.reduce((a, r) => a + r.wasted, 0) / Math.max(1, rs.reduce((a, r) => a + r.mainSuccess, 0))),
      idle: r2(mean(rs.map((r) => r.idle))),
      unfinished: rs.filter((r) => !r.finished).length,
      invalid: rs.reduce((a, r) => a + r.invalid, 0),
    }
  }
  const group = (key) => Object.fromEntries([...by(key)].map(([k, rs]) => [k, stats(rs)]))
  // by user team and by opponent: perfect player on normal is the cleanest balance read; all players too
  return {
    all: stats(rows),
    byLevel: group((r) => `${r.difficulty}/${r.agent}`),
    byUserTeam: group((r) => r.home),
    byOpponent: group((r) => r.away),
    byUserTeamLevel: group((r) => `${r.home}/${r.difficulty}/${r.agent}`),
    byOpponentLevel: group((r) => `${r.away}/${r.difficulty}/${r.agent}`),
    byMatchup: group((r) => `${r.home}x${r.away}`),
  }
}

const cur = summarize(load(prefix))
const base = basePrefix ? summarize(load(basePrefix)) : null
writeFileSync(outFile, JSON.stringify({ current: cur, baseline: base }, null, 1))

const line = (k, a, b) => {
  const f = (s) => (s ? `V${(s.win * 100).toFixed(0).padStart(3)}% E${(s.draw * 100).toFixed(0).padStart(3)}% D${(s.loss * 100).toFixed(0).padStart(3)}%  GF ${s.gf.toFixed(2)} GA ${s.ga.toFixed(2)} rec ${s.recoveries.toFixed(1)}` : "")
  console.log(k.padEnd(26), f(a), b ? "  | base " + f(b) : "")
}
console.log("== all");
line("all", cur.all, base?.all)
console.log("== by difficulty/player")
for (const k of Object.keys(cur.byLevel)) line(k, cur.byLevel[k], base?.byLevel[k])
console.log("== by user team")
for (const k of Object.keys(cur.byUserTeam)) line(k, cur.byUserTeam[k], base?.byUserTeam[k])
console.log("== by opponent")
for (const k of Object.keys(cur.byOpponent)) line(k, cur.byOpponent[k], base?.byOpponent[k])
console.log("== defense", JSON.stringify({ chanceShare: cur.all.chanceShare, chancePerfectRecovered: cur.all.chancePerfectRecovered, defPerfectRecovered: cur.all.defPerfectRecovered, baseDefPerfectRecovered: base?.all.defPerfectRecovered, savePerfect: cur.all.savePerfect, savePerfectGoal: cur.all.savePerfectGoal, wasted: cur.all.wastedShare, unfinished: cur.all.unfinished, invalid: cur.all.invalid }))
