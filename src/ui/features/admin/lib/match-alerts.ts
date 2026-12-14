import { missingTeams } from "@/domain/tournaments/match-check-in";
import { reportsOf, reportVerdict, type MatchReport } from "@/domain/tournaments/match-report";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";

export interface MatchAlert {
  matchId: string;
  text: string;
}

interface AlertContext {
  reports: readonly MatchReport[];
  numbers: ReadonlyMap<string, number>;
  nameOf: (id: string | null) => string;
  courtesyMinutes: number;
  now: Date;
}

/** Los partidos que necesitan a un admin: en disputa, o sin alguien al acabar la cortesía. */
export const matchAlerts = (
  matches: readonly TournamentMatch[],
  { reports, numbers, nameOf, courtesyMinutes, now }: AlertContext,
): MatchAlert[] =>
  matches.flatMap((match) => {
    if (match.status === "finished") return [];
    const alert = (text: string) => [
      { matchId: match.id, text: `Partido ${numbers.get(match.id)}: ${text}.` },
    ];
    const verdict = reportVerdict(reportsOf(reports, match.id), now);
    if (verdict.kind === "disputed") return alert("los resultados de los equipos no coinciden");
    // Con un resultado puesto ya se ha jugado, aunque el rival no pulsara "Estamos listos"
    const missing = verdict.kind === "none" && missingTeams(match, courtesyMinutes, now);
    if (!missing) return [];
    return missing === "both"
      ? alert("no ha aparecido ninguno de los dos equipos")
      : alert(`falta ${nameOf(missing === "a" ? match.teamAId : match.teamBId)}`);
  });
