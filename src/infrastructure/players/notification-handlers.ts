import type { NotificationInbox } from "@/domain/players/notification";
import { isSameOriginStrict, jsonError } from "@/infrastructure/admin/admin-request";

/** Los que caben en el desplegable de la campana. */
const LIST_LIMIT = 20;
const PRIVATE = { "Content-Type": "application/json", "Cache-Control": "private, no-store" };

/** `inbox` es null sin sesión. */
export async function listNotifications(inbox: NotificationInbox | null): Promise<Response> {
  if (!inbox) return jsonError("login_required", 401);
  try {
    const notifications = await inbox.list(LIST_LIMIT);
    return new Response(JSON.stringify({ notifications }), { headers: PRIVATE });
  } catch (error) {
    console.error("Notifications could not be listed", error);
    return jsonError("failed", 503);
  }
}

/** Al abrir la campana se dan todos por leídos. */
export async function markNotificationsRead(
  request: Request,
  inbox: NotificationInbox | null,
): Promise<Response> {
  if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
  if (!inbox) return jsonError("login_required", 401);
  try {
    await inbox.markAllRead();
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Notifications could not be marked as read", error);
    return jsonError("failed", 503);
  }
}
