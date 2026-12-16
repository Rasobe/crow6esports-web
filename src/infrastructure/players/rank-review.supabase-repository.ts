import type { SupabaseClient } from "@supabase/supabase-js";
import type { RankReviewRepository } from "@/domain/players/rank-review.repository";
import { toDeclaredRanks, type RankRow } from "./player-ranks";

const REVIEWS = "rank_reviews";

interface PendingRow {
  user_id: string;
  submitted_at: string;
  reminded_at: string | null;
  profiles: {
    public_id: string;
    display_name: string;
    avatar_url: string | null;
    tracker_url: string | null;
    profile_ranks: RankRow[] | null;
  } | null;
}

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** Con la clave de servicio: solo lo usa el panel del staff y el cron. */
export function createSupabaseRankReviewRepository(client: SupabaseClient): RankReviewRepository {
  return {
    async listPending() {
      const { data, error } = await client
        .from(REVIEWS)
        .select(
          "user_id, submitted_at, reminded_at, profiles(public_id, display_name, avatar_url, tracker_url, profile_ranks(playlist, rank, mmr, updated_at))",
        )
        .eq("status", "pending")
        .order("submitted_at");
      fail("read the pending rank reviews", error);
      return ((data ?? []) as unknown as PendingRow[]).flatMap((row) =>
        row.profiles
          ? [
              {
                userId: row.user_id,
                publicId: row.profiles.public_id,
                displayName: row.profiles.display_name,
                avatarUrl: row.profiles.avatar_url,
                trackerUrl: row.profiles.tracker_url,
                ranks: toDeclaredRanks(row.profiles.profile_ranks ?? []),
                submittedAt: row.submitted_at,
                remindedAt: row.reminded_at,
              },
            ]
          : [],
      );
    },

    async decide(userId, submittedAt, decision, reviewer) {
      const { data, error } = await client
        .from(REVIEWS)
        .update({
          status: decision.verdict,
          reviewed_at: new Date().toISOString(),
          reviewed_by: reviewer,
          reason: decision.verdict === "rejected" ? decision.reason : null,
        })
        .eq("user_id", userId)
        .eq("status", "pending")
        .eq("submitted_at", submittedAt)
        .select("user_id");
      fail("save the rank review", error);
      return (data ?? []).length > 0;
    },

    async markReminded(userIds, at) {
      if (userIds.length === 0) return;
      const { error } = await client
        .from(REVIEWS)
        .update({ reminded_at: at.toISOString() })
        .in("user_id", [...userIds]);
      fail("mark the rank reviews as reminded", error);
    },

    async discordIdOf(userId) {
      const { data, error } = await client.rpc("player_discord_id", { p_user_id: userId });
      fail("read the Discord id", error);
      return typeof data === "string" && data ? data : null;
    },
  };
}
