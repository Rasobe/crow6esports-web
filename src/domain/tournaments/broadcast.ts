import { winsNeeded, type SeriesScore, type SeriesSlot } from "@/domain/brackets/series";
import { isPlayable } from "./match-check-in";
import type { TournamentMatch } from "./tournament-bracket";

/** Lo que controla la mesa de realización de un torneo. */
export interface BroadcastState {
  /** La serie en antena; null si no hay ninguna. */
  matchId: string | null;
  /** Los equipos salen cambiados de lado en el juego respecto al cuadro. */
  isSwapped: boolean;
  /** El marcador de OBS está escondido. */
  isHidden: boolean;
}

export const OFF_AIR: BroadcastState = { matchId: null, isSwapped: false, isHidden: false };

/** Quién ganó cada partida de una serie, en orden. */
export type LiveGames = readonly SeriesSlot[];

export type LiveGameError = "not_found" | "match_closed" | "series_decided" | "no_games" | "busy";
export type LiveGamesResult =
  { ok: true; games: SeriesSlot[] } | { ok: false; error: LiveGameError };

type LiveMatch = Pick<TournamentMatch, "bestOf" | "status" | "teamAId" | "teamBId">;

export const liveScore = (games: LiveGames): SeriesScore => ({
  scoreA: games.filter((winner) => winner === "a").length,
  scoreB: games.filter((winner) => winner === "b").length,
});

/** El marcador con el que se cierra la serie; null mientras nadie ha llegado a las victorias. */
export function closingScore(
  bestOf: TournamentMatch["bestOf"],
  games: LiveGames,
): SeriesScore | null {
  const score = liveScore(games);
  return Math.max(score.scoreA, score.scoreB) >= winsNeeded(bestOf) ? score : null;
}

export function addLiveGame(
  match: LiveMatch,
  games: LiveGames,
  winner: SeriesSlot,
): LiveGamesResult {
  if (!isPlayable(match)) return { ok: false, error: "match_closed" };
  if (closingScore(match.bestOf, games)) return { ok: false, error: "series_decided" };
  return { ok: true, games: [...games, winner] };
}

export function removeLastGame(match: LiveMatch, games: LiveGames): LiveGamesResult {
  if (match.status === "finished") return { ok: false, error: "match_closed" };
  if (games.length === 0) return { ok: false, error: "no_games" };
  return { ok: true, games: games.slice(0, -1) };
}

/** El marcador en directo y en la web: el de la serie si ya acabó, el de las partidas si no. */
export function displayScore(
  match: Pick<TournamentMatch, "status" | "scoreA" | "scoreB">,
  games: LiveGames,
): SeriesScore {
  return match.status === "finished" && match.scoreA !== null && match.scoreB !== null
    ? { scoreA: match.scoreA, scoreB: match.scoreB }
    : liveScore(games);
}

export interface BroadcastRepository {
  /** OFF_AIR si el torneo aún no se ha retransmitido. */
  findState(tournamentId: string): Promise<BroadcastState>;
  saveState(tournamentId: string, state: BroadcastState): Promise<void>;
  /** Las partidas de cada serie que tiene alguna, por id. */
  listLiveGames(tournamentId: string): Promise<Map<string, SeriesSlot[]>>;
  /** False, sin guardar nada, si las partidas ya no son `previous`: otro admin se ha adelantado. */
  replaceLiveGames(
    tournamentId: string,
    matchId: string,
    previous: LiveGames,
    games: LiveGames,
  ): Promise<boolean>;
}
