import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isPickemOnlyAccount,
  type LeaderboardEntry,
  type PlayerGroupPick,
  type PlayerPick,
} from "@/domain/pickem/player";
import type {
  LeaderboardReader,
  PlayerAccountRemover,
  PlayerRepository,
} from "@/domain/pickem/player.repository";
import type { EventStatus } from "@/domain/pickem/pickem-event";
import type { EventResult } from "@/domain/pickem/player-history";

const PICKEM_PROFILES = "pickem_profiles";
const ACCOUNTS = "profiles";
const PREDICTIONS = "pickem_predictions";
const GROUP_PREDICTIONS = "pickem_group_predictions";
// Postgres rechaza por RLS (42501) o PostgREST por la política (PGRST301): la serie ya empezó
const RLS_REJECTIONS = new Set(["42501", "PGRST301"]);
const UNIQUE_VIOLATION = "23505";

interface AccountRow {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  public_id: string;
}

interface HistoryRow {
  event_slug: string;
  event_name: string;
  season: number;
  starts_on: string;
  status: EventStatus;
  points: number;
  hits: number;
  decided: number;
  rank: number;
  players: number;
  ai_points: number | null;
}

export const toPlayerHistory = (rows: readonly HistoryRow[]): EventResult[] =>
  rows.map((row) => ({
    eventSlug: row.event_slug,
    eventName: row.event_name,
    season: row.season,
    startsOn: row.starts_on,
    status: row.status,
    points: Number(row.points),
    hits: Number(row.hits),
    decided: Number(row.decided),
    rank: Number(row.rank),
    players: Number(row.players),
    aiPoints: Number(row.ai_points ?? 0),
  }));

interface GroupPickRow {
  group_id: string;
  team_order: string[];
  points: number | null;
}

interface PickRow {
  series_id: string;
  winner_id: string;
  score_a: number;
  score_b: number;
  points: number | null;
}

interface LeaderboardRow {
  display_name: string;
  avatar_url: string | null;
  public_id: string | null;
  is_ai: boolean;
  points: number;
  hits: number;
  picks: number;
}

