import { writeFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { DEVICES, runSync, type SyncResult } from "./audioSync"

/**
 * 0.10 audio clock as the reference, measured on the real scheduler in an offline model of the
 * browser's clocks (tests/simulation/audioSync.ts). "antes" = 0.9 wiring, "depois" = 0.10.
 */
describe("Audio clock sync", () => {
  const rows: SyncResult[] = []
  for (const dev of DEVICES) {
    it(`${dev.name}: music beats land where the match clock says (antes × depois)`, () => {
      const a = runSync({ mode: "antes", device: dev, seconds: 90, seed: 11 })
      const b = runSync({ mode: "depois", device: dev, seconds: 90, seed: 11 })
      rows.push(a, b)
      // 0.10: every beat within 2 ms of its instant, no re-anchoring in steady play
      expect(b.p95, JSON.stringify(b)).toBeLessThan(2)
      expect(b.snaps).toBe(0)
      expect(b.late).toBe(0)
      expect(b.p95).toBeLessThanOrEqual(a.p95)
      // the match clock never jumps more than a (long) frame
      expect(b.maxFrameJump).toBeLessThan(120)
    })
  }

  it("pause, then resume: no backlog, no jump, music back on the grid", () => {
    for (const mode of ["antes", "depois"] as const) {
      const r = runSync({ mode, device: DEVICES[1], seconds: 30, seed: 5, pause: [10, 13] })
      rows.push({ ...r, device: r.device + " + pausa 3 s" })
      expect(r.late).toBe(0)
      if (mode === "depois") expect(r.p95).toBeLessThan(2)
    }
  })

  it("app suspended (audio context frozen 4 s): the match clock does not follow the jump", () => {
    for (const mode of ["antes", "depois"] as const) {
      const r = runSync({ mode, device: DEVICES[1], seconds: 30, seed: 6, pause: [10, 14.2], suspend: [10, 14] })
      rows.push({ ...r, device: r.device + " + suspensão 4 s" })
      expect(r.maxFrameJump).toBeLessThan(120)
      if (mode === "depois") {
        expect(r.rebases).toBeGreaterThanOrEqual(1)
        expect(r.p95).toBeLessThan(2)
      }
    }
  })

  it("writes the comparison (AUDIT=1)", () => {
    if (process.env.AUDIT) writeFileSync("docs/audit/audio-sync-0.10.0.json", JSON.stringify(rows, null, 2))
    console.table(rows.map((r) => ({ modo: r.mode, cenário: r.device, p50: r.p50, p95: r.p95, max: r.max, snaps: r.snaps, late: r.late, salto: r.maxFrameJump, corr: r.correctionMs })))
  })
})
