import { sentence } from "../theme/sentence"

/**
 * Read-only adapters between the saved / recorded data and the Modern Arcade screens. They never
 * write anything and never invent a figure the data does not hold.
 */

/** Causes that cost the player something (their own play went wrong), and the ones that went right. */
const BAD_CAUSE = /^(GOL — (SEM DEFESA|BOTÃO ERRADO|DEFESA)|INTERCEPTADO|PASSE CURTO|FORA|NA TRAVE|BLOQUEADO —|DEFENDIDO|ESPALMADO|REBOTE —)/
const GOOD_CAUSE = /^(POSSE RECUPERADA|LINHA FECHADA|PASSE LONGO|CHUTE BLOQUEADO|DEFESA — REBOTE|GRANDE DEFESA)$/

/**
 * Short feedback from the causes the match recorded: the one that cost the most, else the best
 * thing the player did. Null when the match recorded none.
 */
export function feedbackOf(causes: Record<string, number> | undefined): string | null {
  if (!causes) return null
  const top = (re: RegExp) => Object.entries(causes).filter(([k, n]) => re.test(k) && n > 0).sort((a, b) => b[1] - a[1])[0]
  const bad = top(BAD_CAUSE)
  if (bad) return `O que mais pesou: ${sentence(bad[0])} (${bad[1]}×).`
  const good = top(GOOD_CAUSE)
  if (good) return `Seu destaque: ${sentence(good[0])} (${good[1]}×).`
  return null
}

/** Win rate in whole percent: wins over matches played (0 with no match). */
export const winRate = (wins: number, played: number): number => (played > 0 ? Math.round((wins / played) * 100) : 0)

/** Share of the first side in a two-sided figure (bars of the results); null at 0 – 0. */
export const shareOf = (a: number, b: number): number | null => (a + b > 0 ? a / (a + b) : null)
