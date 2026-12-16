import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isRankReviewStatus,
  type PendingReview,
  type TrackerSharer,
} from "@/domain/players/rank-review";
import type { RankReviewRepository } from "@/domain/players/rank-review.repository";
import { toDeclaredRanks, type RankRow } from "./player-ranks";

const REVIEWS = "rank_reviews";
const PROFILES = "profiles";
/** El índice único de las cuentas verificadas (`rank_reviews_verified_tracker_key`). */
const UNIQUE_VIOLATION = "23505";

interface PendingRow {
  user_id: string;
  submitted_at: string;
  reminded_at: string | null;
  profiles: {
    public_id: string;
    display_name: string;
    avatar_url: string | null;
    tracker_url: string | null;
    tracker_key: string | null;
    profile_ranks: RankRow[] | null;
  } | null;
}

interface SharerRow {
  user_id: string;
  public_id: string;
  display_name: string;
  tracker_key: string;
  rank_reviews: { status: string } | { status: string }[] | null;
}

const reviewStatusOf = (row: SharerRow) => {
  const review = Array.isArray(row.rank_reviews) ? row.rank_reviews[0] : row.rank_reviews;
  return review && isRankReviewStatus(review.status) ? review.status : null;
};

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** Con la clave de servicio: solo lo usa el panel del staff y el cron. */
export function createSupabaseRankReviewRepository(client: SupabaseClient): RankReviewRepository {
  /** Los perfiles que usan cada cuenta de Tracker, con el estado de su revisión. */
  async function sharersByKey(keys: readonly string[]): Promise<Map<string, SharerRow[]>> {
    const byKey = new Map<string, SharerRow[]>();
    if (keys.length === 0) return byKey;
    const { data, error } = await client
      .from(PROFILES)
      .select("user_id, public_id, display_name, tracker_key, rank_reviews(status)")
      .in("tracker_key", [...new Set(keys)]);
    fail("read the profiles sharing a tracker", error);
    for (const row of (data ?? []) as unknown as SharerRow[]) {
      byKey.set(row.tracker_key, [...(byKey.get(row.tracker_key) ?? []), row]);
    }
    return byKey;
  }

  return {
    async listPending() {
      const { data, error } = await client
        .from(REVIEWS)
        .select(
          "user_id, submitted_at, reminded_at, profiles(public_id, display_name, avatar_url, tracker_url, tracker_key, profile_ranks(playlist, rank, mmr, updated_at))",
        )
        .eq("status", "pending")
        .order("submitted_at");
      fail("read the pending rank reviews", error);
      const rows = ((data ?? []) as unknown as PendingRow[]).filter((row) => row.profiles);
      const sharers = await sharersByKey(
        rows.flatMap((row) => (row.profiles?.tracker_key ? [row.profiles.tracker_key] : [])),
      );
      return rows.flatMap((row): PendingReview[] => {
        const profile = row.profiles;
        if (!profile) return [];
        const sharedWith: TrackerSharer[] = (
          profile.tracker_key ? (sharers.get(profile.tracker_key) ?? []) : []
        )
          .filter((other) => other.user_id !== row.user_id)
          .map((other) => ({
            publicId: other.public_id,
            displayName: other.display_name,
            status: reviewStatusOf(other),
          }));
        return [
          {
            userId: row.user_id,
            publicId: profile.public_id,
            displayName: profile.display_name,
            avatarUrl: profile.avatar_url,
            trackerUrl: profile.tracker_url,
            ranks: toDeclaredRanks(profile.profile_ranks ?? []),
            submittedAt: row.submitted_at,
            remindedAt: row.reminded_at,
            sharedWith,
          },
        ];
      });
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
      if (error?.code === UNIQUE_VIOLATION) return "tracker_taken";
      fail("save the rank review", error);
      return (data ?? []).length > 0 ? "saved" : "stale";
    },

    async revoke(publicId, reason, reviewer) {
      const { data: profile, error: profileError } = await client
        .from(PROFILES)
        .select("user_id")
        .eq("public_id", publicId)
        .maybeSingle();
      fail("find the profile to revoke", profileError);
      if (!profile) return null;
      const { data, error } = await client
        .from(REVIEWS)
        .update({
          status: "rejected",
          reviewed_at: new Date().toISOString(),
          reviewed_by: reviewer,
          reason,
        })
        .eq("user_id", profile.user_id)
        .eq("status", "verified")
        .select("user_id");
      fail("revoke the rank review", error);
      return (data ?? []).length > 0 ? { userId: profile.user_id as string } : null;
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
