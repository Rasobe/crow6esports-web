import { waitUntil } from "@vercel/functions";
import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createMatchActionHandler } from "@/infrastructure/tournaments/match-handlers";

const handleAction = createMatchActionHandler({
  getTournamentDirectory: () => container.tournamentDirectory,
  getRepository: () => container.tournamentAdminRepository,
  getEvidenceFiles: () => container.evidenceFiles,
  getCalls: () => container.adminCalls,
  getReplays: () => container.matchReplays,
  getGames: () => container.receivedGames,
  getBroadcasts: () => container.broadcasts,
  getStaffNotifier: () => container.staffNotifier,
  notifyPlayers: (tournament) => container.notifyPlayers(tournament),
  runInBackground: waitUntil,
  now: () => new Date(),
});

export const POST: APIRoute = ({ request, cookies }) =>
  handleAction(request, container.createPlayerContext(request, cookies));

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
