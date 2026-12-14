import type { SeriesSlot } from "@/domain/brackets/series";
import { isPlayable } from "@/domain/tournaments/match-check-in";
import {
  evidenceFileName,
  evidenceType,
  type EvidenceFiles,
} from "@/domain/tournaments/match-evidence";
import {
  areValidGames,
  reportBlocker,
  reportsOf,
  reportVerdict,
  seriesScore,
  type GameScore,
  type MatchReport,
} from "@/domain/tournaments/match-report";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { MyEntry } from "@/domain/tournaments/tournament.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import { changeMatches, settleMatch, type ChangeResult } from "./change-matches";
import { matchSeats, type MatchActionError } from "./match-desk";

export type ReportError =
  MatchActionError | "not_started" | "invalid_games" | "invalid_evidence" | "report_changed";

export type ReportResult =
  { ok: true; outcome: "waiting" | "disputed" | "settled" } | { ok: false; error: ReportError };

interface Target {
  tournament: Tournament;
  match: TournamentMatch;
  /** Las inscripciones de quien actúa, leídas con su sesión. */
  entries: readonly MyEntry[];
  entryId: string;
}

/** Cierra el partido si los dos resultados coinciden o ha vencido el plazo del rival. */
async function settleReported(
  repository: TournamentAdminRepository,
  tournament: Tournament,
  matchId: string,
  now: Date,
): Promise<ReportResult> {
  const result = await changeMatches<ReportError | "waiting" | "disputed">(
    repository,
    tournament.id,
    async (matches) => {
      const match = matches.find((item) => item.id === matchId);
      if (!match || !isPlayable(match)) return { ok: false, error: "match_closed" };
      // Dentro de la revisión: un resultado que llegue a la vez obliga a volver a mirar
      const verdict = reportVerdict(
        reportsOf(await repository.listReports(tournament.id), matchId),
        now,
      );
      if (verdict.kind === "none") return { ok: false, error: "waiting" };
      if (verdict.kind !== "settled") return { ok: false, error: verdict.kind };
      const { games } = verdict.report;
      return settleMatch(matches, matchId, seriesScore(games), {
        games,
        startsAt: tournament.startsAt,
        now,
      });
    },
  );
  if (result.ok) return { ok: true, outcome: "settled" };
  const { error } = result;
  return error === "waiting" || error === "disputed"
    ? { ok: true, outcome: error }
    : { ok: false, error };
}

type Seat = { ok: true; slot: SeriesSlot } | { ok: false; error: ReportError };

function findSeat({ tournament, match, entries, entryId }: Target, now: Date): Seat {
  if (tournament.status !== "live") return { ok: false, error: "match_closed" };
  const seat = matchSeats(match, entries).find(({ entry }) => entry.id === entryId);
  if (!seat) return { ok: false, error: "not_in_match" };
  if (!seat.entry.canManage) return { ok: false, error: "not_manager" };
  const error = reportBlocker(match, now);
  return error ? { ok: false, error } : { ok: true, slot: seat.slot };
}

/** Un equipo pone su resultado, o corrige el que puso mientras el partido siga abierto. */
export async function submitReport(
  repository: TournamentAdminRepository,
  files: EvidenceFiles,
  target: Target,
  { games, evidence }: { games: readonly GameScore[]; evidence: Uint8Array | null },
  now: Date,
): Promise<ReportResult> {
  const { tournament, match } = target;
  const seat = findSeat(target, now);
  if (!seat.ok) return seat;
  if (!areValidGames(match.bestOf, games)) return { ok: false, error: "invalid_games" };

  let evidenceFile: string | null = null;
  if (evidence) {
    const type = evidenceType(evidence);
    if (!type) return { ok: false, error: "invalid_evidence" };
    evidenceFile = evidenceFileName(match.id, seat.slot, type, now.getTime());
    await files.save(evidenceFile, evidence, type);
  }
  const isSaved = await repository.saveReport(match.id, seat.slot, games, evidenceFile);
  if (!isSaved) return { ok: false, error: "match_closed" };
  return settleReported(repository, tournament, match.id, now);
}

/** Da por bueno el resultado del rival, siempre que siga siendo el que se enseñó. */
export async function confirmReport(
  repository: TournamentAdminRepository,
  target: Target,
  reportedAt: string,
  now: Date,
): Promise<ReportResult> {
  const { tournament, match } = target;
  const seat = findSeat(target, now);
  if (!seat.ok) return seat;
  const reports = reportsOf(await repository.listReports(tournament.id), match.id);
  const rival = reports.find((report) => report.slot !== seat.slot);
  if (rival?.reportedAt !== reportedAt) return { ok: false, error: "report_changed" };
  const isSaved = await repository.saveReport(match.id, seat.slot, rival.games, null);
  if (!isSaved) return { ok: false, error: "match_closed" };
  return settleReported(repository, tournament, match.id, now);
}

/**
 * Cierra los partidos cuyo plazo ha vencido. No hay tarea programada: se mira al abrir cualquier
 * página del torneo. True si ha cambiado algo y hay que volver a leer los partidos.
 */
export async function settleDueReports(
  repository: TournamentAdminRepository,
  tournament: Tournament,
  matches: readonly TournamentMatch[],
  now: Date,
): Promise<boolean> {
  const open = matches.filter(isPlayable);
  if (tournament.status !== "live" || open.length === 0) return false;
  const reports = await repository.listReports(tournament.id);
  let hasChanged = false;
  for (const { id } of open) {
    if (reportVerdict(reportsOf(reports, id), now).kind !== "settled") continue;
    const result = await settleReported(repository, tournament, id, now);
    hasChanged ||= result.ok && result.outcome === "settled";
  }
  return hasChanged;
}

/** Un admin resuelve la disputa dando por bueno el resultado de uno de los dos. */
export async function acceptReport(
  repository: TournamentAdminRepository,
  tournament: Tournament,
  { matchId, slot, reportedAt }: Pick<MatchReport, "matchId" | "slot" | "reportedAt">,
  now: Date,
): Promise<ChangeResult<ReportError>> {
  if (tournament.status !== "live") return { ok: false, error: "match_closed" };
  return changeMatches<ReportError>(repository, tournament.id, async (matches) => {
    const match = matches.find((item) => item.id === matchId);
    if (!match || !isPlayable(match)) return { ok: false, error: "match_closed" };
    const reports = reportsOf(await repository.listReports(tournament.id), matchId);
    const report = reports.find((item) => item.slot === slot);
    if (report?.reportedAt !== reportedAt) return { ok: false, error: "report_changed" };
    return settleMatch(matches, matchId, seriesScore(report.games), {
      games: report.games,
      startsAt: tournament.startsAt,
      now,
    });
  });
}
