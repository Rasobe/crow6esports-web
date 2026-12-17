import type { SupabaseClient } from "@supabase/supabase-js";
import { pageRange } from "@/domain/admin/pagination";
import {
  PLAYER_ADMIN_ACTIONS,
  type AdminPlayerDetail,
  type AdminPlayerSummary,
  type PlayerAdminAction,
  type PlayerAdminLogEntry,
} from "@/domain/players/player-admin";
import type { PlayerAdminRepository } from "@/domain/players/player-admin.repository";
import { isRankReviewStatus } from "@/domain/players/rank-review";
import { toDeclaredRanks, type RankRow } from "./player-ranks";

const PROFILES = "profiles";
const LOG = "player_admin_log";
const LOG_LIMIT = 30;
/** El índice único de las cuentas de Tracker verificadas. */
const UNIQUE_VIOLATION = "23505";

const SUMMARY_COLUMNS =
  "user_id, public_id, display_name, avatar_url, tracker_url, created_at, profile_ranks(playlist, rank, mmr, updated_at)";

interface ReviewRow {
  status: string;
  submitted_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  reason: string | null;
}

interface ProfileRow {
  user_id: string;
  public_id: string;
  display_name: string;
  avatar_url: string | null;
  tracker_url: string | null;
  created_at: string;
  profile_ranks: RankRow[] | null;
  /** Uno a uno, pero PostgREST puede devolverlo como lista. */
  rank_reviews: ReviewRow | ReviewRow[] | null;
}

interface LogRow {
  id: number;
  actor: string;
  action: string;
  details: Record<string, unknown> | null;
  created_at: string;
}

interface TournamentRow {
  slug: string;
  name: string;
  tournament_status: string;
  starts_at: string;
  entry_name: string;
}

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

const reviewOf = (row: ProfileRow): ReviewRow | null =>
  (Array.isArray(row.rank_reviews) ? row.rank_reviews[0] : row.rank_reviews) ?? null;

function toSummary(row: ProfileRow): AdminPlayerSummary {
  const review = reviewOf(row);
  return {
    userId: row.user_id,
    publicId: row.public_id,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    trackerUrl: row.tracker_url,
    createdAt: row.created_at,
    reviewStatus: review && isRankReviewStatus(review.status) ? review.status : null,
    ranks: toDeclaredRanks(row.profile_ranks ?? []),
  };
}

const isAction = (value: string): value is PlayerAdminAction =>
  (PLAYER_ADMIN_ACTIONS as readonly string[]).includes(value);

/**
 * Solo letras, números y unos pocos signos: lo buscado va dentro de un filtro `or` de PostgREST,
 * donde comas, paréntesis o comodines cambiarían el filtro.
 */
const searchTerm = (query: string) =>
  query
    .replace(/[^\p{L}\p{N} _\-.!?#@]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Con la clave de servicio: solo lo usa el panel del staff. */
export function createSupabasePlayerAdminRepository(client: SupabaseClient): PlayerAdminRepository {
  return {
    async search({ query, status, page, pageSize }) {
      // Para filtrar por estado hace falta que la revisión exista (inner); "none" es que no la hay
      const reviews =
        status === "all" || status === "none"
          ? "rank_reviews(status)"
          : "rank_reviews!inner(status)";
      let request = client
        .from(PROFILES)
        .select(`${SUMMARY_COLUMNS}, ${reviews}`, { count: "exact" });
      if (status === "none") request = request.is("rank_reviews", null);
      else if (status !== "all") request = request.eq("rank_reviews.status", status);
      const term = searchTerm(query);
      if (term) {
        request = request.or(`display_name.ilike.*${term}*,public_id.eq.${term.toLowerCase()}`);
      }
      const { from, to } = pageRange(page, pageSize);
      const { data, error, count } = await request
        .order("created_at", { ascending: false })
        .range(from, to);
      fail("search the players", error);
      return {
        players: ((data ?? []) as unknown as ProfileRow[]).map(toSummary),
        total: count ?? 0,
      };
    },

    async get(publicId) {
      const { data, error } = await client
        .from(PROFILES)
        .select(
          `${SUMMARY_COLUMNS}, rank_reviews(status, submitted_at, reviewed_at, reviewed_by, reason)`,
        )
        .eq("public_id", publicId)
        .maybeSingle();
      fail("read the player", error);
      if (!data) return null;
      const row = data as unknown as ProfileRow;

      const [log, tournaments] = await Promise.all([
        client
          .from(LOG)
          .select("id, actor, action, details, created_at")
          .eq("user_id", row.user_id)
          .order("created_at", { ascending: false })
          .limit(LOG_LIMIT),
        client.rpc("player_tournaments", { p_public_id: publicId }),
      ]);
      fail("read the staff changes", log.error);
      fail("read the player's tournaments", tournaments.error);

      const review = reviewOf(row);
      return {
        ...toSummary(row),
        review:
          review && isRankReviewStatus(review.status)
            ? {
                status: review.status,
                submittedAt: review.submitted_at,
                reviewedAt: review.reviewed_at,
                reviewedBy: review.reviewed_by,
                reason: review.reason,
              }
            : null,
        tournaments: ((tournaments.data ?? []) as TournamentRow[]).map((item) => ({
          slug: item.slug,
          name: item.name,
          status: item.tournament_status,
          startsAt: item.starts_at,
          entryName: item.entry_name,
        })),
        log: ((log.data ?? []) as LogRow[]).flatMap((entry): PlayerAdminLogEntry[] =>
          isAction(entry.action)
            ? [
                {
                  id: entry.id,
                  actor: entry.actor,
                  action: entry.action,
                  details: entry.details ?? {},
                  createdAt: entry.created_at,
                },
              ]
            : [],
        ),
      } satisfies AdminPlayerDetail;
    },

    async updateProfile(userId, { displayName, trackerUrl }, actor) {
      const { data, error } = await client.rpc("admin_update_player_profile", {
        p_user_id: userId,
        p_display_name: displayName,
        p_tracker_url: trackerUrl,
        p_actor: actor,
      });
      fail("update the player", error);
      return data === "saved" ? "saved" : "not_found";
    },

    async updateRanks(userId, ranks, verify, actor) {
      const { data, error } = await client.rpc("admin_update_player_ranks", {
        p_user_id: userId,
        p_ranks: ranks,
        p_actor: actor,
        p_verify: verify,
      });
      if (error?.code === UNIQUE_VIOLATION) return "tracker_taken";
      fail("update the player's ranks", error);
      return data === "saved" ? "saved" : "not_found";
    },

    async setReview(userId, status, reason, actor) {
      const { data, error } = await client.rpc("admin_set_player_review", {
        p_user_id: userId,
        p_status: status,
        p_reason: reason,
        p_actor: actor,
      });
      if (error?.code === UNIQUE_VIOLATION) return "tracker_taken";
      fail("update the player's review", error);
      return data === "saved" ? "saved" : "no_ranks";
    },
  };
}
