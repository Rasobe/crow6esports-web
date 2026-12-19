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
