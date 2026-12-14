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
export const ANSWER_MINUTES = 15;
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

export type ReportVerdict =
  | { kind: "none" | "waiting" | "disputed" }
  /** Vale ese resultado: coinciden, o el rival no ha contestado a tiempo. */
  | { kind: "settled"; report: MatchReport };

/** Solo cuenta quién gana cada serie y por cuánto: un gol mal apuntado no abre una disputa. */
export function reportVerdict(reports: readonly MatchReport[], now: Date): ReportVerdict {
  const [first, second] = reports.toSorted((a, b) => a.reportedAt.localeCompare(b.reportedAt));
  if (!first) return { kind: "none" };
  if (!second) {
    return now >= answerDeadline(first) ? { kind: "settled", report: first } : { kind: "waiting" };
  }
  const [one, other] = [seriesScore(first.games), seriesScore(second.games)];
  return one.scoreA === other.scoreA && one.scoreB === other.scoreB
    ? { kind: "settled", report: first }
    : { kind: "disputed" };
}

export const reportsOf = (reports: readonly MatchReport[], matchId: string): MatchReport[] =>
  reports.filter((report) => report.matchId === matchId);
