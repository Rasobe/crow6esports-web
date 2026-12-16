import type { SupabaseClient } from "@supabase/supabase-js";
import type { ExpiredTournament, TournamentRetention } from "@/domain/tournaments/data-retention";

interface ExpiredRow {
  id: string;
  slug: string;
  tournament_matches: { id: string }[];
}

const toExpired = (row: ExpiredRow): ExpiredTournament => ({
  id: row.id,
  slug: row.slug,
  matchIds: row.tournament_matches.map(({ id }) => id),
});

/** Con la clave de servicio: solo lo usa el cron. */
export function createSupabaseTournamentRetention(client: SupabaseClient): TournamentRetention {
  return {
    async listExpired(finishedBefore, limit) {
      const { data, error } = await client
        .from("tournaments")
        .select("id, slug, tournament_matches(id)")
        .eq("status", "finished")
        .is("data_purged_at", null)
        .lt("finished_at", finishedBefore.toISOString())
        .order("finished_at", { ascending: true })
        .limit(limit);
      if (error) throw new Error(`Could not list the expired tournaments: ${error.message}`);
      return ((data ?? []) as ExpiredRow[]).map(toExpired);
    },
    async purge(tournamentId) {
      const { error } = await client.rpc("purge_tournament_private_data", {
        p_tournament_id: tournamentId,
      });
      if (error) throw new Error(`Could not purge the tournament data: ${error.message}`);
    },
  };
}
