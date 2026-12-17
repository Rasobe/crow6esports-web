import type { SupabaseClient } from "@supabase/supabase-js";
import type { EscalationLedger } from "@/domain/tournaments/match-escalation";

/** Con la clave de servicio: solo lo usa la tarea programada. */
export function createSupabaseEscalationLedger(client: SupabaseClient): EscalationLedger {
  return {
    async claim(matchId, { reason, since }) {
      const { data, error } = await client.rpc("claim_tournament_escalation", {
        p_match_id: matchId,
        p_reason: reason,
        p_due_at: since.toISOString(),
      });
      if (error) throw new Error(`Could not record the escalation: ${error.message}`);
      return data === true;
    },
  };
}
