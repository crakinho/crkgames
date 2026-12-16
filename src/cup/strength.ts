import { CUP } from "../config/cup.config"
import { TEAMS, teamById } from "../data"
import { rawTraits } from "../data/teamTraits"
import type { TeamData } from "../types/football"

/**
 * Attack and defence indices for the matches simulated off the pitch. No invented ratings: each
 * index reads the team's own data (squad speed by line and what its phrases play), as a z-score
 * against the other teams, turned into a small factor around 1 (CUP.sim.spread per deviation).
 */
export interface TeamStrength {
  attack: number
  defence: number
  /** Attack z-score (also used by the rhythm duel). */
  attackZ: number
}

const ATT_ROLES = new Set(["AM", "ST", "RW", "LW", "CM"])
const DEF_ROLES = new Set(["GK", "RB", "CB", "LB", "DM"])

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
const z = (v: number, all: number[]) => {
  const m = mean(all)
  const sd = Math.sqrt(mean(all.map((x) => (x - m) ** 2))) || 1
  return (v - m) / sd
}

function readings(t: TeamData) {
  const tr = rawTraits(t)
  return {
    attSpeed: mean(t.players.filter((p) => ATT_ROLES.has(p.role)).map((p) => p.speed)),
    defSpeed: mean(t.players.filter((p) => DEF_ROLES.has(p.role)).map((p) => p.speed)),
    attPlay: tr.rush + tr.power + tr.trick + tr.precision,
    wall: tr.wall,
  }
}

let cache: Map<string, TeamStrength> | null = null

export function strengthOf(id: string): TeamStrength {
  if (!cache) {
    cache = new Map()
    const r = TEAMS.map((t) => ({ id: t.id, ...readings(t) }))
    const col = (k: "attSpeed" | "defSpeed" | "attPlay" | "wall") => r.map((x) => x[k])
    const { spread, min, max } = CUP.sim
    const clamp = (v: number) => Math.min(max, Math.max(min, v))
    for (const x of r) {
      const attackZ = (z(x.attSpeed, col("attSpeed")) + z(x.attPlay, col("attPlay"))) / 2
      const defZ = (z(x.defSpeed, col("defSpeed")) + z(x.wall, col("wall"))) / 2
      cache.set(x.id, { attack: clamp(1 + spread * attackZ), defence: clamp(1 + spread * defZ), attackZ })
    }
  }
  return cache.get(teamById(id).id)!
}
