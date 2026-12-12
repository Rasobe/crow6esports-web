import type { PickemTeam } from "./pickem-event";
import { STARTERS, teamAverageMmr } from "./team-import";

export interface RosterMember {
  name: string;
  mmr: number | null;
  substitute: boolean;
}

/** Lo que se enseña de un equipo en público: tag, MMR medio de titulares y plantilla. */
export interface TeamProfile {
  tag: string | null;
  averageMmr: number | null;
  roster: RosterMember[];
}

export function teamProfile(team: Pick<PickemTeam, "players" | "playerMmr" | "tag">): TeamProfile {
  return {
    tag: team.tag ?? null,
    averageMmr: teamAverageMmr(team),
    roster: team.players.map((name, index) => ({
      name,
      mmr: team.playerMmr?.[index] ?? null,
      substitute: index >= STARTERS,
    })),
  };
}
