import type { SupabaseClient } from "@supabase/supabase-js";
import type { PublicPlayerDirectory } from "@/domain/players/public-player.repository";
import { isRankReviewStatus } from "@/domain/players/rank-review";
import { toDeclaredRanks, type RankRow } from "./player-ranks";

interface PublicProfileRow {
  display_name: string;
  avatar_url: string | null;
  created_at: string;
  tracker_url: string | null;
}

interface DirectoryRow {
  public_id: string;
  display_name: string;
  avatar_url: string | null;
  created_at: string;
  ranks: RankRow[] | null;
}

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

export function createSupabasePublicPlayerDirectory(client: SupabaseClient): PublicPlayerDirectory {
  return {
    async findByPublicId(publicId) {
      const args = { p_public_id: publicId };
      const [profile, ranks, status] = await Promise.all([
        client.rpc("player_public_profile", args),
        client.rpc("player_public_ranks", args),
        client.rpc("player_public_rank_status", args),
      ]);
      fail("read the public player profile", profile.error);
      fail("read the public player ranks", ranks.error);
      fail("read the public rank status", status.error);
      const [row] = (profile.data ?? []) as PublicProfileRow[];
      return row
        ? {
            displayName: row.display_name,
            avatarUrl: row.avatar_url,
            memberSince: row.created_at,
            trackerUrl: row.tracker_url,
            ranks: toDeclaredRanks((ranks.data ?? []) as RankRow[]),
            rankStatus: isRankReviewStatus(status.data) ? status.data : null,
          }
        : null;
    },

    async listAll() {
      const { data, error } = await client.rpc("player_directory");
      fail("read the player directory", error);
      return ((data ?? []) as DirectoryRow[]).map((row) => ({
        publicId: row.public_id,
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        memberSince: row.created_at,
        ranks: toDeclaredRanks(row.ranks ?? []),
      }));
    },
  };
}
