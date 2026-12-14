import { waitUntil } from "@vercel/functions";
import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createPrivateCode } from "@/infrastructure/tournaments/private-code";
import { createTournamentActionHandler } from "@/infrastructure/tournaments/tournament-admin-handlers";

const handleAction = createTournamentActionHandler({
  getRepository: () => container.tournamentAdminRepository,
  createId: () => crypto.randomUUID(),
  createCode: createPrivateCode,
  now: () => new Date(),
  getPredictor: () => container.bracketPredictor,
  runInBackground: waitUntil,
});

export const POST: APIRoute = ({ request, params }) => handleAction(request, params.slug);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
