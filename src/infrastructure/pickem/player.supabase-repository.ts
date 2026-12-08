import type { SupabaseClient } from "@supabase/supabase-js";
import type { LeaderboardEntry, PlayerPick } from "@/domain/pickem/player";
import type {
  LeaderboardReader,
  PlayerAccountRemover,
  PlayerRepository,
} from "@/domain/pickem/player.repository";

const PROFILES = "pickem_profiles";
const PREDICTIONS = "pickem_predictions";
// Postgres rechaza por RLS (42501) o PostgREST por la política (PGRST301): la serie ya empezó
const RLS_REJECTIONS = new Set(["42501", "PGRST301"]);
const UNIQUE_VIOLATION = "23505";

interface ProfileRow {
  user_id: string;
  discord_name: string;
  avatar_url: string | null;
  accepted_terms_at: string;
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
  is_ai: boolean;
  points: number;
  hits: number;
  picks: number;
}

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
      const { data, error } = await client
        .from(PROFILES)
        .select("user_id, discord_name, avatar_url, accepted_terms_at")
        .eq("user_id", userId)
        .maybeSingle();
      fail("read the player profile", error);
      if (!data) return null;
      const row = data as ProfileRow;
      return {
        userId: row.user_id,
        displayName: row.discord_name,
        avatarUrl: row.avatar_url,
        acceptedTermsAt: row.accepted_terms_at,
      };
    },

    async acceptTerms(player) {
      const inserted = await client.from(PROFILES).insert({
        user_id: userId,
        discord_name: player.displayName,
        avatar_url: player.avatarUrl,
        accepted_terms_at: new Date().toISOString(),
      });
      if (inserted.error?.code !== UNIQUE_VIOLATION) {
        fail("create the player profile", inserted.error);
        return;
      }
      const updated = await client
        .from(PROFILES)
        .update({ discord_name: player.displayName, avatar_url: player.avatarUrl })
        .eq("user_id", userId);
      fail("update the player profile", updated.error);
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
  };
}

export function createSupabaseLeaderboardReader(client: SupabaseClient): LeaderboardReader {
  return {
    async leaderboard(eventId) {
      const { data, error } = await client.rpc("pickem_leaderboard", { p_event_id: eventId });
      fail("read the leaderboard", error);
      return ((data ?? []) as LeaderboardRow[]).map((row): LeaderboardEntry => ({
        displayName: row.display_name,
        isAi: row.is_ai,
        points: Number(row.points),
        hits: Number(row.hits),
        picks: Number(row.picks),
      }));
    },
  };
}

/** Necesita el cliente con la clave de servicio: solo el servidor puede borrar usuarios. */
export function createSupabaseAccountRemover(adminClient: SupabaseClient): PlayerAccountRemover {
  return {
    async deleteAccount(userId) {
      const { error } = await adminClient.auth.admin.deleteUser(userId);
      fail("delete the player account", error);
    },
  };
}
