import { describe, expect, it } from "vitest"
import { toggleNote, describeSegments, chartText, setChartText } from "../../src/editor/PhraseEditor"
import { MemoryStore } from "../../src/platform/Storage"
import { TEMPO } from "../../src/config/tempo.config"
import { buildPhrase, CATALOG_SOURCES, CATALOG_VERSION, PHRASES_09, type PhraseSource } from "../../src/rhythm/playbook/catalog"
import { chartSteps, compile, formatChart, parseChart } from "../../src/rhythm/playbook/chart"
import { checkSource, exportFile, parseFile, PLAYBOOK_FORMAT, sameContent, slugId } from "../../src/rhythm/playbook/source"
import { validateCatalog } from "../../src/rhythm/playbook/validate"
import { TrainingSession } from "../../src/training/TrainingSession"
import { previewPhrase, PREVIEW_ID, PREVIEW_KEY } from "../../src/training/preview"

const src = (id: string): PhraseSource => JSON.parse(JSON.stringify(CATALOG_SOURCES.find((c) => c.id === id)!)) as PhraseSource

/** Doubles every step of a chart: the same music written on a sixteenth grid. */
const toSixteenths = (t: string): string => formatChart({ notes: parseChart(t).notes.map((n) => ({ ...n, step: n.step * 2, len: n.len ? n.len * 2 : undefined })) }, chartSteps(t) * 2)

describe("Phrase sources: the editor's data format", () => {
  it("every catalog phrase passes the editor's checks as shipped", () => {
    expect(CATALOG_SOURCES.length).toBe(60)
    for (const s of CATALOG_SOURCES) {
      const r = checkSource(s, CATALOG_SOURCES)
      expect(r.errors, s.id).toEqual([])
    }
  })

  it("export → import round trip keeps all 60 phrases identical (ids, versions, charts)", () => {
    const file = exportFile([...CATALOG_SOURCES], new Date("2026-12-12T00:00:00Z"))
    expect(file.format).toBe(PLAYBOOK_FORMAT)
    expect(file.catalog).toBe(CATALOG_VERSION)
    const back = parseFile(JSON.stringify(file), CATALOG_SOURCES)
    expect(back.errors).toEqual([])
    expect(back.phrases.length).toBe(60)
    for (const [i, p] of back.phrases.entries()) {
      expect(sameContent(p, CATALOG_SOURCES[i]), p.id).toBe(true)
      expect(buildPhrase(p)).toEqual(PHRASES_09[i])
    }
  })

  it("a changed phrase keeps its id and must raise its version", () => {
    const s = src("triangulo")
    s.h = s.h.replace(/\.(?=[^.]*$)/, ".")
    s.n = s.n + " ."
    expect(checkSource(s, CATALOG_SOURCES).errors.join()).toMatch(/suba a versão/)
    s.v = 2
    expect(checkSource(s, CATALOG_SOURCES).errors).toEqual([])
    expect(buildPhrase(s).version).toBe(2)
    expect(buildPhrase(s).id).toBe("triangulo")
  })

  it("content comparison ignores key order and the version", () => {
    const a = src("pivo")
    const b = Object.fromEntries(Object.entries(a).reverse()) as unknown as PhraseSource
    expect(sameContent(a, { ...b, v: 9 })).toBe(true)
    expect(sameContent(a, { ...b, n: b.n + " ." })).toBe(false)
  })

  it("rejects bad ids, unknown families, broken notation and unplayable charts", () => {
    const base = src("toque-curto")
    expect(checkSource({ ...base, id: "Tabela Nova" }).errors.join()).toMatch(/id inválido/)
    expect(checkSource({ ...base, fam: "nada" }).errors.join()).toMatch(/família/)
    expect(checkSource({ ...base, n: "P . X . ." }).errors.join()).toMatch(/carta n/)
    // the same thumb twice in one chord
    expect(checkSource({ ...base, id: "acorde-ruim", h: "P+C . . . . . . ." }).errors.join()).toMatch(/polegar/)
    expect(parseFile("{").errors).toEqual(["arquivo não é JSON"])
    expect(parseFile(JSON.stringify({ format: "outro", phrases: [] })).errors[0]).toMatch(PLAYBOOK_FORMAT)
    const dup = parseFile(JSON.stringify(exportFile([{ ...base, id: "nova-a" }, { ...base, id: "nova-a" }])), CATALOG_SOURCES)
    expect(dup.errors.join()).toMatch(/repetido/)
  })

  it("stable ids from names", () => {
    expect(slugId("Tabela Relâmpago!")).toBe("tabela-relampago")
    expect(slugId("  CONTRA-ATAQUE  Mortal ")).toBe("contra-ataque-mortal")
  })
})

