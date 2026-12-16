import { PLAYBOOK } from "../config/playbook.config"
import { teamById } from "../data"
import { PHRASES_09 } from "../rhythm/playbook/catalog"
import { SCHOOLS, affinity, profileWeights, type School } from "../rhythm/playbook/profiles"
import type { PhraseDef } from "../rhythm/playbook/types"

/** 0.11: the Treino filter is all phrases, a school, or a team (`team:<id>`: its two schools and its special). */
export type TrainingFilter = School | "todas" | `team:${string}`

/** Label of a filter value. */
export function filterLabel(f: TrainingFilter): string {
  if (f === "todas") return "TODAS"
  if (f.startsWith("team:")) return teamById(f.slice(5)).name
  return SCHOOLS[f as School].label
}

/**
 * Phrases of a filter. A school: those that lean on its dimension more than the catalog average.
 * A team: the phrases its style brings up more often (main or second school, or its own special),
 * the most typical first. Mastery belongs to the phrase, so it is the same under every filter.
 */
export function phrasesOf(f: TrainingFilter): PhraseDef[] {
  if (f === "todas") return PHRASES_09
  if (f.startsWith("team:")) {
    const t = teamById(f.slice(5))
    const w = profileWeights(t.rhythm, PHRASES_09, { primary: PLAYBOOK.teamWeights.primary, secondary: PLAYBOOK.teamWeights.secondary, special: PLAYBOOK.teamSpecial })
    if (!w) return PHRASES_09
    const list = PHRASES_09.filter((p) => w(p) > 1.05).sort((a, b) => w(b) - w(a))
    return list.length ? list : PHRASES_09
  }
  const school = f as School
  const mean = PHRASES_09.reduce((a, p) => a + affinity(p, school), 0) / PHRASES_09.length
  const list = PHRASES_09.filter((p) => affinity(p, school) > mean).sort((a, b) => affinity(b, school) - affinity(a, school))
  return list.length ? list : PHRASES_09
}

