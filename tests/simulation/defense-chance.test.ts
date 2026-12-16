import { writeFileSync } from "node:fs"
import { expect, it } from "vitest"
import type { DifficultyId } from "../../src/config/difficulty.config"
import type { MatchSession } from "../../src/match/MatchSession"
import { isDefensiveAction } from "../../src/types/commands"
import { playMatch, type AgentKind } from "./agents"

/**
 * 0.11 P2 — defensive opportunity audit.
 * `DEFENSE_AUDIT=docs/audit/defesa-<rótulo>.json npx vitest run tests/simulation/defense-chance.test.ts`
 * Per defensive action (main notes, not the keeper): notes, share shown with the chance, PERFEITO
 * notes, and how many PERFEITO notes won the ball within 1.5 s (with and without the chance);
 * plus goals and recoveries per match. Classic and Reverse, three difficulties, perfect and good.
 */
it.skipIf(!process.env.DEFENSE_AUDIT)("defensive opportunity audit", () => {
  const out: Record<string, unknown> = {}
  for (const reverse of [false, true])
    for (const d of ["easy", "normal", "hard"] as DifficultyId[])
      for (const agent of ["perfect", "good"] as AgentKind[]) {
        const per: Record<string, { notes: number; chance: number; perfect: number; perfectChance: number; wonChance: number; wonNoChance: number }> = {}
        let goalsFor = 0, goalsAgainst = 0, recoveries = 0, matches = 0
        const gaps: Record<string, { shown: number[]; due: number[]; behind: number; n: number }> = {}
        for (let seed = 1; seed <= 10; seed++) {
          let hooked = false
          const dueWatch: { t: number; k: string; def: number; car: number }[] = []
          const watch: { until: number; action: string; chance: boolean }[] = []
          const s = playMatch(agent, seed, d, 180, 1000 / 60, true, (ss: MatchSession) => {
            const now = ss.state.timeMs
            while (watch.length && watch[0].until < now) watch.shift()
            for (let i = dueWatch.length - 1; i >= 0; i--) {
              const w = dueWatch[i]
              if (w.t > now) continue
              dueWatch.splice(i, 1)
              const a = ss.state.player(w.def)
              const b = ss.state.player(w.car)
              if (a && b) gaps[w.k].due.push(Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y))
            }
            if (hooked) return
            hooked = true
            ss.bus.on("COMMAND_CREATED", ({ command }) => {
              if (command.role === "sub" || !isDefensiveAction(command.action) || command.action === "save") return
              const k = command.context === "CONTESTED" ? "dividida" : command.action
              const r = (per[k] ??= { notes: 0, chance: 0, perfect: 0, perfectChance: 0, wonChance: 0, wonNoChance: 0 })
              r.notes++
              if ((command as { chance?: boolean }).chance) r.chance++
              // distance defender → carrier when the note appears, and at the note's time
              const def = ss.state.player(command.actorId)
              const car = ss.state.player(command.targetId)
              if (def && car) {
                const g = (gaps[k] ??= { shown: [], due: [], behind: 0, n: 0 })
                g.shown.push(Math.hypot(def.pos.x - car.pos.x, def.pos.y - car.pos.y))
                g.n++
                if (def.pos.x > car.pos.x + 1.5) g.behind++
                dueWatch.push({ t: command.idealMs, k, def: def.id, car: car.id })
              }
            })
            ss.bus.on("COMMAND_EVALUATED", ({ command, judgement }) => {
              if (command.role === "sub" || !isDefensiveAction(command.action) || command.action === "save" || judgement !== "perfect") return
              const k = command.context === "CONTESTED" ? "dividida" : command.action
              const r = per[k]
              if (!r) return
              const chance = !!(command as { chance?: boolean }).chance
              r.perfect++
              if (chance) r.perfectChance++
              watch.push({ until: ss.state.timeMs + 1500, action: k, chance })
            })
            ss.bus.on("POSSESSION_CHANGED", ({ side }) => {
              if (side !== 0 || ss.state.phase !== "play") return
              recoveries++
              const w = watch.shift()
              if (w) {
                if (w.chance) per[w.action].wonChance++
                else per[w.action].wonNoChance++
                watch.length = 0
              }
            })
          }, reverse)
          goalsFor += s.state.score[0]
          goalsAgainst += s.state.score[1]
          matches++
        }
        const q = (v: number[], p: number) => {
          const s = [...v].sort((a, b) => a - b)
          return s.length ? +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(1) : null
        }
        const dist = Object.fromEntries(Object.entries(gaps).map(([k, g]) => [k, { shown: [q(g.shown, 0.25), q(g.shown, 0.5), q(g.shown, 0.75)], due: [q(g.due, 0.25), q(g.due, 0.5), q(g.due, 0.75)], behindShare: +(g.behind / Math.max(1, g.n)).toFixed(2) }]))
        out[`${reverse ? "reverse" : "classic"}/${d}/${agent}`] = { goalsFor: +(goalsFor / matches).toFixed(2), goalsAgainst: +(goalsAgainst / matches).toFixed(2), recoveries: +(recoveries / matches).toFixed(1), per, gaps: dist }
      }
  writeFileSync(process.env.DEFENSE_AUDIT!, JSON.stringify(out, null, 1))
  expect(Object.keys(out).length).toBe(12)
}, 3_600_000)
