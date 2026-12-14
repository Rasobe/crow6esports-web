import { waitUntil } from "@vercel/functions";
import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createPrivateCode, createRoomCode } from "@/infrastructure/tournaments/random-code";
import { createTournamentActionHandler } from "@/infrastructure/tournaments/tournament-admin-handlers";

const handleAction = createTournamentActionHandler({
  getRepository: () => container.tournamentAdminRepository,
  getCalls: () => container.adminCalls,
  getRosters: () => container.rosterChanges,
  createId: () => crypto.randomUUID(),
  createCode: createPrivateCode,
  createRoomCode,
  now: () => new Date(),
  getPredictor: () => container.bracketPredictor,
  runInBackground: waitUntil,
});

export const POST: APIRoute = ({ request, params }) => handleAction(request, params.slug);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
