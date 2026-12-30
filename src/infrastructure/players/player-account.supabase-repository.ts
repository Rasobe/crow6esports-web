import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlayerAccountRepository } from "@/domain/players/player-account.repository";
import { isRankReviewStatus, type RankReview } from "@/domain/players/rank-review";
import { PLAYLISTS } from "@/domain/players/rl-profile";
import { toDeclaredRanks, type RankRow } from "./player-ranks";

const ACCOUNTS = "profiles";
const RANKS = "profile_ranks";
const REVIEWS = "rank_reviews";
const CONSENTS = "pickem_profiles";

interface AccountRow {
  public_id: string;
  display_name: string;
  avatar_url: string | null;
  created_at: string;
  tracker_url: string | null;
}

interface ReviewRow {
  status: string;
  submitted_at: string;
  reason: string | null;
}

const toReview = (row: ReviewRow | null): RankReview | null =>
  row && isRankReviewStatus(row.status)
    ? { status: row.status, submittedAt: row.submitted_at, reason: row.reason }
    : null;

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
      const [account, ranks, reviewRow] = await Promise.all([
        client
          .from(ACCOUNTS)
          .select("public_id, display_name, avatar_url, created_at, tracker_url")
          .eq("user_id", userId)
          .maybeSingle(),
        client.from(RANKS).select("playlist, rank, mmr, updated_at").eq("user_id", userId),
        client
          .from(REVIEWS)
          .select("status, submitted_at, reason")
          .eq("user_id", userId)
          .maybeSingle(),
      ]);
      fail("read the player account", account.error);
      fail("read the player ranks", ranks.error);
      fail("read the rank review", reviewRow.error);
      if (!account.data) return null;
      const row = account.data as AccountRow;
      const review = toReview(reviewRow.data as ReviewRow | null);
      return {
        publicId: row.public_id,
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        memberSince: row.created_at,
        trackerUrl: row.tracker_url,
        ranks: toDeclaredRanks((ranks.data ?? []) as RankRow[]),
        rankStatus: review?.status ?? null,
        review,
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
            rank: ranks[playlist]!.rank,
            mmr: ranks[playlist]!.mmr,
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

    async saveFeaturedBadge(choice) {
      const saved = await client
        .from(ACCOUNTS)
        .update({ featured_badge: choice, updated_at: new Date().toISOString() })
        .eq("user_id", userId);
      fail("save the featured badge", saved.error);
    },

    async saveAvatar(avatarUrl) {
      const saved = await client
        .from(ACCOUNTS)
        .update({ avatar_url: avatarUrl, updated_at: new Date().toISOString() })
        .eq("user_id", userId);
      fail("save the player avatar", saved.error);
    },

    async needsSiteTerms() {
      const consent = await client
        .from(CONSENTS)
        .select("accepted_site_terms_at")
        .eq("user_id", userId)
        .maybeSingle();
      fail("read the site terms acceptance", consent.error);
      const row = consent.data as { accepted_site_terms_at: string | null } | null;
      return row !== null && row.accepted_site_terms_at === null;
    },

    async acceptSiteTerms() {
      const saved = await client
        .from(CONSENTS)
        .update({ accepted_site_terms_at: new Date().toISOString() })
        .eq("user_id", userId)
        // Se guarda la primera vez que las aceptó
        .is("accepted_site_terms_at", null);
      fail("accept the site terms", saved.error);
    },
  };
}
