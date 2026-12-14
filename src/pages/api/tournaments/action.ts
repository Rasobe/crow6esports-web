import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createTournamentActionHandler } from "@/infrastructure/tournaments/tournament-handlers";

const handleAction = createTournamentActionHandler({
  getTournamentDirectory: () => container.tournamentDirectory,
  getTeamDirectory: () => container.teamDirectory,
});

export const POST: APIRoute = ({ request, cookies }) =>
  handleAction(request, container.createPlayerContext(request, cookies));

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
