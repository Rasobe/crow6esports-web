import type { SupabaseClient } from "@supabase/supabase-js";
import type { SeriesSlot } from "@/domain/brackets/series";
import { OFF_AIR, type BroadcastRepository } from "@/domain/tournaments/broadcast";

interface StateRow {
  match_id: string | null;
  is_swapped: boolean;
  is_hidden: boolean;
}

interface LiveGamesRow {
  match_id: string;
  winners: string[];
}

const isSlot = (value: string): value is SeriesSlot => value === "a" || value === "b";

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** Con la clave de servicio: el panel escribe y el scorebug y las páginas leen. */
export function createSupabaseBroadcastRepository(client: SupabaseClient): BroadcastRepository {
  return {
    async findState(tournamentId) {
      const { data, error } = await client
        .from("tournament_broadcasts")
        .select("match_id, is_swapped, is_hidden")
        .eq("tournament_id", tournamentId)
        .maybeSingle<StateRow>();
      fail("read the broadcast", error);
      if (!data) return OFF_AIR;
      return { matchId: data.match_id, isSwapped: data.is_swapped, isHidden: data.is_hidden };
    },
    async saveState(tournamentId, state) {
      const { error } = await client.from("tournament_broadcasts").upsert({
        tournament_id: tournamentId,
        match_id: state.matchId,
        is_swapped: state.isSwapped,
        is_hidden: state.isHidden,
        updated_at: new Date().toISOString(),
      });
      fail("save the broadcast", error);
    },
    async listLiveGames(tournamentId) {
      const { data, error } = await client
        .from("tournament_live_games")
        .select("match_id, winners")
        .eq("tournament_id", tournamentId);
      fail("list the live games", error);
      return new Map(
        ((data ?? []) as LiveGamesRow[])
          .filter((row) => row.winners.length > 0)
          .map((row) => [row.match_id, row.winners.filter(isSlot)]),
      );
    },
    async replaceLiveGames(tournamentId, matchId, previous, games) {
      const { data, error } = await client.rpc("replace_tournament_live_games", {
        p_tournament_id: tournamentId,
        p_match_id: matchId,
        p_previous: previous,
        p_winners: games,
      });
      fail("save the live games", error);
      return data === true;
    },
  };
}
