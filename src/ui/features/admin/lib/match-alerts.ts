import { matchesNeedingAdmin, type MatchNeedingAdmin } from "@/domain/tournaments/match-alert";
import type { MatchReport } from "@/domain/tournaments/match-report";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import { adminTranslator } from "./admin-i18n";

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

/** "Partido 3: falta Crow Academy." */
export const matchAlertText = (
  { match, reason }: MatchNeedingAdmin,
  numbers: ReadonlyMap<string, number>,
  nameOf: (id: string | null) => string,
): string => {
  const t = adminTranslator("tournaments.alerts");
  const text =
    reason.kind === "missing"
      ? t("missing", { name: nameOf(reason.slot === "a" ? match.teamAId : match.teamBId) })
      : t(reason.kind);
  return t("line", { n: numbers.get(match.id) ?? "?", text });
};

/** Los partidos que necesitan a un admin, con el texto del panel. */
export const matchAlerts = (
  matches: readonly TournamentMatch[],
  { reports, numbers, nameOf, courtesyMinutes, now }: AlertContext,
): MatchAlert[] =>
  matchesNeedingAdmin(matches, reports, courtesyMinutes, now).map((alert) => ({
    matchId: alert.match.id,
    text: matchAlertText(alert, numbers, nameOf),
  }));
