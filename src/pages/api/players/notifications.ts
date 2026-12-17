import type { APIContext, APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import {
  listNotifications,
  markNotificationsRead,
} from "@/infrastructure/players/notification-handlers";

// Sin sesión no hay bandeja: la base de datos solo deja leer los avisos propios
const inboxFor = async ({ request, cookies }: APIContext) => {
  const context = container.createPlayerContext(request, cookies);
  const player = await context?.auth.getPlayer().catch(() => null);
  return context && player ? context.notificationsFor() : null;
};

export const GET: APIRoute = async (context) => listNotifications(await inboxFor(context));
export const POST: APIRoute = async (context) =>
  markNotificationsRead(context.request, await inboxFor(context));

export const ALL: APIRoute = () =>
  new Response(null, {
    status: 405,
    headers: { Allow: "GET, POST", "Cache-Control": "no-store" },
  });
