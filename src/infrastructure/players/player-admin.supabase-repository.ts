import type { SupabaseClient } from "@supabase/supabase-js";
import { pageRange } from "@/domain/admin/pagination";
import {
  PLAYER_ADMIN_ACTIONS,
  type AdminPlayerDetail,
  type AdminPlayerSummary,
  type AdminPlayerTeam,
  type PlayerAdminAction,
  type PlayerAdminLogEntry,
  type TournamentBan,
} from "@/domain/players/player-admin";
import type { PlayerAdminRepository } from "@/domain/players/player-admin.repository";
import { conductIncidents, type PlayerEntryRecord } from "@/domain/players/player-conduct";
import { isRankReviewStatus } from "@/domain/players/rank-review";
import type { EntryStatus } from "@/domain/tournaments/registration";
import type { TournamentStatus } from "@/domain/tournaments/tournament";
import { toDeclaredRanks, type RankRow } from "./player-ranks";

const PROFILES = "profiles";
const LOG = "player_admin_log";
const NOTES = "player_staff_notes";
const BANS = "player_tournament_bans";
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

interface MemberRow {
  user_id: string;
  plays: boolean;
  teams: { id: string; name: string; tag: string; captain_id: string } | null;
}

interface BanRow {
  user_id: string;
  reason: string;
  banned_by: string;
  banned_at: string;
  ends_at: string | null;
}

interface NoteRow {
  id: number;
  author: string;
  body: string;
  created_at: string;
}

interface EntryRow {
  tournament_entries: {
    name: string;
    status: EntryStatus;
    checked_in_at: string | null;
    disqualified_at: string | null;
    tournaments: { slug: string; name: string; status: TournamentStatus; starts_at: string };
  };
}

interface MuteRow {
  reason: string | null;
  muted_at: string;
  tournaments: { slug: string; name: string };
}

interface Extras {
  teams: Map<string, AdminPlayerTeam[]>;
  bans: Map<string, TournamentBan>;
}

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

const reviewOf = (row: ProfileRow): ReviewRow | null =>
  (Array.isArray(row.rank_reviews) ? row.rank_reviews[0] : row.rank_reviews) ?? null;

/** Equipos y vetos de unos jugadores, por id. */
async function readExtras(client: SupabaseClient, userIds: readonly string[]): Promise<Extras> {
  const [members, bans] = await Promise.all([
    client
      .from("team_members")
      .select("user_id, plays, teams(id, name, tag, captain_id)")
      .in("user_id", userIds),
    client
      .from(BANS)
      .select("user_id, reason, banned_by, banned_at, ends_at")
      .in("user_id", userIds),
  ]);
  fail("read the players' teams", members.error);
  fail("read the players' bans", bans.error);
  const teams: Extras["teams"] = new Map();
  for (const { user_id, plays, teams: team } of (members.data ?? []) as unknown as MemberRow[]) {
    if (!team) continue;
    const { id, name, tag, captain_id } = team;
    const own = { id, name, tag, plays, isCaptain: captain_id === user_id };
    teams.set(user_id, [...(teams.get(user_id) ?? []), own]);
  }
  return {
    teams,
    bans: new Map(((bans.data ?? []) as BanRow[]).map((row) => [row.user_id, toBan(row)])),
  };
}

function toSummary(row: ProfileRow, extras: Extras): AdminPlayerSummary {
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
    teams: extras.teams.get(row.user_id) ?? [],
    ban: extras.bans.get(row.user_id) ?? null,
  };
}

const isAction = (value: string): value is PlayerAdminAction =>
  (PLAYER_ADMIN_ACTIONS as readonly string[]).includes(value);

const toEntryRecord = ({ tournament_entries: entry }: EntryRow): PlayerEntryRecord => ({
  tournament: {
    slug: entry.tournaments.slug,
    name: entry.tournaments.name,
    status: entry.tournaments.status,
    startsAt: entry.tournaments.starts_at,
  },
  entryName: entry.name,
  status: entry.status,
  checkedInAt: entry.checked_in_at,
  disqualifiedAt: entry.disqualified_at,
});

/** Sigue inscrito en un torneo que no ha empezado. */
const isOpenEntry = ({ tournament, status, disqualifiedAt }: PlayerEntryRecord) =>
  (tournament.status === "registration" || tournament.status === "check_in") &&
  status !== "rejected" &&
  !disqualifiedAt;

const toBan = (row: BanRow): TournamentBan => ({
  reason: row.reason,
  bannedBy: row.banned_by,
  bannedAt: row.banned_at,
  endsAt: row.ends_at,
});

