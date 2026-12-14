import type { SupabaseClient } from "@supabase/supabase-js";
import { isRegistrationError } from "@/domain/tournaments/registration";
import type {
  RosterCandidate,
  RosterChange,
  RosterChangeRepository,
} from "@/domain/tournaments/roster-change";

interface CandidateRow {
  entry_id: string;
  public_id: string;
  display_name: string;
  rank: string | null;
  joined_at: string;
}

interface ChangeRow {
  id: number;
  entry_id: string;
  kind: string;
  out_name: string | null;
  in_name: string;
  reason: string;
  created_at: string;
}

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** Con la clave de servicio, solo para el panel. */
export function createSupabaseRosterChangeRepository(
  client: SupabaseClient,
): RosterChangeRepository {
  return {
    async listCandidates(tournamentId) {
      const { data, error } = await client.rpc("tournament_roster_options", {
        p_tournament_id: tournamentId,
      });
      fail("list the roster candidates", error);
      const candidates = new Map<string, RosterCandidate[]>();
      for (const row of (data ?? []) as CandidateRow[]) {
        const candidate = {
          publicId: row.public_id,
          displayName: row.display_name,
          rank: row.rank,
          joinedAt: row.joined_at,
        };
        candidates.set(row.entry_id, [...(candidates.get(row.entry_id) ?? []), candidate]);
      }
      return candidates;
    },

    async list(tournamentId) {
      const { data, error } = await client
        .from("tournament_roster_changes")
        .select("id, entry_id, kind, out_name, in_name, reason, created_at")
        .eq("tournament_id", tournamentId)
        .order("id", { ascending: false });
      fail("list the roster changes", error);
      return (data as ChangeRow[]).map((row) => ({
        id: row.id,
        entryId: row.entry_id,
        // Los valores posibles los garantiza la restricción de la tabla
        kind: row.kind as RosterChange["kind"],
        nameOut: row.out_name,
        nameIn: row.in_name,
        reason: row.reason,
        createdAt: row.created_at,
      }));
    },

    async change({ entryId, playerOut, playerIn, reason }) {
      const { error } = await client.rpc("change_tournament_roster", {
        p_entry_id: entryId,
        p_out: playerOut,
        p_in: playerIn,
        p_reason: reason,
      });
      if (error && isRegistrationError(error.message)) return error.message;
      fail("change the roster", error);
      return null;
    },
  };
}
