import type { DifficultyId } from "../../config/difficulty.config"
import { TEMPO } from "../../config/tempo.config"
import { ACTION_LANE } from "../../types/commands"
import { fits, type ThumbNote } from "../ThumbRules"
import { compile, formatChart } from "./chart"
import { MOTIFS } from "./motifs"
import { ACT_ACTION, ATTACK_ACTS, DEFENSE_ACTS, type Chart, type PhraseCategory, type PhraseDef } from "./types"

export const CATEGORIES: Record<PhraseCategory, { label: string; target: number }> = {
  construcao: { label: "Construção ofensiva", target: 10 },
  dribles: { label: "Dribles e arrancadas", target: 8 },
  contra: { label: "Contra-ataques", target: 6 },
  finalizacao: { label: "Finalizações", target: 8 },
  recuperacao: { label: "Recuperação defensiva", target: 10 },
  critica: { label: "Defesa crítica", target: 6 },
  especial: { label: "Especiais", target: 8 },
  "bola-parada": { label: "Bolas paradas", target: 4 },
}

const DIFFS: DifficultyId[] = ["easy", "normal", "hard"]
const lane = (a: keyof typeof ACT_ACTION) => ACTION_LANE[ACT_ACTION[a]]
const thumb = (l: number) => (l < 2 ? 0 : 1)

/** Problems of one chart at one difficulty (empty = valid). */
export function validateChart(p: PhraseDef, d: DifficultyId, chart: Chart): string[] {
  const errs: string[] = []
  const steps = p.beats * p.subdivision
  const stepMs = 60000 / TEMPO[d].bpm / p.subdivision
  const K = p.subdivision / 2
  const allowed = p.side === "attack" ? ATTACK_ACTS : p.side === "critical" ? DEFENSE_ACTS : DEFENSE_ACTS.filter((a) => a !== "DEF")
  const seen = new Set<number>()
  for (const n of chart.notes) {
    const where = `${p.id}/${d} passo ${n.step}`
    if (n.step < 0 || n.step >= steps) errs.push(`${where}: fora da duração`)
    if (n.len && n.step + n.len > steps) errs.push(`${where}: hold passa do fim`)
    if (seen.has(n.step)) errs.push(`${where}: duas notas no mesmo passo (use acorde)`)
    seen.add(n.step)
    for (const a of [n.act, ...(n.act2 ? [n.act2] : [])]) if (!allowed.includes(a)) errs.push(`${where}: ${a} não cabe numa frase de ${p.side}`)
    if (n.act2) {
      if (n.len) errs.push(`${where}: acorde com hold não é suportado`)
      if (thumb(lane(n.act)) === thumb(lane(n.act2))) errs.push(`${where}: acorde no mesmo polegar (${n.act}+${n.act2})`)
    }
    if (n.len && (n.act === "CA" || n.act === "DEF")) errs.push(`${where}: hold não vale em CARRINHO nem DEFESA`)
  }
  // holds: nothing else on the held column while it is down
  for (const h of chart.notes.filter((n) => n.len)) {
    for (const n of chart.notes) {
      if (n === h || n.step <= h.step || n.step >= h.step + h.len!) continue
      if (lane(n.act) === lane(h.act) || (n.act2 && lane(n.act2) === lane(h.act))) errs.push(`${p.id}/${d} passo ${n.step}: coluna presa pelo hold do passo ${h.step}`)
    }
  }
  // two thumbs: real spacing at this difficulty's tempo (ThumbRules)
  const tn: ThumbNote[] = chart.notes.map((n) => ({ t: n.step * stepMs, lanes: n.act2 ? [lane(n.act), lane(n.act2)] : [lane(n.act)], until: n.len ? (n.step + n.len) * stepMs : undefined }))
  tn.forEach((a, i) => {
    const others = tn.filter((_, j) => j !== i)
    if (!fits(a.t, a.lanes, a.until, others, TEMPO[d].thumb)) errs.push(`${p.id}/${d} passo ${chart.notes[i].step}: perto demais para dois polegares a ${TEMPO[d].bpm} BPM`)
  })
  // football: something to execute, the pass reaches its receiver in time, specials where they belong
  const segs = compile(chart, p.side, { setPiece: p.category === "bola-parada", sub: p.subdivision })
  if (!segs.length) errs.push(`${p.id}/${d}: nenhuma ação principal`)
  segs.forEach((s, i) => {
    const nx = segs[i + 1]
    if (s.act === "P" && nx) {
      const first = s.subs.find((x) => x.role === "recv")?.step ?? nx.step
      if (first - s.step < 2 * K) errs.push(`${p.id}/${d} passo ${s.step}: o passe não chega a tempo (${first - s.step} passo)`)
      if (nx.firstTime && nx.step - s.step < 3 * K) errs.push(`${p.id}/${d} passo ${nx.step}: finalização de primeira sem tempo para a bola chegar`)
    }
  })
  const specials = segs.filter((s) => s.special).length
  if (p.special && specials !== 1) errs.push(`${p.id}/${d}: frase especial precisa de exatamente uma nota dourada (tem ${specials})`)
  if (!p.special && specials) errs.push(`${p.id}/${d}: nota dourada fora de frase especial`)
  if (p.side === "critical" && !segs.some((s) => s.act === "DEF" || s.act === "CA")) errs.push(`${p.id}/${d}: defesa crítica sem DEFESA nem bloqueio`)
  return errs
}

