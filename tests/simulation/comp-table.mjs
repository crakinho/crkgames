// Prints a compact table from one or more competitive-matrix JSON files (node tests/simulation/comp-table.mjs a.json [b.json])
import { readFileSync } from "node:fs"

const files = process.argv.slice(2)
const data = files.map((f) => JSON.parse(readFileSync(f, "utf8")))
const f = (x, d = 2) => (x === undefined || x === null ? "-" : typeof x === "number" ? x.toFixed(d) : String(x))
for (const [i, d] of data.entries()) {
  console.log(`\n== ${files[i]} (n per cell = ${d.seeds.length}, ${d.durationSec}s)`)
  console.log("cell".padEnd(22), "win  loss GF   GA   acc   shF  shA  g/sh  bars  tiers")
  for (const [k, v] of Object.entries(d.summary)) {
    const tiers = v.shotTiers ? Object.entries(v.shotTiers).map(([t, n]) => `${t.slice(0, 3)}:${n}`).join(" ") : ""
    console.log(
      k.padEnd(22),
      f(v.winRate),
      f(v.lossRate),
      f(v.goalsFor.mean, 2),
      f(v.goalsAgainst.mean, 2),
      f(v.accuracy.mean, 1),
      f(v.shotsFor.mean, 1),
      f(v.shotsAgainst.mean, 1),
      f(v.goalsPerShot, 3),
      f(v.shotBars?.mean ?? v.shotBars, 1),
      tiers,
    )
  }
}
