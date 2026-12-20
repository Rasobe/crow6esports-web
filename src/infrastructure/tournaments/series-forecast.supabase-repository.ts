import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  SeriesForecast,
  SeriesForecastRepository,
} from "@/domain/tournaments/series-forecast";

interface ForecastRow {
  match_id: string;
  team_a_id: string;
  team_b_id: string;
  winner_id: string;
  winner_maps: number;
  loser_maps: number;
  chance: number;
  reason_es: string;
  reason_en: string;
}

const COLUMNS =
  "match_id, team_a_id, team_b_id, winner_id, winner_maps, loser_maps, chance, reason_es, reason_en";

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

const toForecast = (row: ForecastRow): SeriesForecast => ({
  matchId: row.match_id,
  teamAId: row.team_a_id,
  teamBId: row.team_b_id,
  winnerId: row.winner_id,
  winnerMaps: row.winner_maps,
  loserMaps: row.loser_maps,
  chance: row.chance,
  reason: { es: row.reason_es, en: row.reason_en },
});

/** Con la clave de servicio: el tick escribe y las páginas leen. */
export function createSupabaseSeriesForecastRepository(
  client: SupabaseClient,
): SeriesForecastRepository {
  return {
    async listByTournament(tournamentId) {
      const { data, error } = await client
        .from("tournament_series_forecasts")
        .select(COLUMNS)
        .eq("tournament_id", tournamentId);
      fail("list the series forecasts", error);
      return ((data ?? []) as ForecastRow[]).map(toForecast);
    },
    async save(tournamentId, forecasts) {
      const { error } = await client.from("tournament_series_forecasts").upsert(
        forecasts.map((forecast) => ({
          match_id: forecast.matchId,
          tournament_id: tournamentId,
          team_a_id: forecast.teamAId,
          team_b_id: forecast.teamBId,
          winner_id: forecast.winnerId,
          winner_maps: forecast.winnerMaps,
          loser_maps: forecast.loserMaps,
          chance: forecast.chance,
          reason_es: forecast.reason.es,
          reason_en: forecast.reason.en,
          created_at: new Date().toISOString(),
        })),
      );
      fail("save the series forecasts", error);
    },
  };
}
