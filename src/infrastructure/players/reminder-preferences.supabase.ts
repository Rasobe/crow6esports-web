import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isReminderLocale,
  type ReminderPreferences,
} from "@/domain/tournaments/tournament-reminder";

const ACCOUNTS = "profiles";

/** Con la sesión del jugador: las reglas RLS solo le dejan tocar su propia cuenta. */
export function createSupabaseReminderPreferences(
  client: SupabaseClient,
  userId: string,
): ReminderPreferences {
  return {
    async get() {
      const { data, error } = await client
        .from(ACCOUNTS)
        .select("reminder_locale")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw new Error(`Could not read the reminder preference: ${error.message}`);
      const locale = (data as { reminder_locale: string | null } | null)?.reminder_locale;
      return isReminderLocale(locale) ? locale : null;
    },

    async set(locale) {
      const { error } = await client
        .from(ACCOUNTS)
        .update({ reminder_locale: locale, updated_at: new Date().toISOString() })
        .eq("user_id", userId);
      if (error) throw new Error(`Could not save the reminder preference: ${error.message}`);
    },
  };
}
