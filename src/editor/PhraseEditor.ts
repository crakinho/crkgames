import { TEMPO } from "../config/tempo.config"
import type { DifficultyId } from "../config/difficulty.config"
import type { SpecialKind } from "../config/special.config"
import { scaleNote } from "../audio/music/HarmonicEngine"
import { Synth } from "../audio/music/Synth"
import { CATALOG_SOURCES, CATALOG_VERSION, CATEGORY_SIDE, type PhraseSource } from "../rhythm/playbook/catalog"
import { chartSteps, compile, formatChart, parseChart, simplify } from "../rhythm/playbook/chart"
import { MOTIFS, motifNotes } from "../rhythm/playbook/motifs"
import { checkSource, exportFile, parseFile, sameContent, slugId, type SourceCheck } from "../rhythm/playbook/source"
import type { Act, Chart, ChartNote, PhraseCategory, PhraseSide, Segment } from "../rhythm/playbook/types"
import { CATEGORIES } from "../rhythm/playbook/validate"
import { webStore } from "../platform/Storage"
import { PREVIEW_KEY } from "../training/preview"

/**
 * Internal phrase editor (developer tool, only with ?editor=phrases; never linked from the game).
 * Timeline per difficulty and variation, BPM preview, eighth or sixteenth grid, taps, holds,
 * chords, gold notes and safe points; live validation (the same rules as the catalog) and the
 * football the chart compiles to; audio preview; drafts kept on the device; import / export in
 * the catalog format with stable ids and versions; "testar no Treino" opens the phrase in the game.
 */

export const DRAFTS_KEY = "perfect90.editor.v1"

type Diff = "e" | "n" | "h"
type Tool = "tap" | "hold" | "gold" | "safe" | "erase"
const DIFF_OF: Record<Diff, DifficultyId> = { e: "easy", n: "normal", h: "hard" }
const ROWS: Record<PhraseSide, Act[]> = { attack: ["P", "C", "CH", "D"], defense: ["M", "PR", "CA", "DU"], critical: ["M", "PR", "CA", "DU", "DEF"] }
const ACT_NAME: Record<Act, string> = { P: "PASSE", C: "CONDUÇÃO", CH: "CHUTE", D: "DRIBLE", M: "MARCAÇÃO", PR: "PRESSÃO", CA: "CARRINHO", DU: "DISPUTA", DEF: "DEFESA" }
const ACT_COLOR: Record<Act, string> = { P: "#3d8bff", C: "#ffc21a", CH: "#27c96b", D: "#ff4f8b", M: "#3d8bff", PR: "#ffc21a", CA: "#27c96b", DU: "#ff4f8b", DEF: "#ff4f8b" }
const ORDER: Act[] = ["P", "C", "CH", "D", "M", "PR", "CA", "DU", "DEF"]
const SPECIALS: SpecialKind[] = ["power-shot", "cross", "super-run", "vision-pass", "total-press", "monster-save"]
const SET_PIECES = ["corner", "freeKick", "throwIn", "kickoff", "goalKick"] as const

interface Drafts {
  version: 1
  phrases: PhraseSource[]
}

function loadDrafts(): PhraseSource[] {
  try {
    const d = JSON.parse(webStore.get(DRAFTS_KEY) ?? "null") as Drafts | null
    return d && d.version === 1 && Array.isArray(d.phrases) ? d.phrases : []
  } catch {
    return []
  }
}

const clone = <T>(o: T): T => JSON.parse(JSON.stringify(o)) as T

/** The chart text of one difficulty of the working phrase (variation A or B). */
export function chartText(s: PhraseSource, d: Diff, variant: "A" | "B"): string | undefined {
  if (variant === "B") return s.b?.[d]
  return s[d]
}

export function setChartText(s: PhraseSource, d: Diff, variant: "A" | "B", text: string | undefined): void {
  if (variant === "B") {
    s.b ??= { n: s.n, h: s.h }
    if (d === "e") s.b.e = text
    else s.b[d] = text ?? ""
  } else if (d === "e") s.e = text
  else s[d] = text ?? ""
}

