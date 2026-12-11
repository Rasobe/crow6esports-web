import type { SupabaseClient } from "@supabase/supabase-js";
import type { AutomationLog } from "@/domain/pickem/automation";

const TABLE = "pickem_automation_log";
const UNIQUE_VIOLATION = "23505";

export function createSupabaseAutomationLog(client: SupabaseClient): AutomationLog {
  return {
    async claim(eventId, kind, ref) {
      const { error } = await client.from(TABLE).insert({ event_id: eventId, kind, ref });
      if (!error) return true;
      if (error.code === UNIQUE_VIOLATION) return false;
      throw new Error(`Could not record the automation run: ${error.message}`);
    },
  };
}
