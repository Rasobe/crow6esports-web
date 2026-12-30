import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createReceivedGameActionHandler } from "@/infrastructure/tournaments/received-game-handlers";

const handleAction = createReceivedGameActionHandler({
  getRepository: () => container.tournamentAdminRepository,
  getBroadcasts: () => container.broadcasts,
  getGames: () => container.receivedGames,
});

export const POST: APIRoute = ({ request, params, locals }) =>
  handleAction(request, params.slug, locals.adminEmail);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
