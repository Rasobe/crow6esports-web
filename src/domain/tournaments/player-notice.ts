import type { SeriesSlot } from "@/domain/brackets/series";
import type { TournamentEntry } from "./entry";
import { isPlayable } from "./match-check-in";
import { answerDeadline, reportsOf, reportVerdict, type MatchReport } from "./match-report";
import type { TournamentMatch } from "./tournament-bracket";
import type { Tournament } from "./tournament";

/** Lo que se avisa a los jugadores en Discord. */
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
      kind: "result_reported";
      key: string;
      match: TournamentMatch;
      /** Quien lo ha puesto; se avisa al otro. */
      reporterId: string;
      report: MatchReport;
      until: Date;
      entryIds: string[];
    };

/** Lo que se guarda para no repetir un aviso; sirve de clave en la base de datos. */
export interface NoticeLedger {
  /** True si es la primera vez y el aviso queda apuntado; false si ya se había enviado. */
  claim(tournamentId: string, key: string): Promise<boolean>;
  /** Si el envío falla, para que se intente en la siguiente vuelta. */
  release(tournamentId: string, key: string): Promise<void>;
  /** Ids de Discord de los jugadores activos, por inscripción. */
  discordIds(tournamentId: string): Promise<Map<string, string[]>>;
}

export interface PlayerNotifier {
  /** Menciona solo a esos usuarios de Discord. */
  publish(message: string, userIds: readonly string[]): Promise<void>;
}

type State = {
  tournament: Pick<Tournament, "id" | "status">;
  entries: readonly Pick<TournamentEntry, "id" | "status" | "checkedInAt" | "disqualifiedAt">[];
  matches: readonly TournamentMatch[];
  reports: readonly MatchReport[];
};

const teamOf = (match: TournamentMatch, slot: SeriesSlot): string =>
  (slot === "a" ? match.teamAId : match.teamBId)!;

/**
 * Los avisos que tocan ahora mismo. No guarda nada: es el registro quien evita repetirlos, así que
 * se puede llamar después de cada cambio y desde la tarea programada.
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
    notices.push({
      kind: "result_reported",
      key: `report:${match.id}:${pair}`,
      match,
      reporterId: teamOf(match, report.slot),
      report,
      until: answerDeadline(report),
      entryIds: [rival],
    });
  }
  return notices;
}
