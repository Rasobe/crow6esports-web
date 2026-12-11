import type { SupabaseClient } from "@supabase/supabase-js";
import type { PublicPlayerDirectory } from "@/domain/players/public-player.repository";

interface PublicProfileRow {
  display_name: string;
  avatar_url: string | null;
  created_at: string;
}

export function createSupabasePublicPlayerDirectory(client: SupabaseClient): PublicPlayerDirectory {
  return {
    async findByPublicId(publicId) {
      const { data, error } = await client.rpc("player_public_profile", { p_public_id: publicId });
      if (error) throw new Error(`Could not read the public player profile: ${error.message}`);
      const [row] = (data ?? []) as PublicProfileRow[];
      return row
        ? { displayName: row.display_name, avatarUrl: row.avatar_url, memberSince: row.created_at }
        : null;
    },
  };
}
