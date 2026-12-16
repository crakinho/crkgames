import type { SpecialKind } from "../../config/special.config"
import { CATALOG_VERSION, buildPhrase, type PhraseSource } from "./catalog"
import { chartSteps, parseChart } from "./chart"
import { MOTIFS } from "./motifs"
import type { PhraseCategory, PhraseDef } from "./types"
import { CATEGORIES, validateCatalog } from "./validate"

/** File format of the editor (and of a catalog patch). */
export const PLAYBOOK_FORMAT = "perfect90-playbook"

export interface PlaybookFile {
  format: typeof PLAYBOOK_FORMAT
  /** Catalog version the phrases were written against. */
  catalog: string
  exportedAt: string
  phrases: PhraseSource[]
}

export const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
const SPECIALS: SpecialKind[] = ["power-shot", "cross", "super-run", "vision-pass", "total-press", "monster-save"]

/** "Tabela Relâmpago!" → "tabela-relampago" (stable id of a new phrase). */
export function slugId(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
}

export function exportFile(phrases: PhraseSource[], now = new Date()): PlaybookFile {
  return { format: PLAYBOOK_FORMAT, catalog: CATALOG_VERSION, exportedAt: now.toISOString(), phrases: phrases.map(clean) }
}

/** Drops empty optional fields so exported files stay readable and diff well. */
function clean(s: PhraseSource): PhraseSource {
  const o: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(s)) if (v !== undefined && v !== "" && !(typeof v === "object" && v && !Array.isArray(v) && !Object.keys(v).length)) o[k] = v
  return o as unknown as PhraseSource
}

/** Key-order independent JSON with the version left out: equal = the same phrase content. */
function canonical(o: unknown): string {
  if (Array.isArray(o)) return `[${o.map(canonical).join(",")}]`
  if (o && typeof o === "object") {
    const e = Object.entries(o as Record<string, unknown>).filter(([k, v]) => v !== undefined && k !== "v" && !(typeof v === "object" && v && !Array.isArray(v) && !Object.keys(v).length))
    return `{${e.sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`
  }
  return JSON.stringify(o)
}

/** Whether two sources describe the same phrase (ignoring the version and key order). */
export function sameContent(a: PhraseSource, b: PhraseSource): boolean {
  return canonical(a) === canonical(b)
}

export interface SourceCheck {
  /** Built phrase (only when the source could be read). */
  phrase?: PhraseDef
  errors: string[]
  warnings: string[]
}

/**
 * Everything a phrase must satisfy before it can enter the catalog: the schema (id, name,
 * category, family with a motif, charts in the notation), the playability rules of validate.ts at
 * all three difficulties (thumbs, holds, chords, passes that arrive, variation skeleton), and the
 * id/version rules against the catalog it would join (a known id must raise its version).
 */
export function checkSource(s: PhraseSource, catalog: readonly PhraseSource[] = []): SourceCheck {
  const errors: string[] = []
  const warnings: string[] = []
  if (!s || typeof s !== "object") return { errors: ["frase vazia"], warnings }
  if (typeof s.id !== "string" || !ID_PATTERN.test(s.id)) errors.push(`id inválido "${s.id}" (minúsculas, números e hífens)`)
  if (typeof s.name !== "string" || !s.name.trim()) errors.push("nome vazio")
  else if (s.name.length > 22) warnings.push("nome longo: pode não caber na pista (22+ letras)")
  if (!(s.cat in CATEGORIES)) errors.push(`categoria desconhecida "${s.cat}"`)
  if (typeof s.fam !== "string" || !MOTIFS[s.fam]) errors.push(`família sem assinatura sonora "${s.fam}"`)
  if (s.special && !SPECIALS.includes(s.special)) errors.push(`especial desconhecido "${s.special}"`)
  if (s.v !== undefined && (!Number.isInteger(s.v) || s.v < 1)) errors.push("versão deve ser um inteiro ≥ 1")
  for (const [k, src] of [["n", s.n], ["h", s.h], ["e", s.e]] as const) {
    if (k !== "e" && (typeof src !== "string" || !chartSteps(src))) errors.push(`carta ${k === "n" ? "Normal" : "Difícil"} vazia`)
    if (typeof src === "string") {
      try {
        if (!parseChart(src).notes.length) errors.push(`carta ${k} sem notas`)
      } catch (e) {
        errors.push(`carta ${k}: ${(e as Error).message}`)
      }
    }
  }
  const known = catalog.find((c) => c.id === s.id)
  if (known && !sameContent(known, s) && (s.v ?? 1) <= (known.v ?? 1)) errors.push(`"${s.id}" já existe no catálogo: suba a versão (atual ${known.v ?? 1})`)
  if (errors.length) return { errors, warnings }
  let phrase: PhraseDef
  try {
    phrase = buildPhrase(s)
  } catch (e) {
    return { errors: [`não compila: ${(e as Error).message}`], warnings }
  }
  errors.push(...validateCatalog([phrase]))
  if (phrase.beats > 12) warnings.push(`frase longa (${phrase.beats} tempos): o catálogo vai até 9`)
  return { phrase, errors, warnings }
}

/** Reads an exported file; every phrase is checked; nothing is trusted. */
export function parseFile(text: string, catalog: readonly PhraseSource[] = []): { phrases: PhraseSource[]; errors: string[] } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { phrases: [], errors: ["arquivo não é JSON"] }
  }
  const f = data as Partial<PlaybookFile>
  if (!f || f.format !== PLAYBOOK_FORMAT || !Array.isArray(f.phrases)) return { phrases: [], errors: [`formato esperado "${PLAYBOOK_FORMAT}" com uma lista "phrases"`] }
  const errors: string[] = []
  const ids = new Set<string>()
  const phrases: PhraseSource[] = []
  for (const p of f.phrases) {
    const r = checkSource(p as PhraseSource, catalog)
    if (ids.has((p as PhraseSource)?.id)) r.errors.push(`id repetido no arquivo "${(p as PhraseSource).id}"`)
    ids.add((p as PhraseSource)?.id)
    if (r.errors.length) errors.push(...r.errors.map((e) => `${(p as PhraseSource)?.id ?? "?"}: ${e}`))
    else phrases.push(p as PhraseSource)
  }
  return { phrases, errors }
}

export const categoryLabel = (c: PhraseCategory): string => CATEGORIES[c].label
