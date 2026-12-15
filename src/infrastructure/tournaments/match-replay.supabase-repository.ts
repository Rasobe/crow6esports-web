import type { SupabaseClient } from "@supabase/supabase-js";
import type { SeriesSlot } from "@/domain/brackets/series";
import type { MatchReplay, MatchReplayRepository } from "@/domain/tournaments/match-replay";

const REPLAYS = "tournament_match_replays";

interface ReplayRow {
  match_id: string;
  slot: string;
  url: string;
  added_at: string;
}

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** Con la clave de servicio: los permisos se comprueban antes. */
export function createSupabaseMatchReplayRepository(client: SupabaseClient): MatchReplayRepository {
  return {
    async listReplays(matchId) {
      const { data, error } = await client
        .from(REPLAYS)
        .select("match_id, slot, url, added_at")
        .eq("match_id", matchId)
        .order("slot");
      fail("list the match replays", error);
      return ((data ?? []) as ReplayRow[]).map((row): MatchReplay => ({
        matchId: row.match_id,
        // Los valores posibles los garantiza la restricción de la tabla
        slot: row.slot as SeriesSlot,
        url: row.url,
        addedAt: row.added_at,
      }));
    },
    async saveReplay(matchId, slot, url) {
      const { error } = await client
        .from(REPLAYS)
        .upsert(
          { match_id: matchId, slot, url, added_at: new Date().toISOString() },
          { onConflict: "match_id,slot" },
        );
      fail("save the match replay", error);
    },
    async deleteReplay(matchId, slot) {
      const { error } = await client
        .from(REPLAYS)
        .delete()
        .eq("match_id", matchId)
        .eq("slot", slot);
      fail("delete the match replay", error);
    },
  };
}
