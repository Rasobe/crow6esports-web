import type { SupabaseClient } from "@supabase/supabase-js";
import type { NoticeLedger } from "@/domain/tournaments/player-notice";

const NOTICES = "tournament_player_notices";
const DISCORD_ID = /^\d{15,25}$/;

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** Con la clave de servicio. */
export function createSupabaseNoticeLedger(client: SupabaseClient): NoticeLedger {
  return {
    async claim(tournamentId, key) {
      // Si ya estaba, no inserta nada y no devuelve fila: otro lo ha enviado o lo está enviando
      const { data, error } = await client
        .from(NOTICES)
        .upsert({ tournament_id: tournamentId, key }, { ignoreDuplicates: true })
        .select("key");
      fail("claim the player notice", error);
      return (data ?? []).length > 0;
    },
    async release(tournamentId, key) {
      const { error } = await client
        .from(NOTICES)
        .delete()
        .eq("tournament_id", tournamentId)
        .eq("key", key);
      fail("release the player notice", error);
    },
    async discordIds(tournamentId) {
      const { data, error } = await client.rpc("tournament_discord_ids", {
        p_tournament_id: tournamentId,
      });
      fail("read the Discord ids", error);
      const byEntry = new Map<string, string[]>();
      for (const row of (data ?? []) as { entry_id: string; discord_id: string }[]) {
        if (!DISCORD_ID.test(row.discord_id)) continue;
        byEntry.set(row.entry_id, [...(byEntry.get(row.entry_id) ?? []), row.discord_id]);
      }
      return byEntry;
    },
  };
}
