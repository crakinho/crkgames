import { writeFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { auditFamilies, auditSchools } from "./audioAudit"

describe("Audio audit: 27 families, 8 schools", () => {
  it("every family has its own signature, fits the harmony and is not buried by the groove", () => {
    const fams = auditFamilies()
    const schools = auditSchools()
    if (process.env.AUDIT) writeFileSync(`docs/audit/audio-familias-${process.env.AUDIT}.json`, JSON.stringify({ families: fams, schools }, null, 2))
    console.table(fams.map((f) => ({ fam: f.family, inst: f.inst, lado: f.side, frases: f.phrases, notas: f.notes, pausas: f.rests, ext: f.rangeSemitones, choque: f.clashesPerBar, mascara: f.maskedPerBar, cede: f.yieldedPerBar, gemeas: f.twins.join() })))
    console.table(schools)
    expect(fams.length).toBe(27)
    expect(schools.length).toBe(8)
    for (const f of fams) {
      expect(f.twins, f.family).toEqual([])
      expect(f.clashesPerBar, f.family).toBe(0)
      expect(f.maskedPerBar, f.family).toBe(0)
      // intentional pauses kept: no motif fills its bar
      expect(f.rests, f.family).toBeGreaterThanOrEqual(3)
    }
    for (const s of schools) expect(s.phrases, s.school).toBeGreaterThan(0)
  })
})
