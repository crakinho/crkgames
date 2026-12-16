import { BALANCE } from "../config/balance.config"
import { GAME } from "../config/game.config"
import { PLAYBOOK } from "../config/playbook.config"
import { SPECIAL } from "../config/special.config"
import { TEMPO } from "../config/tempo.config"
import { TACTICS } from "../config/tactics.config"
import { TEAMS, TEAM_SCHEMA_VERSION } from "../data"
import type { TeamData } from "../types/football"
import { CATALOG_VERSION } from "../rhythm/playbook/catalog"
import { ACTION_LANE, type Lane } from "../types/commands"
import { SHOT } from "../config/shot.config"
import { COMPETITIVE } from "../config/competitive.config"
import { MatchSession, type MatchOptions } from "./MatchSession"

/**
 * 2 (0.11): records the team schema and a hash of both teams' profiles.
 * 3 (0.14): Perfect Shot. The CHUTE confirm presses are in the inputs and the shot tuning is in the
 * config hash; a replay recorded before 0.14 plays its shots without the bar and may differ.
 */
export const REPLAY_VERSION = 3

/**
 * One input as the match received it: `at` is the simulation time when it arrived (inputs are
 * applied between fixed simulation steps), `t` its time on the musical clock, `lat` the device
 * delay that was applied. p = press, r = release, rs = system release, ra = all released (pause),
 * s = special button.
 */
export interface ReplayInput {
  at: number
  k: "p" | "r" | "rs" | "ra" | "s"
  lane?: Lane
  t: number
  /** v0.6.1: source of the press / release (pointer, key, button). */
  src?: string
  lat: number
}

export interface ReplayRecord {
  version: number
  /** Rhythm Playbook catalog the phrases came from. */
  catalog: string
  /** Hash of the tuning that shapes the match (tempo, balance, playbook, specials). */
  config: string
  options: Omit<MatchOptions, "home" | "away"> & { home: string; away: string }
  /** 0.11: team data schema and hash of the two teams' rhythm profile and style (absent before 0.11). */
  teams?: { schema: number; profiles: string }
  inputs: ReplayInput[]
  /** Fingerprint of the result, to check a replay against the original. */
  result: string
}

/** Small stable string hash (FNV-1a, 32 bit). */
export function hash(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, "0")
}

export const configHash = (): string => hash(JSON.stringify({ TEMPO, BALANCE, PLAYBOOK, SPECIAL, TACTICS, SHOT, COMPETITIVE, step: GAME.stepMs }))

/** Where the last finished match's replay is kept on the device (one match, overwritten). */
export const LAST_REPLAY_KEY = "perfect90.replay.last"

/** What a replay must reproduce: score, judgements, notes and the phrases chosen. */
export function fingerprint(s: MatchSession): string {
  const st = s.state
  const r = s.rhythm.stats
  return hash(JSON.stringify({ score: st.score, r, notes: st.telemetry.notes.length, phrases: st.telemetry.playbook.started.map((p) => p.id + "@" + p.atMs), t: Math.round(st.timeMs) }))
}

/** Hash of what in a team shapes the simulation (profile and style; kits and names do not). */
export const profilesHash = (home: TeamData, away: TeamData): string =>
  hash(JSON.stringify([home.id, home.rhythm ?? null, home.style ?? null, away.id, away.rhythm ?? null, away.style ?? null]))

export function recordOf(s: MatchSession): ReplayRecord {
  const { home, away, ...rest } = s.options
  return {
    version: REPLAY_VERSION,
    catalog: CATALOG_VERSION,
    config: configHash(),
    options: { ...rest, home: home.id, away: away.id },
    teams: { schema: TEAM_SCHEMA_VERSION, profiles: profilesHash(home, away) },
    inputs: s.inputs.slice(),
    result: fingerprint(s),
  }
}

export interface ReplayResult {
  session: MatchSession
  /** The fingerprint matches the recorded one. */
  same: boolean
  /** Why a replay may differ (another catalog or tuning than the recording). */
  warnings: string[]
}

/**
 * Plays a recorded match again without anyone at the controls: same seed, options and inputs at
 * the same simulation moments. With the same catalog and tuning the result is identical.
 */
export function replay(rec: ReplayRecord, onStep?: (s: MatchSession) => void): ReplayResult {
  const warnings: string[] = []
  if (rec.version !== REPLAY_VERSION) warnings.push(`versão do replay ${rec.version} (atual ${REPLAY_VERSION})`)
  if (rec.version < 3) warnings.push("replay anterior à 0.14: sem o Chute Perfeito, os chutes podem terminar de outro jeito")
  if (rec.catalog !== CATALOG_VERSION) warnings.push(`catálogo ${rec.catalog} (atual ${CATALOG_VERSION})`)
  if (rec.config !== configHash()) warnings.push("ajustes diferentes da gravação")
  const team = (id: string) => TEAMS.find((t) => t.id === id) ?? TEAMS[0]
  const home = team(rec.options.home)
  const away = team(rec.options.away)
  if (!rec.teams) warnings.push("replay anterior à 0.11: os perfis de Brasil e Argentina mudaram, o resultado pode divergir")
  else {
    if (rec.teams.schema !== TEAM_SCHEMA_VERSION) warnings.push(`seleções no esquema ${rec.teams.schema} (atual ${TEAM_SCHEMA_VERSION})`)
    if (rec.teams.profiles !== profilesHash(home, away)) warnings.push("perfis das seleções diferentes da gravação")
  }
  const s = new MatchSession({ ...rec.options, home, away })
  s.begin(0)
  const quarter = GAME.stepMs / 4
  let i = 0
  const apply = (x: ReplayInput) => {
    const R = s.rhythm
    R.latency.offsetMs = x.lat
    if (x.k === "p") s.press(x.lane!, x.t, x.src)
    else if (x.k === "r") s.release(x.lane!, x.t, x.src)
    else if (x.k === "rs") {
      s.director.shotBarRelease(x.lane!)
      R.release(x.lane!, x.t, true, x.src)
    } else if (x.k === "ra") {
      R.releaseAll(x.t)
      s.director.shotBarRelease(ACTION_LANE.shot)
    }
    else s.specialAt(x.t)
  }
  for (let guard = 0; guard < 4 * 60 * 60 * 40 && s.state.phase !== "finished"; guard++) {
    while (i < rec.inputs.length && rec.inputs[i].at <= s.state.timeMs + 1e-6) apply(rec.inputs[i++])
    s.advance(quarter)
    onStep?.(s)
  }
  return { session: s, same: fingerprint(s) === rec.result, warnings }
}
