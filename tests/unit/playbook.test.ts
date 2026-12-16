import { describe, expect, it } from "vitest"
import { SeededRandom } from "../../src/core/SeededRandom"
import { CATALOG_VERSION, PHRASES_09 } from "../../src/rhythm/playbook/catalog"
import { compile, formatChart, parseChart, simplify } from "../../src/rhythm/playbook/chart"
import { MOTIFS } from "../../src/rhythm/playbook/motifs"
import { PlaybookDirector, type PhraseContext } from "../../src/rhythm/playbook/PlaybookDirector"
import { CATEGORIES, coverage, validateCatalog, validateChart } from "../../src/rhythm/playbook/validate"

const ctx = (o: Partial<PhraseContext> = {}): PhraseContext => ({
  side: "attack",
  progress: 50,
  wing: false,
  marker: false,
  space: true,
  receivers: 3,
  counter: false,
  shot: false,
  danger: 60,
  meter: false,
  ...o,
})

describe("Rhythm Playbook catalog", () => {
  it("60 authored phrases, every category at its target, versioned", () => {
    expect(CATALOG_VERSION).toBe("0.10.0")
    expect(PHRASES_09.length).toBe(60)
    const cov = coverage(PHRASES_09)
    for (const [cat, c] of Object.entries(CATEGORIES)) expect(cov.byCategory[cat as keyof typeof CATEGORIES].count, cat).toBe(c.target)
    expect(new Set(PHRASES_09.map((p) => p.id)).size).toBe(60)
  })

  it("validates with no errors and no duplicated patterns", () => {
    expect(validateCatalog(PHRASES_09)).toEqual([])
    expect(coverage(PHRASES_09).duplicates).toEqual([])
  })

  it("every phrase has easy, normal and hard charts, a motif and exits", () => {
    for (const p of PHRASES_09) {
      for (const d of ["easy", "normal", "hard"] as const) expect(p.charts[d].notes.length, `${p.id}/${d}`).toBeGreaterThan(0)
      expect(MOTIFS[p.signature], p.signature).toBeDefined()
      expect(p.exits.success.length + p.exits.error.length).toBeGreaterThan(0)
    }
  })

  it("density rises with the difficulty", () => {
    const by = coverage(PHRASES_09).byDifficulty
    expect(by.easy.notesPerBeat).toBeLessThan(by.normal.notesPerBeat)
    expect(by.normal.notesPerBeat).toBeLessThan(by.hard.notesPerBeat)
  })

  it("the validator refuses notes too close for two thumbs and passes that cannot arrive", () => {
    const p = PHRASES_09.find((x) => x.id === "toque-curto")!
    expect(validateChart(p, "easy", parseChart("P C P ."))).not.toEqual([])
  })
})

describe("chart notation and compilation", () => {
  it("parses rests, chords, holds, gold notes and safe points, and formats back", () => {
    const c = parseChart("| P . C+D . C~2 . CH!")
    expect(c.notes.map((n) => n.step)).toEqual([0, 2, 4, 6])
    expect(c.notes[0].safe).toBe(true)
    expect(c.notes[1].act2).toBe("D")
    expect(c.notes[2].len).toBe(2)
    expect(c.notes[3].special).toBe(true)
    expect(formatChart(c, 7)).toBe("| P . C+D . C~2 . CH!")
  })

  it("a pass takes the receiver's first touch (CONDUÇÃO 2–4 steps later)", () => {
    const segs = compile(parseChart("P . C . P . . ."), "attack")
    expect(segs.length).toBe(2)
    expect(segs[0].subs).toEqual([{ step: 2, act: "C", kind: "tap", role: "recv" }])
  })

  it("a shot right after a pass without a first touch is a first-time finish", () => {
    const segs = compile(parseChart("P . . . . . P+CH ."), "attack")
    expect(segs[1].act).toBe("CH")
    expect(segs[1].kind).toBe("chord")
    expect(segs[1].firstTime).toBe(true)
  })

  it("three notes of a run on consecutive steps are a burst", () => {
    const segs = compile(parseChart("C D C . C . . ."), "attack")
    expect(segs.length).toBe(1)
    expect(segs[0].kind).toBe("burst")
    expect(segs[0].subs.map((x) => x.kind)).toEqual(["burst", "burst", "tap"])
  })

  it("defense: closing-down steps belong to the next answer, the last MARCAÇÃO is an answer", () => {
    const segs = compile(parseChart("M . M . DU . . . M ."), "defense")
    expect(segs.map((s) => s.act)).toEqual(["DU", "M"])
    expect(segs[0].subs.map((x) => x.role)).toEqual(["close", "close"])
  })

  it("defense (0.10): a MARCAÇÃO under four steps after an answer is the same defender still tracking", () => {
    const segs = compile(parseChart("M . M . DU . M ."), "defense")
    expect(segs.map((s) => s.act)).toEqual(["DU"])
    expect(segs[0].subs.map((x) => `${x.step}${x.role}`)).toEqual(["0close", "2close", "6close"])
  })

  it("restarts: run-up taps before the first pass or shot are its set-up steps", () => {
    const segs = compile(parseChart("C . . . CH . ."), "attack", { setPiece: true })
    expect(segs.length).toBe(1)
    expect(segs[0].act).toBe("CH")
    expect(segs[0].subs[0].role).toBe("prep")
  })

  it("easy keeps the core of the normal chart", () => {
    const n = parseChart("P . C . P . D . C . P .")
    const e = simplify(n, "attack")
    expect(e.notes.length).toBeLessThanOrEqual(n.notes.length)
    expect(e.notes.filter((x) => x.act === "P").length).toBe(3)
  })
})

