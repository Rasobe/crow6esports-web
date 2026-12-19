import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createBroadcastActionHandler } from "@/infrastructure/tournaments/broadcast-handlers";

const handleAction = createBroadcastActionHandler({
  getRepository: () => container.tournamentAdminRepository,
  getBroadcasts: () => container.broadcasts,
});

export const POST: APIRoute = ({ request, params, locals }) =>
  handleAction(request, params.slug, locals.adminEmail);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
