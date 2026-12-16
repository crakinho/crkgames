import type { SpecialKind } from "../../config/special.config"
import type { PhraseDef } from "./types"

/**
 * Team rhythmic identity (0.9 schema, prepared for 32 teams; only two use it now). A team combines
 * two of eight reusable schools; a school is an authorial choice of *which patterns* a team plays
 * more often, never what a button means. Profiles are not stereotypes nor real ratings of countries.
 */
export type School = "groove" | "power" | "flow" | "precision" | "rush" | "wall" | "trick" | "balance"

/** The musical dimension each school leans on (read from the charts, so it follows the catalog). */
export const SCHOOLS: Record<School, { label: string; dimension: string }> = {
  groove: { label: "GROOVE", dimension: "síncope (notas no contratempo)" },
  power: { label: "POWER", dimension: "acordes (duas colunas juntas)" },
  flow: { label: "FLOW", dimension: "holds (notas sustentadas)" },
  precision: { label: "PRECISION", dimension: "técnica (passes e domínios limpos)" },
  rush: { label: "RUSH", dimension: "alternância rápida (passos seguidos)" },
  wall: { label: "WALL", dimension: "defesa organizada" },
  trick: { label: "TRICK", dimension: "fintas (dribles e duplos)" },
  balance: { label: "BALANCE", dimension: "equilíbrio (nenhum excesso)" },
}

export interface RhythmProfile {
  schools: [School, School]
  /** Musical identity: the family motif the team's anthem riff is built on (MOTIFS). */
  motif?: string
  /** Special move the team's gold notes favour. */
  special?: SpecialKind
  /** Attribute bias for future teams (0..1, 0.5 neutral); not read by the simulation yet. */
  attributes?: Partial<Record<"pace" | "passing" | "finishing" | "defending" | "keeping", number>>
}

/** 0..1 affinity of a phrase with a school, from its normal chart. */
export function affinity(p: PhraseDef, school: School): number {
  const ns = p.charts.normal.notes
  if (!ns.length) return 0
  const n = ns.length
  switch (school) {
    case "groove":
      return ns.filter((x) => x.step % 2 === 1).length / n
    case "power":
      return ns.filter((x) => x.act2).length / n
    case "flow":
      return Math.min(1, ns.reduce((a, x) => a + (x.len ?? 0), 0) / (p.beats * p.subdivision))
    // 0.11: precision, wall and trick also read the defensive charts, so the team you face (and
    // your own wall) shapes which defensive phrases come up, not only the attacking ones
    case "precision":
      return p.side === "attack" ? ns.filter((x) => x.act === "P" || (x.act === "C" && !x.len)).length / n : ns.filter((x) => x.act === "M" && !x.act2 && !x.len).length / n
    case "rush":
      return ns.filter((x, i) => (ns[i + 1] && ns[i + 1].step - x.step === 1) || (ns[i - 1] && x.step - ns[i - 1].step === 1)).length / n
    case "wall":
      return p.side === "attack" ? 0 : ns.filter((x) => x.act === "M" || x.act === "CA" || x.act2 === "CA").length / n
    case "trick":
      return p.side === "attack" ? ns.filter((x) => x.act === "D" || x.act2 === "D").length / n : ns.filter((x) => x.act === "DU" || x.act2 === "DU").length / n
    case "balance": {
      // no excess: the phrases where no single dimension dominates (0.10: was a constant 0.5, so
      // BALANCE had no phrases of its own in Treino; no team uses it in a match yet)
      const dims = (["groove", "power", "flow", "rush", "trick"] as const).map((d) => affinity(p, d))
      return 1 - Math.max(...dims)
    }
  }
}

/**
 * How much a phrase belongs to a school (0..1): its trait above the average of the phrases of the
 * same side (attack, defense, critical), scaled so that side's top tenth counts fully. Below the
 * average it does not belong.
 *
 * 0.11 P2: measured per side. Phrases are only ever chosen among one side at a time, and a
 * catalog-wide average let every defensive phrase reach full WALL membership (attack phrases have
 * none), so WALL weighed all of them alike and changed nothing.
 */
export function membership(catalog: PhraseDef[], school: School): (p: PhraseDef) => number {
  const stats = new Map<string, { mean: number; span: number }>()
  for (const side of new Set(catalog.map((p) => p.side))) {
    const vals = catalog.filter((p) => p.side === side).map((p) => affinity(p, school)).sort((a, b) => a - b)
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length
    const top = vals[Math.floor(vals.length * 0.9)]
    stats.set(side, { mean, span: top - mean })
  }
  return (p) => {
    const s = stats.get(p.side)
    // a side where the school's trait does not vary: nobody stands out, nobody belongs
    if (!s || s.span < 1e-6) return 0
    return Math.max(0, Math.min(1, (affinity(p, school) - s.mean) / s.span))
  }
}

/**
 * 0.11 selection weight per phrase for a team: ×primary for its main school, ×secondary for the
 * second one (both scaled by membership), ×teamSpecial for special phrases of its own special move.
 * It only changes how often eligible phrases come up; context filters already ran.
 */
export function profileWeights(
  profile: RhythmProfile | undefined,
  catalog: PhraseDef[],
  w: { primary: number; secondary: number; special: number } = { primary: 1.5, secondary: 1.25, special: 1.5 },
): ((p: PhraseDef) => number) | undefined {
  if (!profile) return undefined
  const m1 = membership(catalog, profile.schools[0])
  const m2 = membership(catalog, profile.schools[1])
  const cache = new Map<string, number>()
  for (const p of catalog) {
    let x = (1 + (w.primary - 1) * m1(p)) * (1 + (w.secondary - 1) * m2(p))
    if (profile.special && p.category === "especial" && p.special === profile.special) x *= w.special
    cache.set(p.id, x)
  }
  return (p) => cache.get(p.id) ?? 1
}

/** A profile must combine two different schools. */
export function validateProfile(p: RhythmProfile): string[] {
  const errs: string[] = []
  if (p.schools.length !== 2) errs.push("perfil precisa de duas escolas")
  if (p.schools[0] === p.schools[1]) errs.push("as duas escolas precisam ser diferentes")
  for (const s of p.schools) if (!SCHOOLS[s]) errs.push(`escola desconhecida: ${s}`)
  return errs
}
