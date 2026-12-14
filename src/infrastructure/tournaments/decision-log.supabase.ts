import type { SupabaseClient } from "@supabase/supabase-js";
import type { Decision, DecisionLog } from "@/domain/tournaments/decision";

const DECISIONS = "tournament_decisions";
const LIST_LIMIT = 500;

interface DecisionRow {
  id: number;
  created_at: string;
  match_id: string | null;
  admin_email: string;
  action: string;
  summary: string;
  reason: string | null;
}

/** Con la clave de servicio, solo para el panel. */
export function createSupabaseDecisionLog(client: SupabaseClient): DecisionLog {
  return {
    async list(tournamentId) {
      const { data, error } = await client
        .from(DECISIONS)
        .select("id, created_at, match_id, admin_email, action, summary, reason")
        .eq("tournament_id", tournamentId)
        .order("id", { ascending: false })
        .limit(LIST_LIMIT);
      if (error) throw new Error(`Could not list the decisions: ${error.message}`);
      return (data as DecisionRow[]).map((row): Decision => ({
        id: row.id,
        createdAt: row.created_at,
        matchId: row.match_id,
        adminEmail: row.admin_email,
        action: row.action,
        summary: row.summary,
        reason: row.reason,
      }));
    },

    async add(tournamentId, { matchId, adminEmail, action, summary, reason }) {
      const { error } = await client.from(DECISIONS).insert({
        tournament_id: tournamentId,
        match_id: matchId,
        admin_email: adminEmail,
        action,
        summary,
        reason,
      });
      if (error) throw new Error(`Could not add the decision: ${error.message}`);
    },
  };
}
