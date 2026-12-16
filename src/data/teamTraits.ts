import { PLAYBOOK } from "../config/playbook.config"
import { PHRASES_09 } from "../rhythm/playbook/catalog"
import { affinity, profileWeights, type School } from "../rhythm/playbook/profiles"
import type { TeamData } from "../types/football"
import { TEAMS } from "./index"

/**
 * 0.11: comparable traits for the selection screen, read from what the team actually plays: the
 * average trait of its attacking phrases, each weighted by how often its style brings it up. No
 * invented ratings. Shown relative to the other seven teams (1 to 5 pips).
 */
export const TRAITS: { key: School; label: string; side: "attack" | "defense" }[] = [
  { key: "trick", label: "FINTAS", side: "attack" },
  { key: "precision", label: "PASSES", side: "attack" },
  { key: "power", label: "ACORDES", side: "attack" },
  { key: "flow", label: "HOLDS", side: "attack" },
  { key: "groove", label: "SÍNCOPE", side: "attack" },
  { key: "rush", label: "VELOCIDADE", side: "attack" },
  { key: "wall", label: "MARCAÇÃO", side: "defense" },
]

const SIDE = { attack: PHRASES_09.filter((p) => p.side === "attack"), defense: PHRASES_09.filter((p) => p.side === "defense") }

export function rawTraits(t: TeamData): Record<School, number> {
  const w = profileWeights(t.rhythm, PHRASES_09, { primary: PLAYBOOK.teamWeights.primary, secondary: PLAYBOOK.teamWeights.secondary, special: PLAYBOOK.teamSpecial }) ?? (() => 1)
  const out = {} as Record<School, number>
  for (const { key, side } of TRAITS) {
    const list = SIDE[side]
    out[key] = list.reduce((a, p) => a + w(p) * affinity(p, key), 0) / list.reduce((a, p) => a + w(p), 0)
  }
  return out
}

/** The catalog's own average per trait (every phrase equally likely): the 3-pip reference. */
const BASE = Object.fromEntries(TRAITS.map(({ key, side }) => [key, SIDE[side].reduce((a, p) => a + affinity(p, key), 0) / SIDE[side].length])) as Record<School, number>

/** One pip per 10% above or below the catalog's average. */
export const PIP_STEP = 0.1

let cache: Map<string, Record<School, number>> | null = null

/**
 * Pips 1..5 per trait: 3 is the catalog's average, each pip 10% more or less of that trait in
 * what the team plays (so every team is measured on the same scale).
 */
export function traitPips(t: TeamData): Record<School, number> {
  if (!cache) {
    cache = new Map()
    for (const x of TEAMS) {
      const r = rawTraits(x)
      const pips = {} as Record<School, number>
      for (const { key } of TRAITS) pips[key] = Math.max(1, Math.min(5, 3 + Math.round((r[key] / BASE[key] - 1) / PIP_STEP)))
      cache.set(x.id, pips)
    }
  }
  return cache.get(t.id) ?? (Object.fromEntries(TRAITS.map((x) => [x.key, 3])) as Record<School, number>)
}
