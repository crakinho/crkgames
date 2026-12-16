import { readFileSync } from "node:fs"
import { expect, it } from "vitest"
import { replay, type ReplayRecord } from "../../src/match/MatchReplay"

/**
 * `REPLAY_FILE=partida.json npx vitest run tests/simulation/replay-file.test.ts`: plays a recorded
 * match again (the value of localStorage "perfect90.replay.last", saved as a file) and checks it
 * comes out identical. Differences of catalog or tuning are reported, not hidden.
 */
it.skipIf(!process.env.REPLAY_FILE)("replay of a recorded match", () => {
  const rec = JSON.parse(readFileSync(process.env.REPLAY_FILE!, "utf8")) as ReplayRecord
  const r = replay(rec)
  const s = r.session.state
  console.log(JSON.stringify({ same: r.same, warnings: r.warnings, score: s.score, notes: s.telemetry.notes.length, phrases: s.telemetry.playbook.started.length }))
  expect(r.warnings).toEqual([])
  expect(r.same).toBe(true)
})
