import type { SupabaseClient } from "@supabase/supabase-js";
import type { ApplicationRetention } from "@/domain/tryouts/application-retention";

const TABLES = ["tryout_requests", "join_requests"] as const;

/** Con la clave de servicio: solo lo usa el cron. */
export function createSupabaseApplicationRetention(client: SupabaseClient): ApplicationRetention {
  return {
    async deleteSentBefore(cutoff) {
      let deleted = 0;
      for (const table of TABLES) {
        const { count, error } = await client
          .from(table)
          .delete({ count: "exact" })
          .lt("created_at", cutoff.toISOString());
        if (error) throw new Error(`Could not delete the old ${table}: ${error.message}`);
        deleted += count ?? 0;
      }
      return deleted;
    },
  };
}