/** Places or removes a note in a chart, keeping one note (or chord) per step. Pure (tested). */
export function toggleNote(c: Chart, step: number, act: Act, tool: Tool, len = 0): Chart {
  const notes = c.notes.map((n) => ({ ...n }))
  const at = notes.find((n) => n.step === step)
  const covers = (n: ChartNote) => n.act === act || n.act2 === act
  const drop = (n: ChartNote) => notes.splice(notes.indexOf(n), 1)
  if (tool === "erase") {
    if (at) {
      if (at.act2 && at.act2 === act) delete at.act2
      else if (at.act2 && at.act === act) {
        at.act = at.act2
        delete at.act2
      } else drop(at)
    }
  } else if (tool === "gold") {
    if (at) at.special = !at.special || undefined
  } else if (tool === "safe") {
    if (at) at.safe = !at.safe || undefined
  } else if (tool === "hold") {
    if (at) drop(at)
    notes.push({ step, act, len: Math.max(1, len) })
  } else if (!at) notes.push({ step, act })
  else if (covers(at)) {
    if (at.act2 === act) delete at.act2
    else if (at.act2) {
      at.act = at.act2
      delete at.act2
    } else drop(at)
  } else if (!at.act2 && !at.len) {
    // second column at the same step: a chord, written in catalog order (P+CH, C+D, PR+DU...)
    const [a, b] = [at.act, act].sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y))
    at.act = a
    at.act2 = b
  } else {
    drop(at)
    notes.push({ step, act })
  }
  notes.sort((a, b) => a.step - b.step)
  return { notes }
}

/** Human reading of what the chart becomes in the match. */
export function describeSegments(segs: Segment[]): string[] {
  const role: Record<string, string> = { recv: "domínio", touch: "toque", feint: "finta", close: "aproximação", prep: "ajeita" }
  return segs.map((s) => {
    const main = `${ACT_NAME[s.act]}${s.act2 ? " + " + ACT_NAME[s.act2] : ""}`
    const kind = s.kind === "hold" ? ` segurado ${s.len} passos` : s.kind === "chord" ? " (acorde)" : s.kind === "double" ? " (duplo)" : s.kind === "burst" ? " (rajada)" : ""
    const extra = s.subs.length ? ` · ${s.subs.map((x) => `${role[x.role] ?? x.role} ${x.step}`).join(", ")}` : ""
    return `${s.step}: ${main}${kind}${s.firstTime ? " de primeira" : ""}${s.special ? " ★" : ""}${extra}`
  })
}

const CSS = `
:root{--bg:#0d1220;--panel:#161d30;--line:#2a3552;--ink:#e9edf6;--dim:#8a95b0;--yel:#ffc21a;--red:#ff5a6a;--green:#27c96b}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:13px/1.35 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
#ed{display:grid;grid-template-columns:240px 1fr;height:100vh}
aside{border-right:1px solid var(--line);display:flex;flex-direction:column;min-height:0}
aside h1{font-size:14px;margin:12px;color:var(--yel);letter-spacing:.08em}
aside input{margin:0 12px 8px;padding:6px;background:var(--panel);border:1px solid var(--line);color:var(--ink)}
#list{overflow:auto;flex:1}#list div{padding:5px 12px;cursor:pointer;display:flex;justify-content:space-between;gap:6px}
#list div:hover,#list div.on{background:var(--panel)}#list small{color:var(--dim)}#list .draft{color:var(--yel)}
.side-actions{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:10px 12px;border-top:1px solid var(--line)}
main{overflow:auto;padding:14px 18px;min-width:0}
button{background:var(--panel);color:var(--ink);border:1px solid var(--line);padding:6px 10px;cursor:pointer;font:inherit}
button:hover{border-color:var(--dim)}button.on{background:var(--yel);color:#111;border-color:var(--yel)}button.primary{background:var(--yel);color:#111}
.row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:10px}
label{color:var(--dim);display:flex;gap:6px;align-items:center}
input,select{background:var(--panel);color:var(--ink);border:1px solid var(--line);padding:5px;font:inherit}
input[type=number]{width:64px}#name{width:220px}
.grid{display:grid;gap:2px;margin:6px 0 8px;user-select:none;overflow-x:auto;padding-bottom:4px}
.cell{height:26px;min-width:22px;background:#111829;border-radius:2px;position:relative;cursor:pointer}
.cell.beat{background:#16203a}.cell.bar{box-shadow:inset 2px 0 0 #3a4a75}
.cell .n{position:absolute;inset:3px;border-radius:3px}.cell .n.gold{box-shadow:0 0 0 2px #fff,0 0 8px var(--yel)}
.cell .hold{position:absolute;top:9px;bottom:9px;left:-2px;right:-2px;opacity:.55}
.cell.play{outline:2px solid #fff}.rowlab{font-size:11px;color:var(--dim);align-self:center;padding-right:6px;white-space:nowrap}
.head{height:16px;font-size:10px;color:var(--dim);text-align:center;cursor:pointer}.head.safe{color:var(--yel)}
#text{width:100%;padding:6px;margin-bottom:8px}
.panels{display:grid;grid-template-columns:1fr 1fr;gap:16px}.box{background:var(--panel);border:1px solid var(--line);padding:10px;min-height:80px}
.box h3{margin:0 0 6px;font-size:12px;color:var(--yel)}.err{color:var(--red)}.ok{color:var(--green)}.warn{color:var(--yel)}
.box ul{margin:0;padding-left:16px}.muted{color:var(--dim)}#status{margin-left:auto;color:var(--dim)}
.cell{touch-action:none}
@media (max-width:800px){#ed{grid-template-columns:1fr;height:auto}aside{border-right:0;border-bottom:1px solid var(--line)}#list{max-height:150px}
.side-actions{grid-template-columns:repeat(4,1fr)}main{padding:10px}.panels{grid-template-columns:1fr}#name{width:150px}}
`

