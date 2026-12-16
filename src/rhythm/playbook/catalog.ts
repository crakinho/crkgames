import type { SpecialKind } from "../../config/special.config"
import { chartSteps, parseChart, simplify } from "./chart"
import type { PhraseCategory, PhraseDef, PhraseSide, Preconditions } from "./types"

/**
 * The phrase library (0.9.0): 60 authored phrases, each with an easy, normal and hard chart.
 * Charts use eighth notes (two steps per beat); see chart.ts for the notation. Normal is the full
 * phrase, hard adds ornaments (chords, doubles, hold + tap, extra touches) on the same skeleton, and
 * easy is the recognisable core (derived from normal unless written by hand).
 *
 * Thumbs: P and C are the left thumb, CH and D the right one (M / PR and CA / DU in defense).
 * On Normal the same thumb needs two steps to move to its other column; alternating thumbs can go
 * on every step. Everything is checked by validate.ts.
 */
export const CATALOG_VERSION = "0.10.0"

/**
 * A phrase as written (the catalog file format, also what the editor imports and exports).
 * n / h / e: Normal, Difícil and Fácil charts (Fácil derived from Normal when absent); b: variation
 * B; v: the phrase version (bumped on every change; the id never changes).
 */
export interface PhraseSource {
  id: string
  name: string
  cat: PhraseCategory
  fam: string
  pre?: Preconditions
  n: string
  h: string
  e?: string
  w?: number
  special?: SpecialKind
  side?: PhraseSide
  fallback?: boolean
  exits?: PhraseDef["exits"]
  /** 0.10: variation B (same skeleton, other ornaments). */
  b?: { n: string; h: string; e?: string }
  /** Phrase version (1 when absent). */
  v?: number
  /** Grid: 2 = eighths (default), 4 = sixteenths. */
  sub?: 2 | 4
}
type Spec = PhraseSource

const SIDE: Record<PhraseCategory, PhraseSide> = {
  construcao: "attack",
  dribles: "attack",
  contra: "attack",
  finalizacao: "attack",
  "bola-parada": "attack",
  especial: "attack",
  recuperacao: "defense",
  critica: "critical",
}

const EXITS: Record<PhraseCategory, PhraseDef["exits"]> = {
  construcao: { success: ["finalizacao", "dribles", "construcao"], error: ["construcao", "recuperacao"] },
  dribles: { success: ["finalizacao", "construcao"], error: ["construcao", "recuperacao"] },
  contra: { success: ["finalizacao", "dribles"], error: ["construcao", "recuperacao"] },
  finalizacao: { success: ["construcao", "recuperacao"], error: ["recuperacao", "construcao"] },
  "bola-parada": { success: ["construcao", "finalizacao"], error: ["recuperacao", "construcao"] },
  especial: { success: ["construcao", "finalizacao"], error: ["recuperacao", "construcao"] },
  recuperacao: { success: ["contra", "construcao"], error: ["recuperacao", "critica"] },
  critica: { success: ["contra", "construcao"], error: ["recuperacao", "critica"] },
}

