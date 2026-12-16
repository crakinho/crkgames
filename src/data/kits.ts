import type { Kit, TeamData } from "../types/football"

/**
 * Kit clashes (0.11). Colours are compared in CIE Lab (ΔE76): a difference people actually see,
 * not raw RGB. The away side changes to its alternative kit when the shirts are too close; the
 * home side changes only if the away alternative still clashes.
 */
const lab = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1, 7), 16)
  const lin = (c: number) => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  const r = lin((n >> 16) & 255)
  const g = lin((n >> 8) & 255)
  const b = lin(n & 255)
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}

export const deltaE = (a: string, b: string): number => {
  const [l1, a1, b1] = lab(a)
  const [l2, a2, b2] = lab(b)
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
}

/**
 * Below this the two shirts read as the same team at match size. The classic kits are soft pastels
 * by design (0.6 art direction), so they get a lower bar than the saturated arcade kits.
 */
export const KIT_CLASH_DE = { arcade: 55, normal: 18 } as const
/** Goalkeepers only need to stand apart from the outfield shirts (one player, a different shape). */
export const KEEPER_CLASH_DE = { arcade: 40, normal: 18 } as const

export type KitSet = "normal" | "arcade"
export const shirtOf = (t: TeamData, set: KitSet, keeper = false): Kit =>
  set === "arcade" && t.arcade ? (keeper ? t.arcade.keeperKit : t.arcade.kit) : keeper ? t.keeperKit : t.kit

/** The same team wearing its alternative kit (no change if it has none). */
export function withAlt(t: TeamData): TeamData {
  if (!t.alt) return t
  return {
    ...t,
    kit: t.alt.kit,
    arcade: t.arcade ? { ...t.arcade, kit: t.alt.arcade ?? t.arcade.kit } : t.arcade,
    kitVariant: "alt",
  }
}

const clash = (a: TeamData, b: TeamData): boolean =>
  (["normal", "arcade"] as KitSet[]).some((s) => deltaE(shirtOf(a, s).shirt, shirtOf(b, s).shirt) < KIT_CLASH_DE[s])

/** The kits two teams wear against each other. */
export function matchKits(home: TeamData, away: TeamData): { home: TeamData; away: TeamData } {
  if (!clash(home, away)) return { home, away }
  const a = withAlt(away)
  if (!clash(home, a)) return { home, away: a }
  const h = withAlt(home)
  if (!clash(h, away)) return { home: h, away }
  return { home: h, away: a }
}
