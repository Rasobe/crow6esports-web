import type { SeriesSlot } from "@/domain/brackets/series";
import type { TournamentEntry } from "./entry";
import { isPlayable } from "./match-check-in";
import {
  answerDeadline,
  isLastCall,
  reportsOf,
  reportVerdict,
  type MatchReport,
} from "./match-report";
import { secondDayReminders } from "./second-day";
import type { TournamentMatch } from "./tournament-bracket";
import type { Tournament } from "./tournament";

/** Lo que se avisa a los jugadores en la campana de la web. */
export type PlayerNotice =
  | {
      kind: "check_in_open";
      /** Una sola vez por torneo y fase de check-in. */
      key: string;
      entryIds: string[];
    }
  | {
      kind: "match_ready";
      key: string;
      match: TournamentMatch;
      entryIds: string[];
    }
  | {
      kind: "second_day";
      /** Una sola vez por torneo, aunque el equipo pase luego a otra serie. */
      key: string;
      match: TournamentMatch;
      entryIds: string[];
    }
  | {
      kind: "result_reported";
      key: string;
      match: TournamentMatch;
      /** Quien lo ha puesto; se avisa al otro. */
      reporterId: string;
      report: MatchReport;
      until: Date;
      /** El segundo aviso, con el plazo a punto de acabar. */
      isLastCall: boolean;
      entryIds: string[];
    };

type State = {
  tournament: Pick<Tournament, "id" | "status" | "format" | "secondDayStartsAt">;
  entries: readonly Pick<TournamentEntry, "id" | "status" | "checkedInAt" | "disqualifiedAt">[];
  matches: readonly TournamentMatch[];
  reports: readonly MatchReport[];
};

const teamOf = (match: TournamentMatch, slot: SeriesSlot): string =>
  (slot === "a" ? match.teamAId : match.teamBId)!;

/**
 * Los avisos que tocan ahora mismo. No guarda nada: la base de datos evita repetirlos a la misma
 * persona, así que se puede llamar después de cada cambio y desde la tarea programada.
 */
export function dueNotices({ tournament, entries, matches, reports }: State, now: Date) {
  const notices: PlayerNotice[] = [];
  const out = new Set(entries.filter((entry) => entry.disqualifiedAt).map((entry) => entry.id));

  if (tournament.status === "check_in") {
    const waiting = entries.filter(
      (entry) => entry.status === "accepted" && !entry.checkedInAt && !out.has(entry.id),
    );
    if (waiting.length > 0) {
      notices.push({
        kind: "check_in_open",
        key: "check_in",
        entryIds: waiting.map((entry) => entry.id),
      });
    }
  }
  if (tournament.status !== "live") return notices;

  for (const match of matches.filter(isPlayable)) {
    const teams = [match.teamAId!, match.teamBId!];
    if (teams.some((id) => out.has(id))) continue;
    const pair = teams.join(":");
    notices.push({ kind: "match_ready", key: `ready:${match.id}:${pair}`, match, entryIds: teams });

    const own = reportsOf(reports, match.id);
    const [report] = own;
    if (own.length !== 1 || !report || reportVerdict(own, now).kind !== "waiting") continue;
    const rival = teamOf(match, report.slot === "a" ? "b" : "a");
    // Con la hora del resultado en la clave: si lo corrigen, cambia el plazo y se avisa otra vez
    const key = `report:${match.id}:${pair}:${Date.parse(report.reportedAt)}`;
    const base = {
      kind: "result_reported" as const,
      match,
      reporterId: teamOf(match, report.slot),
      report,
      until: answerDeadline(report),
      entryIds: [rival],
    };
    notices.push({ ...base, key, isLastCall: false });
    if (isLastCall(report, now)) notices.push({ ...base, key: `${key}:last`, isLastCall: true });
  }
  for (const { match, entryIds } of secondDayReminders(tournament, entries, matches, now)) {
    notices.push({ kind: "second_day", key: "second_day", match, entryIds });
  }
  return notices;
}
