import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isNotificationKind,
  type NotificationData,
  type NotificationInbox,
  type NotificationOutbox,
  type PlayerNotification,
} from "@/domain/players/notification";

const TABLE = "player_notifications";

interface NotificationRow {
  id: number;
  kind: string;
  data: NotificationData;
  link_path: string | null;
  created_at: string;
  read_at: string | null;
}

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** Un tipo que esta versión no conoce no se enseña: no sabría escribirlo. */
const toNotifications = (rows: NotificationRow[]): PlayerNotification[] =>
  rows.flatMap((row) =>
    isNotificationKind(row.kind)
      ? [
          {
            id: row.id,
            kind: row.kind,
            data: row.data,
            linkPath: row.link_path,
            createdAt: row.created_at,
            isRead: row.read_at !== null,
          },
        ]
      : [],
  );

/** Con la clave de servicio. */
export function createSupabaseNotificationOutbox(client: SupabaseClient): NotificationOutbox {
  return {
    async deliver(tournamentId, notifications) {
      if (notifications.length === 0) return;
      const { error } = await client.rpc("deliver_tournament_notifications", {
        p_tournament_id: tournamentId,
        p_notices: notifications.map(({ key, kind, entryIds, data, linkPath }) => ({
          key,
          kind,
          entry_ids: entryIds,
          data,
          link_path: linkPath,
        })),
      });
      fail("deliver the notifications", error);
    },
    async notifyUser(userId, { key, kind, data, linkPath }) {
      const { error } = await client
        .from(TABLE)
        .upsert(
          { user_id: userId, key, kind, data, link_path: linkPath },
          { onConflict: "user_id,key", ignoreDuplicates: true },
        );
      fail("notify the player", error);
    },
    async withdraw(key) {
      const { error } = await client.from(TABLE).delete().eq("key", key);
      fail("withdraw the notification", error);
    },
  };
}

/** Con la sesión del jugador: la política de la tabla solo le deja ver los suyos. */
export function createSupabaseNotificationInbox(client: SupabaseClient): NotificationInbox {
  return {
    async list(limit) {
      const { data, error } = await client
        .from(TABLE)
        .select("id, kind, data, link_path, created_at, read_at")
        .order("id", { ascending: false })
        .limit(limit);
      fail("list the notifications", error);
      return toNotifications((data ?? []) as NotificationRow[]);
    },
    async countUnread() {
      const { count, error } = await client
        .from(TABLE)
        .select("id", { count: "exact", head: true })
        .is("read_at", null);
      fail("count the notifications", error);
      return count ?? 0;
    },
    async markAllRead() {
      const { error } = await client.rpc("mark_my_notifications_read");
      fail("mark the notifications as read", error);
    },
  };
}
