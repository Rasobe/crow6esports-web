import { winsNeeded, type BestOf, type SeriesSide } from "@/domain/brackets/series";
import type { Playlist } from "@/domain/players/rl-profile";
import type { TournamentMatch } from "./tournament-bracket";

/** Lo que la IA espera de una serie antes de jugarse. */
export interface SeriesForecast {
  matchId: string;
  /** Los equipos para los que se hizo: si cambian, deja de valer. */
  teamAId: string;
  teamBId: string;
  winnerId: string;
  winnerMaps: number;
  loserMaps: number;
  /** Probabilidad de que gane el favorito, de 50 a 99. */
  chance: number;
  reason: { es: string; en: string };
}

export interface ForecastTeam {
  id: string;
  seed: number | null;
  /** Rangos declarados por los titulares; vacío si ninguno lo ha hecho. */
  ranks: string[];
}

/** Una serie ya cerrada del torneo: el contexto de cómo llega cada equipo. */
export interface ForecastResult {
  side: SeriesSide;
  round: number;
  teamAId: string;
  teamBId: string;
  /** Null si se cerró sin marcador (incomparecencia). */
  scoreA: number | null;
  scoreB: number | null;
  winnerId: string;
}

export interface ForecastSeries {
  id: string;
  side: SeriesSide;
  round: number;
  bestOf: BestOf;
  teamAId: string;
  teamBId: string;
}

export interface ForecastRequest {
  mode: Playlist;
  teams: readonly ForecastTeam[];
  results: readonly ForecastResult[];
  series: readonly ForecastSeries[];
}

/** Lo que devuelve el modelo por serie, antes de validarlo contra el partido. */
export interface RawForecast {
  matchId: string;
  winnerId: string;
  winnerMaps: number;
  loserMaps: number;
  chance: number;
  reasonEs: string;
  reasonEn: string;
}

/** Puerto: quien predice las series. La implementación real llama a Claude. */
export interface SeriesForecaster {
  forecast(request: ForecastRequest): Promise<RawForecast[]>;
}

export interface SeriesForecastRepository {
  listByTournament(tournamentId: string): Promise<SeriesForecast[]>;
  /** Sustituye la de cada partido, si ya tenía una. */
  save(tournamentId: string, forecasts: readonly SeriesForecast[]): Promise<void>;
}

/** Las que se pidan de una vez: un torneo grande no puede alargar el tick sin límite. */
export const FORECAST_BATCH = 8;

const MIN_CHANCE = 50;
const MAX_CHANCE = 99;

type ForecastMatch = Pick<TournamentMatch, "id" | "teamAId" | "teamBId">;

/** La predicción de un partido, si se hizo para los equipos que lo juegan ahora. */
export function forecastFor(
  forecasts: readonly SeriesForecast[],
  match: ForecastMatch,
): SeriesForecast | null {
  return (
    forecasts.find(
      (forecast) =>
        forecast.matchId === match.id &&
        forecast.teamAId === match.teamAId &&
        forecast.teamBId === match.teamBId,
    ) ?? null
  );
}

/** Series con sus dos equipos, sin resultado y sin predicción para esos equipos. */
export function seriesToForecast(
  matches: readonly TournamentMatch[],
  forecasts: readonly SeriesForecast[],
): TournamentMatch[] {
  return matches.filter(
    (match) =>
      match.status !== "finished" &&
      match.teamAId !== null &&
      match.teamBId !== null &&
      match.scoreA === null &&
      forecastFor(forecasts, match) === null,
  );
}

/** Comprueba la respuesta del modelo contra el partido; null si no encaja. */
export function toSeriesForecast(
  raw: RawForecast,
  match: Pick<TournamentMatch, "id" | "teamAId" | "teamBId" | "bestOf">,
): SeriesForecast | null {
  const { teamAId, teamBId } = match;
  if (!teamAId || !teamBId || raw.matchId !== match.id) return null;
  if (raw.winnerId !== teamAId && raw.winnerId !== teamBId) return null;
  const wins = winsNeeded(match.bestOf);
  if (raw.winnerMaps !== wins || raw.loserMaps < 0 || raw.loserMaps >= wins) return null;
  const reason = { es: raw.reasonEs.trim(), en: raw.reasonEn.trim() };
  if (!reason.es || !reason.en || !Number.isFinite(raw.chance)) return null;
  return {
    matchId: match.id,
    teamAId,
    teamBId,
    winnerId: raw.winnerId,
    winnerMaps: raw.winnerMaps,
    loserMaps: raw.loserMaps,
    chance: Math.min(MAX_CHANCE, Math.max(MIN_CHANCE, Math.round(raw.chance))),
    reason,
  };
}

export type ForecastOutcome = "exact" | "hit" | "miss";

/** Cómo salió la predicción de una serie ya cerrada; null si aún no tiene ganador. */
export function forecastOutcome(
  forecast: SeriesForecast,
  match: Pick<TournamentMatch, "winnerId" | "scoreA" | "scoreB" | "teamAId">,
): ForecastOutcome | null {
  if (!match.winnerId) return null;
  if (match.winnerId !== forecast.winnerId) return "miss";
  const isA = forecast.winnerId === match.teamAId;
  const [won, lost] = isA ? [match.scoreA, match.scoreB] : [match.scoreB, match.scoreA];
  return won === forecast.winnerMaps && lost === forecast.loserMaps ? "exact" : "hit";
}
