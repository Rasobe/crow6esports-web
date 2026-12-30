import {
  isValidScore,
  winsNeeded,
  type BestOf,
  type SeriesScore,
  type SeriesSlot,
} from "@/domain/brackets/series";
import { isPlayable } from "./match-check-in";
import type { TournamentMatch } from "./tournament-bracket";

/** Goles de una partida, siempre en el orden del partido: equipo A y equipo B. */
export interface GameScore {
  a: number;
  b: number;
}

/** El resultado que ha puesto uno de los dos equipos. */
export interface MatchReport {
  matchId: string;
  slot: SeriesSlot;
  games: GameScore[];
  evidenceFile: string | null;
  reportedAt: string;
}

/** Lo que tiene el rival para contestar antes de que el resultado se dé por bueno. */
export const ANSWER_MINUTES = 5;
/** Lo que queda de ese plazo cuando se le avisa por segunda vez. */
export const LAST_CALL_MINUTES = 2;
/**
 * Lo que tienen para arreglar un conflicto, desde el más antiguo de los dos resultados. El rival ha
 * contestado en los primeros 5 minutos, así que siempre quedan al menos otros 25.
 */
export const CONFLICT_MINUTES = 30;
export const MAX_GOALS = 99;

export const seriesScore = (games: readonly GameScore[]): SeriesScore => ({
  scoreA: games.filter(({ a, b }) => a > b).length,
  scoreB: games.filter(({ a, b }) => b > a).length,
});

/** Sin empates, y la serie se decide justo en la última partida. */
export function areValidGames(bestOf: BestOf, games: readonly GameScore[]): boolean {
  const isGoals = (value: number) => Number.isInteger(value) && value >= 0 && value <= MAX_GOALS;
  if (!games.every(({ a, b }) => isGoals(a) && isGoals(b) && a !== b)) return false;
  const before = seriesScore(games.slice(0, -1));
  return (
    isValidScore(bestOf, seriesScore(games)) &&
    Math.max(before.scoreA, before.scoreB) < winsNeeded(bestOf)
  );
}

/** Se puede poner desde que los dos están listos o ha llegado la hora. */
export function reportBlocker(
  match: Pick<
    TournamentMatch,
    "status" | "teamAId" | "teamBId" | "startsAt" | "readyAAt" | "readyBAt"
  >,
  now: Date,
): "match_closed" | "not_started" | null {
  if (!isPlayable(match)) return "match_closed";
  const hasStarted = match.startsAt !== null && now >= new Date(match.startsAt);
  return hasStarted || (match.readyAAt && match.readyBAt) ? null : "not_started";
}

export const answerDeadline = ({ reportedAt }: Pick<MatchReport, "reportedAt">): Date =>
  new Date(Date.parse(reportedAt) + ANSWER_MINUTES * 60_000);

/** Al rival le queda poco para contestar: toca el segundo aviso. */
export const isLastCall = (report: Pick<MatchReport, "reportedAt">, now: Date): boolean =>
  answerDeadline(report).getTime() - now.getTime() <= LAST_CALL_MINUTES * 60_000;

/** Cuenta desde el más antiguo: reenviar el propio una y otra vez no retrasa la decisión. */
export const conflictDeadline = (oldest: Pick<MatchReport, "reportedAt">): Date =>
  new Date(Date.parse(oldest.reportedAt) + CONFLICT_MINUTES * 60_000);

export type ReportVerdict =
  | { kind: "none" | "waiting" }
  /** No coinciden: los equipos aún pueden corregirlo o adjuntar su captura. */
  | { kind: "conflict"; until: Date }
  /** Con las dos capturas, o sin más plazo, decide un admin. */
  | { kind: "disputed" }
  /** Vale ese resultado: coinciden, o el rival no ha contestado a tiempo. */
  | { kind: "settled"; report: MatchReport };

const isSameScore = (one: readonly GameScore[], other: readonly GameScore[]): boolean => {
  const [a, b] = [seriesScore(one), seriesScore(other)];
  return a.scoreA === b.scoreA && a.scoreB === b.scoreB;
};

/** Con los dos resultados puestos, mantener uno distinto al del rival exige una captura. */
export const needsEvidence = (
  games: readonly GameScore[],
  mine: Pick<MatchReport, "evidenceFile"> | undefined,
  rival: Pick<MatchReport, "games"> | undefined,
): boolean => Boolean(mine && rival && !mine.evidenceFile && !isSameScore(games, rival.games));

/** Solo cuenta quién gana cada serie y por cuánto: un gol mal apuntado no abre una disputa. */
export function reportVerdict(reports: readonly MatchReport[], now: Date): ReportVerdict {
  const [first, second] = reports.toSorted((a, b) => a.reportedAt.localeCompare(b.reportedAt));
  if (!first) return { kind: "none" };
  if (!second) {
    return now >= answerDeadline(first) ? { kind: "settled", report: first } : { kind: "waiting" };
  }
  if (isSameScore(first.games, second.games)) return { kind: "settled", report: first };
  const until = conflictDeadline(first);
  const hasAllEvidence = Boolean(first.evidenceFile && second.evidenceFile);
  return hasAllEvidence || now >= until ? { kind: "disputed" } : { kind: "conflict", until };
}

export const reportsOf = (reports: readonly MatchReport[], matchId: string): MatchReport[] =>
  reports.filter((report) => report.matchId === matchId);
