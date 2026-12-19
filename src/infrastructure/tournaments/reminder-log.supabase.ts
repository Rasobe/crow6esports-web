import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isReminderLocale,
  type ReminderLog,
  type ReminderRecipient,
} from "@/domain/tournaments/tournament-reminder";

const TABLE = "tournament_reminder_log";
const UNIQUE_VIOLATION = "23505";

interface RecipientRow {
  user_id: string;
  email: string;
  locale: string;
}

const toRecipient = (row: RecipientRow): ReminderRecipient | null =>
  isReminderLocale(row.locale)
    ? { userId: row.user_id, email: row.email, locale: row.locale }
    : null;

/** Con la clave de servicio: el correo de cada jugador solo lo lee el servidor. */
export function createSupabaseReminderLog(client: SupabaseClient): ReminderLog {
  return {
    async recipients(tournamentId, entryIds, kind) {
      const { data, error } = await client.rpc("tournament_reminder_recipients", {
        p_tournament_id: tournamentId,
        p_entry_ids: entryIds,
        p_kind: kind,
      });
      if (error) throw new Error(`Could not read the reminder recipients: ${error.message}`);
      return ((data ?? []) as RecipientRow[])
        .map(toRecipient)
        .filter((recipient): recipient is ReminderRecipient => recipient !== null);
    },

    async claim(tournamentId, userId, kind) {
      const { error } = await client
        .from(TABLE)
        .insert({ tournament_id: tournamentId, user_id: userId, kind });
      if (!error) return true;
      if (error.code === UNIQUE_VIOLATION) return false;
      throw new Error(`Could not record the reminder: ${error.message}`);
    },

    async release(tournamentId, userId, kind) {
      const { error } = await client
        .from(TABLE)
        .delete()
        .eq("tournament_id", tournamentId)
        .eq("user_id", userId)
        .eq("kind", kind);
      if (error) throw new Error(`Could not release the reminder: ${error.message}`);
    },
  };
}
