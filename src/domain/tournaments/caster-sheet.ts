import type { LiveGames } from "./broadcast";
import { isPlayable } from "./match-check-in";
import { numberMatches } from "./match-number";
import type { TournamentMatch } from "./tournament-bracket";

/** Una serie ya cerrada, vista desde uno de los dos equipos. */
export interface SeriesResult {
  matchId: string;
  number: number;
  opponentId: string;
  /** Null si se cerró sin marcador (incomparecencia). */
  scoreFor: number | null;
  scoreAgainst: number | null;
  isWin: boolean;
}

/** Las series que ha cerrado un equipo en el torneo, en orden de juego. Los byes no cuentan. */
export function seriesPath(matches: readonly TournamentMatch[], entryId: string): SeriesResult[] {
  const numbers = numberMatches(matches);
  return matches
    .filter(
      (match) =>
        match.status === "finished" &&
        match.teamAId !== null &&
        match.teamBId !== null &&
        (match.teamAId === entryId || match.teamBId === entryId),
    )
    .map((match): SeriesResult => {
      const isA = match.teamAId === entryId;
      return {
        matchId: match.id,
        number: numbers.get(match.id) ?? 0,
        opponentId: (isA ? match.teamBId : match.teamAId)!,
        scoreFor: isA ? match.scoreA : match.scoreB,
        scoreAgainst: isA ? match.scoreB : match.scoreA,
        isWin: match.winnerId === entryId,
      };
    })
    .toSorted((a, b) => a.number - b.number);
}

/** Las rondas del suizo que ha descansado: cuentan como victoria en la clasificación. */
export const countByes = (matches: readonly TournamentMatch[], entryId: string): number =>
  matches.filter(
    (match) =>
      match.side === "swiss" &&
      match.status === "finished" &&
      match.teamBId === null &&
      match.teamAId === entryId,
  ).length;

/** Una serie cerrada entre dos inscripciones, con el marcador en el orden en que se piden. */
export interface SeriesMeeting {
  matchId: string;
  scoreA: number | null;
  scoreB: number | null;
  winner: "a" | "b";
}

export const meetingsOf = (
  matches: readonly TournamentMatch[],
  entryAId: string,
  entryBId: string,
): SeriesMeeting[] =>
  seriesPath(matches, entryAId)
    .filter((result) => result.opponentId === entryBId)
    .map(({ matchId, scoreFor, scoreAgainst, isWin }) => ({
      matchId,
      scoreA: scoreFor,
      scoreB: scoreAgainst,
      winner: isWin ? "a" : "b",
    }));

/**
 * La serie que se enseña si nadie elige otra: la que está en antena; si no hay, la primera a
 * medias, la primera por jugar o, con todo jugado, la última.
 */
export function featuredSeries(
  matches: readonly TournamentMatch[],
  onAirId: string | null,
  liveGames: ReadonlyMap<string, LiveGames>,
): TournamentMatch | null {
  const onAir = matches.find((match) => match.id === onAirId);
  if (onAir) return onAir;
  const numbers = numberMatches(matches);
  const ordered = matches
    .filter((match) => match.teamAId !== null && match.teamBId !== null)
    .toSorted((a, b) => (numbers.get(a.id) ?? 0) - (numbers.get(b.id) ?? 0));
  const open = ordered.filter(isPlayable);
  return (
    open.find((match) => (liveGames.get(match.id)?.length ?? 0) > 0) ??
    open[0] ??
    ordered.at(-1) ??
    null
  );
}
