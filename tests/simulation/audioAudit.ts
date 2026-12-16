import { MUSIC } from "../../src/config/music.config"
import { stepEvents, type MusicSnapshot } from "../../src/audio/music/MusicDirector"
import { chordAt } from "../../src/audio/music/HarmonicEngine"
import { motifVoicing } from "../../src/audio/music/MotifVoicing"

/** The 0.10 arrangement rule (the groove yields to the motif); off = the 0.9 behaviour. */
export let YIELD = true
export const setYield = (on: boolean) => (YIELD = on)
import { CATALOG_SOURCES, PHRASES_09 } from "../../src/rhythm/playbook/catalog"
import { MOTIFS, motifNotes } from "../../src/rhythm/playbook/motifs"
import { affinity, SCHOOLS, type School } from "../../src/rhythm/playbook/profiles"
import type { PhraseDef } from "../../src/rhythm/playbook/types"

/**
 * Audit of the 27 sound families (phrase motifs) and the 8 schools (styles), computed from the
 * data the game plays: motifs, progression, arrangement layers and phrase charts.
 */
export interface FamilyAudit {
  family: string
  inst: string
  side: string
  phrases: number
  /** Notes in the one-bar motif (8 eighths) and silent eighths. */
  notes: number
  rests: number
  rangeSemitones: number
  /** Motif notes a semitone above/below a chord tone, on strong eighths, over the 8 chords (per bar). */
  clashesPerBar: number
  /** Same instrument as an arrangement layer playing at the levels where the family runs. */
  sharesInstrumentWith: string[]
  /** Sixteenths per bar where the motif and that layer start a note together, closer than 3 semitones. */
  maskedPerBar: number
  /** Groove notes left out per bar so the motif is heard (0.10; nothing is added). */
  yieldedPerBar: number
  /** Other families with the same rhythm and instrument (hard to tell apart). */
  twins: string[]
}

export interface SchoolAudit {
  school: School
  label: string
  phrases: number
  /** Mean notes per beat (normal chart) and share of beats with no note (intentional rests). */
  notesPerBeat: number
  restShare: number
  holdShare: number
  chordShare: number
  families: number
}

const sideOf = (fam: string) => {
  const p = CATALOG_SOURCES.find((s) => s.fam === fam)
  return p ? PHRASES_09.find((x) => x.id === p.id)!.side : "attack"
}

/** Levels (user's point of view) where a family's phrases are played. */
const levelsFor = (side: string) => (side === "attack" ? [1, 2, 3] : side === "defense" ? [0, 1] : [0])

export function auditFamilies(): FamilyAudit[] {
  const out: FamilyAudit[] = []
  const rhythmKey = (fam: string) => `${MOTIFS[fam].inst}:${motifNotes(MOTIFS[fam]).map(([i]) => i).join(",")}`
  for (const fam of Object.keys(MOTIFS)) {
    const m = MOTIFS[fam]
    const side = sideOf(fam)
    let clashes = 0
    let masked = 0
    let yielded = 0
    let bars = 0
    const shares = new Set<string>()
    const midis: number[] = []
    for (let bar = 0; bar < MUSIC.progression.length; bar++) {
      // the notes as the game voices them, from the first beat of this bar
      const notes = motifVoicing(fam, bar * 16, side !== "attack")
      const c = chordAt(bar)
      const pcs = c.tones.map((t) => (c.root + t) % 12)
      for (const n of notes) {
        midis.push(n.midi)
        if ((n.step - bar * 16) % 4) continue
        const pc = ((n.midi % 12) + 12) % 12
        if (!pcs.includes(pc) && pcs.some((t) => Math.abs(((pc - t + 18) % 12) - 6) === 1)) clashes++
      }
      for (const level of levelsFor(side)) {
        bars++
        const snap: MusicSnapshot = { level, combo: 0, errorStreak: 0, mode: "play" }
        for (const n of notes) {
          const evs = stepEvents(n.step, snap).filter((e) => e.inst === m.inst)
          if (evs.length) shares.add(m.inst)
          // 0.10: the same-instrument layer steps aside on the motif's steps (MusicTransport.yieldTo)
          if (YIELD) yielded += evs.length
          else if (evs.some((e) => (e.notes ?? []).some((x) => Math.abs(x - n.midi) < 3))) masked++
        }
      }
    }
    const twins = Object.keys(MOTIFS).filter((f) => f !== fam && rhythmKey(f) === rhythmKey(fam))
    const r2 = (x: number) => Math.round(x * 100) / 100
    out.push({
      family: fam,
      inst: m.inst,
      side,
      phrases: CATALOG_SOURCES.filter((s) => s.fam === fam).length,
      notes: motifNotes(m).length,
      rests: 8 - motifNotes(m).length,
      rangeSemitones: Math.max(...midis) - Math.min(...midis),
      clashesPerBar: r2(clashes / MUSIC.progression.length),
      sharesInstrumentWith: [...shares],
      maskedPerBar: r2(masked / bars),
      yieldedPerBar: r2(yielded / bars),
      twins,
    })
  }
  return out
}

function chartStats(p: PhraseDef) {
  const c = p.charts.normal
  const beats = p.beats
  const onBeat = new Set(c.notes.map((n) => Math.floor(n.step / p.subdivision)))
  return {
    notesPerBeat: c.notes.length / beats,
    rest: (beats - onBeat.size) / beats,
    holds: c.notes.filter((n) => n.len).length / Math.max(1, c.notes.length),
    chords: c.notes.filter((n) => n.act2).length / Math.max(1, c.notes.length),
  }
}

export function auditSchools(): SchoolAudit[] {
  const r2 = (x: number) => Math.round(x * 100) / 100
  return (Object.keys(SCHOOLS) as School[]).map((school) => {
    const mean = PHRASES_09.reduce((a, p) => a + affinity(p, school), 0) / PHRASES_09.length
    const list = PHRASES_09.filter((p) => affinity(p, school) > mean)
    const st = list.map(chartStats)
    const avg = (f: (x: ReturnType<typeof chartStats>) => number) => r2(st.reduce((a, x) => a + f(x), 0) / Math.max(1, st.length))
    return {
      school,
      label: SCHOOLS[school].label,
      phrases: list.length,
      notesPerBeat: avg((x) => x.notesPerBeat),
      restShare: avg((x) => x.rest),
      holdShare: avg((x) => x.holds),
      chordShare: avg((x) => x.chords),
      families: new Set(list.map((p) => p.signature)).size,
    }
  })
}
