import type { SeriesSlot } from "@/domain/brackets/series";
import { missingTeams } from "./match-check-in";
import { reportsOf, reportVerdict, type MatchReport } from "./match-report";
import type { TournamentMatch } from "./tournament-bracket";

/** Por qué un partido necesita a un admin. */
export type MatchAlertReason =
  { kind: "disputed" } | { kind: "both_missing" } | { kind: "missing"; slot: SeriesSlot };

export interface MatchNeedingAdmin {
  match: TournamentMatch;
  reason: MatchAlertReason;
}

/** Los partidos de un torneo en juego que necesitan a un admin: en disputa, o sin alguien al acabar la cortesía. */
export const matchesNeedingAdmin = (
  matches: readonly TournamentMatch[],
  reports: readonly MatchReport[],
  courtesyMinutes: number,
  now: Date,
): MatchNeedingAdmin[] =>
  matches.flatMap((match): MatchNeedingAdmin[] => {
    if (match.status === "finished") return [];
    const verdict = reportVerdict(reportsOf(reports, match.id), now);
    if (verdict.kind === "disputed") return [{ match, reason: { kind: "disputed" } }];
    // Con un resultado puesto ya se ha jugado, aunque el rival no pulsara "Estamos listos"
    const missing = verdict.kind === "none" && missingTeams(match, courtesyMinutes, now);
    if (!missing) return [];
    return [
      {
        match,
        reason: missing === "both" ? { kind: "both_missing" } : { kind: "missing", slot: missing },
      },
    ];
  });