describe("Sixteenth grid (subdivision 4)", () => {
  it("the same phrase written in sixteenths compiles to the same football and validates", () => {
    for (const id of ["tabela-relampago", "elastico", "contra-mortal", "pressao-alta", "cobertura"]) {
      const s = src(id)
      const s16: PhraseSource = { ...s, id: `${id}-16`, sub: 4, n: toSixteenths(s.n), h: toSixteenths(s.h), e: s.e ? toSixteenths(s.e) : undefined, b: s.b ? { n: toSixteenths(s.b.n), h: toSixteenths(s.b.h), e: s.b.e ? toSixteenths(s.b.e) : undefined } : undefined }
      const p8 = buildPhrase(s)
      const p16 = buildPhrase(s16)
      expect(p16.subdivision).toBe(4)
      expect(p16.beats).toBe(p8.beats)
      expect(validateCatalog([p16]), id).toEqual([])
      for (const d of ["easy", "normal", "hard"] as const) {
        const a = compile(p8.charts[d], p8.side, { sub: 2 })
        const b = compile(p16.charts[d], p16.side, { sub: 4 })
        expect(b.map((x) => [x.act, x.act2, x.kind, x.step / 2, x.subs.length]), `${id} ${d}`).toEqual(a.map((x) => [x.act, x.act2, x.kind, x.step, x.subs.length]))
      }
    }
  })

  it("Treino plays a sixteenth phrase at the same tempo (a step is half as long)", () => {
    const s = src("tabela-relampago")
    const p16 = buildPhrase({ ...s, sub: 4, n: toSixteenths(s.n), h: toSixteenths(s.h), e: s.e ? toSixteenths(s.e) : undefined, b: undefined })
    const p8 = buildPhrase(s)
    const a = new TrainingSession({ phrase: p8, variant: "A", difficulty: "normal", speed: 1, mode: "loop" })
    const b = new TrainingSession({ phrase: p16, variant: "A", difficulty: "normal", speed: 1, mode: "loop" })
    expect(b.stepMs).toBeCloseTo(a.stepMs / 2, 6)
    expect(a.stepMs).toBeCloseTo(60000 / TEMPO.normal.bpm / 2, 6)
  })

  it("a sixteenth run that is too fast for the thumbs is caught", () => {
    const s: PhraseSource = { id: "rapida-16", name: "RÁPIDA", cat: "construcao", fam: "tabela", sub: 4, n: "P C P C P C P C . . . . . . . .", h: "P C P C P C P C . . . . . . . ." }
    expect(checkSource(s, CATALOG_SOURCES).errors.length).toBeGreaterThan(0)
  })
})

describe("Editor grid operations", () => {
  const empty = { notes: [] }
  it("tap places and removes; a second action on the same step makes a chord in catalog order", () => {
    let c = toggleNote(empty, 2, "CH", "tap")
    expect(formatChart(c, 4)).toBe(". . CH .")
    c = toggleNote(c, 2, "P", "tap")
    expect(formatChart(c, 4)).toBe(". . P+CH .")
    c = toggleNote(c, 2, "CH", "tap")
    expect(formatChart(c, 4)).toBe(". . P .")
    c = toggleNote(c, 2, "P", "tap")
    expect(c.notes).toEqual([])
  })

  it("hold, gold, safe point and erase", () => {
    let c = toggleNote(empty, 0, "C", "hold", 3)
    expect(formatChart(c, 6)).toBe("C~3 . . . . .")
    c = toggleNote(c, 5, "P", "tap")
    c = toggleNote(c, 5, "P", "gold")
    c = toggleNote(c, 5, "P", "safe")
    expect(formatChart(c, 6)).toBe("C~3 . . . . | P!")
    c = toggleNote(c, 0, "C", "erase")
    expect(formatChart(c, 6)).toBe(". . . . . | P!")
  })

  it("variation B starts as a copy and edits only itself", () => {
    const s = src("ginga")
    setChartText(s, "n", "B", "D . . . P . . .")
    expect(chartText(s, "n", "B")).toBe("D . . . P . . .")
    expect(chartText(s, "n", "A")).toBe(src("ginga").n)
  })

  it("describes what the chart becomes in the match", () => {
    const p = PHRASES_09.find((x) => x.id === "elastico")!
    const lines = describeSegments(compile(p.charts.normal, p.side))
    expect(lines.length).toBeGreaterThan(1)
    expect(lines[0]).toMatch(/DRIBLE/)
  })
})

describe("Editor → Treino preview", () => {
  it("only with ?treino=previa, only valid phrases, never under a catalog id", () => {
    const store = new MemoryStore()
    store.set(PREVIEW_KEY, JSON.stringify({ ...src("pivo"), v: 2, n: src("pivo").n + " ." }))
    expect(previewPhrase("", store)).toBeNull()
    const p = previewPhrase("?treino=previa", store)!
    expect(p.id).toBe(PREVIEW_ID)
    expect(p.name).toMatch(/PRÉVIA/)
    store.set(PREVIEW_KEY, JSON.stringify({ ...src("pivo"), n: "P+C" }))
    expect(previewPhrase("?treino=previa", store)).toBeNull()
    store.set(PREVIEW_KEY, "{")
    expect(previewPhrase("?treino=previa", store)).toBeNull()
  })
})
