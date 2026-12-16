import type { DifficultyId } from "../../src/config/difficulty.config"
import { PLAYBOOK } from "../../src/config/playbook.config"
import type { MatchSession } from "../../src/match/MatchSession"
import { playMatch, type AgentKind } from "./agents"

/** Playbook metrics of one match (per minute of ball in play where it says so). */
export interface PlaybookMetrics {
  notesPerMin: number
  /** Share of ball-in-play time inside gaps of more than 1.5 s between notes. */
  idle: number
  phrases: number
  uniquePhrases: number
  /** Phrases whose family repeats the one just before. */
  familyRepeat: number
  /** Average authored length (beats) of the phrases started. */
  phraseBeats: number
  /** Share of notes that belong to an authored phrase. */
  phraseShare: number
  ended: Record<string, number>
  slides: number
  specials: number
  goals: [number, number]
  accuracy: number
  rank: string
}

export function playbookMetrics(agent: AgentKind, seed: number, d: DifficultyId, durationSec = 180, playbook = true): PlaybookMetrics {
  const was = PLAYBOOK.enabled
  PLAYBOOK.enabled = playbook
  let playMs = 0
  let last = 0
  const times: number[] = []
  let s: MatchSession
  try {
    s = playMatch(agent, seed, d, durationSec, 1000 / 60, true, (ss) => {
      const now = ss.state.timeMs
      if (ss.state.phase === "play") playMs += now - last
      last = now
    }, true)
  } finally {
    PLAYBOOK.enabled = was
  }
  const st = s.state
  const t = st.telemetry
  for (const x of t.notes) times.push(x)
  times.sort((a, b) => a - b)
  let idleMs = 0
  for (let i = 1; i < times.length; i++) if (times[i] - times[i - 1] > 1500 && times[i] - times[i - 1] < 8000) idleMs += times[i] - times[i - 1] - 1500
  const pb = t.playbook
  const fams = pb.started.map((x) => x.family)
  let rep = 0
  for (let i = 1; i < fams.length; i++) if (fams[i] === fams[i - 1]) rep++
  const perf = s.summary().performance!
  const min = Math.max(1, playMs / 60000)
  return {
    notesPerMin: Math.round(t.notes.length / min),
    idle: +((idleMs / Math.max(1, playMs)) * 100).toFixed(1),
    phrases: pb.started.length,
    uniquePhrases: new Set(pb.started.map((x) => x.id)).size,
    familyRepeat: fams.length > 1 ? +(rep / (fams.length - 1)).toFixed(3) : 0,
    phraseBeats: pb.started.length ? +(pb.started.reduce((a, x) => a + x.beats, 0) / pb.started.length).toFixed(1) : 0,
    phraseShare: pb.phraseNotes + pb.fallbackNotes ? +(pb.phraseNotes / (pb.phraseNotes + pb.fallbackNotes)).toFixed(3) : 0,
    ended: pb.ended,
    slides: pb.slides,
    specials: pb.specials,
    goals: [st.score[0], st.score[1]],
    accuracy: perf.accuracy,
    rank: perf.rank,
  }
}
