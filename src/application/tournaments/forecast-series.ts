import { isParticipant, type TournamentEntry } from "@/domain/tournaments/entry";
import {
  FORECAST_BATCH,
  seriesToForecast,
  toSeriesForecast,
  type ForecastRequest,
  type SeriesForecaster,
  type SeriesForecastRepository,
} from "@/domain/tournaments/series-forecast";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { Tournament } from "@/domain/tournaments/tournament";

export interface ForecastDeps {
  forecaster: SeriesForecaster;
  forecasts: SeriesForecastRepository;
}

interface ForecastSource {
  tournament: Pick<Tournament, "id" | "mode">;
  entries: readonly TournamentEntry[];
  matches: readonly TournamentMatch[];
}

function requestFor(
  { tournament, entries, matches }: ForecastSource,
  pending: readonly TournamentMatch[],
): ForecastRequest {
  return {
    mode: tournament.mode,
    teams: entries.filter(isParticipant).map((entry) => ({
      id: entry.id,
      seed: entry.seed,
      ranks: entry.players.flatMap(({ isStarter, rank }) => (isStarter && rank ? rank : [])),
    })),
    results: matches.flatMap(
      ({ side, round, teamAId, teamBId, scoreA, scoreB, winnerId, status }) =>
        status === "finished" && teamAId && teamBId && winnerId
          ? { side, round, teamAId, teamBId, scoreA, scoreB, winnerId }
          : [],
    ),
    series: pending.map(({ id, side, round, bestOf, teamAId, teamBId }) => ({
      id,
      side,
      round,
      bestOf,
      teamAId: teamAId!,
      teamBId: teamBId!,
    })),
  };
}

/**
 * Pide a la IA las series que ya tienen sus dos equipos y aún no tienen predicción, y guarda las
 * que encajan con el partido. Devuelve cuántas guardó.
 */
export async function forecastOpenSeries(
  { forecaster, forecasts }: ForecastDeps,
  source: ForecastSource,
): Promise<number> {
  const saved = await forecasts.listByTournament(source.tournament.id);
  const pending = seriesToForecast(source.matches, saved).slice(0, FORECAST_BATCH);
  if (pending.length === 0) return 0;

  const answers = await forecaster.forecast(requestFor(source, pending));
  const valid = pending.flatMap((match) => {
    const answer = answers.find((item) => item.matchId === match.id);
    return (answer && toSeriesForecast(answer, match)) ?? [];
  });
  if (valid.length > 0) await forecasts.save(source.tournament.id, valid);
  return valid.length;
}