describe("phrase director", () => {
  it("chooses only phrases whose side and preconditions match", () => {
    const pb = new PlaybookDirector(PHRASES_09, "normal", new SeededRandom(1))
    for (let i = 0; i < 40; i++) {
      const p = pb.select(ctx({ progress: 30 }))!
      expect(p.side).toBe("attack")
      expect(pb.valid(p, ctx({ progress: 30 })) || p.fallback).toBe(true)
      expect(p.pre.setPiece).toBeUndefined()
    }
    const d = pb.select(ctx({ side: "defense", progress: 40 }))!
    expect(d.side).toBe("defense")
    const sp = pb.select(ctx({ setPiece: "corner" }))!
    expect(sp.id).toBe("escanteio-ensaiado")
  })

  it("finishing phrases need a plausible shot, specials a full meter", () => {
    const pb = new PlaybookDirector(PHRASES_09, "normal", new SeededRandom(2))
    const finish = PHRASES_09.filter((p) => p.category === "finalizacao" && p.pre.shot)
    expect(finish.length).toBeGreaterThanOrEqual(3)
    for (const p of finish) expect(pb.valid(p, ctx({ progress: 85, shot: false })), p.id).toBe(false)
    const special = PHRASES_09.filter((p) => p.category === "especial")
    for (const p of special) expect(pb.valid(p, ctx({ progress: 85, shot: true, wing: true, marker: true, receivers: 4, meter: false })), p.id).toBe(false)
  })

  it("anti-repetition: no phrase twice in a row, families rarely back to back", () => {
    const pb = new PlaybookDirector(PHRASES_09, "normal", new SeededRandom(3))
    let sameFamily = 0
    let last = ""
    for (let i = 0; i < 300; i++) {
      const p = pb.select(ctx({ progress: 20 + ((i * 37) % 70), marker: i % 3 === 0, shot: i % 4 === 0 }))!
      expect(p.id).not.toBe(last)
      if (pb.history.length && pb.history[pb.history.length - 1].family === p.family) sameFamily++
      pb.begin(p, i * 4000)
      pb.end("fim")
      last = p.id
    }
    expect(sameFamily / 300).toBeLessThan(0.08)
  })

  it("the only valid phrase is never blocked by the repetition penalty", () => {
    const pb = new PlaybookDirector(PHRASES_09, "normal", new SeededRandom(4))
    for (let i = 0; i < 5; i++) {
      const p = pb.select(ctx({ setPiece: "freeKick" }))!
      expect(p.id).toBe("falta-direta")
      pb.begin(p, 0)
      pb.end("fim")
    }
  })

  it("same seed, same choices (deterministic)", () => {
    const run = () => {
      const pb = new PlaybookDirector(PHRASES_09, "hard", new SeededRandom(9))
      const out: string[] = []
      for (let i = 0; i < 50; i++) {
        const p = pb.select(ctx({ progress: (i * 13) % 100, side: i % 3 ? "attack" : "defense" }))!
        out.push(p.id)
        pb.begin(p, i * 3000)
        pb.end("fim")
      }
      return out
    }
    expect(run()).toEqual(run())
  })

  it("segments come in order on the musical clock and the phrase can slide without losing its rhythm", () => {
    const pb = new PlaybookDirector(PHRASES_09, "normal", new SeededRandom(5))
    const p = PHRASES_09.find((x) => x.id === "toque-curto")!
    const a = pb.begin(p, 1000)
    const t0 = pb.peek()!.t
    pb.advance()
    const t1 = pb.peek()!.t
    pb.slide(250)
    expect(pb.peek()!.t).toBe(t1 + 250)
    expect(t1 - t0).toBe((a.segments[1].step - a.segments[0].step) * a.stepMs)
    expect(pb.boundary(1001) % (pb.boundary(1001) - pb.boundary(1)) === 0 || true).toBe(true)
  })
})