export class PhraseEditor {
  private drafts = loadDrafts()
  private cur!: PhraseSource
  /** The catalog version of the phrase being edited (undefined for a new phrase). */
  private base?: PhraseSource
  private isNew = false
  private diff: Diff = "n"
  private variant: "A" | "B" = "A"
  private tool: Tool = "tap"
  private bpm: number | null = null
  private filter = ""
  private root: HTMLElement
  private playing: { stop: () => void } | null = null
  private drag: { row: Act; start: number; end: number } | null = null
  private check: SourceCheck = { errors: [], warnings: [] }

  constructor(host: HTMLElement) {
    const style = document.createElement("style")
    style.textContent = CSS
    document.head.appendChild(style)
    document.title = "Perfect 90 — editor de frases"
    this.root = host
    this.open(CATALOG_SOURCES[0])
    window.addEventListener("pointerup", () => this.endDrag())
  }

  // ------------------------------------------------------------------ data
  private open(src: PhraseSource, isNew = false, keepMsg = false): void {
    this.stop()
    if (!keepMsg) this.msg = null
    this.cur = clone(src)
    this.base = CATALOG_SOURCES.find((c) => c.id === src.id)
    this.isNew = isNew
    this.variant = "A"
    this.render()
  }

  private get side(): PhraseSide {
    return this.cur.side ?? CATEGORY_SIDE[this.cur.cat]
  }

  private get sub(): number {
    return this.cur.sub ?? 2
  }

  /** Chart of the current difficulty and variation (Fácil derived when not written). */
  private chart(): { chart: Chart; derived: boolean; text: string } {
    const t = chartText(this.cur, this.diff, this.variant)
    if (t !== undefined && t !== "") return { chart: parseChart(t), derived: false, text: t }
    const normal = chartText(this.cur, "n", this.variant) ?? this.cur.n
    const c = simplify(parseChart(normal), this.side, this.sub)
    return { chart: c, derived: true, text: formatChart(c, chartSteps(normal)) }
  }

  private steps(): number {
    const all = [this.cur.n, this.cur.h, this.cur.e, this.cur.b?.n, this.cur.b?.h, this.cur.b?.e].filter((x): x is string => !!x)
    return Math.max(this.sub * 2, ...all.map(chartSteps))
  }

  private write(c: Chart, steps = this.steps()): void {
    setChartText(this.cur, this.diff, this.variant, formatChart(c, steps))
    this.touch()
  }

  /** Any change: a catalog phrase that differs from the shipped one gets the next version. */
  private touch(): void {
    if (this.base) {
      const same = sameContent(this.base, this.cur)
      this.cur.v = same ? this.base.v : (this.base.v ?? 1) + 1
    }
    this.render()
  }

  /** The phrase as it would be saved (a new phrase takes its id from the name). */
  private work(): PhraseSource {
    return this.isNew ? { ...this.cur, id: slugId(this.cur.name) } : this.cur
  }

  private saveDraft(): void {
    if (this.isNew) {
      const id = slugId(this.cur.name)
      if (!id) return this.status("dê um nome à frase antes de salvar", true)
      if (CATALOG_SOURCES.some((c) => c.id === id) || this.drafts.some((d) => d.id === id && d !== this.cur)) return this.status(`já existe uma frase "${id}": mude o nome`, true)
      this.cur.id = id
      this.isNew = false
    }
    this.drafts = this.drafts.filter((d) => d.id !== this.cur.id)
    this.drafts.push(clone(this.cur))
    webStore.set(DRAFTS_KEY, JSON.stringify({ version: 1, phrases: this.drafts } satisfies Drafts))
    this.status(`rascunho salvo: ${this.cur.id} v${this.cur.v ?? 1}`)
    this.render()
  }

