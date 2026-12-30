import type { SeriesSlot } from "@/domain/brackets/series";
import { isPlayable } from "@/domain/tournaments/match-check-in";
import {
  evidenceFileName,
  evidenceType,
  type EvidenceFiles,
} from "@/domain/tournaments/match-evidence";
import {
  areValidGames,
  conflictDeadline,
  needsEvidence,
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
  | MatchActionError
  | "not_started"
  | "invalid_games"
  | "invalid_evidence"
  | "evidence_required"
  | "report_changed";

type OpenOutcome = "waiting" | "conflict" | "disputed";

export type ReportResult =
  { ok: true; outcome: OpenOutcome | "settled" } | { ok: false; error: ReportError };

/** Un conflicto o una disputa que no estaba antes de este envío: hay que contárselo al staff. */
export type ReportNews = { kind: "conflict"; until: Date } | { kind: "disputed" };

export type SubmitResult =
  | Extract<ReportResult, { ok: false }>
  | (Extract<ReportResult, { ok: true }> & { news?: ReportNews });

interface Target {
  tournament: Tournament;
  match: TournamentMatch;
  /** Las inscripciones de quien actúa, leídas con su sesión. */
  entries: readonly MyEntry[];
  entryId: string;
}

/**
 * Cierra el partido si los dos resultados coinciden o ha vencido el plazo del rival. Con el único
 * resultado demostrado por sus repeticiones (`isProven`), sin esperar a nadie.
 */
export async function settleReported(
  repository: TournamentAdminRepository,
  tournament: Tournament,
  matchId: string,
  now: Date,
  isProven = false,
): Promise<ReportResult> {
  const result = await changeMatches<ReportError | OpenOutcome>(
    repository,
    tournament.id,
    async (matches) => {
      const match = matches.find((item) => item.id === matchId);
      if (!match) return { ok: false, error: "match_closed" };
      // Otra visita puede haberlo cerrado con estos mismos resultados justo antes
      if (match.status === "finished" && match.games) return { ok: true, changed: [] };
      if (!isPlayable(match)) return { ok: false, error: "match_closed" };
      // Dentro de la revisión: un resultado que llegue a la vez obliga a volver a mirar
      const reports = reportsOf(await repository.listReports(tournament.id), matchId);
      const verdict = reportVerdict(reports, now);
      if (verdict.kind === "none") return { ok: false, error: "waiting" };
      // Mientras se espera al rival solo hay un resultado
      const report =
        verdict.kind === "settled"
          ? verdict.report
          : isProven && verdict.kind === "waiting"
            ? reports[0]
            : undefined;
      if (!report) return { ok: false, error: verdict.kind as OpenOutcome };
      const { games } = report;
      return settleMatch(matches, matchId, seriesScore(games), {
        games,
        startsAt: tournament.startsAt,
        now,
      });
    },
  );
  if (result.ok) return { ok: true, outcome: "settled" };
  const { error } = result;
  return error === "waiting" || error === "conflict" || error === "disputed"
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

/** Por qué no puede poner el resultado; null si puede. */
export function reportError(target: Target, now: Date): ReportError | null {
  const seat = findSeat(target, now);
  return seat.ok ? null : seat.error;
}

/** Un equipo pone su resultado, o corrige el que puso mientras el partido siga abierto. */
export async function submitReport(
  repository: TournamentAdminRepository,
  files: EvidenceFiles,
  target: Target,
  {
    games,
    evidence,
    isProven = false,
  }: {
    games: readonly GameScore[];
    evidence: Uint8Array | null;
    /** Las repeticiones demuestran ese resultado: `provesResult`. */
    isProven?: boolean;
  },
  now: Date,
): Promise<SubmitResult> {
  const { tournament, match } = target;
  const seat = findSeat(target, now);
  if (!seat.ok) return seat;
  if (!areValidGames(match.bestOf, games)) return { ok: false, error: "invalid_games" };

  const before = reportsOf(await repository.listReports(tournament.id), match.id);
  const mine = before.find((report) => report.slot === seat.slot);
  const rival = before.find((report) => report.slot !== seat.slot);
  if (!evidence && needsEvidence(games, mine, rival)) {
    return { ok: false, error: "evidence_required" };
  }

  let evidenceFile: string | null = null;
  if (evidence) {
    const type = evidenceType(evidence);
    if (!type) return { ok: false, error: "invalid_evidence" };
    evidenceFile = evidenceFileName(match.id, seat.slot, type, now.getTime());
    await files.save(evidenceFile, evidence, type);
  }
  const isSaved = await repository.saveReport(match.id, seat.slot, games, evidenceFile);
  // Solo se guarda la prueba que vale: ni la de un envío rechazado ni la que se acaba de cambiar
  const unused = isSaved ? evidenceFile && mine?.evidenceFile : evidenceFile;
  if (unused) {
    await files.remove(unused).catch((error: unknown) => {
      console.error("An unused match evidence could not be removed", error);
    });
  }
  if (!isSaved) return { ok: false, error: "match_closed" };
  const result = await settleReported(repository, tournament, match.id, now, isProven);
  if (!result.ok || !rival || result.outcome === reportVerdict(before, now).kind) return result;
  if (result.outcome === "disputed") return { ...result, news: { kind: "disputed" } };
  // El del rival es ahora el más antiguo de los dos
  return result.outcome === "conflict"
    ? { ...result, news: { kind: "conflict", until: conflictDeadline(rival) } }
    : result;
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
