import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdminCall, AdminCallRepository, CallReason } from "@/domain/tournaments/admin-call";

const CALLS = "tournament_admin_calls";
const UNIQUE_VIOLATION = "23505";

interface CallRow {
  id: string;
  match_id: string;
  entry_id: string;
  reason: string;
  message: string;
  created_at: string;
  taken_at: string | null;
}

const toCall = (row: CallRow): AdminCall => ({
  id: row.id,
  matchId: row.match_id,
  entryId: row.entry_id,
  // Los valores posibles los garantiza la restricción de la tabla
  reason: row.reason as CallReason,
  message: row.message,
  createdAt: row.created_at,
  takenAt: row.taken_at,
});

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** Con la clave de servicio: los permisos se comprueban antes. */
export function createSupabaseAdminCallRepository(client: SupabaseClient): AdminCallRepository {
  return {
    async listOpen(tournamentId) {
      const { data, error } = await client
        .from(CALLS)
        .select("id, match_id, entry_id, reason, message, created_at, taken_at")
        .eq("tournament_id", tournamentId)
        .is("resolved_at", null)
        .order("created_at");
      fail("list the admin calls", error);
      return (data as CallRow[]).map(toCall);
    },

    async add(tournamentId, { matchId, entryId, reason, message }) {
      const { error } = await client.from(CALLS).insert({
        tournament_id: tournamentId,
        match_id: matchId,
        entry_id: entryId,
        reason,
        message,
      });
      if (error?.code === UNIQUE_VIOLATION) return false;
      fail("add the admin call", error);
      return true;
    },

    async take(tournamentId, callId) {
      const { error } = await client
        .from(CALLS)
        .update({ taken_at: new Date().toISOString() })
        .eq("id", callId)
        .eq("tournament_id", tournamentId)
        .is("taken_at", null);
      fail("take the admin call", error);
    },

    async resolve(tournamentId, callId) {
      const { error } = await client
        .from(CALLS)
        .update({ resolved_at: new Date().toISOString() })
        .eq("id", callId)
        .eq("tournament_id", tournamentId)
        .is("resolved_at", null);
      fail("resolve the admin call", error);
    },
  };
}
