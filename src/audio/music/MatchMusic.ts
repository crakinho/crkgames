import Phaser from "phaser"
import { MUSIC } from "../../config/music.config"
import type { MatchSession } from "../../match/MatchSession"
import type { SettingsStorage } from "../../storage/SettingsStorage"
import { musicSnapshot } from "./MusicSnapshot"
import { MusicTransport } from "./MusicTransport"
import { Synth } from "./Synth"
import { BEAT_MS } from "../../config/music.config"
import type { AudioClockSync } from "../AudioClockSync"
import { identityOf } from "./MusicIdentity"

/** Wires the groove to a match: shares Phaser's AudioContext, follows pause and settings. */
export function startMatchMusic(scene: Phaser.Scene, session: MatchSession, settings: SettingsStorage, sync?: AudioClockSync): MusicTransport | null {
  const sm = scene.sound
  if (!(sm instanceof Phaser.Sound.WebAudioSoundManager)) return null
  const synth = new Synth(sm.context)
  const st = settings.data
  const t = new MusicTransport(synth, {
    // the scheduler's own timer: read the clock now, not at the last frame (a frame can be 30+ ms old)
    matchNow: () => session.nowAt(performance.now()),
    audioNow: sync?.attached ? () => sync.audioAt(performance.now()) : undefined,
    running: () => session.lifecycle.state === "running" && st.audioOn,
    snapshot: () => musicSnapshot(session.state, session.rhythm.combo.combo),
    pending: () => session.rhythm.queue.items,
    cues: () => st.audioCues,
    audioOffsetMs: () => st.audioOffsetMs,
    levels: () => ({ master: st.masterVolume, music: st.musicVolume * MUSIC.bus.music, crowd: st.crowdVolume * MUSIC.bus.crowd }),
  })
  // v0.6.6: one identity for the whole match, read once here (Settings › Áudio › Trilha)
  t.identity = identityOf(st.musicIdentity).id
  session.bus.on("COMMAND_EVALUATED", ({ command }) => t.onJudged(command))
  session.bus.on("SPECIAL_ACTIVATED", ({ kind }) => t.special(kind))
  session.bus.on("PHRASE_STARTED", ({ signature, atMs, side }) => t.motif(signature, atMs, side !== "attack"))
  // 0.11: each team's signature (its anthem riff) on its kickoffs and goals, on the next bar; the
  // same motif engine as the phrase families, nothing added to the groove
  const anthem = (side: 0 | 1) => {
    const m = session.state.teams[side].data.rhythm?.motif
    if (!m) return
    const bar = BEAT_MS * 4
    t.motif(m, Math.ceil((session.nowAt(performance.now()) + BEAT_MS) / bar) * bar, side === 1)
  }
  session.bus.on("KICKOFF", ({ side }) => anthem(side))
  session.bus.on("GOAL_SCORED", ({ side }) => anthem(side))
  t.start()
  return t
}
