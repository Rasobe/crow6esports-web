import type { BroadcastSnapshot } from "@/application/tournaments/broadcast";
import type { SeriesSlot } from "@/domain/brackets/series";
import { displayScore, type LiveGames } from "@/domain/tournaments/broadcast";
import { isPlayable } from "@/domain/tournaments/match-check-in";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";

export interface DeskSeries {
  match: TournamentMatch;
  number: number;
  games: LiveGames;
  scoreA: number;
  scoreB: number;
  isOnAir: boolean;
}

export interface DeskQueues {
  /** Con alguna partida jugada y sin cerrar. */
  live: DeskSeries[];
  /** Con sus dos equipos y sin empezar. */
  next: DeskSeries[];
  /** Cerradas con rival; la última primero. */
  finished: DeskSeries[];
}

export function deskQueues(
  matches: readonly TournamentMatch[],
  numbers: ReadonlyMap<string, number>,
  { state, liveGames }: BroadcastSnapshot,
): DeskQueues {
  const series = matches
    .map((match): DeskSeries => {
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

/** La que se ve al abrir: la pedida, la que está en antena o la primera por jugar. */
export function selectedSeriesId(
  requested: string | null,
  queues: DeskQueues,
  onAirId: string | null,
): string | null {
  const all = [...queues.live, ...queues.next, ...queues.finished];
  const exists = (id: string | null) => id !== null && all.some(({ match }) => match.id === id);
  if (exists(requested)) return requested;
  if (exists(onAirId)) return onAirId;
  return (queues.live[0] ?? queues.next[0])?.match.id ?? null;
}

/** El equipo de cada lado de la pantalla, con los lados cambiados si están así en antena. */
export const screenSlots = (isSwapped: boolean): Record<"left" | "right", SeriesSlot> =>
  isSwapped ? { left: "b", right: "a" } : { left: "a", right: "b" };