const SPECS: Spec[] = [
  // ------------------------------------------------------------------ construção ofensiva (10)
  { id: "tabela-relampago", name: "TABELA RELÂMPAGO", cat: "construcao", fam: "tabela", pre: { zone: [20, 85], receivers: 1 },
    n: "P . C . P . . . | P . C . P . . CH",
    h: "P . C D P . . D | P . C D P . . CH",
    b: { n: "P . C D P . . . | P . C D P . . CH", h: "P D C . P . . D | P D C . P . . CH" } },
  { id: "toque-curto", name: "TOQUE CURTO", cat: "construcao", fam: "tabela", pre: { zone: [0, 75], receivers: 1 },
    n: "P . C . P . C . P . C .",
    h: "P . C D P . C D P . C+D .",
    b: { n: "P D C . P . C . P D C .", h: "P D C . P D C . P . C+D ." } },
  { id: "saida-limpa", name: "SAÍDA LIMPA", cat: "construcao", fam: "saida", pre: { zone: [0, 40] },
    n: "C~2 . . . P . D . C . P . C .",
    h: "C~2 D . . P . D . C D P . C D" },
  { id: "inversao", name: "INVERSÃO DE LADO", cat: "construcao", fam: "inversao", pre: { zone: [15, 75] },
    n: "P . . . C . D . P . . . C . D .",
    h: "P . C D C . . D P . C D C . D ." },
  { id: "triangulo", name: "TRIÂNGULO", cat: "construcao", fam: "triangulo", pre: { zone: [10, 80], receivers: 1 },
    n: "P . C . P . C . P . C . | C~2 . . .",
    h: "P . C D P . C D P . C D | C~2 D . .",
    b: { n: "P D C . P . C . P D C . | C~2 . . .", h: "P D C . P D C . P D C . | C~2 D . ." } },
  { id: "pivo", name: "PIVÔ", cat: "construcao", fam: "pivo", pre: { zone: [25, 80], receivers: 1 },
    n: "P . . . C . D . P . C .",
    h: "P . . D C . D D P . C D",
    b: { n: "P . D . C . . . P . C .", h: "P . . D C . D D P . C D" } },
  { id: "paciencia", name: "PACIÊNCIA", cat: "construcao", fam: "saida", pre: { zone: [0, 60] },
    n: "C . . . P . C . | C . . . P . C .",
    h: "C D . . P . C D | C . D . P . C D" },
  { id: "vai-e-vem", name: "VAI E VEM", cat: "construcao", fam: "tabela", pre: { zone: [10, 85], receivers: 1 },
    n: "P . C . P . C . | P . C . P . C .",
    h: "P . C+D . P . C D | P . C D P . C+D ." },
  { id: "lancamento", name: "LANÇAMENTO", cat: "construcao", fam: "inversao", pre: { zone: [0, 55] },
    n: "C . D . P . . . . . C . P . C .",
    h: "C D . D P . . . . D C D P . D ." },
  { id: "troca-de-passes", name: "TROCA DE PASSES", cat: "construcao", fam: "triangulo", pre: { zone: [0, 80], receivers: 1 },
    n: "P . C . P . . . P . C . | P . C .",
    h: "P . C D P . . D P . C D | P . C+D ." },

  // ------------------------------------------------------------------ dribles e arrancadas (8)
  { id: "ginga", name: "GINGA", cat: "dribles", fam: "ginga", pre: { marker: true },
    n: "D . D C . D . P . . CH .",
    h: "D D . C D . D C P . . CH",
    b: { n: "D . D C D . . P . . CH .", h: "D D . C . D D C P . . CH" } },
  { id: "arrancada", name: "ARRANCADA", cat: "dribles", fam: "arrancada", pre: { space: true },
    n: "C~4 . D . . D . P . C . .",
    h: "C~4 . D . . D D P . C D ." },
  { id: "elastico", name: "ELÁSTICO", cat: "dribles", fam: "ginga", pre: { marker: true },
    n: "D D . . C . . D . P . .",
    h: "D D . C D D . C . P . D",
    b: { n: "D D . . C . D . . P . .", h: "D D . C D . D C . P . D" } },
  { id: "pedalada", name: "PEDALADA", cat: "dribles", fam: "pedalada", pre: { marker: true },
    n: "C D C . C . D . | C~2 . . . P . . .",
    h: "C D C D C . D . | C~2 D . . P . . D",
    b: { n: "C D C . . D C . | C~2 . . . P . . .", h: "C D C D . D C . | C~2 D . . P . . D" } },
  { id: "caneta", name: "CANETA", cat: "dribles", fam: "caneta", pre: { marker: true },
    n: "C+D . . . C . . . P . . .",
    h: "C+D . D . C . D . P . C .",
    b: { n: "C+D . . . C . D . P . . .", h: "C+D . D C . . D . P . C ." } },
  { id: "corte-seco", name: "CORTE SECO", cat: "dribles", fam: "corte", pre: { marker: true },
    n: "C D C . . . C . . P . .",
    h: "C . D D . D C D . P . D" },
  { id: "disparada", name: "DISPARADA", cat: "dribles", fam: "arrancada", pre: { space: true, zone: [0, 85] },
    n: "C~6 . . D . . . D . C . P . C . .",
    h: "C~6 . D . D . . D . C D P . . D" },
  { id: "meia-lua", name: "MEIA-LUA", cat: "dribles", fam: "corte", pre: { marker: true },
    n: "D . D . C~3 . . . D . P . C .",
    h: "D D . . C~3 D . . D . P . . D" },

  // ------------------------------------------------------------------ contra-ataques (6)
  { id: "contra-mortal", name: "CONTRA-ATAQUE MORTAL", cat: "contra", fam: "contra", pre: { counter: true, zone: [0, 90] },
    n: "P . C . P . . . CH . . .",
    h: "P . C D P . C D CH . . .",
    b: { n: "P D C . P . . . CH . . .", h: "P D C . P D C . CH . . ." } },
  { id: "lancamento-rapido", name: "LANÇAMENTO RÁPIDO", cat: "contra", fam: "contra", pre: { counter: true, zone: [0, 70] },
    n: "P . . . C~4 . D . . . P . . CH . .",
    h: "P . C . C~4 . D . . D P . D CH . ." },
  { id: "tres-toques", name: "TRÊS TOQUES", cat: "contra", fam: "contra", pre: { counter: true, receivers: 1 },
    n: "P . C . P . C . P . . CH",
    h: "P D C . P D C . P . . CH",
    b: { n: "P D C . P D C . P . . CH", h: "P . C D P . C D P . . CH" } },
  { id: "corredor", name: "CORREDOR", cat: "contra", fam: "corredor", pre: { counter: true, space: true },
    n: "C~4 . D . . . P . . . C . . CH . .",
    h: "C~4 D . D . D P . . . C . D CH . ." },
  { id: "vertical", name: "VERTICAL", cat: "contra", fam: "corredor", pre: { counter: true },
    n: "P . C . P . . . C . D . . CH . .",
    h: "P . C D P . . D C . D . D CH . ." },
  { id: "transicao", name: "TRANSIÇÃO", cat: "contra", fam: "contra", pre: { counter: true },
    n: "C D C . P . C . C~2 . . . P . . .",
    h: "C D . . P . C D C~2 . . D P . . D" },

  // ------------------------------------------------------------------ finalizações (8)
  { id: "bate-pronto", name: "BATE-PRONTO", cat: "finalizacao", fam: "finalizacao", pre: { zone: [68, 105], receivers: 1 },
    n: "P . . . P+CH . . .",
    h: "P . . D P+CH . . ." },
  { id: "chute-colocado", name: "CHUTE COLOCADO", cat: "finalizacao", fam: "finalizacao", pre: { zone: [72, 105], shot: true },
    n: "C . . . D . . CH~2 . .",
    h: "C D D . D . D CH~2 . ." },
  { id: "tabela-na-area", name: "TABELA NA ÁREA", cat: "finalizacao", fam: "tabela", pre: { zone: [70, 105], receivers: 1 },
    n: "P~2 . . . P . . . CH .",
    h: "P~2 D . D P . . D CH ." },
  { id: "de-cabeca", name: "DE CABEÇA", cat: "finalizacao", fam: "cruzamento", pre: { zone: [65, 105], wing: true },
    n: "C~2 . . . P . . . . P+CH . .",
    h: "C~2 D . . P . . . . P+CH . ." },
  { id: "cavadinha", name: "CAVADINHA", cat: "finalizacao", fam: "cavadinha", pre: { zone: [78, 105], shot: true },
    n: "D~2 . . C . . . CH",
    h: "D~2 C . C . D . CH" },
  { id: "chute-cruzado", name: "CHUTE CRUZADO", cat: "finalizacao", fam: "cruzado", pre: { zone: [72, 105], shot: true },
    n: "C . D . . . CH .",
    h: "C D D . D . CH .",
    b: { n: "C . . D . . CH .", h: "C D . D D . CH ." } },
  { id: "finta-e-chute", name: "FINTA E CHUTE", cat: "finalizacao", fam: "ginga", pre: { zone: [74, 105], marker: true },
    n: "D . . D . . CH .",
    h: "D D . D . D CH .",
    b: { n: "D . D . . . CH .", h: "D D . D . D CH ." } },
  { id: "trivela", name: "TRIVELA", cat: "finalizacao", fam: "cruzado", pre: { zone: [70, 105] },
    n: "C~2 . . D . . CH . .",
    h: "C~2 D . D . C CH . ." },

  // ------------------------------------------------------------------ recuperação defensiva (10)
  { id: "muralha", name: "MURALHA", cat: "recuperacao", fam: "muralha", pre: { zone: [0, 105] },
    n: "M . M . PR~3 . . . DU . M . CA . M . .",
    h: "M . M M PR~3 . . . PR+DU . M . CA . M . M" },
  { id: "pressao-alta", name: "PRESSÃO ALTA", cat: "recuperacao", fam: "pressao", pre: { zone: [0, 55] },
    n: "PR~4 . . . . DU . M . M . CA . .",
    h: "PR~4 . . . . PR+DU . M . M CA . M .",
    b: { n: "PR~4 . . . . DU . . M . . CA . .", h: "PR~4 . . . . PR+DU . M . M CA . M ." } },
  { id: "cobertura", name: "COBERTURA", cat: "recuperacao", fam: "cobertura", pre: { zone: [30, 105] },
    n: "M . M . M . . . CA . M . . .",
    h: "M . M M . M . M CA . M . M .",
    b: { n: "M . . . M . M . CA . M . . .", h: "M . M M . M . M CA . M . M ." } },
  { id: "bote", name: "BOTE", cat: "recuperacao", fam: "bote", fallback: true,
    n: "M . M . DU . M .",
    h: "M M . M DU . M ." },
  { id: "linha-de-passe", name: "LINHA DE PASSE", cat: "recuperacao", fam: "cobertura",
    n: "M . M . CA . M . M . M .",
    h: "M . M M CA . M . M . M M",
    b: { n: ". . M . CA . M . M . M .", h: "M . M M CA . M . M . M M" } },
  { id: "dobra", name: "DOBRA", cat: "recuperacao", fam: "pressao",
    n: "M . M . PR+DU . . M",
    h: "M . M . PR+DU . . M" },
  { id: "recompor", name: "RECOMPOR", cat: "recuperacao", fam: "recompor", pre: { zone: [40, 105] },
    n: "M~2 . . . M . . . DU~2 . . M .",
    h: "M~2 DU . . M . M PR DU~2 . . M ." },
  { id: "encaixe", name: "ENCAIXE", cat: "recuperacao", fam: "bote",
    n: "PR . M . DU . . . M . M .",
    h: "PR . M M DU . M . M . M ." },
  { id: "carrinho-salvador", name: "CARRINHO SALVADOR", cat: "recuperacao", fam: "carrinho", pre: { zone: [50, 105] },
    n: "M . M . . CA . M",
    h: "M M . M . CA . M" },
  { id: "cerco", name: "CERCO", cat: "recuperacao", fam: "pressao",
    n: "PR~2 . . . M . . DU . M . .",
    h: "PR~2 . . M . M PR DU . M . ." },

  // ------------------------------------------------------------------ defesa crítica (6)
  { id: "goleiro-atento", name: "GOLEIRO ATENTO", cat: "critica", fam: "goleiro", fallback: true,
    n: "M . M . . . DEF . . .",
    h: "M M . M . M DEF . . ." },
  { id: "abafa", name: "ABAFA", cat: "critica", fam: "goleiro",
    n: "PR . M . DEF . . .",
    h: "PR M . M DEF . . ." },
  { id: "ultima-linha", name: "ÚLTIMA LINHA", cat: "critica", fam: "ultima",
    n: "M . M CA . . . DEF . .",
    h: "M . M CA . M . DEF . ." },
  { id: "reflexo", name: "REFLEXO", cat: "critica", fam: "goleiro",
    n: "M . . DEF . .",
    h: "M M . DEF . ." },
  { id: "bloqueio", name: "BLOQUEIO", cat: "critica", fam: "ultima",
    n: "M . M . CA . M .",
    h: "M M . M CA . M ." },
  { id: "mergulho", name: "MERGULHO", cat: "critica", fam: "goleiro",
    n: "PR . M . . DEF . .",
    h: "PR . M . M DEF . ." },

  // ------------------------------------------------------------------ especiais (8)
  { id: "canhao", name: "CANHÃO", cat: "especial", fam: "canhao", special: "power-shot", pre: { meter: true, zone: [55, 100] },
    n: "P . . . C~3 . . . D . . CH! . . . .",
    h: "P . D . C~3 . D . D . . CH! . . . ." },
  { id: "cruzamento-cirurgico", name: "CRUZAMENTO CIRÚRGICO", cat: "especial", fam: "cruzamento", special: "cross", pre: { meter: true, wing: true, zone: [60, 100] },
    n: "C~3 . . . D . P! . . . . CH . . . .",
    h: "C~3 D . . D . P! . . . . CH . . . ." },
  { id: "turbo", name: "TURBO", cat: "especial", fam: "arrancada", special: "super-run", pre: { meter: true, space: true, zone: [0, 80] },
    n: "C~6! . . . . . . D . P . . . . . .",
    h: "C~6! . D . D . . D . P . . D . . ." },
  { id: "visao", name: "VISÃO", cat: "especial", fam: "visao", special: "vision-pass", pre: { meter: true, receivers: 1, zone: [10, 75] },
    n: "C . . . D . P! . . . C . . . . .",
    h: "C D . . D . P! . . . C D . . . ." },
  { id: "pressao-total", name: "PRESSÃO TOTAL", cat: "especial", fam: "pressao", special: "total-press", side: "defense", pre: { meter: true },
    n: "M . M . PR~4! . . . . DU . . . . . .",
    h: "M . M . PR~4! . . . . PR+DU . . . . . ." },
  { id: "defesa-monstra", name: "DEFESA MONSTRA", cat: "especial", fam: "goleiro", special: "monster-save", side: "critical", pre: { meter: true },
    n: "PR . . M . . DEF! . . .",
    h: "PR . M . M . DEF! . . ." },
  { id: "bomba-de-primeira", name: "BOMBA DE PRIMEIRA", cat: "especial", fam: "canhao", special: "power-shot", pre: { meter: true, zone: [62, 100], receivers: 1 },
    n: "C . . . P . . . P+CH! . . .",
    h: "C D . . P . . D P+CH! . . ." },
  { id: "arrancada-de-ouro", name: "ARRANCADA DE OURO", cat: "especial", fam: "arrancada", special: "super-run", pre: { meter: true, marker: true },
    n: "C+D! . . . D . C . P . . .",
    h: "C+D! . D . D . C D P . . ." },

  // ------------------------------------------------------------------ bolas paradas (4)
  { id: "escanteio-ensaiado", name: "ESCANTEIO ENSAIADO", cat: "bola-parada", fam: "bola-parada", pre: { setPiece: ["corner"] },
    n: "P . . . . . P+CH . .",
    h: "C . P . . . . P+CH . ." },
  { id: "falta-direta", name: "FALTA DIRETA", cat: "bola-parada", fam: "bola-parada", pre: { setPiece: ["freeKick"] },
    n: "C . . . CH . .",
    h: "C . D . CH . ." },
  { id: "lateral-rapido", name: "LATERAL RÁPIDO", cat: "bola-parada", fam: "bola-parada", pre: { setPiece: ["throwIn"] },
    n: "P . C . P . . .",
    h: "P . C D P . C ." },
  { id: "saida-de-bola", name: "SAÍDA DE BOLA", cat: "bola-parada", fam: "saida", pre: { setPiece: ["kickoff", "goalKick"] },
    n: "P . . . C . P . . .",
    h: "P . . D C . P . C ." },
]

