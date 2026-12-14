import { missingTeams } from "@/domain/tournaments/match-check-in";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";

export interface MatchAlert {
  matchId: string;
  text: string;
}

/** Los partidos en los que ha acabado la cortesía y falta alguien. */
export const matchAlerts = (
  matches: readonly TournamentMatch[],
  numbers: ReadonlyMap<string, number>,
  nameOf: (id: string | null) => string,
  courtesyMinutes: number,
  now: Date,
): MatchAlert[] =>
  matches.flatMap((match) => {
    const missing = missingTeams(match, courtesyMinutes, now);
    if (!missing) return [];
    const who =
      missing === "both"
        ? "no ha aparecido ninguno de los dos equipos"
        : `falta ${nameOf(missing === "a" ? match.teamAId : match.teamBId)}`;
    return [{ matchId: match.id, text: `Partido ${numbers.get(match.id)}: ${who}.` }];
  });
