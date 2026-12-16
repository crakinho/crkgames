/**
 * Running text in sentence case (caps are kept for titles, actions and big feedbacks): the first
 * letter of each sentence stays upper case, as do the words of `keep` (action names, keys).
 */
export function sentence(text: string, keep: readonly string[] = []): string {
  const keepSet = new Set(keep.map((k) => k.toUpperCase()))
  const low = text.toLocaleLowerCase("pt-BR").replace(/(^[^\p{L}]*|[.!?:]\s+)(\p{L})/gu, (_m, a: string, b: string) => a + b.toLocaleUpperCase("pt-BR"))
  return low.replace(/\p{L}[\p{L}-]*/gu, (w) => (keepSet.has(w.toLocaleUpperCase("pt-BR")) ? w.toLocaleUpperCase("pt-BR") : w))
}
