import type { APIContext, APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import {
  listNotifications,
  markNotificationsRead,
} from "@/infrastructure/players/notification-handlers";

// La política de la tabla solo deja ver los avisos propios
const inboxFor = ({ request, cookies }: APIContext) =>
  container.createPlayerContext(request, cookies)?.notificationsFor() ?? null;

export const GET: APIRoute = (context) => listNotifications(inboxFor(context));
export const POST: APIRoute = (context) =>
  markNotificationsRead(context.request, inboxFor(context));

export const ALL: APIRoute = () =>
  new Response(null, {
    status: 405,
    headers: { Allow: "GET, POST", "Cache-Control": "no-store" },
  });
