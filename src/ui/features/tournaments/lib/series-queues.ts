import type { BroadcastSnapshot } from "@/application/tournaments/broadcast";
import { displayScore, type LiveGames } from "@/domain/tournaments/broadcast";
import { isPlayable } from "@/domain/tournaments/match-check-in";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";

export interface QueuedSeries {
  match: TournamentMatch;
  number: number;
  games: LiveGames;
  scoreA: number;
  scoreB: number;
  isOnAir: boolean;
}

export interface SeriesQueues {
  /** Con alguna partida jugada y sin cerrar. */
  live: QueuedSeries[];
  /** Con sus dos equipos y sin empezar. */
  next: QueuedSeries[];
  /** Cerradas con rival; la última primero. */
  finished: QueuedSeries[];
}

export function seriesQueues(
  matches: readonly TournamentMatch[],
  numbers: ReadonlyMap<string, number>,
  { state, liveGames }: BroadcastSnapshot,
): SeriesQueues {
  const series = matches
    .map((match): QueuedSeries => {
      const games = liveGames.get(match.id) ?? [];
      return {
        match,
        number: numbers.get(match.id) ?? 0,
        games,
        ...displayScore(match, games),
        isOnAir: state.matchId === match.id,
      };
    })
    .sort((a, b) => a.number - b.number);
  return {
    live: series.filter(({ match, games }) => isPlayable(match) && games.length > 0),
    next: series.filter(({ match, games }) => isPlayable(match) && games.length === 0),
    finished: series
      .filter(({ match }) => match.status === "finished" && match.teamBId !== null)
      .reverse(),
  };
}