/** Whole catalog: every chart, unique ids, references. */
export function validateCatalog(list: PhraseDef[]): string[] {
  const errs: string[] = []
  const ids = new Set<string>()
  for (const p of list) {
    if (ids.has(p.id)) errs.push(`id repetido: ${p.id}`)
    ids.add(p.id)
    if (!MOTIFS[p.signature]) errs.push(`${p.id}: assinatura "${p.signature}" não existe`)
    for (const c of [...p.exits.success, ...p.exits.error]) if (!CATEGORIES[c]) errs.push(`${p.id}: saída para categoria inexistente "${c}"`)
    if (p.meter !== "4/4" || (p.subdivision !== 2 && p.subdivision !== 4)) errs.push(`${p.id}: métrica/subdivisão não suportada`)
    for (const d of DIFFS) errs.push(...validateChart(p, d, p.charts[d]))
    const vids = new Set<string>(["A"])
    for (const v of p.variants ?? []) {
      if (vids.has(v.id)) errs.push(`${p.id}: variação repetida "${v.id}"`)
      vids.add(v.id)
      if (!Number.isInteger(v.version) || v.version < 1) errs.push(`${p.id}/${v.id}: versão inválida`)
      for (const d of DIFFS) {
        errs.push(...validateChart(p, d, v.charts[d]).map((e) => e.replace(p.id, `${p.id}/${v.id}`)))
        const a = skeleton(p, p.charts[d])
        const b = skeleton(p, v.charts[d])
        if (a !== b) errs.push(`${p.id}/${v.id} (${d}): a variação muda a assinatura da frase (${b} ≠ ${a})`)
      }
    }
  }
  return errs
}

/**
 * The identity of a phrase: its main actions in order, their steps, holds and their length,
 * chords and first-time finishes. Ornaments (touches, feints, closing-down steps) are not in it,
 * and a run's input type (tap, double, burst) follows its ornaments.
 */
export function skeleton(p: PhraseDef, chart: import("./types").Chart): string {
  return compile(chart, p.side, { setPiece: p.category === "bola-parada", sub: p.subdivision })
    .map((s) => `${s.step}:${s.act}${s.act2 ? "+" + s.act2 : ""}${s.len ? "~" + s.len : ""}${s.kind === "hold" || s.kind === "chord" ? "/" + s.kind : ""}${s.firstTime ? "!1" : ""}${s.special ? "★" : ""}`)
    .join(" ")
}

export interface CoverageReport {
  total: number
  byCategory: Record<string, { count: number; target: number }>
  families: Record<string, number>
  /** Per difficulty: notes per beat (average over phrases), input types, phrase length in beats. */
  byDifficulty: Record<string, { notesPerBeat: number; notesPerMin: number; kinds: Record<string, number>; avgBeats: number }>
  /** Phrases whose normal chart is the same pattern (by column) as another one. */
  duplicates: string[][]
}

export function coverage(list: PhraseDef[]): CoverageReport {
  const byCategory: CoverageReport["byCategory"] = {}
  for (const [k, v] of Object.entries(CATEGORIES)) byCategory[k] = { count: 0, target: v.target }
  const families: Record<string, number> = {}
  for (const p of list) {
    byCategory[p.category].count++
    families[p.family] = (families[p.family] ?? 0) + 1
  }
  const byDifficulty: CoverageReport["byDifficulty"] = {}
  for (const d of DIFFS) {
    let notes = 0
    let beats = 0
    const kinds: Record<string, number> = {}
    for (const p of list) {
      const c = p.charts[d]
      notes += c.notes.reduce((a, n) => a + (n.act2 ? 2 : 1), 0)
      beats += p.beats
      for (const s of compile(c, p.side, { setPiece: p.category === "bola-parada", sub: p.subdivision })) {
        const k = s.kind === "hold" && s.subs.length ? "hold+tap" : s.kind
        kinds[k] = (kinds[k] ?? 0) + 1
      }
    }
    byDifficulty[d] = { notesPerBeat: +(notes / beats).toFixed(2), notesPerMin: Math.round((notes / beats) * TEMPO[d].bpm), kinds, avgBeats: +(beats / list.length).toFixed(1) }
  }
  // duplicates: same pattern of columns and rests in the normal chart
  const pat = new Map<string, string[]>()
  for (const p of list) {
    const key = formatChart({ notes: p.charts.normal.notes.map((n) => ({ ...n, act: n.act, safe: false, special: false })) }, p.beats * p.subdivision).replace(/[A-Z]+/g, (a) => String(lane(a as keyof typeof ACT_ACTION)))
    pat.set(key, [...(pat.get(key) ?? []), p.id])
  }
  return { total: list.length, byCategory, families, byDifficulty, duplicates: [...pat.values()].filter((v) => v.length > 1) }
}