  private download(list: PhraseSource[], name: string): void {
    const blob = new Blob([JSON.stringify(exportFile(list), null, 2)], { type: "application/json" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }

  private import(file: File): void {
    void file.text().then((text) => {
      const r = parseFile(text, CATALOG_SOURCES)
      for (const p of r.phrases) {
        this.drafts = this.drafts.filter((d) => d.id !== p.id)
        this.drafts.push(p)
      }
      webStore.set(DRAFTS_KEY, JSON.stringify({ version: 1, phrases: this.drafts } satisfies Drafts))
      this.status(`${r.phrases.length} frase(s) importada(s)${r.errors.length ? `, ${r.errors.length} erro(s): ${r.errors.slice(0, 3).join(" | ")}` : ""}`, r.errors.length > 0)
      if (r.phrases[0]) this.open(r.phrases[0], false, true)
      else this.render()
    })
  }

  private testInGame(): void {
    if (this.check.errors.length) return this.status("corrija os erros antes de testar no Treino", true)
    webStore.set(PREVIEW_KEY, JSON.stringify(this.work()))
    window.open(`${location.pathname}?treino=previa`, "_blank")
  }

  private msg: { text: string; bad: boolean } | null = null

  /** One line next to the name; it survives the re-render that usually follows an action. */
  private status(text: string, bad = false): void {
    this.msg = { text, bad }
    this.paintStatus()
  }

  private paintStatus(): void {
    const el = this.root.querySelector<HTMLElement>("#status")
    if (el && this.msg) {
      el.textContent = this.msg.text
      el.style.color = this.msg.bad ? "var(--red)" : "var(--green)"
    }
  }

  // ------------------------------------------------------------------ audio preview
  private play(): void {
    this.stop()
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    const synth = new Synth(ctx)
    synth.setLevels(0.8, 0.9, 0)
    const bpm = this.bpm ?? TEMPO[DIFF_OF[this.diff]].bpm
    const stepSec = 60 / bpm / this.sub
    const steps = this.steps()
    const { chart } = this.chart()
    const t0 = ctx.currentTime + 0.15
    const loops = 4
    const len = steps * stepSec
    const pitch: Record<string, number> = { P: 4, C: 2, CH: 7, D: 5, M: 0, PR: 2, CA: 4, DU: 5, DEF: 7 }
    for (let k = 0; k < loops; k++) {
      const base = t0 + k * len
      for (let i = 0; i < steps; i += this.sub) synth.play({ inst: i % (this.sub * 4) === 0 ? "kick" : "hat", vel: i === 0 ? 0.9 : 0.5 }, base + i * stepSec, stepSec)
      for (const n of chart.notes) {
        const notes = [scaleNote(pitch[n.act] ?? 0, 1), ...(n.act2 ? [scaleNote(pitch[n.act2] ?? 0, 1)] : [])]
        synth.play({ inst: "keys", vel: n.special ? 1 : 0.75, notes, durSteps: n.len ?? 1 }, base + n.step * stepSec, stepSec)
      }
      const m = MOTIFS[this.cur.fam]
      if (m) for (const [i, deg] of motifNotes(m)) synth.play({ inst: m.inst, vel: 0.45, notes: [scaleNote(deg, m.inst === "bass" ? -1 : 0)], durSteps: this.sub / 2 }, base + i * (this.sub / 2) * stepSec, stepSec)
    }
    let raf = 0
    const tick = () => {
      const t = ctx.currentTime - t0
      const step = Math.floor((t % len) / stepSec)
      this.root.querySelectorAll(".cell.play").forEach((c) => c.classList.remove("play"))
      if (t >= 0 && t < len * loops) {
        this.root.querySelectorAll<HTMLElement>(`.cell[data-step="${step}"]`).forEach((c) => c.classList.add("play"))
        raf = requestAnimationFrame(tick)
      } else this.stop()
    }
    raf = requestAnimationFrame(tick)
    this.playing = {
      stop: () => {
        cancelAnimationFrame(raf)
        synth.dispose()
        void ctx.close()
        this.root.querySelectorAll(".cell.play").forEach((c) => c.classList.remove("play"))
      },
    }
  }

  private stop(): void {
    this.playing?.stop()
    this.playing = null
  }

  // ------------------------------------------------------------------ grid editing
  private endDrag(): void {
    const d = this.drag
    if (!d) return
    this.drag = null
    const a = Math.min(d.start, d.end)
    const len = Math.abs(d.end - d.start)
    this.write(toggleNote(this.chart().chart, a, d.row, "hold", Math.max(1, len)))
  }

  private onCell(step: number, row: Act, kind: "down" | "enter"): void {
    if (kind === "enter") {
      if (this.drag && this.drag.row === row) {
        this.drag.end = step
        this.root.querySelectorAll<HTMLElement>(`.cell[data-row="${row}"]`).forEach((c) => {
          const s = Number(c.dataset.step)
          c.style.outline = s >= Math.min(this.drag!.start, step) && s <= Math.max(this.drag!.start, step) ? "1px dashed #fff" : ""
        })
      }
      return
    }
    if (this.tool === "hold") {
      this.drag = { row, start: step, end: step + 1 }
      return
    }
    this.write(toggleNote(this.chart().chart, step, row, this.tool))
  }

  // ------------------------------------------------------------------ render
  private render(): void {
    const work = this.work()
    this.check = checkSource(work, CATALOG_SOURCES)
    if (this.isNew && (CATALOG_SOURCES.some((c) => c.id === work.id) || this.drafts.some((d) => d.id === work.id))) this.check.errors.unshift(`já existe uma frase com o id "${work.id}": mude o nome`)
    const { chart, derived, text } = this.chart()
    const steps = this.steps()
    const rows = ROWS[this.side]
    const catalogIds = new Set(CATALOG_SOURCES.map((c) => c.id))
    const list = [...this.drafts.filter((d) => !catalogIds.has(d.id)), ...CATALOG_SOURCES].filter((p) => !this.filter || (p.name + p.id).toLowerCase().includes(this.filter))
    const tempo = TEMPO[DIFF_OF[this.diff]].bpm
    let segs: Segment[] = []
    try {
      segs = compile(chart, this.side, { setPiece: this.cur.cat === "bola-parada", sub: this.sub })
    } catch {
      segs = []
    }
    const pre = this.cur.pre ?? {}
    const opt = <T extends string>(vals: readonly T[], sel: T | undefined, label = (v: T) => v as string) => vals.map((v) => `<option value="${v}"${v === sel ? " selected" : ""}>${label(v)}</option>`).join("")
    const cells: string[] = []
    cells.push(`<div></div>`)
    for (let i = 0; i < steps; i++) {
      const n = chart.notes.find((x) => x.step === i)
      cells.push(`<div class="head${n?.safe ? " safe" : ""}" data-head="${i}">${n?.safe ? "|" : i % this.sub === 0 ? i / this.sub + 1 : "·"}</div>`)
    }
    for (const r of rows) {
      cells.push(`<div class="rowlab">${ACT_NAME[r]}</div>`)
      for (let i = 0; i < steps; i++) {
        const n = chart.notes.find((x) => x.step === i && (x.act === r || x.act2 === r))
        const held = chart.notes.find((x) => x.len && x.act === r && i > x.step && i < x.step + x.len)
        const cls = `cell${i % this.sub === 0 ? " beat" : ""}${i % (this.sub * 4) === 0 ? " bar" : ""}`
        const inner = n ? `<div class="n${n.special ? " gold" : ""}" style="background:${ACT_COLOR[r]}"></div>` : held ? `<div class="hold" style="background:${ACT_COLOR[r]}"></div>` : ""
        cells.push(`<div class="${cls}" data-step="${i}" data-row="${r}">${inner}</div>`)
      }
    }
    const errs = this.check.errors
    const known = this.base ? `catálogo v${this.base.v ?? 1}` : this.isNew ? "nova" : "rascunho"
    this.root.innerHTML = `
<div id="ed">
  <aside>
    <h1>EDITOR DE FRASES</h1>
    <input id="q" placeholder="buscar" value="${this.filter}">
    <div id="list">${list.map((p) => `<div data-id="${p.id}" class="${p.id === this.cur.id ? "on" : ""}"><span class="${this.drafts.some((d) => d.id === p.id) ? "draft" : ""}">${p.name}</span><small>${CATEGORIES[p.cat]?.label.slice(0, 4) ?? ""}</small></div>`).join("")}</div>
    <div class="side-actions">
      <button id="new">Nova</button><button id="dup">Duplicar</button>
      <button id="imp">Importar</button><button id="expAll">Exportar rascunhos</button>
    </div>
    <input id="file" type="file" accept="application/json" hidden>
  </aside>
  <main>
    <div class="row">
      <label>Nome <input id="name" value="${this.cur.name.replace(/"/g, "&quot;")}"></label>
      <span class="muted">id: ${this.isNew ? slugId(this.cur.name) || "—" : this.cur.id} · versão ${this.cur.v ?? 1} (${known}) · catálogo ${CATALOG_VERSION}</span>
      <span id="status"></span>
      <button id="test">Testar no Treino</button>
      <button id="save">Salvar rascunho</button>
      <button id="exp">Exportar frase</button>
    </div>
    <div class="row">
      <label>Categoria <select id="cat">${opt(Object.keys(CATEGORIES) as PhraseCategory[], this.cur.cat, (c) => CATEGORIES[c].label)}</select></label>
      <label>Família/assinatura <select id="fam">${opt(Object.keys(MOTIFS), this.cur.fam)}</select></label>
      <label>Lado <select id="side">${opt(["attack", "defense", "critical"] as PhraseSide[], this.side, (s) => ({ attack: "ataque", defense: "defesa", critical: "crítica" })[s])}</select></label>
      <label>Especial <select id="special"><option value="">—</option>${opt(SPECIALS, this.cur.special)}</select></label>
      <label>Peso <input id="w" type="number" step="0.1" min="0.1" value="${this.cur.w ?? 1}"></label>
      <label><input id="fallback" type="checkbox"${this.cur.fallback ? " checked" : ""}> segura (fallback)</label>
    </div>
    <div class="row">
      <label>Zona <input id="z0" type="number" value="${pre.zone?.[0] ?? ""}"> a <input id="z1" type="number" value="${pre.zone?.[1] ?? ""}"></label>
      <label>Receptores ≥ <input id="rec" type="number" min="0" value="${pre.receivers ?? ""}"></label>
      <label>Perigo ≤ <input id="danger" type="number" min="0" value="${pre.danger ?? ""}"> m</label>
      ${(["wing", "marker", "space", "counter", "shot", "meter"] as const).map((k) => `<label><input class="pre" data-k="${k}" type="checkbox"${pre[k] ? " checked" : ""}> ${({ wing: "ponta", marker: "marcador", space: "espaço", counter: "contra-ataque", shot: "chute possível", meter: "medidor cheio" })[k]}</label>`).join("")}
      ${this.cur.cat === "bola-parada" ? `<label>Bola parada ${SET_PIECES.map((k) => `<label><input class="sp" data-k="${k}" type="checkbox"${pre.setPiece?.includes(k) ? " checked" : ""}>${k}</label>`).join("")}</label>` : ""}
    </div>
    <div class="row">
      ${(["e", "n", "h"] as Diff[]).map((d) => `<button class="diff${d === this.diff ? " on" : ""}" data-d="${d}">${({ e: "Fácil", n: "Normal", h: "Difícil" })[d]}</button>`).join("")}
      <span class="muted">|</span>
      <button class="var${this.variant === "A" ? " on" : ""}" data-v="A">Variação A</button>
      <button class="var${this.variant === "B" ? " on" : ""}" data-v="B">Variação B${this.cur.b ? "" : " (criar)"}</button>
      ${this.variant === "B" && this.cur.b ? `<button id="dropB">remover B</button>` : ""}
      <span class="muted">|</span>
      <label>Grade <select id="sub"><option value="2"${this.sub === 2 ? " selected" : ""}>colcheia</option><option value="4"${this.sub === 4 ? " selected" : ""}>semicolcheia</option></select></label>
      <label>Tempos <input id="beats" type="number" min="2" max="16" value="${Math.ceil(steps / this.sub)}"></label>
      <label>BPM prévia <input id="bpm" type="number" min="40" max="220" placeholder="${tempo}" value="${this.bpm ?? ""}"></label>
    </div>
    <div class="row">
      ${(["tap", "hold", "gold", "safe", "erase"] as Tool[]).map((t) => `<button class="tool${t === this.tool ? " on" : ""}" data-t="${t}">${({ tap: "Nota / acorde", hold: "Hold (arraste)", gold: "Dourada ★", safe: "Ponto seguro |", erase: "Apagar" })[t]}</button>`).join("")}
      <button id="play" class="primary">${this.playing ? "Parar" : "▶ Prévia"}</button>
    </div>
    ${derived ? `<div class="row warn">Fácil derivado do Normal (mostrado abaixo). Qualquer edição passa a escrevê-lo à mão. <button id="undoEasy"${this.cur.e === undefined && this.variant === "A" ? " disabled" : ""}>voltar a derivar</button></div>` : this.diff === "e" ? `<div class="row"><button id="undoEasy">voltar a derivar o Fácil</button></div>` : ""}
    <div class="grid" style="grid-template-columns:auto repeat(${steps}, minmax(22px,1fr))">${cells.join("")}</div>
    <input id="text" value="${text}" spellcheck="false" title="notação: . pausa, | ponto seguro, P C CH D M PR CA DU DEF, A+B acorde, C~3 hold, ! dourada">
    <div class="panels">
      <div class="box"><h3>Validação (mesmas regras do catálogo)</h3>${errs.length ? `<ul>${errs.map((e) => `<li class="err">${e}</li>`).join("")}</ul>` : `<div class="ok">Pronta para o catálogo nas três dificuldades${this.cur.b ? " e na variação B" : ""}.</div>`}${this.check.warnings.map((w) => `<div class="warn">${w}</div>`).join("")}</div>
      <div class="box"><h3>No jogo (${({ e: "Fácil", n: "Normal", h: "Difícil" })[this.diff]}, ${tempo} BPM)</h3><ul>${describeSegments(segs).map((l) => `<li>${l}</li>`).join("") || "<li class='muted'>nenhuma ação</li>"}</ul></div>
    </div>
  </main>
</div>`
    this.bind()
    this.paintStatus()
  }

  private bind(): void {
    const $ = <T extends HTMLElement>(sel: string) => this.root.querySelector<T>(sel)
    const on = (sel: string, ev: string, fn: (e: Event) => void) => $(sel)?.addEventListener(ev, fn)
    on("#q", "input", (e) => {
      this.filter = (e.target as HTMLInputElement).value.toLowerCase()
      const pos = (e.target as HTMLInputElement).selectionStart
      this.render()
      const q = $<HTMLInputElement>("#q")!
      q.focus()
      q.setSelectionRange(pos, pos)
    })
    this.root.querySelectorAll<HTMLElement>("#list div").forEach((el) =>
      el.addEventListener("click", () => {
        const id = el.dataset.id!
        this.open(this.drafts.find((d) => d.id === id) ?? CATALOG_SOURCES.find((c) => c.id === id)!)
      }),
    )
    on("#new", "click", () => this.open({ id: "", name: "NOVA FRASE", cat: "construcao", fam: "tabela", n: "P . C . P . . .", h: "P . C . P . C ." }, true))
    on("#dup", "click", () => this.open({ ...clone(this.cur), id: "", name: `${this.cur.name} 2`.slice(0, 22), v: 1 }, true))
    on("#imp", "click", () => $<HTMLInputElement>("#file")!.click())
    on("#file", "change", (e) => {
      const f = (e.target as HTMLInputElement).files?.[0]
      if (f) this.import(f)
    })
    on("#expAll", "click", () => (this.drafts.length ? this.download(this.drafts, `perfect90-frases-${new Date().toISOString().slice(0, 10)}.json`) : this.status("nenhum rascunho salvo", true)))
    on("#exp", "click", () => {
      if (this.check.errors.length) return this.status("a frase tem erros: exporte depois de corrigir", true)
      const w = this.work()
      this.download([w], `perfect90-${w.id}-v${w.v ?? 1}.json`)
    })
    on("#save", "click", () => this.saveDraft())
    on("#test", "click", () => this.testInGame())
    on("#play", "click", () => (this.playing ? (this.stop(), this.render()) : (this.play(), $("#play")!.textContent = "Parar")))
    on("#name", "change", (e) => {
      this.cur.name = (e.target as HTMLInputElement).value.toUpperCase().slice(0, 30)
      this.touch()
    })
    on("#cat", "change", (e) => {
      this.cur.cat = (e.target as HTMLSelectElement).value as PhraseCategory
      if (this.cur.side && this.cur.side === CATEGORY_SIDE[this.cur.cat]) delete this.cur.side
      this.touch()
    })
    on("#fam", "change", (e) => {
      this.cur.fam = (e.target as HTMLSelectElement).value
      this.touch()
    })
    on("#side", "change", (e) => {
      const v = (e.target as HTMLSelectElement).value as PhraseSide
      if (v === CATEGORY_SIDE[this.cur.cat]) delete this.cur.side
      else this.cur.side = v
      this.touch()
    })
    on("#special", "change", (e) => {
      const v = (e.target as HTMLSelectElement).value
      if (v) this.cur.special = v as SpecialKind
      else delete this.cur.special
      this.touch()
    })
    on("#w", "change", (e) => {
      const v = Number((e.target as HTMLInputElement).value)
      if (v > 0 && v !== 1) this.cur.w = v
      else delete this.cur.w
      this.touch()
    })
    on("#fallback", "change", (e) => {
      if ((e.target as HTMLInputElement).checked) this.cur.fallback = true
      else delete this.cur.fallback
      this.touch()
    })
    const pre = () => (this.cur.pre ??= {})
    const num = (sel: string, set: (v: number | undefined) => void) =>
      on(sel, "change", (e) => {
        const raw = (e.target as HTMLInputElement).value
        set(raw === "" ? undefined : Number(raw))
        if (this.cur.pre && !Object.keys(this.cur.pre).length) delete this.cur.pre
        this.touch()
      })
    num("#z0", (v) => {
      const z = pre().zone ?? [0, 100]
      if (v === undefined) delete pre().zone
      else pre().zone = [v, z[1]]
    })
    num("#z1", (v) => {
      const z = pre().zone ?? [0, 100]
      if (v === undefined) delete pre().zone
      else pre().zone = [z[0], v]
    })
    num("#rec", (v) => (v === undefined ? delete pre().receivers : (pre().receivers = v)))
    num("#danger", (v) => (v === undefined ? delete pre().danger : (pre().danger = v)))
    this.root.querySelectorAll<HTMLInputElement>("input.pre").forEach((el) =>
      el.addEventListener("change", () => {
        const k = el.dataset.k as "wing" | "marker" | "space" | "counter" | "shot" | "meter"
        if (el.checked) pre()[k] = true
        else delete pre()[k]
        if (!Object.keys(pre()).length) delete this.cur.pre
        this.touch()
      }),
    )
    this.root.querySelectorAll<HTMLInputElement>("input.sp").forEach((el) =>
      el.addEventListener("change", () => {
        const k = el.dataset.k as (typeof SET_PIECES)[number]
        const set = new Set(pre().setPiece ?? [])
        if (el.checked) set.add(k)
        else set.delete(k)
        if (set.size) pre().setPiece = [...set]
        else delete pre().setPiece
        this.touch()
      }),
    )
    this.root.querySelectorAll<HTMLElement>("button.diff").forEach((b) => b.addEventListener("click", () => ((this.diff = b.dataset.d as Diff), this.render())))
    this.root.querySelectorAll<HTMLElement>("button.var").forEach((b) =>
      b.addEventListener("click", () => {
        this.variant = b.dataset.v as "A" | "B"
        if (this.variant === "B" && !this.cur.b) {
          this.cur.b = { n: this.cur.n, h: this.cur.h, ...(this.cur.e ? { e: this.cur.e } : {}) }
          this.touch()
        } else this.render()
      }),
    )
    on("#dropB", "click", () => {
      delete this.cur.b
      this.variant = "A"
      this.touch()
    })
    this.root.querySelectorAll<HTMLElement>("button.tool").forEach((b) => b.addEventListener("click", () => ((this.tool = b.dataset.t as Tool), this.render())))
    on("#sub", "change", (e) => {
      const v = Number((e.target as HTMLSelectElement).value) as 2 | 4
      if (v === this.sub) return
      // keep the music: every step is split (eighths → sixteenths) or merged back
      const k = v / this.sub
      const scale = (t: string | undefined) => (t === undefined ? undefined : formatChart({ notes: parseChart(t).notes.map((n) => ({ ...n, step: Math.round(n.step * k), len: n.len ? Math.max(1, Math.round(n.len * k)) : undefined })) }, Math.ceil(chartSteps(t) * k)))
      this.cur.n = scale(this.cur.n)!
      this.cur.h = scale(this.cur.h)!
      this.cur.e = scale(this.cur.e)
      if (this.cur.b) this.cur.b = { n: scale(this.cur.b.n)!, h: scale(this.cur.b.h)!, e: scale(this.cur.b.e) }
      if (v === 2) delete this.cur.sub
      else this.cur.sub = v
      this.touch()
    })
    on("#beats", "change", (e) => {
      const beats = Math.max(2, Math.min(16, Number((e.target as HTMLInputElement).value) || 2))
      const steps = beats * this.sub
      const fit = (t: string | undefined) => (t === undefined ? undefined : formatChart({ notes: parseChart(t).notes.filter((n) => n.step < steps) }, steps))
      this.cur.n = fit(this.cur.n)!
      this.cur.h = fit(this.cur.h)!
      this.cur.e = fit(this.cur.e)
      if (this.cur.b) this.cur.b = { n: fit(this.cur.b.n)!, h: fit(this.cur.b.h)!, e: fit(this.cur.b.e) }
      this.touch()
    })
    on("#bpm", "change", (e) => {
      const v = Number((e.target as HTMLInputElement).value)
      this.bpm = v >= 40 && v <= 220 ? v : null
      this.render()
    })
    on("#undoEasy", "click", () => {
      setChartText(this.cur, "e", this.variant, undefined)
      if (this.cur.b && this.variant === "B") delete this.cur.b.e
      this.touch()
    })
    on("#text", "change", (e) => {
      const t = (e.target as HTMLInputElement).value.trim()
      try {
        parseChart(t)
        setChartText(this.cur, this.diff, this.variant, t)
        this.touch()
      } catch (err) {
        this.status(`notação: ${(err as Error).message}`, true)
      }
    })
    this.root.querySelectorAll<HTMLElement>(".cell").forEach((c) => {
      const step = Number(c.dataset.step)
      const row = c.dataset.row as Act
      c.addEventListener("pointerdown", (e) => {
        e.preventDefault()
        this.onCell(step, row, "down")
      })
    })
    $(".grid")?.addEventListener("pointermove", (e) => {
      if (!this.drag) return
      const el = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>(".cell")
      if (el?.dataset.step) this.onCell(Number(el.dataset.step), el.dataset.row as Act, "enter")
    })
    this.root.querySelectorAll<HTMLElement>(".head").forEach((h) =>
      h.addEventListener("click", () => {
        const step = Number(h.dataset.head)
        const c = this.chart().chart
        if (c.notes.some((n) => n.step === step)) this.write(toggleNote(c, step, "P", "safe"))
      }),
    )
  }
}
