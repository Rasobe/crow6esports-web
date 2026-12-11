import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlayerAccountRepository } from "@/domain/players/player-account.repository";
import { PLAYLISTS } from "@/domain/players/rl-profile";
import { toDeclaredRanks, type RankRow } from "./player-ranks";

const ACCOUNTS = "profiles";
const RANKS = "profile_ranks";

interface AccountRow {
  public_id: string;
  display_name: string;
  avatar_url: string | null;
  created_at: string;
  tracker_url: string | null;
}

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** Con la sesión del jugador: las reglas RLS solo le dejan tocar su propia cuenta. */
export function createSupabasePlayerAccountRepository(
  client: SupabaseClient,
  userId: string,
): PlayerAccountRepository {
  return {
    async getEditableProfile() {
      const [account, ranks] = await Promise.all([
        client
          .from(ACCOUNTS)
          .select("public_id, display_name, avatar_url, created_at, tracker_url")
          .eq("user_id", userId)
          .maybeSingle(),
        client.from(RANKS).select("playlist, rank, updated_at").eq("user_id", userId),
      ]);
      fail("read the player account", account.error);
      fail("read the player ranks", ranks.error);
      if (!account.data) return null;
      const row = account.data as AccountRow;
      return {
        publicId: row.public_id,
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        memberSince: row.created_at,
        trackerUrl: row.tracker_url,
        ranks: toDeclaredRanks((ranks.data ?? []) as RankRow[]),
      };
    },

    async saveDetails({ trackerUrl, ranks }) {
      const now = new Date().toISOString();
      const account = await client
        .from(ACCOUNTS)
        .update({ tracker_url: trackerUrl, updated_at: now })
        .eq("user_id", userId);
      fail("save the tracker link", account.error);

      const filled = PLAYLISTS.filter((playlist) => ranks[playlist]);
      const emptied = PLAYLISTS.filter((playlist) => !ranks[playlist]);
      if (filled.length > 0) {
        const saved = await client.from(RANKS).upsert(
          filled.map((playlist) => ({
            user_id: userId,
            playlist,
            rank: ranks[playlist],
            updated_at: now,
          })),
          { onConflict: "user_id,playlist" },
        );
        fail("save the ranks", saved.error);
      }
      if (emptied.length > 0) {
        const removed = await client
          .from(RANKS)
          .delete()
          .eq("user_id", userId)
          .in("playlist", emptied);
        fail("remove the ranks", removed.error);
      }
    },
  };
}
