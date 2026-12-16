import type { TeamData, TeamSide } from "../../types/football"
import type { Player } from "./Player"

export class Team {
  readonly players: Player[] = []

  constructor(readonly side: TeamSide, readonly data: TeamData) {}

  get keeper(): Player {
    return this.players.find((p) => p.isKeeper) ?? this.players[0]
  }

  get outfield(): Player[] {
    return this.players.filter((p) => !p.isKeeper)
  }
}
