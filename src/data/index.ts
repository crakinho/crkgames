import type { TeamData } from "../types/football"
import brazil from "./teams/brazil.json"
import argentina from "./teams/argentina.json"
import germany from "./teams/germany.json"
import italy from "./teams/italy.json"
import spain from "./teams/spain.json"
import france from "./teams/france.json"
import japan from "./teams/japan.json"
import netherlands from "./teams/netherlands.json"
import f433 from "./formations/4-3-3.json"

/** Registered national teams. Adding a team = adding a JSON file and one line here. */
export const TEAMS: TeamData[] = [brazil, argentina, germany, italy, spain, france, japan, netherlands] as TeamData[]
/** Schema of the team files (0.11: description, style, alt kit; rhythm profiles migrated). */
export const TEAM_SCHEMA_VERSION = 2
/** Any id, even an old or unknown one, resolves to a team (saves never break). */
export const teamById = (id: string | undefined | null): TeamData => TEAMS.find((t) => t.id === id) ?? TEAMS[0]
/** An opponent for `home`: the saved one if valid and different, else the next team in the list. */
export const opponentFor = (home: string, wanted: string | undefined | null): TeamData => {
  const w = TEAMS.find((t) => t.id === wanted && t.id !== home)
  if (w) return w
  const i = TEAMS.findIndex((t) => t.id === home)
  return TEAMS[(i + 1) % TEAMS.length]
}

export interface FormationData {
  id: string
  slots: Record<string, [number, number] | [number, number][]>
}
export const FORMATIONS: Record<string, FormationData> = { "4-3-3": f433 as unknown as FormationData }