export function buildPhrase(s: PhraseSource): PhraseDef {
  const side = s.side ?? SIDE[s.cat]
  const normal = parseChart(s.n)
  const steps = Math.max(chartSteps(s.n), chartSteps(s.h), s.e ? chartSteps(s.e) : 0)
  const sub = s.sub ?? 2
  return {
    id: s.id,
    name: s.name,
    category: s.cat,
    family: s.fam,
    version: s.v ?? 1,
    side,
    beats: Math.ceil(steps / sub),
    meter: "4/4",
    subdivision: sub,
    pre: s.pre ?? {},
    charts: { easy: s.e ? parseChart(s.e) : simplify(normal, side, sub), normal, hard: parseChart(s.h) },
    exits: s.exits ?? EXITS[s.cat],
    signature: s.fam,
    weight: s.w ?? 1,
    special: s.special,
    fallback: s.fallback,
    variants: s.b ? [{ id: "B", version: 1, charts: { easy: s.b.e ? parseChart(s.b.e) : simplify(parseChart(s.b.n), side, sub), normal: parseChart(s.b.n), hard: parseChart(s.b.h) } }] : undefined,
  }
}

export const PHRASES_09: PhraseDef[] = SPECS.map(buildPhrase)

/** The catalog as written (editor, export). */
export const CATALOG_SOURCES: readonly PhraseSource[] = SPECS

/** The written source of each phrase (the editor shows and exports this). */
export const PHRASE_SOURCES: Record<string, { n: string; h: string; e?: string; b?: { n: string; h: string; e?: string } }> = Object.fromEntries(SPECS.map((s) => [s.id, { n: s.n, h: s.h, e: s.e, b: s.b }]))
export { SIDE as CATEGORY_SIDE }
