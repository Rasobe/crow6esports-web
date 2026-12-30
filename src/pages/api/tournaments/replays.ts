import { waitUntil } from "@vercel/functions";
import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createGameReplayHandler } from "@/infrastructure/tournaments/game-replay-handler";

const handle = createGameReplayHandler({
  getTournamentDirectory: () => container.tournamentDirectory,
  getGames: () => container.receivedGames,
  getBroadcasts: () => container.broadcasts,
  getStaffNotifier: () => container.staffNotifier,
  runInBackground: waitUntil,
});

export const POST: APIRoute = ({ request, cookies }) =>
  handle(request, container.createPlayerContext(request, cookies));

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