/** Con la clave de servicio: solo lo usa el panel del staff. */
export function createSupabasePlayerAdminRepository(client: SupabaseClient): PlayerAdminRepository {
  return {
    async search({ query, status, playlist, minMmr, maxMmr, sort, page, pageSize }) {
      const { from } = pageRange(page, pageSize);
      const found = await client.rpc("admin_search_players", {
        p_query: query,
        p_status: status,
        p_playlist: playlist,
        p_min_mmr: minMmr,
        p_max_mmr: maxMmr,
        p_sort: sort,
        p_limit: pageSize,
        p_offset: from,
      });
      fail("search the players", found.error);
      const hits = (found.data ?? []) as { user_id: string; total: number }[];
      const ids = hits.map((hit) => hit.user_id);
      if (ids.length === 0) return { players: [], total: 0 };

      const [profiles, extras] = await Promise.all([
        client.from(PROFILES).select(`${SUMMARY_COLUMNS}, rank_reviews(status)`).in("user_id", ids),
        readExtras(client, ids),
      ]);
      fail("read the players", profiles.error);
      const byId = new Map(
        ((profiles.data ?? []) as unknown as ProfileRow[]).map((row) => [row.user_id, row]),
      );
      return {
        // En el orden de la búsqueda
        players: ids.flatMap((id) => {
          const row = byId.get(id);
          return row ? [toSummary(row, extras)] : [];
        }),
        total: Number(hits[0]?.total ?? 0),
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

      const [extras, notes, entries, mutes, log, tournaments] = await Promise.all([
        readExtras(client, [row.user_id]),
        client
          .from(NOTES)
          .select("id, author, body, created_at")
          .eq("user_id", row.user_id)
          .order("created_at", { ascending: false }),
        client
          .from("tournament_entry_players")
          .select(
            "tournament_entries!inner(name, status, checked_in_at, disqualified_at, tournaments!inner(slug, name, status, starts_at))",
          )
          .eq("user_id", row.user_id),
        client
          .from("tournament_chat_mutes")
          .select("reason, muted_at, tournaments!inner(slug, name)")
          .eq("user_id", row.user_id),
        client
          .from(LOG)
          .select("id, actor, action, details, created_at")
          .eq("user_id", row.user_id)
          .order("created_at", { ascending: false })
          .limit(LOG_LIMIT),
        client.rpc("player_tournaments", { p_public_id: publicId }),
      ]);
      fail("read the staff notes", notes.error);
      fail("read the player's entries", entries.error);
      fail("read the player's mutes", mutes.error);
      fail("read the staff changes", log.error);
      fail("read the player's tournaments", tournaments.error);

      const records = ((entries.data ?? []) as unknown as EntryRow[]).map(toEntryRecord);
      const muteRecords = ((mutes.data ?? []) as unknown as MuteRow[]).map(
        ({ tournaments: tournament, reason, muted_at }) => ({
          tournament,
          reason,
          mutedAt: muted_at,
        }),
      );
      const review = reviewOf(row);
      return {
        ...toSummary(row, extras),
        openEntries: records.filter(isOpenEntry).map(({ tournament, entryName }) => ({
          ...tournament,
          entryName,
        })),
        incidents: conductIncidents(records, muteRecords),
        notes: ((notes.data ?? []) as NoteRow[]).map(({ id, author, body, created_at }) => ({
          id,
          author,
          body,
          createdAt: created_at,
        })),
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

    async addNote(userId, body, author) {
      const { error } = await client.from(NOTES).insert({ user_id: userId, body, author });
      fail("add the staff note", error);
    },

    async deleteNote(userId, noteId, author) {
      const request = client.from(NOTES).delete().eq("id", noteId).eq("user_id", userId);
      const { data, error } = await (author ? request.eq("author", author) : request).select("id");
      fail("delete the staff note", error);
      return (data ?? []).length > 0;
    },

    async setBan(userId, reason, endsAt, actor) {
      const { data, error } = await client.rpc("admin_set_player_ban", {
        p_user_id: userId,
        p_reason: reason,
        p_ends_at: endsAt,
        p_actor: actor,
      });
      fail("ban the player", error);
      return data === "saved" ? "saved" : "not_found";
    },

    async liftBan(userId, actor) {
      const { data, error } = await client.rpc("admin_lift_player_ban", {
        p_user_id: userId,
        p_actor: actor,
      });
      fail("lift the player's ban", error);
      return data === "saved" ? "saved" : "not_found";
    },
  };
}