const toLeaderboard = (data: unknown): LeaderboardEntry[] =>
  ((data ?? []) as LeaderboardRow[]).map((row) => ({
    displayName: row.display_name,
    publicId: row.public_id,
    avatarUrl: row.avatar_url,
    isAi: row.is_ai,
    points: Number(row.points),
    hits: Number(row.hits),
    picks: Number(row.picks),
  }));

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** El repositorio del jugador: usa su propia sesión, así que solo ve y toca lo suyo. */
export function createSupabasePlayerRepository(
  client: SupabaseClient,
  userId: string,
): PlayerRepository {
  return {
    async getProfile() {
      const [pickem, account] = await Promise.all([
        client
          .from(PICKEM_PROFILES)
          .select("accepted_terms_at")
          .eq("user_id", userId)
          .maybeSingle(),
        client
          .from(ACCOUNTS)
          .select("user_id, display_name, avatar_url, public_id")
          .eq("user_id", userId)
          .maybeSingle(),
      ]);
      fail("read the player Pick'em profile", pickem.error);
      fail("read the player account", account.error);
      if (!pickem.data || !account.data) return null;
      const row = account.data as AccountRow;
      return {
        userId: row.user_id,
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        publicId: row.public_id,
        acceptedTermsAt: (pickem.data as { accepted_terms_at: string }).accepted_terms_at,
      };
    },

    async acceptTerms(player) {
      // La cuenta global primero: el perfil del Pick'em cuelga de ella
      const account = await client.from(ACCOUNTS).upsert(
        {
          user_id: userId,
          display_name: player.displayName,
          avatar_url: player.avatarUrl,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );
      fail("save the player account", account.error);

      // El formulario pide las dos: las bases de la web incluyen las de las predicciones
      const acceptedAt = new Date().toISOString();
      const inserted = await client.from(PICKEM_PROFILES).insert({
        user_id: userId,
        accepted_terms_at: acceptedAt,
        accepted_site_terms_at: acceptedAt,
      });
      if (inserted.error?.code !== UNIQUE_VIOLATION)
        fail("accept the Pick'em terms", inserted.error);
    },

    async listPicks(eventId) {
      const { data, error } = await client
        .from(PREDICTIONS)
        .select("series_id, winner_id, score_a, score_b, points, pickem_series!inner(event_id)")
        .eq("user_id", userId)
        .eq("pickem_series.event_id", eventId);
      fail("list the player picks", error);
      return (data as unknown as PickRow[]).map((row): PlayerPick => ({
        seriesId: row.series_id,
        winnerId: row.winner_id,
        scoreA: row.score_a,
        scoreB: row.score_b,
        points: row.points,
      }));
    },

    // Las columnas que el jugador puede tocar son solo ganador y marcador: primero se intenta
    // actualizar y, si no había predicción, se crea. Las dos pasan por la regla de "antes de empezar"
    async savePick(pick) {
      const values = { winner_id: pick.winnerId, score_a: pick.scoreA, score_b: pick.scoreB };
      const updated = await client
        .from(PREDICTIONS)
        .update(values)
        .eq("user_id", userId)
        .eq("series_id", pick.seriesId)
        .select("series_id");
      if (updated.error && RLS_REJECTIONS.has(updated.error.code)) return "locked";
      fail("update the prediction", updated.error);
      if ((updated.data ?? []).length > 0) return "saved";

      const inserted = await client
        .from(PREDICTIONS)
        .insert({ user_id: userId, series_id: pick.seriesId, ...values });
      // Si ya había predicción y no se pudo actualizar, la regla la bloqueó: la serie empezó
      const blocked =
        RLS_REJECTIONS.has(inserted.error?.code ?? "") || inserted.error?.code === UNIQUE_VIOLATION;
      if (blocked) return "locked";
      fail("save the prediction", inserted.error);
      return "saved";
    },

    async listGroupPicks(eventId) {
      const { data, error } = await client
        .from(GROUP_PREDICTIONS)
        .select("group_id, team_order, points, pickem_groups!inner(pickem_stages!inner(event_id))")
        .eq("user_id", userId)
        .eq("pickem_groups.pickem_stages.event_id", eventId);
      fail("list the player group picks", error);
      return (data as unknown as GroupPickRow[]).map((row): PlayerGroupPick => ({
        groupId: row.group_id,
        order: row.team_order,
        points: row.points,
      }));
    },

    // Mismo patrón que las series: actualizar y, si no existía, crear. La RLS decide si sigue abierta
    async saveGroupPick(pick) {
      const updated = await client
        .from(GROUP_PREDICTIONS)
        .update({ team_order: pick.order })
        .eq("user_id", userId)
        .eq("group_id", pick.groupId)
        .select("group_id");
      if (updated.error && RLS_REJECTIONS.has(updated.error.code)) return "locked";
      fail("update the group prediction", updated.error);
      if ((updated.data ?? []).length > 0) return "saved";

      const inserted = await client
        .from(GROUP_PREDICTIONS)
        .insert({ user_id: userId, group_id: pick.groupId, team_order: pick.order });
      const blocked =
        RLS_REJECTIONS.has(inserted.error?.code ?? "") || inserted.error?.code === UNIQUE_VIOLATION;
      if (blocked) return "locked";
      fail("save the group prediction", inserted.error);
      return "saved";
    },
  };
}

export function createSupabaseLeaderboardReader(client: SupabaseClient): LeaderboardReader {
  return {
    async leaderboard(eventId) {
      const { data, error } = await client.rpc("pickem_leaderboard", { p_event_id: eventId });
      fail("read the leaderboard", error);
      return toLeaderboard(data);
    },

    async seasonLeaderboard(season) {
      const { data, error } = await client.rpc("pickem_season_leaderboard", { p_season: season });
      fail("read the season leaderboard", error);
      return toLeaderboard(data);
    },

    async playerHistory(publicId) {
      const { data, error } = await client.rpc("pickem_player_history", {
        p_public_id: publicId,
      });
      fail("read the player history", error);
      return toPlayerHistory((data ?? []) as HistoryRow[]);
    },
  };
}

/**
 * Borra los datos del jugador (predicciones, perfil del Pick'em y cuenta global) y, si la cuenta solo existe
 * por el Pick'em, también la cuenta. Necesita el cliente con la clave de servicio.
 */
export function createSupabaseAccountRemover(adminClient: SupabaseClient): PlayerAccountRemover {
  return {
    async deleteAccount(userId) {
      const predictions = await adminClient.from(PREDICTIONS).delete().eq("user_id", userId);
      fail("delete the player predictions", predictions.error);
      const groupPicks = await adminClient.from(GROUP_PREDICTIONS).delete().eq("user_id", userId);
      fail("delete the player group predictions", groupPicks.error);
      const profile = await adminClient.from(PICKEM_PROFILES).delete().eq("user_id", userId);
      fail("delete the player Pick'em profile", profile.error);
      // Hoy la cuenta global solo existe por el Pick'em: se va con él
      const account = await adminClient.from(ACCOUNTS).delete().eq("user_id", userId);
      fail("delete the player account data", account.error);

      const { data, error } = await adminClient.auth.admin.getUserById(userId);
      fail("read the player account", error);
      const providers = (data.user?.app_metadata?.providers as string[] | undefined) ?? [];
      if (!isPickemOnlyAccount(providers)) return;

      const removed = await adminClient.auth.admin.deleteUser(userId);
      fail("delete the player account", removed.error);
    },
  };
}
